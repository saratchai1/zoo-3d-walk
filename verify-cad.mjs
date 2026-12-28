import assert from "node:assert/strict";
import { cad } from "./cad-data.js";
import { asia, africa, overhead } from "./planting.js";
import { readFileSync } from "node:fs";
const counts = [
  cad.asia.length,
  cad.africa.length,
  cad.level.length,
  cad.way.length,
  cad.water.length,
  cad.deck.length,
];
assert.deepEqual(counts, [218, 393, 291, 115, 145, 19]);
for (const [plan, plants] of [
  [cad.asia, [...asia, ...overhead]],
  [cad.africa, africa],
]) {
  const positions = new Set(plan.map(([x, z]) => x + "," + z));
  assert.equal(positions.size, plan.length);
  for (const [x, y, z] of plants) {
    assert.ok(positions.delete(x + "," + z));
    assert.ok(Number.isFinite(y));
  }
  for (const [x, z] of cad.omitted) positions.delete(x + "," + z);
  assert.equal(positions.size, 0);
}
const cells = Object.values(
  JSON.parse(readFileSync(new URL("walk-data.json", import.meta.url))).zones,
).flatMap((z) => z.rows);
for (const [x, y, z] of overhead)
  assert(cells.some(([a, b]) => (x - a) ** 2 + (z - b) ** 2 < 3.24));
for (const id of cad.deck) {
  const [, h, p] = cad.way.find((r) => r[0] === id);
  assert.ok(Number.isFinite(h));
  assert.deepEqual(p[0], p.at(-1));
}
for (const [id, h, p] of [...cad.water, ...cad.way])
  assert(p.flat().every(Number.isFinite));
console.log(
  "CAD checks passed",
  counts,
  "overhead-only trees",
  overhead.length,
);
