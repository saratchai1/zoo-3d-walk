import { blocked, width, height, x0, z0 } from "./walk-mask.js";

// The mask includes a 10 cm margin. Sample the full step, including sprint.
export function africaClear(x, z, toX = x, toZ = z) {
  const dx = toX - x, dz = toZ - z;
  const n = Math.max(1, Math.ceil(20 * Math.max(Math.abs(dx), Math.abs(dz))));
  for (let i = 0; i <= n; i++) {
    const u = Math.round((x + dx*i/n)*10) - x0;
    const v = Math.round((z + dz*i/n)*10) - z0;
    if (u >= 0 && u < width && v >= 0 && v < height && blocked[v*width+u]) return false;
  }
  return true;
}

// Keep the normal guide route where possible. Sample 0, .4 and .6 m of
// each metre when detouring so both sides of a floor boundary can be used.
export function africaRoute(nav, from, [endX, endY, endZ]) {
  if (from.zone !== "africa" || !africaClear(from.x, from.z)) return null;
  const original = nav.route(from, "africa");
  if (original?.every((p, i) => {
    const a = i ? original[i-1] : from;
    return africaClear(a.x, a.z, p.x, p.z);
  })) return original;

  const queue = [], seen = new Set();
  const position = i => Math.round(i*5/3)/5;
  function visit(a, u, v) {
    const id = u*4096 + v;
    const x = position(u), z = position(v);
    if (seen.has(id) || !africaClear(a.x, a.z, x, z)) return;
    const n = Math.max(1, Math.ceil(10 * Math.hypot(x-a.x, z-a.z) - 1e-9));
    let p = a;
    for (let i = 1; i <= n; i++) {
      const px = a.x + (x-a.x)*i/n, pz = a.z + (z-a.z)*i/n;
      const hit = nav.floor(px, pz, p);
      if (!hit || Math.abs(hit.y - a.y) > .45001) return;
      p = { x: px, z: pz, ...hit };
    }
    seen.add(id);
    queue.push({ x, z, y: p.y, zone: "africa", previous: a, u, v });
  }
  for (const u of [Math.floor(from.x*3), Math.ceil(from.x*3)])
    for (const v of [Math.floor(from.z*3), Math.ceil(from.z*3)])
      visit(from, u, v);

  for (const p of queue) {
    if (p.x === endX && p.z === endZ && Math.abs(p.y - endY) < .001) {
      const path = [];
      for (let q = p; q !== from; q = q.previous)
        path.push({ x: q.x, y: q.y, z: q.z, zone: q.zone });
      return path.reverse();
    }
    visit(p, p.u+1, p.v);
    visit(p, p.u-1, p.v);
    visit(p, p.u, p.v+1);
    visit(p, p.u, p.v-1);
  }
  return null;
}
