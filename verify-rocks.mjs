import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const data = readFileSync(new URL("./africa-rocks.bin", import.meta.url));
const ids = [];
let pos = 0;
function uint() {
  const n = data.readUInt32LE(pos);
  pos += 4;
  return n;
}
while (pos < data.length) {
  const id = uint(), vertices = uint(), count = uint();
  assert(vertices >= 3 && vertices <= 65536 && count > 0 && count % 3 === 0);
  ids.push(id);
  for (let i = 0; i < vertices; i++, pos += 6) {
    const [x, y, z] = [0, 2, 4].map(k => data.readInt16LE(pos + k) / 100);
    assert(x > 100 && x < 220 && y < 35 && z > 20 && z < 160);
  }
  pos += 6 * vertices;
  for (let i = 0; i < count; i++, pos += 2)
    assert(data.readUInt16LE(pos) < vertices);
  console.log("Africa rock", id, vertices, "vertices", count / 3, "faces");
}
assert.equal(pos, data.length);
assert.equal(new Set(ids).size, ids.length);
assert.equal(ids.length, 49);
for (const n of [1,2,3,4,5,7,10,22]) assert(ids.includes(n));
