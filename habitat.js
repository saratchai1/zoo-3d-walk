import { animal } from "./wildlife.js";
import * as T from "three";
const clock = { value: 0 };
import { landscape, finish } from "./landscape.js?garden1";
export function water(mat) {
  finish(mat, "water", clock);
}
export function habitat(scene) {
  const group = new T.Group();
  scene.add(group);
  const { sky, undergrowth } = landscape(group, clock);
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
    undergrowth(root, spots, data);
    for (const key of spots) {
      const [x, y, z] = data.zones[key].spawn;
      const a = animal(key);
      a.name = "actor-" + key;
      const [dx, dz] = {
        buffalo: [3, 3],
        elephant: [5, 5],
        deer: [2, -2],
        crane: [4, 3],
        africa: [1, 8],
      }[key];
      const row = data.zones[key].rows.find(
        ([u, v]) => u === x + dx && v === z + dz,
      );
      a.position.set(x + dx, row ? row[2] / 100 : y, z + dz);
      a.rotation.y =
        key === "buffalo"
          ? 2.035
          : key === "africa"
            ? 2.64
            : key === "deer"
              ? -0.75
              : 1.04;

      const radius = {
        buffalo: 1.5,
        deer: 0.74,
        elephant: 2.2,
        crane: 0.42,
        africa: 1.58,
      }[key];
      const shade = new T.Mesh(
        new T.PlaneGeometry(radius * 2, radius * 1.4),
        new T.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          vertexShader:
            "varying vec2 p;void main(){p=uv-.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
          fragmentShader:
            "varying vec2 p;void main(){gl_FragColor=vec4(.058,.041,.03,.63*(1.-smoothstep(.03,.48,length(p))));}",
        }),
      );
      shade.rotation.x = -Math.PI * 0.5;
      shade.position.y = 0.022;
      a.add(shade);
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
  return {
    group,
    populate,

    update(t, camera) {
      clock.value = t;
      sky.position.copy(camera.position);

      grass.visible = camera.position.y < 48;
      actors.forEach((a) => {
        const d = camera.position.distanceTo(a.position);
        a.visible = d < 115 && d > 1.65;
        a.userData.head.rotation.z =
          Math.sin(t * 0.91 + a.position.x) * 0.076 -
          (a.name === "actor-buffalo" ? 0.055 : 0);
      });
    },
  };
}
