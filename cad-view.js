import * as T from "three";
import { cad } from "./cad-data.js";

// Values stay in the drawing frame. Lines are annotations, never nav edges.
export function drawingOverlay(scene) {
  const root = new T.Group();
  scene.add(root);
  function layer(array, color, size) {
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(array, 3));
    const opts = {
      color,
      transparent: true,
      opacity: 0.92,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    };
    const o = size
      ? new T.Points(
          g,
          new T.PointsMaterial({ ...opts, size, sizeAttenuation: false }),
        )
      : new T.LineSegments(g, new T.LineBasicMaterial(opts));
    o.renderOrder = 100 + (size ?? 0);
    root.add(o);
  }
  function strokes(list, color, elevation) {
    const lines = [];
    for (const [id, value, p] of list) {
      const h = elevation(value);
      for (let j = 1; j < p.length; j++)
        lines.push(p[j - 1][0], h, p[j - 1][1], p[j][0], h, p[j][1]);
    }
    layer(lines, color);
  }
  strokes(cad.way, 0xffca52, (h) => h ?? 0);
  strokes(
    cad.water.filter((r) => !r[1]),
    0x4afffa,
    () => -1.5,
  );
  strokes(
    cad.water.filter((r) => r[1]),
    0x739fff,
    () => -0.5,
  );
  layer(cad.asia.map(([x, z]) => [x, 0, z]).flat(), 0xa0ff7d, 4);
  layer(cad.africa.map(([x, z]) => [x, 0, z]).flat(), 0xbee59d, 3);
  layer(cad.level.map(([x, z, h]) => [x, h, z]).flat(), 0xffffff, 4);
  const caption = document.getElementById("cadLabel"),
    v = new T.Vector3();
  return function update(camera, visible) {
    root.visible = visible;
    caption.hidden = !visible;
    if (!visible) return;
    let nearest = null,
      score = 0.16;
    for (const [x, z, h] of cad.level) {
      v.set(x, h, z).project(camera);
      if (Math.abs(v.z) > 1) continue;
      const d = v.x * v.x + v.y * v.y;
      if (d < score) {
        score = d;
        nearest = [v.x, v.y, h];
      }
    }
    caption.hidden = !nearest;
    if (nearest) {
      const [x, y, h] = nearest;
      caption.style.left = 50 + x * 50 + "%";
      caption.style.top = 50 - y * 50 + "%";
      caption.textContent = "FL " + (h > 0 ? "+" : "") + h.toFixed(2) + " ม.";
    }
  };
}
