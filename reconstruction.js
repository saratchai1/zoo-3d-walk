import * as T from "three";

// Digitised in a 960-wide preview of the fenced crop. Invert the 2D
// similarity fit to the orthographic survey preview (950 x 679).
const H = 4584 / 8.6;
export function world([u, v], h) {
  const a = 0.813165107,
    b = -0.004168554,
    d = a * a + b * b;
  u -= 47.54507;
  v += 4.33082;
  const i = (a * u + b * v) / d,
    j = (a * v - b * u) / d;
  return new T.Vector3(240 - (j * 300) / 679, h, (i * 420) / 950 - 60);
}
function curve(points, steps, closed = false) {
  return new T.CatmullRomCurve3(
    points.map(([u, v]) => new T.Vector3(u, v, 0)),
    closed,
  )
    .getPoints(steps)
    .map((p) => [p.x, p.y]);
}
const lake = curve(
  [
    [109, 303],
    [114, 275],
    [124, 238],
    [146, 213],
    [177, 210],
    [189, 220],
    [164, 221],
    [148, 227],
    [142, 240],
    [148, 253],
    [154, 260],
    [128, 269],
    [116, 289],
    [122, 310],
    [141, 281],
    [171, 275],
    [200, 272],
    [233, 253],
    [264, 249],
    [286, 256],
    [314, 275],
    [346, 278],
    [381, 261],
    [417, 250],
    [469, 245],
    [504, 247],
    [534, 257],
    [576, 291],
    [616, 304],
    [648, 313],
    [672, 305],
    [714, 302],
    [755, 312],
    [795, 340],
    [865, 367],
    [930, 383],
    [960, 387],
    [960, 339],
    [928, 337],
    [906, 327],
    [885, 312],
    [837, 302],
    [786, 284],
    [738, 255],
    [696, 246],
    [655, 249],
    [610, 248],
    [580, 245],
    [555, 249],
    [537, 240],
    [516, 215],
    [509, 208],
    [478, 211],
    [440, 204],
    [410, 205],
    [372, 198],
    [336, 194],
    [302, 196],
    [264, 211],
    [224, 210],
    [181, 199],
    [154, 198],
    [130, 209],
    [113, 236],
    [102, 279],
    [96, 300],
  ],
  420,
  true,
)
  .slice(0, -1)
  .map(([x, y]) => [Math.min(x, 960), y]);

// Only suppress corresponding legacy proxies in the derived view.
export function syncProxies(group, enabled) {
  if (group.name !== "africa") return;
  group.traverse((m) => {
    if (
      /^(BLDG?__BLD_[AB]_|WATER_LAKE__|GROUND__GROUND_FILL_context)/.test(
        m.name,
      )
    )
      m.visible = !enabled;
  });
}
export function reconstruct() {
  const group = new T.Group();
  group.name = "Drone interpretation";
  const texture = new T.TextureLoader().load("./terrain.webp");
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 4;
  const finish = (color, roughness = 0.8, map = null) =>
    new T.MeshStandardMaterial({ map, color, roughness, side: T.DoubleSide });
  const photo = finish(0xe9ede7, 0.92, texture),
    clad = finish(0x8f8471),
    glass = finish(0x365153, 0.22),
    trim = finish(0xf2e7ce),
    earth = finish(0x857052),
    stone = finish(0xb7a88d);
  function mesh(name, points, heights, faces, material) {
    const g = new T.BufferGeometry();
    g.setAttribute(
      "position",
      new T.Float32BufferAttribute(
        points.flatMap((p, i) =>
          world(
            p,
            typeof heights === "number" ? heights : heights[i],
          ).toArray(),
        ),
        3,
      ),
    );
    g.setAttribute(
      "uv",
      new T.Float32BufferAttribute(
        points.flatMap(([x, y]) => [x / 960, 1 - y / H]),
        2,
      ),
    );
    g.setIndex(faces);
    g.computeVertexNormals();
    const m = new T.Mesh(g, material);
    m.name = name;
    m.receiveShadow = true;
    m.castShadow = material !== photo;
    group.add(m);
    return m;
  }
  function cap(name, p, h, mat = photo) {
    const faces = T.ShapeUtils.triangulateShape(
      p.map(([x, y]) => new T.Vector2(x, y)),
      [],
    ).flat();
    // image +v points toward -X, reverse winding for upward normals
    return mesh(name, p, h, faces.reverse(), mat);
  }
  function ribbon(name, a, b, ha, hb, mat, closed = true) {
    const n = a.length,
      faces = [];
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      const j = (i + 1) % n;
      faces.push(i, j, n + i, j, n + j, n + i);
    }
    const heights = (h) => (typeof h === "number" ? Array(n).fill(h) : h);
    mesh(name, a.concat(b), heights(ha).concat(heights(hb)), faces, mat);
  }
  function wall(name, p, low, high, mat) {
    ribbon(name, p, p, low, high, mat);
  }
  // Grade the terrain down under the TLS and cut a recessed lake bed.
  const points = [],
    elev = [],
    indices = [],
    cols = 320,
    rows = 166;
  for (let j = 0; j <= rows; j++) {
    const y = Math.min(450, j * 3),
      cuts = [];
    for (let k = 0; k < lake.length; k++) {
      const [x1, y1] = lake[k],
        [x2, y2] = lake[(k + 1) % lake.length];
      if (y1 > y !== y2 > y) cuts.push(x1 + ((x2 - x1) * (y - y1)) / (y2 - y1));
    }
    cuts.sort((a, b) => a - b);
    for (let i = 0; i <= cols; i++) {
      const x = i * 3,
        n = points.length;
      points.push([x, j <= 150 ? y : y + ((j - 150) / 16) * (7 + x * 0.077)]);
      const inside = cuts.filter((c) => c < x).length % 2;
      const scanned = Math.max(
        Math.min(830 - x, y - 226),
        Math.min(420 - x, 212 - y, x - 106),
      );
      const grade = T.MathUtils.smoothstep(scanned, 0, 25);
      let z = T.MathUtils.lerp(0.55, -1.85, grade);
      if (y > 185 && y < 400) {
        const dist = Math.min(...cuts.map((c) => Math.abs(c - x)));
        z = inside
          ? -2.5
          : T.MathUtils.lerp(-1.65, z, T.MathUtils.smoothstep(dist, 4, 19));
      }
      // Low mounds visible in the open earthworks. Height is interpretive.
      if (x > 440 && y < 217)
        for (const [u, v, rx, ry, h] of [
          [646, 133, 75, 38, 2.6],
          [648, 66, 25, 14, 2],
          [716, 117, 25, 31, 1.6],
          [562, 169, 31, 29, 1.5],
          [894, 167, 38, 59, 1.2],
        ]) {
          z +=
            h * Math.max(0, 1 - ((x - u) / rx) ** 2 - ((y - v) / ry) ** 2) ** 2;
        }
      elev.push(z);
      if (i && j)
        indices.push(n - cols - 2, n - 1, n, n - cols - 2, n, n - cols - 1);
    }
  }
  mesh("Graded site", points, elev, indices, photo);
  const rim = [];
  for (let i = 0; i <= cols; i++) rim.push(i);
  for (let j = 1; j <= rows; j++) rim.push(j * (cols + 1) + cols);
  for (let i = cols - 1; i >= 0; i--) rim.push(rows * (cols + 1) + i);
  for (let j = rows - 1; j > 0; j--) rim.push(j * (cols + 1));
  wall(
    "Section edge",
    rim.map((i) => points[i]),
    -7,
    rim.map((i) => elev[i]),
    finish(0x504a37),
  );
  const water = finish(0xb9ede2, 0.29, texture);
  cap("Lake • traced shoreline", lake, -1.1, water);
  wall("Bank toe", lake, -2.6, -1.1, earth);
  const crest = lake.map(([x, y], i) => {
    const prev = lake[(i + lake.length - 1) % lake.length],
      next = lake[(i + 1) % lake.length];
    const dx = next[0] - prev[0],
      dy = next[1] - prev[1],
      s = 4 / Math.hypot(dx, dy);
    return [Math.min(960, x - dy * s), y + dx * s];
  });
  ribbon("Shore slope", lake, crest, -1.11, 0.08, photo);
  wall("Retaining edge", crest, -2.55, 0.08, earth);
  function building(name, p, h, base = -2.1) {
    wall(name + " • facade", p, base, h - 0.42, clad);
    wall(name + " • fascia", p, h - 0.42, h, trim);
    cap(name, p, h);
  }
  // Overlapping circular auditorium and crescent, with distinct eaves.
  const ellipse = (x, y, rx, ry) =>
    Array.from({ length: 96 }, (_, i) => {
      const a = (i * Math.PI) / 48;
      return [x + rx * Math.cos(a), y + ry * Math.sin(a)];
    });
  const hall = ellipse(224, 97, 53, 45);
  wall("Auditorium", hall, -2, 9.4, glass);
  wall("Auditorium band", hall, 9.4, 10, clad);
  const crown = ellipse(224, 97, 2, 2);
  ribbon("Radial roof", hall, crown, 10, 12.3, photo);
  cap("Skylight", crown, 12.3, glass);
  const arc = curve(
    [
      [142, 139],
      [126, 116],
      [125, 81],
      [137, 51],
      [164, 25],
      [202, 8],
      [236, 4],
      [277, 10],
      [309, 23],
      [328, 43],
      [329, 65],
      [315, 80],
      [296, 84],
      [274, 76],
      [255, 60],
      [226, 54],
      [197, 59],
      [176, 73],
      [168, 95],
      [174, 117],
    ],
    144,
  );
  const tilt = arc.map(([x]) => 13.09136 + (0.37561 * (x - 141)) / 187);
  cap("Crescent roof", arc, tilt);
  wall(
    "Crescent fascia",
    arc,
    tilt.map((h) => h - 0.65),
    tilt,
    trim,
  );
  wall(
    "Crescent clerestory",
    arc,
    9.6,
    tilt.map((h) => h - 0.65),
    glass,
  );
  wall("Crescent facade", arc, -2, 9.6, clad);
  const wing = curve(
    [
      [0, 130],
      [28, 98],
      [82, 128],
      [125, 166],
      [105, 197],
      [80, 239],
      [65, 292],
      [0, 283],
    ],
    68,
  ).map(([x, y]) => [Math.max(0, x), y]);
  building("West wing • partial", wing, 10);
  for (const [i, p] of [
    [
      [384, 9],
      [404, 9],
      [404, 65],
      [384, 65],
    ],
    [
      [415, 24],
      [470, 23],
      [470, 47],
      [415, 47],
    ],
    [
      [490, 8],
      [575, 51],
      [558, 86],
      [473, 43],
    ],
    [
      [632, 19],
      [686, 19],
      [686, 44],
      [632, 44],
    ],
    [
      [686, 18],
      [743, 18],
      [743, 51],
      [686, 51],
    ],
    [
      [753, 24],
      [833, 24],
      [833, 42],
      [774, 42],
      [774, 92],
      [753, 92],
    ],
    [
      [122, 400],
      [153, 404],
      [148, 459],
      [116, 456],
    ],
    [
      [163, 404],
      [181, 405],
      [177, 460],
      [157, 459],
    ],
    [
      [215, 415],
      [287, 419],
      [286, 463],
      [212, 454],
    ],
  ].entries())
    building("Service roof " + i, p, i === 2 ? 7 : 5);
  building("Round pavilion", ellipse(750, 353, 16, 16), 5.8);
  const crossing = curve(
    [
      [851, 409],
      [864, 409],
      [876, 390],
      [879, 363],
      [874, 328],
      [872, 298],
      [880, 281],
      [893, 277],
      [906, 284],
      [912, 299],
    ],
    48,
  );
  const side = (sign) =>
    crossing.map(([x, y], i) => {
      const a = crossing[Math.max(0, i - 1)],
        b = crossing[Math.min(i + 1, crossing.length - 1)],
        dx = b[0] - a[0],
        dy = b[1] - a[1],
        s = (sign * 4.4) / Math.hypot(dx, dy);
      return [x - dy * s, y + dx * s];
    });
  const deck = side(1).concat(side(-1).reverse());
  cap("Observed crossing • visual only", deck, 2.2);
  wall("Deck fascia", deck, 1.5, 2.2, stone);
  for (const i of [6, 17, 29, 40])
    building("Pier", ellipse(...crossing[i], 1.6, 1.6), 1.55);
  // Glazing mullions and regular facade bays inferred from the envelope.
  const columns = [];
  for (const [line, height, step] of [
    [hall, 9.4, 1],
    [arc, 12.4, 2],
    [wing, 9.6, 2],
  ]) {
    for (let i = 0; i < line.length; i += step) {
      const p = world(line[i], (height - 1.9) / 2);
      columns.push(
        new T.Matrix4().makeScale(0.24, height + 1.9, 0.24).setPosition(p),
      );
    }
  }
  const fins = new T.InstancedMesh(new T.BoxGeometry(), trim, columns.length);
  columns.forEach((m, i) => fins.setMatrixAt(i, m));
  fins.name = "Facade fins";
  group.add(fins);
  const band = ellipse(224, 97, 53.4, 45.4);
  for (const h of [1, 4.35, 8.6]) wall("Floor band", band, h, h + 0.24, trim);
  function raised(name, path, r, h) {
    const line = curve(path, 72);
    const edge = (sign) =>
      line.map(([x, y], i) => {
        const a = line[Math.max(i - 1, 0)],
          b = line[Math.min(i + 1, line.length - 1)],
          dx = b[0] - a[0],
          dy = b[1] - a[1],
          k = (sign * r) / Math.hypot(dx, dy);
        return [x - dy * k, y + dx * k];
      });
    const l = edge(-1),
      right = edge(1);
    ribbon(name, l, right, h, h, photo, false);
    for (const e of [l, right])
      ribbon(name + " edge", e, e, -1.95, h, stone, false);
  }
  raised(
    "West promenade",
    [
      [122, 303],
      [114, 290],
      [116, 277],
      [128, 264],
      [148, 262],
      [154, 254],
      [143, 245],
      [142, 235],
      [157, 227],
      [182, 227],
      [191, 222],
      [185, 211],
      [165, 204],
      [138, 207],
      [120, 218],
    ],
    3.1,
    1.05,
  );
  raised(
    "Bank walk",
    [
      [123, 163],
      [144, 178],
      [177, 175],
      [205, 184],
      [226, 193],
      [257, 182],
      [282, 173],
    ],
    3.2,
    1.2,
  );
  raised(
    "Landing",
    [
      [286, 186],
      [279, 200],
      [273, 214],
    ],
    1.9,
    1.05,
  );
  building(
    "Landing head",
    curve(
      [
        [260, 216],
        [274, 210],
        [288, 204],
        [296, 208],
        [293, 215],
        [281, 220],
        [268, 220],
      ],
      36,
      true,
    ).slice(0, -1),
    1.06,
  );
  return group;
}
