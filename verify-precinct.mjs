import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const b = readFileSync(new URL("./drone-layer.glb", import.meta.url));
const g = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)));
const find = (name) => g.nodes.filter((n) => n.name === name);
assert.equal(find("Copper tier").length, 9);
assert.equal(find("Bridge posts").length, 38);
assert.equal(find("Glass fins").length, 104);
assert.equal(find("Drum fins").length, 96);
const slab = find("Gallery plinth")[0].matrix;
const bridge = find("Bridge slab")[0].matrix;
assert.ok(Math.hypot(slab[12] - 201.67, slab[14] + 198.38) < 0.02);
assert.ok(
  Math.abs(Math.hypot(bridge[12] - slab[12], bridge[14] - slab[14]) - 42.05) <
    0.01,
);
const path = find("Bridge slab")[0];
assert.ok(path.matrix.every(Number.isFinite));
assert.ok(find("Pavilion pond").length === 1);
assert.ok(find("West east pitch").length === 1);
console.log("Verified roof, glass, drum, pond and bridge layout");
