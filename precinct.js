// 23 Dec drone views 0060–64, 0071–74, 0077. Approximate elevations.
// P uses the same fit as the site, extended west to the original orthophoto.
export function precinct(T, root, world, arc, tilt) {
  const V = T.Vector3,
    pi = Math.PI,
    tau = 2 * pi;
  const P = (u, v, y) =>
    world([(u / 0.18 - 4038) / 8.6, (v / 0.18 - 386) / 8.6], y);
  const origin = P(407, 174, 0),
    rot = -0.498;
  const axis = new V(0, 1, 0);
  const pos = (x, y, z) => new V(x, y, z).applyAxisAngle(axis, rot).add(origin);
  const batches = new Map(),
    cube = new T.BoxGeometry(),
    pole = new T.CylinderGeometry(1, 1, 1, 10);
  const green = new T.DodecahedronGeometry(1, 1);
  const mat = (color, options = {}) =>
    new T.MeshStandardMaterial({
      color,
      roughness: 0.77,
      side: T.DoubleSide,
      ...options,
    });
  const materials = new Map();
  function add(name, geo, color, p, w, h, d, r = 0) {
    if (!materials.has(color))
      materials.set(color, typeof color === "number" ? mat(color) : color);
    const k = name + geo.id + materials.get(color).id;
    if (!batches.has(k))
      batches.set(k, { name, geo, material: materials.get(color), ms: [] });
    const q =
      typeof r === "number" ? new T.Quaternion().setFromAxisAngle(axis, r) : r;
    batches.get(k).ms.push(new T.Matrix4().compose(p, q, new V(w, h, d)));
  }
  const bar = (name, col, a, b, r, geo = pole) => {
    const delta = b.clone().sub(a);
    add(
      name,
      geo,
      col,
      a.clone().lerp(b, 0.5),
      r,
      delta.length(),
      r,
      new T.Quaternion().setFromUnitVectors(axis, delta.normalize()),
    );
  };
  const box = (name, col, x, y, z, w, h, d) =>
    add(name, cube, col, pos(x, y, z), w, h, d, rot);
  function surface(name, points, faces, material) {
    const g = new T.BufferGeometry();
    g.setAttribute(
      "position",
      new T.Float32BufferAttribute(
        points.flatMap((p) => p.toArray()),
        3,
      ),
    );
    g.setAttribute(
      "uv",
      new T.Float32BufferAttribute(
        points.flatMap((p) => [p.x / 50, p.z / 50]),
        2,
      ),
    );
    g.setIndex(faces);
    g.computeVertexNormals();
    const obj = new T.Mesh(g, material);
    obj.name = name;
    root.add(obj);
  }
  const poly = (name, pts, holes, material) => {
    const line = (a) => a.map((p) => new T.Vector2(p.x, p.z));
    surface(
      name,
      [pts, ...holes].flat(),
      T.ShapeUtils.triangulateShape(line(pts), holes.map(line))
        .flat()
        .reverse(),
      material,
    );
  };
  const stitch = (name, a, b, material) => {
    const n = a.length,
      faces = [];
    a.forEach((_, i) => {
      const j = (i + 1) % n;
      faces.push(i, j, i + n, j, j + n, i + n);
    });
    surface(name, a.concat(b), faces, material);
  };
  const glass = mat(0x86adb0, {
    transparent: true,
    opacity: 0.36,
    roughness: 0.15,
    depthWrite: false,
  });
  const brass = 0xb39060,
    white = 0xe0ddd1,
    dark = 0x364748,
    roof = 0xb04f33;
  const glow = mat(0xdeb17b, { emissive: 0xff9b42, emissiveIntensity: 0 });
  const windowMat = mat(0x334747, {
    roughness: 0.29,
    emissive: 0xff9d49,
    emissiveIntensity: 0,
  });
  // The two banks are traced independently of the walkway footprint.
  const pond = [
    [202, 194],
    [267, 195],
    [308, 179],
    [327, 134],
    [325, 93],
    [373, 98],
    [419, 141],
    [429, 220],
    [446, 270],
    [460, 328],
    [441, 355],
    [395, 350],
    [347, 331],
    [287, 320],
    [232, 291],
    [197, 269],
    [179, 235],
  ];
  const loop = (pts, y, n) =>
    new T.CatmullRomCurve3(
      pts.map(([x, z]) => P(x, z, y)),
      true,
    )
      .getPoints(n)
      .slice(0, -1);
  const rim = loop(pond, 0.16, 112),
    cen = P(325, 250, 0);
  const toe = rim.map((p) => p.clone().lerp(cen, 0.044).setY(-1.08));
  const land = [
    [65, 39],
    [216, 56],
    [435, 75],
    [678, 104],
    [727, 100],
    [727, 382],
    [690, 397],
    [512, 453],
    [287, 421],
    [86, 360],
    [42, 210],
  ];
  const edge = land.map(([x, z]) => P(x, z, 0.16));
  poly("West garden", edge, [rim], mat(0x68774a));
  stitch(
    "West soil",
    edge,
    edge.map((p) => p.clone().setY(-2)),
    mat(0x68583e),
  );
  stitch("Pavilion bank", rim, toe, mat(0x8c784e));
  poly("Pavilion pond", toe, [], mat(0x214e50));
  const circle = (x, z, r, h, n = 96) =>
    Array.from({ length: n }, (_, i) =>
      P(x + r * Math.cos((tau * i) / n), z + r * Math.sin((tau * i) / n), h),
    );
  poly("Arrival court", circle(616, 293, 67, 0.23), [], mat(0xb5ab99));
  for (const r of [21, 40, 44, 59])
    stitch(
      "Court inlay",
      circle(616, 293, r, 0.25),
      circle(616, 293, r + 0.84, 0.25),
      mat(0x746a60),
    );
  poly("Court planter", circle(616, 293, 19, 0.29), [], mat(0x56613b));
  // Structure is visual only, not an added navigation path.
  box("Gallery plinth", 0xbdb9ad, 0, 0.3, 0, 41.3, 1.35, 41.3);
  box("Gallery floor", white, 0, 1.05, 0, 41.6, 0.18, 41.6);
  box("Gallery ceiling", 0x546467, 0, 13.13, 0, 40.9, 0.32, 40.9);
  box("Inner hall", windowMat, 0, 6.85, 0, 27.8, 11.68, 27.8);
  const side = (i, x, y, z) =>
    pos(
      x * Math.cos(i) - z * Math.sin(i),
      y,
      z * Math.cos(i) + x * Math.sin(i),
    );
  const row = (name, m, i, x, y, z, w, h, d) =>
    add(name, cube, m, side(i, x, y, z), w, h, d, rot - i);
  for (let k = 0; k < 4; k++) {
    const i = (k * pi) / 2;
    for (let j = -4; j <= 4; j++) {
      row("Gallery columns", white, i, j * 3.94, 7, 15.8, 0.55, 12, 0.55);
      if (j % 2 === 0)
        row(
          "Interior light",
          glow,
          i,
          j * 3.94 + 0.33,
          7,
          15.9,
          0.095,
          10,
          0.095,
        );
    }
    for (let j = -10; j < 10; j++) {
      const x = (j + 0.5) * 2.04;
      if (k !== 0 || Math.abs(x) > 2.1)
        row("Curtain glass", glass, i, x, 7.05, 20.38, 2.02, 11.84, 0.034);
      row("Glass fins", dark, i, j * 2.04, 7.05, 20.42, 0.063, 11.92, 0.13);
      row("Roof grid", dark, i, j * 2.04, 13.36, 18.35, 0.112, 0.11, 4.05);
      for (let l = 0; l < 3; l++)
        row(
          "Glass clips",
          0x292f30,
          i,
          j * 2.04,
          3.1 + l * 3.93,
          20.52,
          0.114,
          0.49,
          0.11,
        );
    }
    for (const s of [16.7, 17.6, 18.5, 19.4])
      row("Ceiling frames", 0x9da9a0, i, 0, 13.37, s, 2 * s, 0.045, 0.067);
    for (const y of [1.18, 5.11, 9.04, 13.02])
      row("Transoms", dark, i, 0, y, 20.44, 40.88, 0.08, 0.095);
    row("Canopy rim", brass, i, 0, 13.47, 20.43, 41, 0.13, 0.16);
    for (let j = -3; j <= 3; j++) {
      if (k === 0 && j === 0) continue;
      for (let h = 0; h < 6; h++)
        for (const s of [-1, 1])
          bar(
            "Screen lattice",
            brass,
            side(i, j * 3.94 - 1.54 * s, 2.1 + h * 1.45, 14.04),
            side(i, j * 3.94 + 1.54 * s, 4.94 + h * 1.45, 14.04),
            0.047,
          );
    }
  }
  // Open stacked frames. The setbacks, openings and spire follow 0071–74.
  const sq = (r, h) =>
    [
      [-r, -r],
      [-r, r],
      [r, r],
      [r, -r],
    ].map(([x, z]) => pos(x, h, z));
  const copper = mat(roof, { metalness: 0.19, roughness: 0.54 });
  const ridges = mat(0xd27b52);
  for (let j = 0; j < 9; j++) {
    const r = 16.25 - j * 1.73,
      h = 13.62 + j * 1.31;
    stitch(
      "Copper tier",
      sq(r, h),
      sq(r - (j === 0 ? 2.22 : 1.08), h + 0.39),
      copper,
    );
    stitch("Folded eave", sq(r, h), sq(r, h - 0.18), ridges);
    for (let k = 0; k < 4; k++) {
      const i = (k * pi) / 2;
      row(
        "Eave lights",
        glow,
        i,
        0,
        h - 0.22,
        r - 0.07,
        r * 1.96,
        0.145,
        0.155,
      );
      for (let t = -1; t <= 1; t++)
        row(
          "Roof supports",
          0x703e2e,
          i,
          t * r * 0.78,
          h - 0.83,
          r - 0.8,
          0.19,
          1.76,
          0.19,
        );
    }
  }
  for (let j = 0; j < 4; j++)
    box(
      "Spire collar",
      roof,
      0,
      24.78 + j * 0.59,
      0,
      4.25 - j * 0.65,
      0.63,
      4.25 - j * 0.65,
    );
  add(
    "Finial",
    new T.CylinderGeometry(0.06, 1.16, 1, 4),
    0xab5a37,
    pos(0, 28.55, 0),
    1,
    3.45,
    1,
    rot + pi / 4,
  );
  for (let j = 0; j < 4; j++)
    add(
      "Finial rings",
      pole,
      brass,
      pos(0, 29 + j * 0.42, 0),
      0.63 - j * 0.13,
      0.14,
      0.63 - j * 0.13,
    );
  add("Finial tip", pole, brass, pos(0, 30.82, 0), 0.07, 1.62, 0.07);
  box("Bridge landing", white, 0, 0.83, 22.45, 10, 0.52, 4.1);
  // 0374 and 0019: pale side margins, segmented central paving and widened end.
  for (const sign of [-1, 1])
    box("Bridge margin", 0xe3dbcc, sign * 1.95, 1.092, 42, 0.64, 0.023, 35.12);
  box("Bridge forecourt", 0xc4bbac, 0, 0.57, 60.05, 9, 0.82, 2.01);
  box("Bridge slab", 0xc8c1af, 0, 0.86, 42.05, 5.02, 0.43, 35.3);
  for (let j = 0; j < 19; j++) {
    const z = 24.5 + 1.94 * j;
    for (const s of [-1, 1])
      box("Bridge posts", white, 2.4 * s, 1.53, z, 0.11, 1.06, 0.11);
    box("Deck joint", 0x82796d, 0, 1.084, z, 4.73, 0.012, 0.03);
    if (j % 3 === 0)
      box("Bridge piers", 0xaca087, 0, 0.38, z, 3.77, 0.85, 0.58);
  }
  for (const s of [-1, 1]) {
    box("Bridge handrail", white, s * 2.4, 2.03, 42, 0.17, 0.16, 35.3);
    box("Bridge kerb", white, s * 2.4, 1.22, 42, 0.26, 0.33, 35.3);
    box("Bridge glow", glow, s * 2.29, 1.34, 42, 0.05, 0.064, 35);
  }
  for (let j = 0; j < 6; j++)
    box(
      "Court steps",
      white,
      0,
      0.995 - j * 0.14,
      60.95 + j * 0.48,
      8,
      0.16,
      0.5,
    );
  for (const s of [-1, 1]) {
    for (let j = 0; j < 4; j++)
      box("Bridge lamp", glow, 2.29 * s, 1.45, 26 + j * 10, 0.19, 0.32, 0.23);
    for (let j = 0; j < 6; j++)
      box(
        "Interior ribs",
        white,
        15.92 * s,
        7.15,
        j * 6 - 15,
        0.27,
        11.6,
        0.27,
      );
  }
  // Angular spacing and canopy supports on the circular hall.
  const radial = (a, f, y) =>
    world([224 + 53 * f * Math.cos(a), 97 + 45 * f * Math.sin(a)], y);
  for (let j = 0; j < 96; j++) {
    const a = (tau * j) / 96,
      b = (tau * (j + 1)) / 96;
    bar(
      "Drum fins",
      0x9a774e,
      radial(a, 1.006, 0.65),
      radial(a, 1.006, 8.45),
      0.105,
      cube,
    );
    bar(
      "Raised drum cornice",
      0xd5b690,
      radial(a, 1.013, 10.05),
      radial(b, 1.013, 10.05),
      0.17,
      cube,
    );
    if (j % 2 === 0)
      bar(
        "Glazed apron bars",
        0x5a6664,
        radial(a, 1.125, 7.63),
        radial(a, 1.173, 7.34),
        0.085,
        cube,
      );
    bar(
      "Drum amber",
      glow,
      radial(a, 1.013, 8.55),
      radial(b, 1.013, 8.55),
      0.18,
      cube,
    );
    if (j % 4 === 0) {
      const at = radial(a, 1.15, 7.36);
      for (const s of [-1, 1])
        bar(
          "Facade tie",
          dark,
          radial(a, 1.018, 9.46),
          radial(a + s * 0.032, 1.016, 8.51),
          0.057,
        );
      bar("Apron rib", dark, at, radial(a, 1, 8.45), 0.115, cube);
      for (const s of [-1, 1])
        bar(
          "Canopy stays",
          dark,
          radial(a, 1.01, 9.7),
          radial(a + s * 0.072, 1.15, 7.36),
          0.048,
        );
    }
  }
  for (let i = 0; i < arc.length - 1; i++) {
    const a = arc[i],
      b = arc[i + 1];
    bar(
      "Crescent rim",
      0xe1c89c,
      world(a, tilt[i] + 0.11),
      world(b, tilt[i + 1] + 0.11),
      0.21,
      cube,
    );
    bar("Gallery strip", glow, world(a, 9.52), world(b, 9.52), 0.18, cube);
    for (const f of [0, 0.33, 0.66]) {
      const p = a.map((x, k) => x + (b[k] - x) * f);
      bar(
        "Clerestory blades",
        0xb79363,
        world(p, 9.53),
        world(p, tilt[i] - 0.62),
        0.155,
        cube,
      );
    }
  }
  let seed = 71073;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  function trail(points, width) {
    const path = loop(points, 0.205, 124);
    const edge = (sign) =>
      path.map((p, i) => {
        const v = path[(i + 1) % path.length]
          .clone()
          .sub(path[(i + path.length - 1) % path.length]);
        return p
          .clone()
          .addScaledVector(v.cross(axis).normalize(), sign * width * 0.5);
      });
    stitch("Garden path", edge(-1), edge(1), mat(0xb8ae99));
  }
  trail(
    [
      [164, 171],
      [127, 114],
      [91, 74],
      [123, 63],
      [200, 85],
      [237, 130],
      [253, 160],
      [197, 183],
      [210, 251],
      [180, 277],
      [256, 337],
      [314, 348],
      [405, 380],
      [529, 353],
      [558, 336],
      [581, 351],
      [479, 391],
      [322, 390],
      [202, 325],
      [138, 275],
      [173, 248],
    ],
    3.6,
  );
  const sites = [
    [615, 293],
    [174, 135],
    [135, 175],
    [155, 222],
    [146, 254],
    [176, 309],
    [255, 342],
    [303, 363],
    [355, 389],
    [433, 391],
    [487, 355],
    [488, 317],
    [505, 295],
    [531, 339],
    [548, 304],
    [564, 356],
    [513, 175],
    [548, 155],
    [534, 193],
    [587, 171],
    [591, 211],
    [318, 127],
    [258, 120],
    [214, 150],
    [278, 111],
    [332, 113],
    [152, 96],
    [91, 183],
    [225, 314],
    [371, 362],
    [100, 261],
    [614, 131],
    [634, 177],
    [126, 326],
    [504, 148],
    [500, 111],
    [492, 188],
    [631, 376],
    [560, 390],
    [308, 146],
    [245, 100],
    [473, 301],
  ];
  // Rows along the edge of the cropped garden, not a tree inventory.
  for (const [x, z, a, b, count] of [
    [80, 51, 620, 102, 43],
    [86, 75, 64, 298, 21],
    [91, 339, 467, 409, 32],
    [485, 421, 670, 381, 15],
    [225, 99, 292, 131, 9],
    [583, 134, 668, 133, 8],
  ]) {
    for (let i = 0; i < count; i++)
      sites.push([
        x + ((a - x) * i) / count + rand() * 20 - 10,
        z + ((b - z) * i) / count + rand() * 18 - 9,
      ]);
  }
  for (const [u, v] of sites) {
    if (u > 448 && u < 592 && Math.abs(v - 201 - (u - 462) * 0.54) < 19)
      continue;
    const h = (v < 113 ? 3.5 : 5) + rand() * (v < 113 ? 3.8 : 6);
    add("West trunks", pole, 0x604835, P(u, v, h * 0.39), 0.23, h * 0.78, 0.23);
    for (let i = 0; i < 3; i++) {
      const p = P(u, v, h * (0.7 + rand() * 0.3));
      p.x += rand() * 4.4 - 2.2;
      p.z += rand() * 4.4 - 2.2;
      const r = 1.6 + rand() * 1.55;
      add(
        "West canopy",
        green,
        [0x4e7138, 0x486635, 0x78914b, 0x365a39][i % 4],
        p,
        r * 1.3,
        r * 1.15,
        r * 1.3,
        rand() * 6,
      );
    }
  }
  for (const { name, geo, material, ms } of batches.values()) {
    if (!geo.index)
      geo.setIndex(
        Array.from({ length: geo.attributes.position.count }, (_, i) => i),
      );
    const obj = new T.InstancedMesh(geo, material, ms.length);
    ms.forEach((m, i) => obj.setMatrixAt(i, m));
    obj.name = name;
    root.add(obj);
  }
}
