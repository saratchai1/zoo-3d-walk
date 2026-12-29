import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

for (const file of ["africa-rocks.bin", "africa-lining.bin"]) {
  const lining = file === "africa-lining.bin";
  const data = readFileSync(new URL(file, import.meta.url));
  const ids = [];
  let pos = 0, total = 0;
  function uint() {
    const n = data.readUInt32LE(pos);
    pos += 4;
    return n;
  }
  while (pos < data.length) {
    const id = uint(), vertices = uint(), count = uint();
    assert(vertices >= 3 && vertices <= 65536 && count > 0 && count % 3 === 0);
    ids.push(id);
    total += vertices;
    for (let i = 0; i < vertices; i++, pos += 6) {
      const [x, y, z] = [0, 2, 4].map(k => data.readInt16LE(pos + k) / 100);
      assert(x > 100 && x < 220 && y < 35 && y > -3 && z > 20 && z < 160);
      if (lining && id === 4 && x > 144.51 && x < 146.47)
        assert(y >= 3, "R004 lining intrudes into the passage");
    }
    pos += 6 * vertices;
    for (let i = 0; i < count; i++, pos += 2)
      assert(data.readUInt16LE(pos) < vertices);
  }
  assert.equal(pos, data.length);
  if (lining) {
    const packed = readFileSync(new URL("africa-facets.bin", import.meta.url));
    assert.equal(packed.length, total*3);
    let degenerate = 0;
    for (let i=0; i<packed.length; i+=3) {
      const length = Math.hypot(packed.readInt8(i),packed.readInt8(i+1),packed.readInt8(i+2));
      if (!length) degenerate++;
      else assert(Math.abs(length-127)<1);
    }
    assert.equal(degenerate,0);
    console.log("Transferred normals",total,"zero vectors",degenerate);
    assert.equal(new Set(ids).size, 176);
    assert.deepEqual(ids.slice(-5), [3,5,7,10,22]);
  } else {
    assert.equal(new Set(ids).size, ids.length);
    assert.equal(ids.length, 49);
  }
  for (const n of [1,2,3,4,5,7,10,22]) assert(ids.includes(n));
  console.log(file, new Set(ids).size, "source rock IDs checked");
}
