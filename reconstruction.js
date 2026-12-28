import { cad } from "./cad-data.js";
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
  .map(([x, y], i) => cad.shore[i] ?? [Math.min(x, 960), y]);

// Only suppress corresponding legacy proxies in the derived view.
export function syncProxies(group, enabled) {
  if (group.name !== "africa") return;
  group.traverse((m) => {
    // Hide only conflicting tree instances, restoring exact matrices on review.
    if (m.userData.treeOrigins) {
      const original = (m.userData.sourceTrees ??=
        m.instanceMatrix.array.slice());
      m.instanceMatrix.array.set(original);
      if (enabled)
        m.userData.treeOrigins.forEach((pt, i) => {
          const [u, v] = imagePoint(pt);
          if (
            ((u - 224) / 55) ** 2 + ((v - 97) / 46) ** 2 < 1 ||
            ((u - 297) / 34) ** 2 + ((v - 55) / 33) ** 2 < 1
          )
            m.setMatrixAt(i, new T.Matrix4().makeScale(0, 0, 0));
        });
      m.instanceMatrix.needsUpdate = true;
    }
    if (
      /^(BLDG?__BLD_[AB]_|WATER_LAKE__|GROUND__GROUND_FILL_context)/.test(
        m.name,
      )
    )
      m.visible = !enabled;
  });
}
function imagePoint([x, z]) {
  const i = ((z + 60) * 950) / 420,
    j = ((240 - x) * 679) / 300;
  return [
    0.813165107 * i + 0.004168554 * j + 47.54507,
    -0.004168554 * i + 0.813165107 * j - 4.33082,
  ];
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
  // FL is a drawing level. Blend only unscanned approaches within 8 m
  // of explicitly labelled landings; keep original TLS and lake elevations.
  const graded = new Map();
  for (const [x, z, h] of cad.level) {
    if (h < 0 || h > 4) continue;
    const [u, v] = imagePoint([x, z]);
    for (
      let i = Math.max(0, Math.floor(u / 3) - 5);
      i <= Math.min(320, Math.ceil(u / 3) + 5);
      i++
    )
      for (
        let j = Math.max(0, Math.floor(v / 3) - 5);
        j <= Math.min(149, Math.ceil(v / 3) + 5);
        j++
      ) {
        const r = Math.hypot(u - i * 3, v - j * 3) * 0.544;
        if (r > 8) continue;
        const index = i + 321 * j;
        const site = graded.get(index) ?? [0, 0, 0],
          weight = 1 / (0.5 + r * r);
        site[0] += weight * (h - 0.16);
        site[1] += weight;
        site[2] = Math.max(site[2], 1 - T.MathUtils.smoothstep(r, 2, 8));
        graded.set(index, site);
      }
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
      const fl = graded.get(n);
      if (fl && !inside && z > -0.3 && grade < 0.05)
        z = T.MathUtils.lerp(z, fl[0] / fl[1], fl[2]);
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
  const paving = finish(0xc1af95),
    bronze = finish(0x66503e),
    panel = finish(0x31515a, 0.25);
  for (const [ref, height, polygon] of cad.way) {
    if (!cad.deck.includes(ref)) continue;
    const p = polygon.slice(0, -1).map(imagePoint);
    cap("R18 walk " + ref, p, height, paving);
    wall("R18 sides " + ref, p, -2.05, height, stone);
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
  // 0017: projecting apron, radial seams, two opposed tapered skylights.
  const apron = ellipse(224, 97, 61, 53);
  ribbon("Entry canopy", hall, apron, 8.4, 7.35, photo);
  wall("Canopy drip edge", apron, 7.03, 7.35, bronze);
  wall("Hall upper cladding", ellipse(224, 97, 53.2, 45.2), 8.32, 9.96, trim);
  const radial = (angle, r) => [
    224 + Math.cos(angle) * 53 * r,
    97 + Math.sin(angle) * 45 * r,
  ];
  for (let i = 0; i < 24; i++) {
    const a = (i * Math.PI) / 12;
    ribbon(
      "Radial seam",
      [radial(a - 0.003, 0.05), radial(a - 0.003, 1)],
      [radial(a + 0.003, 0.05), radial(a + 0.003, 1)],
      [12.35, 10.06],
      [12.35, 10.06],
      bronze,
      false,
    );
  }
  for (const a of [-0.45, Math.PI - 0.45]) {
    const fan = (t, r) => radial(a + t * 0.123, r);
    const level = (r) => 12.45 - 2.3 * r;
    for (let j = 0; j < 4; j++) {
      const l = -1 + j * 0.5,
        r = l + 0.46;
      ribbon(
        "Glazed roof lights",
        [fan(l, 0.24), fan(l, 0.95)],
        [fan(r, 0.24), fan(r, 0.95)],
        [level(0.24), level(0.95)],
        [level(0.24), level(0.95)],
        panel,
        false,
      );
    }
    for (let j = 0; j < 9; j++) {
      const f = 0.24 + j * 0.087;
      ribbon(
        "Roof light frames",
        [fan(-1, f), fan(1, f)],
        [fan(-1, f + 0.009), fan(1, f + 0.009)],
        level(f) + 0.05,
        level(f) + 0.03,
        trim,
        false,
      );
    }
  }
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
  // Approximate slatted sun screen visible at 00:03 in the low flight.
  const screen = [],
    screenH = [],
    faces = [];
  const slat = (p, q, low, high) => {
    const i = screen.length;
    screen.push(p, q, p, q);
    screenH.push(low, low, high, high);
    faces.push(i, i + 1, i + 2, i + 1, i + 3, i + 2);
  };
  const outer = arc.slice(0, 92).map(([x, y], i) => {
    const a = arc[Math.max(0, i - 1)],
      b = arc[i + 1],
      dx = b[0] - a[0],
      dy = b[1] - a[1],
      k = 1.45 / Math.hypot(dx, dy);
    return [x + k * dy, y - k * dx];
  });
  for (let i = 0; i < outer.length - 1; i++) {
    const a = outer[i],
      b = outer[i + 1],
      p = arc[i],
      q = arc[i + 1];
    const mid = [(a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5];
    slat(p, a, 1.4, tilt[i] - 0.55);
    slat([(p[0] + q[0]) * 0.5, (p[1] + q[1]) * 0.5], mid, 1.4, tilt[i] - 0.55);
    slat(a, b, 8.4, 8.53);
    slat(a, b, 1.36, 1.51);
  }
  mesh("Africa • timber screen", screen, screenH, faces, finish(0xb29163));
  // 0018: two pitches meeting along a bowed ridge, glass at inlet.
  const ridge = curve(
    [
      [8, 286],
      [14, 240],
      [31, 188],
      [56, 151],
      [82, 128],
    ],
    48,
  );
  const edge = curve(
    [
      [65, 292],
      [75, 254],
      [89, 222],
      [104, 196],
      [125, 166],
    ],
    48,
  );
  const back = curve(
    [
      [0, 283],
      [0, 228],
      [0, 183],
      [0, 130],
      [28, 98],
    ],
    48,
  );
  ribbon("West east pitch", ridge, edge, 12.5, 8.7, photo, false);
  ribbon("West return", back, ridge, 10, 12.5, photo, false);
  ribbon("West fascia", edge, edge, -2, 8.7, clad, false);
  ribbon("West back", back, back, -2, 10, clad, false);
  for (const n of [0, 48])
    ribbon(
      "West ends",
      [back[n], ridge[n], edge[n]],
      [back[n], ridge[n], edge[n]],
      -2,
      [10, 12.5, 8.7],
      clad,
      false,
    );
  for (let i = 1; i < 48; i += 3)
    ribbon(
      "Standing seam",
      [ridge[i], edge[i]],
      [
        ridge[i].map((n, j) => T.MathUtils.lerp(n, ridge[i + 1][j], 0.06)),
        edge[i].map((n, j) => T.MathUtils.lerp(n, edge[i + 1][j], 0.06)),
      ],
      [12.55, 8.75],
      [12.55, 8.75],
      bronze,
      false,
    );
  const pane = edge.map(([x, y], i) => {
    const d = 0.04 + 0.32 * Math.exp(-((i - 24) ** 2) / 43);
    return [
      T.MathUtils.lerp(x, ridge[i][0], d),
      T.MathUtils.lerp(y, ridge[i][1], d),
    ];
  });
  ribbon(
    "West scalloped glass",
    edge,
    pane,
    8.79,
    pane.map(
      (_, i) => 8.79 + 3.8 * (0.04 + 0.32 * Math.exp(-((i - 24) ** 2) / 43)),
    ),
    panel,
    false,
  );
  const framePoints = [],
    frameY = [],
    triangles = [];
  for (let i = 2; i < 47; i += 2) {
    const n = framePoints.length;
    const h = 8.86 + 3.8 * (0.04 + 0.32 * Math.exp(-((i - 24) ** 2) / 43));
    for (const [p, y] of [
      [edge, 8.86],
      [pane, h],
    ]) {
      framePoints.push(
        p[i],
        p[i].map((a, k) => T.MathUtils.lerp(a, p[i + 1][k], 0.09)),
      );
      frameY.push(y, y);
    }
    triangles.push(n, n + 1, n + 2, n + 1, n + 3, n + 2);
  }
  mesh("West glazing mullions", framePoints, frameY, triangles, trim);
  const link = [
    [118, 147],
    [146, 131],
    [156, 142],
    [128, 160],
  ];
  building("Gallery connector", link, 6.7);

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
  const drum = ellipse(750, 353, 16, 16),
    rimTop = ellipse(750, 353, 14.9, 14.9);
  building("Round pavilion", drum, 5.8);
  wall("Pavilion raised parapet", drum, 5.8, 6.48, trim);
  ribbon("Pavilion rim", drum, rimTop, 6.48, 6.48, bronze);
  wall("Recessed edge", rimTop, 5.79, 6.48, glass);
  ribbon("Pavilion apron", drum, ellipse(750, 353, 22, 22), 1.2, 1.2, stone);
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
    [edge, 8.7, 2],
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
