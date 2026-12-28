import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { asia, africa } from "./planting.js";
const { zones } = JSON.parse(
  readFileSync(new URL("walk-data.json", import.meta.url)),
);
const cells = Object.values(zones).flatMap((z) => z.rows);
for (const [label, plants] of Object.entries({ asia, africa })) {
  assert.ok(plants.length);
  let min = Infinity;
  for (const p of plants) {
    assert.ok(p.length === 4 && p.every(Number.isFinite));
    const [x, y, z] = p;
    assert.ok(y >= -2.6 && y <= 5);
    for (const [i, j] of cells)
      min = Math.min(min, (i - x) ** 2 + (j - z) ** 2);
  }
  console.log(
    label,
    plants.length,
    "samples. Nearest walk cell (m)",
    Math.sqrt(min).toFixed(3),
  );
  assert.ok(min >= 1.8 ** 2 - 1e-6);
}
