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
  const glass = mat(0xa6b6b0, {
    transparent: true,
    opacity: 0.24,
    roughness: 0.15,
    depthWrite: false,
  });
  const brass = 0xb39060,
    white = 0xe0ddd1,
    dark = 0x8d9793,
    roof = 0xc2634b;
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
    [431, 249],
    [445, 279],
    [455, 320],
    [448, 369],
    [435, 379],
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
  const toe = rim.map((p,i) => p.clone().lerp(cen, .033+.008*Math.sin(i*1.31)+.006*Math.sin(i*.51)).setY(-1.08));
  const land = [
    [65, 39],
    [216, 8],
    [252, 7],
    [421, 35],
    [539, 50],
    [636, 52],
    [678, 65],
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
  stitch("Pavilion bank", rim, toe, mat(0x5b5230));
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
  // Clear perimeter glazing above the colonnade and a recessed central hall.
  box("Gallery ceiling",0x2a1b18,0,12.52,0,29,.21,29);
  // Only the peripheral canopy is glazed. Keep sightlines into the tiers.
  for(const sign of [-1,1]){
    box("Roof glazing",glass,0,13.16,sign*17.55,40.8,.08,5.7);
    box("Roof glazing",glass,sign*17.55,13.16,0,5.7,.08,29.4);
  }
  for(const sign of [-1,1]){
    bar("Glass hip",dark,pos(15*sign,13.51,15),pos(20.4*sign,13.51,20.4),.06);
    bar("Glass hip",dark,pos(15*sign,13.51,-15),pos(20.4*sign,13.51,-20.4),.06);
  }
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
    for (let j = -13; j < 13; j++) {
      const x = (j + 0.5) * (20.4/13);
      if (k !== 0 || Math.abs(x) > 2.1)
        row("Curtain glass", glass, i, x, 7.05, 20.38, 1.55, 11.84, 0.034);
      row("Glass fins", dark, i, j * (20.4/13), 7.05, 20.42, 0.076, 11.92, 0.13);
      row("Roof grid", dark, i, j * (20.4/13), 13.36, 17.8, 0.12, 0.11, 5.24);
      for (let l = 0; l < 3; l++)
        row(
          "Glass clips",
          0x292f30,
          i,
          j * (20.4/13),
          3.1 + l * 3.93,
          20.52,
          0.114,
          0.49,
          0.11,
        );
    }
    for (const s of [15.5,16.9,18.3,19.7])
      row("Ceiling frames", 0x9da9a0, i, 0, 13.37, s, 2 * s, 0.045, 0.067);
    for (const y of [1.18, 4.16, 7.14, 10.12, 13.1])
      row("Transoms", dark, i, 0, y, 20.44, 40.88, 0.08, 0.095);
    row("Canopy rim", 0xb1b4ab, i, 0, 13.47, 20.43, 41, 0.13, 0.16);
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
  const ridges = mat(0x8e3f30);
  for (let j = 0; j < 9; j++) {
    const r = [15.4,12.25,10.45,8.55,7.15,5.95,4.67,3.55,2.35][j],
      h = [14.18,15.28,16.35,17.42,18.48,19.59,20.73,22.04,23.37][j];
    stitch(
      "Copper tier",
      sq(r, h),
      sq(r - (j === 0 ? 2.54 : .9), h + .11),
      copper,
    );
    stitch("Folded eave", sq(r, h), sq(r, h - 0.59), ridges);
    for (let k = 0; k < 4; k++) {
      const i = (k * pi) / 2;
      if(j>0)for(const t of [-.78,0,.78])
        row("Roof cross rails",0xa85240,i,t*r,h-.75,r+.8,.39,.44,j===1?2.5:1.75);
      row(
        "Eave lights",
        glow,
        i,
        0,
        h - 0.51,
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
    if(j%3===0)box("Deck joint", 0x736860, 0, 1.096, z, 4.73, 0.014, 0.085);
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
  // Standing seams radiate across the crescent between its two parapets.
  const topAt=(u,v,dh)=>world([u,v],13.09136+.37561*(u-141)/187+dh);
  const hits=(a)=>{
    const dx=Math.cos(a),dz=Math.sin(a),out=[];
    for(let j=0;j<arc.length;j++){
      const [x,y]=arc[j],[u,v]=arc[(j+1)%arc.length];
      const s=(x-224)*dz-(y-97)*dx,t=(u-224)*dz-(v-97)*dx;
      if((s>0)===(t>0))continue;
      const f=s/(s-t),d=(x+(u-x)*f-224)*dx+(y+(v-y)*f-97)*dz;
      if(d>0)out.push(d);
    }
    return out.sort((a,b)=>a-b).map(d=>topAt(224+dx*d,97+dz*d,.046));
  };
  for(let j=0;j<576;j++){
    const [a,b]=hits(tau*j/576);
    if(a && b && a.distanceTo(b)>.4)bar("Radial standing seam",0x796b6b,a,b,.051,cube);
  }
  for(let i=0;i<arc.length-1;i++){
    const a=arc[i],b=arc[i+1];
    bar("Parapet cap",0xe1c6a0,topAt(...a,.59),topAt(...b,.59),.32,cube);
  }
  // Eastern service lane, traced from the visible section beside the pavilion.
  // Ground-plane traces, 0374 and 0372. These strips never enter the walk graph.
  function lane(guide,widths,labels,colors) {
    const path=new T.CatmullRomCurve3(guide).getSpacedPoints(96);
    const edgeAt=(i,w)=>path[i].clone().addScaledVector(
      path[Math.min(96,i+1)].clone().sub(path[Math.max(0,i-1)]).cross(axis).normalize(),w);
    for(let j=0;j<labels.length;j++){
      const points=[],faces=[];
      for(let i=0;i<=96;i++){
        points.push(edgeAt(i,widths[j]),edgeAt(i,widths[j+1]));
        const a=2*i;
        if(i)faces.push(a-2,a-1,a,a,a-1,a+1);
      }
      surface(labels[j],points,faces,mat(colors[j]));
    }
  }
  const east=[[245,31],[341,52],[420,67],[539,81],[611,91],[660,93],[696,110]];
  lane(east.map(([x,z])=>P(x,z,.235)),[-9.45,-2.8,2.8,3.06,6.1],
    ["Perimeter soil","Service paving","Curb","Road shoulder"],[0x735d54,0x9d9086,0x6a6157,0xd8caba]);
  lane([[584,91],[602,105],[620,135],[641,183],[658,203]].map(([x,z])=>P(x,z,.215)),
    [-2,2],["Side walk"],[0xd1c3ad]);
  lane([[464,387],[504,365],[547,327],[563,316]].map(([x,z])=>P(x,z,.218)),
    [-2.9,2.9],["Court path"],[0xada39a]);
  // Low boundary rail on the site side only.
  function rail(guide) {
    for(let i=1;i<guide.length;i++){
      const a=guide[i-1],b=guide[i],n=Math.ceil(a.distanceTo(b)/3.25);
      const lift=(p,y)=>p.clone().addScaledVector(axis,y);
      for(let j=0;j<n;j++){
        const p=a.clone().lerp(b,j/n),q=a.clone().lerp(b,(j+1)/n);
        bar("Boundary post",0x938e83,p,lift(p,1.86),.14,cube);
        for(const h of [.18,1.68])bar("Rail",0x615f5a,lift(p,h),lift(q,h),.12,cube);
        for(let k=1;k<=5;k++){
          const s=p.clone().lerp(q,k/6);
          bar("Rail picket",0x525857,lift(s,.2),lift(s,1.68),.052,cube);
        }
      }
    }
  }
  rail([[252,9],[421,37],[539,52],[636,54],[678,67]].map(([x,z])=>P(x,z,.2)));
  const rear=[[91,-52],[182,-54],[299,-48],[390,-45]];
  rail(rear.map(p=>world(p,.18)));
  poly("Rear verge",rear.concat([[390,0],[91,0]]).map(p=>world(p,.167)),[],mat(0x697344));
  lane([[97,-35],[182,-36],[299,-31],[388,-29]].map(p=>world(p,.21)),[-3.8,3.8],
    ["Rear access"],[0x998c7c]);
    box("Annex",0xb2aa95,27.9,1.66,8.4,8.45,3.2,15.2);
  box("Annex cap",0xd2cabc,27.9,3.3,8.4,8.6,.19,15.4);
  for(const side of [-1,1]){
    box("Annex coping",0x74685e,27.9+side*4.22,3.47,8.4,.18,.32,15.4);
    box("Annex coping",0x74685e,27.9,3.47,8.4+side*7.6,8.5,.32,.18);
    for(let z=2;z<16;z+=2.55)
      box("Annex pilaster",0x827b6c,27.9+side*4.23,1.7,z,.19,3.14,.2);
  }
  for(let u=25;u<32;u+=2.4)
    box("Annex vents",0x4c5052,u,2,16,.64,.78,.12);
  // Angular spacing and canopy supports on the circular hall.
  const radial = (a, f, y) =>
    world([224 + 53 * f * Math.cos(a), 97 + 45 * f * Math.sin(a)], y);
  for (let j = 0; j < 96; j++) {
    const a = (tau * j) / 96,
      b = (tau * (j + 1)) / 96;
    bar(
      "Drum fins",
      0x574238,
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
    for(const y of [2.3,5.4,7.8])
      bar("Wing transoms",0x574439,world(a,y),world(b,y),.18,cube);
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
  const sites = [[615,293],[145,170],[101,85],[180,257],[199,110],[282,110],[240,290],[333,362],[437,394],[630,376],[572,354],[470,344],[488,305],
    [458,263],[484,252],[490,283],[508,296],[532,276],[495,184],[510,150],[533,134],[538,189],[561,172],[580,167],[594,176],[591,205],[556,209],[466,304],[492,352],[572,121],[600,138]];
  for (const [x, z, a, b, count] of [
    [80, 51, 620, 79, 43],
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
  // Clumps along the curved beds, kept clear of the central bridge.
  for(const line of [[[506,344],[495,313],[499,288],[518,256]],[[528,219],[556,189],[606,185]],[[580,105],[543,108],[518,117]],[[248,332],[335,349],[408,365]],[[308,185],[325,142],[317,100]]]){
    const path=new T.CatmullRomCurve3(line.map(([x,z])=>new V(x,0,z)));
    for(const p of path.getSpacedPoints(12))sites.push([p.x+rand()*14-7,p.z+rand()*14-7]);
  }
  for (const [u, v] of sites) {
    if (u > 448 && u < 592 && Math.abs(v - 201 - (u - 462) * 0.54) < 19)
      continue;
    if(u>325 && u<530 && v<133)continue;
    if(u>240 && v<Math.min(105,0.17*u+3))continue;
    if(u>450 && u<546 && Math.abs(v-387+(u-464)*.72)<12)continue;
    if(u>570 && v<160 && Math.abs(v-105-(u-602)*1.7)<16)continue;
    const h = u>440 && u<612 && v<340 ? 1.4+rand()*3.2 : 4.7+rand()*4;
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
  // 0372, recessed glazing and warm lintel at the western termination.
  const endPoint = (t,h) => world([152+27*t+.16,160-21.4*t+.22],h);
  for (const [lo,hi,color] of [[1.3,2,0x443932],[2,8.7,0x302e2c],[8.7,13.19,0xb39877]]) {
    stitch("West wing return",[endPoint(0,lo),endPoint(1,lo)],[endPoint(0,hi),endPoint(1,hi)],mat(color));
  }
  for(let i=0;i<=22;i++)
    bar("Return mullions",0x816849,endPoint(i/22,2),endPoint(i/22,8.7),.095);
  for(let j=0;j<26;j++){
    const u=103+j*10.5,h=1.3+rand()*2;
    add("West trunks",pole,0x584430,world([u,-46+.018*(u-103)+rand()*3],.39*h),.12,h*.78,.12);
  }
  // Broken line of marginal vegetation, avoiding the pavilion footprint.
  for(let i=0;i<570;i++){
    const j=Math.floor(rand()*rim.length);
    const a=rim[j].clone().lerp(rim[(j+1)%rim.length],rand());
    if(a.distanceTo(origin)<27)continue;
    const p=a.lerp(cen,.026+rand()*.057);
    const r=.14+rand()*.64;
    add("Water margin",green,[0x596025,0x393d19,0x686728][i%3],p.setY(-1.03+rand()*.06),r,.08,r*.64,rand()*6);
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
