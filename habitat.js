import * as T from "three";
const clock = { value: 0 };
export function water(material) {
  material.color.set(0x277e79);
  material.onBeforeCompile = (s) => {
    s.uniforms.time = clock;
    s.fragmentShader =
      "uniform float time;\n" +
      s.fragmentShader.replace(
        "#include <normal_fragment_maps>",
        `
 vec2 p=vViewPosition.xy;
 float wave=sin(p.x*2.+sin(p.y*8.+time)+time)+sin(p.y*24.+p.x+time*.8);
 float glint=pow(max(0.,wave*.5),6.);
 diffuseColor.rgb+=vec3(.05,.13,.16)*(1.-abs(dot(normal,normalize(vViewPosition))))+glint*.18*(1.-smoothstep(45.,145.,length(vViewPosition)));
 `,
      );
  };
}
export function habitat(scene) {
  const group = new T.Group();
  scene.add(group);
  const sky = new T.Mesh(
    new T.SphereGeometry(1400, 40, 24),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      vertexShader:
        "varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
      fragmentShader: `varying vec3 v;void main(){vec3 d=normalize(v);
 vec3 c=mix(vec3(.99,.89,.69),vec3(.23,.62,.87),smoothstep(-.04,.61,d.y));
 float k=max(0.,dot(d,normalize(vec3(-.75,.32,-.54))));
 gl_FragColor=vec4(c+vec3(1.,.65,.28)*(pow(k,22.)*.55+pow(k,1550.)),1.);}`,
    }),
  );
  group.add(sky);
  const lake = new T.Mesh(
    new T.PlaneGeometry(2200, 2200),
    new T.MeshStandardMaterial(),
  );
  water(lake.material);
  lake.rotation.x = -Math.PI / 2;
  lake.position.y = -4.2;
  group.add(lake);
  const hills = new T.PlaneGeometry(1600, 1600, 220, 220);
  hills.rotateX(-Math.PI / 2);
  const pos = hills.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      z = pos.getZ(i);
    const d = Math.max(Math.abs(x - 78) - 161, Math.abs(z - 130) - 238);
    const h =
      14 +
      12 * Math.sin(x * 0.027 + z * 0.017) +
      9 * Math.sin(z * 0.052) +
      7 * Math.cos(x * 0.054);
    pos.setY(
      i,
      -6 +
        T.MathUtils.smoothstep(d, -40, 145) * (20 + h * 1.2) +
        Math.sin(i) * 1.2,
    );
  }
  hills.computeVertexNormals();
  group.add(
    new T.Mesh(
      hills,
      new T.MeshStandardMaterial({ color: 0x365a3e, roughness: 1 }),
    ),
  );

  let seed = 32;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const matrix = new T.Object3D();
  const grass = new T.InstancedMesh(
    new T.ConeGeometry(0.045, 1, 3),
    new T.MeshStandardMaterial(),
    5000,
  );
  let n = 0;
  const actors = [];
  function populate(id, root, data) {
    const spots = id === "elephant" ? ["elephant", "deer"] : [id];
    for (const key of spots) {
      const [x, y, z] = data.zones[key].spawn;
      const a = animal(key);
      a.name = "actor-" + key;
      const [dx, dz] = {
        buffalo: [3, 4],
        elephant: [5, 5],
        deer: [2, 2],
        crane: [4, 3],
        africa: [2, 8],
      }[key];
      const row = data.zones[key].rows.find(
        ([u, v]) => u === x + dx && v === z + dz,
      );
      a.position.set(x + dx, row ? row[2] / 100 : y, z + dz);
      a.rotation.y = key === "buffalo" ? 1.64 : key === "africa" ? 2.6 : 1.04;

      group.add(a);
      actors.push(a);
    }
    const ground = root.children[0],
      ray = new T.Raycaster();
    const avoid = new Set(
      spots.flatMap((k) => data.zones[k].rows.map(([x, z]) => x + "," + z)),
    );
    const [x0, z0, x1, z1] = data.zones[id].bounds;
    // Sample only off-path patches, rejecting roofs and steep faces.
    for (let i = 0; i < 42; i++) {
      const x = x0 + rand() * (x1 - x0),
        z = z0 + rand() * (z1 - z0);
      if (avoid.has(Math.round(x) + "," + Math.round(z))) continue;
      ray.set(new T.Vector3(x, 3, z), new T.Vector3(0, -1, 0));
      const h = ray.intersectObject(ground)[0];
      if (
        !h ||
        h.point.y < -0.5 ||
        Math.abs(
          h.face.normal.clone().transformDirection(h.object.matrixWorld).y,
        ) < 0.8
      )
        continue;
      for (let j = 0; j < 28; j++) {
        matrix.position.set(
          x + rand() - 0.5,
          h.point.y + 0.12,
          z + rand() - 0.5,
        );
        matrix.rotation.set(rand() - 0.5, rand() * 3, rand() - 0.5);
        matrix.scale.set(1, 0.26 + rand() * 0.45, 1);
        matrix.updateMatrix();
        grass.setMatrixAt(n, matrix.matrix);
        grass.setColorAt(
          n++,
          new T.Color().setHSL(0.2 + rand() * 0.08, 0.46, 0.27 + rand() * 0.2),
        );
      }
    }
    grass.count = n;
    grass.instanceMatrix.needsUpdate = true;
    if (n) grass.instanceColor.needsUpdate = true;
    grass.boundingSphere = null;
    group.add(grass);
  }
  const fineTrees = new T.Group();
  group.add(fineTrees);
  function forest(lib) {
    lib.updateMatrixWorld();
    const transforms = [];
    for (let i = 0; i < 650; i++) {
      const x = rand() * 510 - 150,
        z = rand() * 570 - 130;
      if (
        (x > -43 && x < 106 && z > -43 && z < 350) ||
        (x > 55 && x < 233 && z > -6 && z < 205)
      )
        continue;
      matrix.position.set(x, -4.3, z);
      matrix.rotation.set(0, rand() * 6, 0);
      matrix.scale.setScalar(1.3 + rand() * 1.8);
      matrix.updateMatrix();
      transforms.push(matrix.matrix.clone());
    }

    const clumps = new T.InstancedMesh(
      new T.IcosahedronGeometry(1, 0),
      new T.MeshStandardMaterial({ flatShading: true }),
      transforms.length * 36,
    );
    transforms.forEach((t, i) => {
      for (let j = 0; j < 36; j++) {
        matrix.position.setFromMatrixPosition(t);
        matrix.position.x += rand() * 16 - 8;
        matrix.position.z += rand() * 16 - 8;
        matrix.position.y += rand() * 5;
        matrix.scale.set(2 + rand() * 4, 3 + rand() * 5, 2 + rand() * 4);
        matrix.updateMatrix();
        clumps.setMatrixAt(i * 36 + j, matrix.matrix);
        clumps.setColorAt(
          i * 36 + j,
          new T.Color().setHSL(
            0.2 + rand() * 0.12,
            0.36 + rand() * 0.26,
            0.16 + rand() * 0.18,
          ),
        );
      }
    });

    group.add(clumps);
    let count = 0;
    lib.traverse((m) => {
      if (!m.isMesh || count++ >= 2) return;
      const mat = m.material;
      mat.side = T.DoubleSide;
      if (mat.map)
        Object.assign(mat, {
          alphaTest: 0.47,
          transparent: false,
          depthWrite: true,
        });
      const forest = new T.InstancedMesh(m.geometry, mat, transforms.length);
      transforms.forEach((t, i) => {
        forest.setMatrixAt(i, t.clone().multiply(m.matrixWorld));
        forest.setColorAt(
          i,
          new T.Color().setHSL(0.21 + rand() * 0.1, 0.38, 0.5 + rand() * 0.38),
        );
      });
      fineTrees.add(forest);
    });
  }
  return {
    group,
    populate,
    forest,
    update(t, camera) {
      clock.value = t;
      sky.position.copy(camera.position);
      fineTrees.visible = camera.position.y < 145;
      grass.visible = camera.position.y < 48;
      actors.forEach((a) => {
        const d = camera.position.distanceTo(a.position);
        a.visible = d < 115 && d > 1.65;
        a.userData.head.rotation.z = Math.sin(t * 1.3 + a.position.x) * 0.12;
      });
    },
  };
}
function animal(id) {
  const a = new T.Group(),
    head = new T.Group();
  a.add(head);
  a.userData.head = head;
  const bird = id === "crane",
    tall = id === "africa",
    big = id === "elephant",
    deer = id === "deer";
  const fur = bird
    ? 0xf7f3e3
    : tall
      ? 0xe2a044
      : big
        ? 0x867b72
        : deer
          ? 0xaf6031
          : 0x433c35;
  const dark = 0x241e18,
    ivory = 0xffedc2;
  function part(parent, c, x, y, z, w, h, d, r = 0, rod = false) {
    const o = new T.Mesh(
      rod
        ? new T.CylinderGeometry(0.85, 1, 2, 8)
        : new T.SphereGeometry(1, 12, 9),
      new T.MeshStandardMaterial({ color: c }),
    );
    o.position.set(x, y, z);
    o.scale.set(w, h, d);
    o.rotation.z = r;
    o.castShadow = true;
    parent.add(o);
  }
  const y = tall ? 2.35 : big ? 1.7 : bird ? 0.85 : 1;
  const size = big ? 1.65 : bird ? 0.36 : tall ? 1.15 : 1;
  part(a, fur, 0, y, 0, size, 0.54 * size, 0.5 * size);
  for (const s of [-1, 1]) {
    for (const x of bird ? [0] : [-0.57, 0.57])
      part(
        a,
        bird ? dark : fur,
        x * size,
        y * 0.49,
        s * size * 0.25,
        bird ? 0.017 : big ? 0.23 : 0.1,
        y * 0.49,
        bird ? 0.017 : big ? 0.23 : 0.1,
        0,
        true,
      );
    if (tall)
      for (let i = 0; i < 9; i++)
        part(
          a,
          0x874820,
          ((i % 3) - 1) * 0.45,
          y + (0.25 - Math.floor(i / 3) * 0.25),
          s * 0.43,
          0.16,
          0.13,
          0.1,
        );
  }
  const neck = tall ? 2 : bird ? 0.6 : 0.15;
  part(
    a,
    fur,
    size * 0.86,
    y + neck * 0.5,
    0,
    size * 0.23,
    neck * 0.59 + 0.12,
    size * 0.23,
    -0.22,
    true,
  );
  head.position.set(size * 0.92 + neck * 0.11, y + neck, 0);
  part(head, fur, 0, 0, 0, 0.46 * size, 0.44 * size, 0.38 * size);
  part(
    head,
    bird ? 0xbc952f : fur,
    0.39 * size,
    -0.11 * size,
    0,
    0.34 * size,
    0.21 * size,
    0.24 * size,
  );
  for (const s of [-1, 1]) {
    part(
      head,
      dark,
      0.26 * size,
      0.07 * size,
      s * 0.31 * size,
      0.047 * size,
      0.05 * size,
      0.05 * size,
    );
    if (!bird)
      part(
        head,
        fur,
        -0.16 * size,
        0.14 * size,
        s * 0.39 * size,
        0.23 * size,
        (big ? 0.42 : 0.14) * size,
        0.13 * size,
      );
    if (tall)
      part(
        head,
        tall ? fur : ivory,
        -0.12,
        0.42,
        s * 0.36,
        0.065,
        0.34,
        0.065,
        0.68,
        true,
      );
  }

  if (id === "buffalo")
    for (const s of [-1, 1]) {
      const curve = new T.CatmullRomCurve3([
        new T.Vector3(-0.02, 0.22, s * 0.22),
        new T.Vector3(-0.08, 0.25, s * 0.62),
        new T.Vector3(-0.31, 0.5, s * 0.8),
        new T.Vector3(-0.49, 0.69, s * 0.65),
      ]);
      head.add(
        new T.Mesh(
          new T.TubeGeometry(curve, 12, 0.052, 7),
          new T.MeshStandardMaterial({ color: ivory }),
        ),
      );
    }
  if (big) {
    for (const s of [-1, 1])
      part(head, ivory, 1, -0.53, s * 0.35, 0.48, 0.075, 0.07, -0.45);

    const curve = new T.CatmullRomCurve3([
      new T.Vector3(0.56, 0, 0),
      new T.Vector3(0.92, -0.54, 0),
      new T.Vector3(1, -1.48, 0),
      new T.Vector3(1.4, -1.38, 0),
    ]);
    head.add(
      new T.Mesh(
        new T.TubeGeometry(curve, 16, 0.15, 10),
        new T.MeshStandardMaterial({ color: fur }),
      ),
    );
  }
  if (bird) part(head, 0xb12820, 0, 0.12, 0, 0.1, 0.06, 0.1);
  if (deer) a.scale.setScalar(0.62);
  return a;
}
