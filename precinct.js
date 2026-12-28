// 23 Dec drone views 0060–64, 0071–74, 0077. Approximate elevations.
// P uses the same fit as the site, extended west to the original orthophoto.
// Drawing reference only. Median TLS minus nearby Africa FL labels (19 pairs).
// There is no common surveyed benchmark at either facade.
export const paPbLevel = metres => metres + .12;

// PB2-S2-04, S-GRID arcs from 22A1..22A3, 2266..226A, 22A4..22AB,
// 2270..227B. Local drawing centre (504.617,2051.009) mm held at
// existing drum centre (224,97). End trim from 0372, no scale fit.
export const pb2Grid = [
  [157.28297, 160.78361], [151.97885, 156.24045], [147.03334, 151.30887], [142.43733, 145.96084],
  [138.2452, 140.15181], [134.57345, 134.0002], [131.44987, 127.55258], [128.92658, 120.92314],
  [127.04627, 114.20631], [125.77862, 107.34723], [125.13395, 100.40175], [125.10825, 93.42188],
  [125.64305, 86.45511], [126.72652, 79.55243], [128.35185, 72.75706], [130.56327, 66.03241],
  [133.45642, 59.40286], [136.95038, 53.06973], [141.01516, 47.08738], [145.62438, 41.58347],
  [150.64928, 36.57264], [156.00507, 31.91761], [161.66662, 27.6402], [167.87856, 23.63716],
  [174.77328, 19.81398], [181.86715, 16.37487], [189.13882, 13.33018], [196.59227, 10.6719],
  [204.24758, 8.48177], [212.03812, 6.83701], [219.92515, 5.7458], [227.97644, 5.20132],
  [236.22528, 5.13911], [244.46398, 5.5531], [252.6651, 6.4419], [261.06556, 7.8383],
  [269.82568, 9.71959], [278.48986, 12.00279], [287.03971, 14.68304], [293.77147, 17.11931],
  [297.57246, 18.80211], [301.24687, 20.74617], [304.77677, 22.94202], [308.15323, 25.4269],
  [311.39548, 28.18013], [314.49344, 31.09495], [317.43909, 34.16381], [320.21178, 37.36571],
  [322.62695, 40.80598], [324.5997, 44.518], [326.09994, 48.44512], [327.11714, 52.66203],
  [327.46771, 57.20886], [327.04297, 61.74936], [325.85522, 66.1521], [323.22775, 71.46809],
  [317.81572, 77.63293], [310.81012, 81.89812], [302.85095, 83.87398], [295.49265, 83.56111],
  [289.72131, 82.04127], [284.32, 79.50173], [279.46697, 76.02628], [276.30726, 72.771],
  [274.97944, 71.05925], [273.57306, 69.41151], [272.0912, 67.83139], [269.99564, 65.82135],
  [266.8425, 63.14999], [263.50837, 60.70858], [260.00995, 58.50935], [256.27245, 56.51411],
  [252.25543, 54.69185], [248.13084, 53.12859], [243.91534, 51.83065], [239.69246, 50.8119],
  [235.52892, 50.04993], [231.3298, 49.51819], [227.10782, 49.21827], [222.87574, 49.14893],
  [218.64616, 49.3089], [214.43177, 49.70134], [210.24531, 50.32506], [206.03413, 51.19206],
  [201.77558, 52.34063], [197.59855, 53.75755], [193.5199, 55.43711], [189.65014, 57.32664],
  [186.07276, 59.39472], [182.65058, 61.7109], [179.40078, 64.26359], [176.28506, 67.10149],
  [173.34164, 70.30546], [170.71174, 73.77172], [168.41858, 77.46968], [166.50258, 81.34424],
  [165.03071, 85.35728], [164.00232, 89.50634], [163.42954, 93.74252], [163.32748, 98.01577],
  [163.70293, 102.27401], [164.53754, 106.46642], [165.82147, 110.54357], [167.55216, 114.48333],
  [169.685, 118.27617], [172.16419, 121.85195], [174.96784, 125.17911], [178.0065, 128.17752],
  [181.15963, 130.84889], [184.49377, 133.2903], [185.78734, 134.14401],
];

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
  // PA sections S11-14/15. Keep the surveyed site frame fixed.
  const floor = paPbLevel(2), glassTop = paPbLevel(14.5);
  const lift = floor-1.14;
  box("Gallery plinth",0xbdb9ad,0,(floor-.18)/2,0,41.3,floor-.18,41.3);
  box("Gallery floor",white,0,floor-.09,0,41.6,.18,41.6);
  box("PA upper floor",white,0,paPbLevel(7)-.12,0,27.8,.24,27.8);
  box("Gallery ceiling",0x2a1b18,0,paPbLevel(11.9)-.105,0,29,.21,29);
  // Section B grid coordinates about axis F. Glass projects past the grid.
  const gridB=[-20.05,-13.5,-11.5,-9,-4.5,0,4.5,9,11.5,13.5,20.05];
  for(const x of gridB)for(const sign of [-1,1]){
    if(sign>0 && x===0)continue; // entrance
    box("PA perimeter steel",0xc5c9bf,x,(floor+glassTop)/2,sign*20.05,.17,glassTop-floor,.17);
  }
  // Only the peripheral canopy is glazed. Keep sightlines into the tiers.
  for(const sign of [-1,1]){
    box("Roof glazing",glass,0,glassTop-.04,sign*17.55,40.8,.08,5.7);
    box("Roof glazing",glass,sign*17.55,glassTop-.04,0,5.7,.08,29.4);
  }
  for(const sign of [-1,1]){
    bar("Glass hip",dark,pos(15*sign,glassTop+.055,15),pos(20.4*sign,glassTop+.055,20.4),.06);
    bar("Glass hip",dark,pos(15*sign,glassTop+.055,-15),pos(20.4*sign,glassTop+.055,-20.4),.06);
  }
  box("Inner hall", windowMat, 0, (floor+paPbLevel(11.9))/2, 0, 27.8, 9.9, 27.8);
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
      row("Gallery columns", white, i, j * 3.94, floor+6.25, 15.8, 0.55, 12.5, 0.55);
      if (j % 2 === 0)
        row(
          "Interior light",
          glow,
          i,
          j * 3.94 + 0.33,
          floor+6,
          15.9,
          0.095,
          10,
          0.095,
        );
    }
    for (let j = -13; j < 13; j++) {
      const x = (j + 0.5) * (20.4/13);
      if (k !== 0 || Math.abs(x) > 2.1)
        row("Curtain glass", glass, i, x, floor+6.25, 20.38, 1.55, 12.5, 0.034);
      row("Glass fins", dark, i, j * (20.4/13), floor+6.25, 20.42, 0.076, 12.5, 0.13);
      row("Roof grid", dark, i, j * (20.4/13), glassTop+.05, 17.8, 0.12, 0.11, 5.24);
      for (let l = 0; l < 3; l++)
        row(
          "Glass clips",
          0x292f30,
          i,
          j * (20.4/13),
          floor+2 + l * 4.17,
          20.52,
          0.114,
          0.49,
          0.11,
        );
    }
    for (const s of [15.5,16.9,18.3,19.7])
      row("Ceiling frames", 0x9da9a0, i, 0, glassTop+.05, s, 2 * s, 0.045, 0.067);
    for (const y of [floor, floor+2.5, paPbLevel(7),floor+7.5,paPbLevel(11.9),glassTop])
      row("Transoms", dark, i, 0, y, 20.44, 40.88, 0.08, 0.095);
    row("Canopy rim", 0xb1b4ab, i, 0, glassTop, 20.43, 41, 0.13, 0.16);
    for (let j = -3; j <= 3; j++) {
      if (k === 0 && j === 0) continue;
      for (let h = 0; h < 6; h++)
        for (const s of [-1, 1])
          bar(
            "Screen lattice",
            brass,
            side(i, j * 3.94 - 1.54 * s, 3.1 + h * 1.45, 14.04),
            side(i, j * 3.94 + 1.54 * s, 5.94 + h * 1.45, 14.04),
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
  // Beam half spans in section B plus illustrative metal cladding.
  const beamR = [13.5,12.4,9.9,8,6.4,5.1,4,2.7,1.4];
  const topB = [16.025,17.4,18.7,20,21.275,22.575,23.875,25.175,26.475];
  for(let j=0;j<topB.length;j++){
    const h=paPbLevel(topB[j])+.09;
    const r=beamR[j]+(j===0?1.9:.4);
    const below=j?paPbLevel(topB[j-1]):glassTop;
    stitch(
      "Copper tier",
      sq(r, h),
      sq(r - (j === 0 ? 2.55 : .79), h + .11),
      copper,
    );
    stitch("Folded eave", sq(r, h), sq(r, h - 0.43), ridges);
    for (let k = 0; k < 4; k++) {
      const i = (k * pi) / 2;
      // The intersecting section A is 25 mm higher at this level.
      const steelTop=paPbLevel(j===4 && k%2===1 ? 21.3 : topB[j]);
      row("PA beam",0x883c2a,i,0,steelTop-.14,beamR[j],2*beamR[j],.28,.26);
      if(j>0) for(const t of [-.78,0,.78]){
        const reach=beamR[j-1]-beamR[j];
        row("Roof cross rails",0xa85240,i,t*beamR[j],below+.13,beamR[j]+reach/2,.28,.26,reach+.18);
      }
      row(
        "Eave lights",
        glow,
        i,
        0,
        h - 0.44,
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
          (below+h-.1)/2,
          beamR[j],
          0.19,
          h-below-.1,
          0.19,
        );
    }
  }
  const peak=paPbLevel(29.58);
  box("PA crown beam",roof,0,peak-.125,0,1.7,.25,1.7);
  box("PA crown core",0x88412d,0,(peak+paPbLevel(26.475))/2,0,1.35,3.105,1.35);
  box("Spire collar",roof,0,paPbLevel(27.313)-.38,0,2.42,.76,2.42);
  box("PA crown cross beam",0x904530,0,paPbLevel(27.338)-.075,0,2.43,.15,.22);
  // Crown cladding and finial above the structure interpreted from imagery.
  add("Finial",new T.CylinderGeometry(.42,1.62,1,4),0xb15b40,
    pos(0,peak-1.03,0),1,2.55,1,rot+pi/4);
  for(let j=0;j<4;j++) add("Finial rings",pole,brass,pos(0,peak+.29+j*.26,0),.51-j*.1,.12,.51-j*.1);
  add("Finial tip",pole,brass,pos(0,peak+1.13,0),.07,1.62,.07);
  box("Bridge landing", white, 0, lift+0.83, 22.45, 10, 0.52, 4.1);
  // 0374 and 0019: pale side margins, segmented central paving and widened end.
  for (const sign of [-1, 1])
    box("Bridge margin", 0xe3dbcc, sign * 1.95, lift+1.092, 42, 0.64, 0.023, 35.12);
  box("Bridge forecourt", 0xc4bbac, 0, lift+0.57, 60.05, 9, 0.82, 2.01);
  box("Bridge slab", 0xc8c1af, 0, lift+0.86, 42.05, 5.02, 0.43, 35.3);
  for (let j = 0; j < 19; j++) {
    const z = 24.5 + 1.94 * j;
    for (const s of [-1, 1])
      box("Bridge posts", white, 2.4 * s, lift+1.53, z, 0.11, 1.06, 0.11);
    if(j%3===0)box("Deck joint", 0x736860, 0, lift+1.096, z, 4.73, 0.014, 0.085);
    if (j % 3 === 0)
      box("Bridge piers", 0xaca087, 0, 0.38+lift/2, z, 3.77, 0.85+lift, 0.58);
  }
  for (const s of [-1, 1]) {
    box("Bridge handrail", white, s * 2.4, lift+2.03, 42, 0.17, 0.16, 35.3);
    box("Bridge kerb", white, s * 2.4, lift+1.22, 42, 0.26, 0.33, 35.3);
    box("Bridge glow", glow, s * 2.29, lift+1.34, 42, 0.05, 0.064, 35);
  }
  for (let j = 0; j < 11; j++)
    box(
      "Court steps",
      white,
      0,
      lift+0.995 - j * 0.168,
      60.95 + j * 0.48,
      8,
      0.16,
      0.5,
    );
  for (const s of [-1, 1]) {
    for (let j = 0; j < 4; j++)
      box("Bridge lamp", glow, 2.29 * s, lift+1.45, 26 + j * 10, 0.19, 0.32, 0.23);
    for (let j = 0; j < 6; j++)
      box(
        "Interior ribs",
        white,
        15.92 * s,
        lift+7.15,
        j * 6 - 15,
        0.27,
        11.6,
        0.27,
      );
  }
  // Standing seams radiate across the crescent between its two parapets.
  const topAt=(u,v,dh)=>world([u,v],tilt[0]+dh);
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
  // PB2 levels from S2-04-1-1. The projecting finish is independent.
  const beam=paPbLevel(13.20), column=paPbLevel(12);
  for(let i=0;i<arc.length-1;i++){
    const a=arc[i],b=arc[i+1];
    bar("PB2 edge beam",0x674a38,world(a,beam-.15),world(b,beam-.15),.3,cube);
    if(i%6===0)bar("PB2 head connection",0x7d614d,world(a,column),world(a,beam-.3),.22,cube);
    if(i%6===0)bar("PB2 roof column",0x604635,world(a,paPbLevel(1)),world(a,column),.28,cube);
  }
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
      radial(a, 1.013, paPbLevel(10)+.05),
      radial(b, 1.013, paPbLevel(10)+.05),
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
    // Split the dark glazing into bays under the sun screen.
    if(i<110){
      const off=([x,y])=>[x+(b[1]-a[1])*.09,y-(b[0]-a[0])*.09];
      bar("PB2 glazing fins",0x927859,world(off(a),paPbLevel(1)),world(off(a),paPbLevel(10)),.13,cube);
      for(const y of [2.3,5.12,7.8])
        bar("PB2 rail",0x8a755e,world(off(a),y),world(off(b),y),.12,cube);
    }
    for(const y of [2.3,5.12,7.8])
      bar("Wing transoms",0x574439,world(a,y),world(b,y),.18,cube);
    bar("Gallery strip", glow, world(a, paPbLevel(10)), world(b, paPbLevel(10)), 0.18, cube);
    for (const f of [0, 0.33, 0.66]) {
      const p = a.map((x, k) => x + (b[k] - x) * f);
      bar(
        "Clerestory blades",
        0xb79363,
        world(p, paPbLevel(10)),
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
  const endPoint = (t,h) => world(arc[0].map((v,k)=>v+(arc.at(-1)[k]-v)*t+.15),h);
  for (const [lo,hi,color] of [[1.3,2,0x443932],[2,paPbLevel(10),0x302e2c],[paPbLevel(10),tilt[0],0xb39877]]) {
    stitch("West wing return",[endPoint(0,lo),endPoint(1,lo)],[endPoint(0,hi),endPoint(1,hi)],mat(color));
  }
  for(let i=0;i<=22;i++)
    bar("Return mullions",0x816849,endPoint(i/22,2),endPoint(i/22,paPbLevel(10)),.095);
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
