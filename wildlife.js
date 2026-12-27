import * as T from "three";

function coat(tone, spotted) {
  const mat = new T.MeshStandardMaterial({ color: tone, roughness: 0.91 });
  mat.customProgramCacheKey = () => (spotted ? "reticulated" : "coat");
  mat.onBeforeCompile = (s) => {
    s.vertexShader =
      "varying vec3 skin;\n" +
      s.vertexShader.replace(
        "#include <project_vertex>",
        "#include <project_vertex>\nskin=(modelMatrix*vec4(transformed,1.)).xyz;",
      );
    s.fragmentShader =
      `varying vec3 skin;
 float hash21(vec2 p){return fract(sin(dot(p,vec2(31.7,81.3)))*4131.91);}
 float coatNoise(vec2 p){
 vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(hash21(i),hash21(i+vec2(1.,0.)),f.x),mix(hash21(i+vec2(0.,1.)),hash21(i+1.),f.x),f.y);
 }\n` +
      s.fragmentShader.replace(
        "#include <color_fragment>",
        `
 #include <color_fragment>
 vec2 q=vec2(skin.x-.72*skin.z,skin.y+.2*skin.x);
 float hair=coatNoise(q*vec2(210.,67.));
 diffuseColor.rgb*=.62+.35*hair+.21*coatNoise(q*11.)+.23*coatNoise(q*2.);
 ${
   spotted
     ? `
 vec2 cell=3.2*q+.1*coatNoise(q*13.);vec2 grid=floor(cell);
 float a=5.,b=5.;
 for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
 vec2 g=grid+vec2(float(i),float(j));
 vec2 site=g+.15+.7*vec2(hash21(g),hash21(g+43.));
 float d=length(cell-site);b=min(b,max(a,d));a=min(a,d);
 }
 diffuseColor.rgb*=mix(vec3(1.),vec3(.38,.18,.06),smoothstep(.07,.16,b-a)*smoothstep(.25,.87,skin.y));`
     : ""
 }
 `,
      );
  };
  return mat;
}

export function animal(id) {
  const root = new T.Group(),
    head = new T.Group();
  root.add(head);
  root.userData.head = head;
  const elephant = id === "elephant",
    deer = id === "deer",
    crane = id === "crane",
    giraffe = id === "africa";
  const hide = coat(
    {
      buffalo: 0x514941,
      deer: 0x99502a,
      elephant: 0x827972,
      africa: 0xe9bf80,
      crane: 0xe4e0d6,
    }[id],
    giraffe,
  );
  if (deer) {
    hide.emissive.setHex(0x5b331c);
    hide.emissiveIntensity = 0.42;
  }
  const ink = new T.MeshStandardMaterial({ color: 0x201e1a }),
    pupil = new T.MeshStandardMaterial({ color: 0x170f09, roughness: 0.16 });
  const ivory = coat(0xe8d8ac),
    tip = coat(0x372c21);
  function add(parent, g, m) {
    const o = new T.Mesh(g, m);
    o.castShadow = o.receiveShadow = true;
    parent.add(o);
    return o;
  }
  function oval(parent, m, x, y, z, w, h, d, angle = 0) {
    const o = add(parent, new T.SphereGeometry(1, 22, 15), m);
    o.position.set(x, y, z);
    o.scale.set(w, h, d);
    o.rotation.z = angle;
    return o;
  }
  // Sweep elliptical sections over a curved centreline. Each row defines x,y,z and two radii.
  function form(parent, m, rows) {
    const path = new T.CatmullRomCurve3(rows.map((r) => new T.Vector3(...r)));
    const steps = rows.length * 4,
      segments = 16,
      vertices = [],
      faces = [];
    const radii = new T.CatmullRomCurve3(
      rows.map((r, i) => new T.Vector3(r[3], r[4] ?? r[3], i)),
    );
    for (let i = 0; i <= steps; i++) {
      const t = i / steps,
        c = path.getPoint(t),
        dir = path.getTangent(t),
        r = radii.getPoint(t);
      const n = new T.Vector3(-dir.y, dir.x, 0).normalize(),
        side = new T.Vector3().crossVectors(dir, n);
      for (let j = 0; j < segments; j++) {
        const angle = (j / segments) * Math.PI * 2;
        const point = c
          .clone()
          .addScaledVector(n, Math.cos(angle) * r.x)
          .addScaledVector(side, Math.sin(angle) * r.y);
        vertices.push(...point);
        if (i) {
          const a = (i - 1) * segments + j,
            b = (i - 1) * segments + ((j + 1) % segments);
          faces.push(a, b, a + segments, b, b + segments, a + segments);
        }
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
    g.setIndex(faces);
    g.computeVertexNormals();
    return add(parent, g, m);
  }
  function eyes(radius, x, y, z) {
    for (const s of [-1, 1]) {
      oval(head, tip, x, y, z * s, radius * 1.35, radius * 1.18, radius);
      oval(
        head,
        pupil,
        x + 0.005,
        y,
        (z + radius * 0.48) * s,
        radius,
        radius * 0.82,
        radius * 0.74,
      );
      oval(
        head,
        ivory,
        x + radius * 0.36,
        y + radius * 0.31,
        (z + radius * 1.07) * s,
        radius * 0.16,
        radius * 0.16,
        radius * 0.16,
      );
    }
  }
  if (crane) {
    const grey = coat(0x868688),
      red = coat(0xb52618);
    oval(root, hide, 0, 0.81, 0, 0.39, 0.19, 0.185, 0.16);
    for (const s of [-1, 1]) {
      form(root, tip, [
        [0.033 * s, 0.85, 0.061 * s, 0.037],
        [0.06, 0.47, 0.062 * s, 0.021],
        [0.06, 0.42, 0.062 * s, 0.025],
        [-0.03 + s * 0.06, 0.03, 0.065 * s, 0.014],
      ]);
      for (let j = -1; j <= 1; j++)
        form(root, tip, [
          [-0.03 + s * 0.06, 0.024, 0.065 * s, 0.016],
          [0.11 + s * 0.06, 0.012, 0.065 * s + 0.052 * j, 0.001],
        ]);
      oval(root, grey, -0.075, 0.84, s * 0.108, 0.37, 0.158, 0.095, 0.2);
      for (let j = 0; j < 7; j++)
        oval(
          root,
          j < 3 ? ink : grey,
          -0.27 + j * 0.034,
          0.76 + j * 0.019,
          s * 0.156,
          0.21,
          0.04,
          0.043,
          0.33 + j * 0.024,
        );
    }
    form(root, hide, [
      [0.18, 0.82, 0, 0.14],
      [0.29, 1, 0, 0.079],
      [0.24, 1.23, 0, 0.054],
      [0.27, 1.4, 0, 0.05],
      [0.37, 1.45, 0, 0.065],
    ]);
    head.position.set(0.36, 1.45, 0);
    oval(head, hide, 0, 0, 0, 0.109, 0.076, 0.068);
    oval(head, red, 0, 0.055, 0, 0.084, 0.04, 0.063);
    form(head, tip, [
      [0.06, -0.005, 0, 0.035],
      [0.16, -0.022, 0, 0.021],
      [0.34, -0.038, 0, 0.001],
    ]);
    eyes(0.014, 0.04, 0.009, 0.058);
    return root;
  }
  const h = elephant ? 1.77 : giraffe ? 2.32 : deer ? 0.58 : 1.06;
  const length = elephant ? 1.5 : giraffe ? 1.01 : deer ? 0.52 : 1.04;
  const girth = elephant ? 0.86 : giraffe ? 0.56 : deer ? 0.21 : 0.48;
  form(
    root,
    hide,
    [
      [-1, 0, 0.02],
      [-0.89, 0.08, 0.65],
      [-0.64, 0.1, 0.93],
      [-0.25, -0.02, 1],
      [0.23, 0.01, 1],
      [0.58, 0.14, 1.02],
      [0.83, 0.2, 0.85],
      [1, 0.2, 0.38],
      [1.05, 0.23, 0.03],
    ].map(([x, y, r]) => [
      x * length,
      h + y * girth,
      0,
      r * girth,
      r * girth * 0.84,
    ]),
  );
  for (const s of [-1, 1])
    for (const f of [-1, 1]) {
      const x = f * 0.59 * length + s * 0.045,
        z = s * girth * 0.46,
        w = elephant ? 0.209 : giraffe ? 0.082 : deer ? 0.031 : 0.068;
      const joint = f === 1 ? 0.033 : -0.105;
      form(root, hide, [
        [x, h * 1.23, z, 0.004],
        [x, h, z, girth * 0.43, girth * 0.355],
        [x - f * 0.06 * length, h * 0.73, z, w * 1.43],
        [x + joint * length, h * 0.46, z, w * 1.05],
        [x + joint * length, h * 0.39, z, w * 1.13],
        [x + 0.015, h * 0.13, z, w * 0.77],
        [x, w * 0.63, z, w],
        [x, 0, z, w],
      ]);
      oval(
        root,
        elephant ? hide : tip,
        x + w * 0.26,
        w * 0.5,
        z,
        w * 1.26,
        w * 0.59,
        w * 1.03,
      );
    }
  form(root, hide, [
    [-length * 0.88, h + 0.22 * girth, 0, 0.09 * length],
    [-length * 1.01, h - 0.12 * girth, 0, 0.035 * length],
    [-length * 1.04, h * 0.64, 0.05, 0.019 * length],
    [-length * 1.11, h * 0.45, 0.1, 0.013 * length],
  ]);
  oval(
    root,
    tip,
    -length * 1.11,
    h * 0.45,
    0.095,
    0.048 * length,
    0.14 * length,
    0.041 * length,
    -0.21,
  );
  if (elephant) {
    head.position.set(1.44, 1.96, 0);
    oval(head, hide, 0, 0, 0, 0.65, 0.68, 0.57);
    oval(head, hide, 0.21, 0.31, 0, 0.44, 0.44, 0.49);
    for (const s of [-1, 1]) {
      const ear = oval(
        head,
        hide,
        -0.17,
        0.03,
        s * 0.57,
        0.49,
        0.635,
        0.102,
        -0.21,
      );
      ear.rotation.y = s * 0.43;
      const pos = ear.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i);
        pos.setX(i, pos.getX(i) * (0.85 + 0.31 * y));
        pos.setZ(i, pos.getZ(i) + 0.18 * Math.cos(y * 10));
      }
      ear.geometry.computeVertexNormals();
      form(head, ivory, [
        [0.4, -0.24, s * 0.24, 0.088],
        [0.72, -0.48, s * 0.29, 0.065],
        [1.08, -0.54, s * 0.36, 0.042],
        [1.36, -0.42, s * 0.43, 0.002],
      ]);
    }
    eyes(0.048, 0.46, 0.038, 0.37);
    form(head, hide, [
      [0.32, 0.17, 0, 0.324],
      [0.586, -0.19, 0, 0.236],
      [0.72, -0.62, 0, 0.165],
      [0.71, -1.1, 0, 0.127],
      [0.87, -1.58, 0, 0.103],
      [1.12, -1.67, 0.04, 0.083],
      [1.28, -1.51, 0.05, 0.065],
      [1.29, -1.49, 0.05, 0.001],
    ]);
    return root;
  }
  const face = giraffe ? 0.77 : deer ? 0.375 : 1;
  const top = giraffe ? 4.35 : deer ? 0.969 : 1.23;
  const front = length * (giraffe ? 1.36 : deer ? 1.12 : 1.03);
  form(root, hide, [
    [length * 0.63, h, 0, girth * 0.77],
    [length * 0.85, h + girth * 0.46, 0, girth * 0.65],
    [front - 0.12 * face, top, 0, 0.197 * face],
    [front, top, 0, 0.18 * face],
  ]);
  head.position.set(front, top, 0);
  head.scale.setScalar(face);
  form(head, hide, [
    [-0.26, 0, 0, 0.01],
    [-0.12, 0.05, 0, 0.282],
    [0.09, 0.015, 0, 0.312],
    [0.29, -0.135, 0, 0.197],
    [0.5, -0.26, 0, 0.15],
    [0.61, -0.29, 0, 0.06],
  ]);
  oval(head, tip, 0.55, -0.285, 0, 0.13, 0.112, 0.164);
  eyes(0.043, 0.18, 0.05, 0.224);
  for (const s of [-1, 1]) {
    oval(head, ink, 0.64, -0.255, 0.092 * s, 0.04, 0.028, 0.036);
    const ear = oval(
      head,
      hide,
      -0.1,
      0.17,
      0.313 * s,
      0.091,
      0.09,
      0.215,
      0.12,
    );
    ear.rotation.x = (deer ? -0.85 : -0.18) * s;
    if (giraffe || deer) {
      form(head, hide, [
        [-0.038, 0.21, 0.125 * s, 0.064],
        [-0.12, 0.46, 0.164 * s, 0.034],
        [-0.16, 0.573, 0.168 * s, 0.02],
      ]);
      if (giraffe) oval(head, tip, -0.16, 0.56, 0.168 * s, 0.055, 0.066, 0.052);
    } else
      form(head, ivory, [
        [-0.04, 0.216, 0.18 * s, 0.118],
        [-0.11, 0.231, 0.44 * s, 0.088],
        [-0.19, 0.31, 0.658 * s, 0.056],
        [-0.39, 0.49, 0.783 * s, 0.038],
        [-0.51, 0.682, 0.77 * s, 0.001],
      ]);
  }
  if (!giraffe && !deer) head.rotation.z = -0.16;
  return root;
}
