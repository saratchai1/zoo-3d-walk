import { precinct, paPbLevel, pb2Grid, pb2Center, drumPoint, wingLevel } from "./precinct.js?v=pb21";
import portal from "./mvs-f.js";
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
            ((u - 487) / 17) ** 2 + ((v - 88) / 15) ** 2 < 1 ||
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
  // Transition at the back of the CAD bank. Keep shoreline and water level.
  const lip=[],footSlope=[],baseY=[];
  for (let i=0;i<crest.length;i++) {
    const p=world(crest[i],0);
    if(p.x<110 || p.z<77 || p.z>134)continue;
    const w=T.MathUtils.smoothstep(p.z,77,88)*(1-T.MathUtils.smoothstep(p.z,124,134));
    lip.push(crest[i]);
    footSlope.push(imagePoint([p.x+0.3+w*4.1,p.z]));
    baseY.push(-1.35+0.35*w);
  }
  ribbon("Africa • landward bank",lip,footSlope,0.077,baseY,finish(0x92785a),false);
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
  // PB2 S9-121 GL24: sampled truss top, from centre to eave (metres).
  // S9-38 GL31 is the 18.45 m shingle reference. The 18.26 callout
  // on other sections describes framing, not a uniform roof elevation.
  const heights=[18.4,18.33,18.15,17.94,17.6,17.25,16.72,16.25,15.56,14.76,14.07];
  function level(r) {
    const f=Math.max(0,Math.min(10,r*10)),i=Math.min(9,Math.floor(f));
    return paPbLevel(heights[i]+(heights[i+1]-heights[i])*(f-i)+.05);
  }
  const ring=r=>Array.from({length:96},(_,i)=>drumPoint(i*Math.PI/48,r));
  const hall=ring(1), finTop=paPbLevel(10), eave=level(1);
  wall("Auditorium",hall,-2,finTop,finish(0x242323,.29));
  wall("Auditorium band",hall,finTop,eave,clad);
  const apron=ring(1.173), drip=ring(1.125);
  ribbon("Entry canopy",hall,drip,8.4,7.62,finish(0x54433e));
  ribbon("Glazed outer eave",drip,apron,7.62,7.35,finish(0x466271,.24));
  wall("Canopy drip edge",apron,7.03,7.35,bronze);
  cap("PB2 drum floor",hall,paPbLevel(1),clad);
  wall("Hall upper cladding",ring(1.006),9.95,eave-.04,finish(0xb6946d));
  {
  const lights=[-.726,2.35], half=.173;
  // Same tessellation for glazing and shingles. No overlapping roof planes.
  const points=[pb2Center], ys=[level(0)], solid=[], glazed=[];
  const segments=192, bands=20, step=2*Math.PI/segments;
  const id=(i,j)=>i===0?0:1+(i-1)*segments+j%segments;
  for(let i=1;i<=bands;i++)for(let j=0;j<segments;j++){
    points.push(drumPoint(j*step,i/bands));ys.push(level(i/bands));
    const a=(j+.5)*step;
    const faces=i>4 && lights.some(b=>Math.cos(a-b)>Math.cos(half))?glazed:solid;
    faces.push(id(i-1,j),id(i,j+1),id(i,j));
    if(i>1)faces.push(id(i-1,j),id(i-1,j+1),id(i,j+1));
  }
  function skin(name,indices,mat){
    const vertices=[...new Set(indices)],index=new Map(vertices.map((v,i)=>[v,i]));
    mesh(name,vertices.map(i=>points[i]),vertices.map(i=>ys[i]),indices.map(i=>index.get(i)),mat);
  }
  skin("Radial roof",solid,finish(0x755956));
  skin("Glazed roof lights",glazed,finish(0x3d6472,.29));
  const seams=finish(0x2e211d),frames=finish(0x182327);
  function rib(a,start,width,material,name){
    const edge=sign=>Array.from({length:bands-start+1},(_,j)=>{
      const r=(j+start)/bands;
      return drumPoint(a+sign*width/Math.max(.18,r),r);
    });
    const h=edge(0).map((_,i)=>level((i+start)/bands)+.04);
    ribbon(name,edge(-1),edge(1),h,h,material,false);
  }
  for(let j=0;j<24;j++)rib(j*Math.PI/12,1,.0046,seams,"Radial seam");
  for(const angle of lights){
    const lo=Math.round((angle-half)/step), hi=Math.round((angle+half)/step);
    for(let j=0;j<=4;j++)rib((lo+(hi-lo)*j/4)*step,4,.004,frames,"Roof truss");
    for(let j=4;j<=19;j+=2){
      const row=r=>Array.from({length:hi-lo+1},(_,i)=>drumPoint((i+lo)*step,r));
      const r=j/bands;
      for(let n=0;n<4;n++){
        const a=(lo+(hi-lo)*n/4)*step, b=a+(hi-lo)*step/4;
        const start=n%2?a:b,end=n%2?b:a;
        const strip=w=>[drumPoint(start+w,r),drumPoint(end+w,r+.1)];
        const h=[level(r)+.06,level(r+.1)+.06];
        ribbon("PB2 roof light diagonal",strip(-.002),strip(.002),h,h,finish(0x728a8b),false);
      }
      ribbon("Roof light frames",row(r),row(r+.006),level(r)+.05,level(r+.006)+.05,frames,false);
    }
  }
  }
  // PB2 structural grid in metres, projected into the existing site frame.
  const arc = curve(pb2Grid,192);
  const tilt=arc.map(p=>wingLevel(...p));
  // Interior floor plates are schematic. SFL tags on S2-04 refer
  // to separate structural surfaces, not to the shingle finish.
  cap("PB2 ground level",arc,paPbLevel(1),finish(0xb6a794));
  cap("PB2 upper slab",arc,paPbLevel(4.95),finish(0x8a7765));
  // Subdivide long triangulation edges so the curved slope follows the grid.
  const roofPts=arc.slice(), roofFaces=[];
  function refine(i,j,k,depth){
    const [a,b,c]=[i,j,k].map(n=>roofPts[n]);
    if(!depth){roofFaces.push(i,j,k);return;}
    const mid=(p,q)=>roofPts.push([(p[0]+q[0])/2,(p[1]+q[1])/2])-1;
    const x=mid(a,b),y=mid(b,c),z=mid(c,a);
    refine(i,x,z,depth-1);refine(x,j,y,depth-1);refine(z,y,k,depth-1);refine(x,y,z,depth-1);
  }
  for(const [i,j,k] of T.ShapeUtils.triangulateShape(arc.map(p=>new T.Vector2(...p)),[])) refine(k,j,i,2);
  mesh("Crescent roof",roofPts,roofPts.map(p=>wingLevel(...p)),roofFaces,finish(0x928584));
  for(const [curvePoints,label] of [[arc.slice(0,111),"Outer parapet"],[arc.slice(110),"Inner parapet"]]){
    const h=curvePoints.map(p=>wingLevel(...p));
    ribbon(label,curvePoints,curvePoints,h,h.map(v=>v+.56),finish(0xb69a79),false);
  }
  const apronSteps=curve([[136,146],[141,151],[152,157],[173,165],[198,172]],42);
  const seam=apronSteps.map(([x,z],i)=>[x+29-18*i/42,z-20-6*i/42]);
  ribbon("Forecourt paving",apronSteps,seam,paPbLevel(1),paPbLevel(1),finish(0xcbb7a1),false);
  for(const i of [6,10,15,22,26,31,36,40])
    ribbon("Forecourt inlay",[apronSteps[i],seam[i]],[apronSteps[i+1],seam[i+1]],paPbLevel(1)+.02,paPbLevel(1)+.02,finish(0x9a7559),false);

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
    finTop,
    tilt.map((h) => h - 0.65),
    finish(0x957658),
  );
  wall("Crescent facade", arc, -2, finTop, finish(0x342b29,.29));
  // Curved soffit with a light border visible from the central drum, 0372.
  const soffit=arc.map(([u,v])=>[u+(pb2Center[0]-u)*.022,v+(pb2Center[1]-v)*.022]);
  ribbon("Inner roof edging",arc,soffit,tilt.map(h=>h+.04),tilt.map(h=>h+.04),trim);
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
  const outer = arc.slice(0, 111).map(([x, y], i) => {
    const a = arc[Math.max(0, i - 1)],
      b = arc[i + 1],
      dx = b[0] - a[0],
      dy = b[1] - a[1],
      k = .52 / Math.hypot(dx, dy);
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
  mesh("Africa • timber screen", screen, screenH, faces, finish(0x684e39));
  precinct(T,group,world,arc,tilt);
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
  const side = (sign, width = () => 4.4) =>
    crossing.map(([x, y], i) => {
      const a = crossing[Math.max(0, i - 1)],
        b = crossing[Math.min(i + 1, crossing.length - 1)],
        dx = b[0] - a[0],
        dy = b[1] - a[1],
        s = (sign * width(i)) / Math.hypot(dx, dy);
      return [x - dy * s, y + dx * s];
    });
  const deck = side(1).concat(side(-1).reverse());
  // Asia 03:42–03:48. Curved screens enclose a central strip of paving
  // and recesses of varying width. Dimensions are illustrative only.
  const brick = finish(0x924938),
    coping = finish(0xc27961),
    pavers = finish(0xc89e88),
    shadow = finish(0x60483f);
  cap("Observed crossing • visual only", deck, 2.2, pavers);
  const flutes = [];
  function beam(list, a, b, r) {
    const v = b.clone().sub(a),
      length = v.length();
    if (length < 0.0001) return;
    list.push(
      new T.Matrix4().compose(
        a.clone().lerp(b, 0.5),
        new T.Quaternion().setFromUnitVectors(
          new T.Vector3(0, 1, 0),
          v.normalize(),
        ),
        new T.Vector3(r, length, r),
      ),
    );
  }
  function poles(name, list, mat) {
    const obj = new T.InstancedMesh(
      new T.CylinderGeometry(0.91, 1, 1, 6),
      mat,
      list.length,
    );
    obj.name = name;
    list.forEach((v, i) => obj.setMatrixAt(i, v));
    group.add(obj);
  }
  for (const sign of [-1, 1]) {
    const width = (i) =>
      4.95 +
      (1.48 + 0.94 * Math.sin(i * 0.6 + sign * 1.5)) *
        Math.sin((Math.PI * i) / 48) ** 2;
    const border = side(sign, width),
      inner = side(sign, (i) => width(i) - 0.32),
      edgeLine = side(sign);
    const crest = border.map((_, i) => 3.4 + 0.15 * Math.sin(i * 0.29 + sign));
    ribbon(
      "Recessed crossing verge",
      edgeLine,
      border,
      2.1,
      2.1,
      shadow,
      false,
    );
    ribbon("Weathering red screen", border, border, 1.55, crest, brick, false);
    ribbon("Balustrade lining", inner, inner, 2.07, crest, brick, false);
    ribbon("Panel coping", inner, border, crest, crest, coping, false);
    ribbon(
      "Pale deck trim",
      edgeLine,
      side(sign, () => 4.21),
      2.22,
      2.22,
      trim,
      false,
    );
    for (let j = 1; j < border.length; j++) {
      const a = world(border[j - 1], 1.58),
        b = world(border[j], 1.58);
      const n = Math.max(1, Math.ceil(a.distanceTo(b) / 0.29));
      for (let k = 0; k < n; k++) {
        const base = a.clone().lerp(b, k / n);
        beam(
          flutes,
          base,
          base.clone().setY(T.MathUtils.lerp(crest[j - 1], crest[j], k / n)),
          0.021,
        );
      }
    }
  }
  poles("Bridge screen battens", flutes, finish(0x71382d));
  // Orbit Asia 00:51. Outline traced on the fenced orthophoto.
  // Approximate elevations only, independent of walk navigation.
  const jetty = curve([[934,337],[947,330],[955,324],[959,325],
    [959,336],[952,340],[942,340]], 44, true).slice(0,-1);
  const timber = finish(0xa46656);
  cap("Leaf landing", jetty, 0.84, timber);
  wall("Landing rim", jetty, 0.54, 0.84, bronze);
  const truss = [];
  const ramp = (s,t) => world([957-9*t+s,303+31*t+0.29*s],2.2-1.31*t);
  ribbon("Landing ramp", [[955,302.42],[946,333.42]],
    [[959,303.58],[950,334.58]],[2.2,0.89],[2.2,0.89],timber,false);
  for (const s of [-1.86,1.86]) {
    for (const h of [-0.08,-0.52])
      beam(truss,ramp(s,0).setY(2.2+h),ramp(s,1).setY(0.89+h),0.063);
    for(let i=0;i<20;i++){
      const a=ramp(s,i/20), b=ramp(s,(i+1)/20);
      a.y-=i%2?0.52:0.08;
      b.y-=i%2?0.08:0.52;
      beam(truss,a,b,0.044);
    }
  }
  poles("Landing truss", truss, bronze);

  // Interpolated pool coping, using the 27 s trace and local walk-grid bends.
  // These are architectural details only. They never feed the nav grid.
  const bank = curve([[78.1,183.2],[77.4,184],[76,184.3],[72,183.7],
    [71,184],[70.6,185.3],[74.7,197.5],[74.9,198.8],[74.2,199.8],
    [64.1,200.3],[62.9,199.8],[60.8,197.4],[57.5,193.8],[55,192.3]], 120);
  const barrier=[], railTop=[];
  const low=[],high=[];
  for(let i=0;i<bank.length;i++){
    const [x,z]=bank[i], a=bank[Math.max(0,i-1)],b=bank[Math.min(i+1,bank.length-1)];
    const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);
    const h=0.26;
    low.push(imagePoint([x-0.15*dz/len,z+0.15*dx/len]));
    high.push(imagePoint([x+0.15*dz/len,z-0.15*dx/len]));
    if(i%4===0){
      const foot=new T.Vector3(x,h,z),top=foot.clone().setY(h+0.77);
      beam(barrier,foot,top,0.038);
      if(railTop.length)for(const rise of [0.32,0.54,0.76])
        beam(barrier,railTop.at(-1).clone().setY(h+rise),foot.clone().setY(h+rise),rise>0.7?0.031:0.012);
      railTop.push(foot);
    }
  }
  ribbon("Pool coping",low,high,0.36,0.36,trim,false);
  for(const edge of [low,high])ribbon("Pool kerb",edge,edge,-0.41,0.36,stone,false);
  poles("Pool protection",barrier,bronze);

  // Africa 10.00–11.00 s. Visible surfaces come from five-view stereo.
  // Fill occluded backs and supports separately beneath the observed faces.
  const surface = new T.BufferGeometry();
  surface.setAttribute("position",new T.Float32BufferAttribute(portal.p,3));
  surface.setAttribute("uv",new T.Float32BufferAttribute(new Float32Array(portal.p.length/3*2),2));
  surface.setAttribute("color",new T.Float32BufferAttribute(portal.c.map(v=>Math.pow(v/255,2.2)),3));
  surface.setIndex(portal.t);
  surface.computeVertexNormals();
  const shell = new T.Mesh(surface,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}));
  shell.name="MVS • Africa rock faces";
  group.add(shell);
  const strata = [0x975647,0x9e5b4a,0xa66453,0x87483d].map(c=>finish(c));
  const block = new T.DodecahedronGeometry(1,0);
  block.setIndex(Array.from({length:block.attributes.position.count},(_,i)=>i));
  const pieces = strata.map(()=>[]);
  function outcrop(a,b,height,radius,seed) {
    const delta=b.clone().sub(a);
    const rock=new T.Mesh(block,strata[seed%4]);
    rock.position.copy(a).lerp(b,0.5);
    rock.rotation.set(0.09*Math.sin(seed),-Math.atan2(delta.z,delta.x),0.06*Math.cos(seed),'YXZ');
    rock.scale.set(delta.length()*0.63,height,radius);
    rock.name="Africa sandstone portal";
    rock.castShadow=rock.receiveShadow=true;
    rock.updateMatrix();
    pieces[seed%4].push(rock.matrix);
  }
  for(const [u,v,w,k,h] of [[196,179,188,172.5,4.95],[193,185.3,181,184.6,5.7]]){
    const at=(t,y)=>new T.Vector3(u+(w-u)*t,y*h/5.7,v+(k-v)*t);
    for(const t of [0.12,0.88]){
      for(let j=0;j<8;j++){
        const r=0.16+0.025*Math.cos(j*4+t);
        outcrop(at(t-r,0.32+j*0.68),at(t+r,0.32+j*0.68),0.69,1.22+0.17*Math.cos(j*3),j);
      }
    }
    outcrop(at(0,4.78),at(1,4.78),0.83,1.15,1);
    for(let j=0;j<8;j++)
      outcrop(at(j/8-0.05,5.08),at(j/8+0.18,5.08),0.39+0.15*Math.cos(j),1.18,j);
  }
  pieces.forEach((matrices,i)=>{
    const rocks=new T.InstancedMesh(block,strata[i],matrices.length);
    rocks.name="Africa sandstone portal";
    rocks.castShadow=rocks.receiveShadow=true;
    matrices.forEach((matrix,j)=>rocks.setMatrixAt(j,matrix));
    group.add(rocks);
  });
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
  const band = ring(1.008);
  for (const h of [paPbLevel(1), paPbLevel(5), 8.6]) wall("Floor band", band, h, h + 0.24, trim);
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
    const west = name === "West promenade";
    ribbon(name, l, right, h, h, west ? finish(0x998679) : photo, false);
    if (west) {
      const joints = [];
      for (let j = 0; j < line.length - 1; j++) {
        const a = world(l[j], h + 0.009),
          b = world(right[j], h + 0.009);
        const n = Math.ceil(
          world(line[j], 0).distanceTo(world(line[j + 1], 0)) / 0.38,
        );
        for (let k = 0; k < n; k++)
          beam(
            joints,
            a.clone().lerp(world(l[j + 1], h + 0.009), k / n),
            b.clone().lerp(world(right[j + 1], h + 0.009), k / n),
            0.013,
          );
      }
      poles("Walk deck joints", joints, finish(0x5e4e44));
    }

    for (const e of [l, right])
      if (west) {
        const lower = e.map((_, j) => h - 0.78 + 0.11 * Math.sin(j * 2));
        ribbon(name + " edge", e, e, lower, h, finish(0x8b7e70), false);
        ribbon(
          name + " underside",
          e,
          e,
          -1.95,
          lower,
          finish(0x605244),
          false,
        );
      } else ribbon(name + " edge", e, e, -1.95, h, stone, false);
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
  // The west walk has irregular branch-like balustrades (00:27).
  const branches = [],
    rail = group.getObjectByName("West promenade").geometry.attributes.position;
  for (const offset of [0, rail.count / 2]) {
    let last = null,
      foot = null;
    for (let j = 0; j < rail.count / 2; j++) {
      const a = new T.Vector3().fromBufferAttribute(rail, offset + j);
      const top = a
        .clone()
        .add(
          new T.Vector3(
            0.12 * Math.sin(j),
            1.02 + 0.09 * Math.sin(j * 2),
            0.09 * Math.cos(j),
          ),
        );
      if (last) {
        const mid = last.clone().lerp(top, 0.5);
        mid.y += 0.065 * Math.sin(j * 3);
        beam(branches, last, mid, 0.075);
        beam(branches, mid, top, 0.069);
        if (j % 2 === 0) {
          const elbow = a
            .clone()
            .lerp(foot, 0.32)
            .add(new T.Vector3(0.13, 0.38, 0.04));
          beam(branches, a, elbow, 0.108);
          beam(branches, elbow, last, 0.084);
          beam(branches, elbow, top, 0.066);
        } else
          beam(
            branches,
            a.clone().lerp(top, 0.43),
            foot.clone().lerp(last, 0.34),
            0.055,
          );
      } else beam(branches, a, top, 0.1);
      last = top;
      foot = a;
    }
  }
  poles("Sculpted branch railing", branches, finish(0x95846a));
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
