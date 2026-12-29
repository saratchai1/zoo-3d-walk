// Node 22+. Validate the survey baseline independently from WebGL.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { zones } from "./zones.js";
import { createNavigation } from "./navigation.js";
const base = "40400a5";
const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
const files = [
  "walk-data.json",
  "zones.js",
  "navigation.js",
  "tiles/africa/trees.json",
  "tiles/africa/trees_lib.glb",
  ...zones.flatMap((z) => z.files.map((f) => "tiles/" + f)),
];
for (const file of files) {
  assert.equal(
    git("hash-object", file),
    git("rev-parse", base + ":" + file),
    file,
  );
  if (file.endsWith(".glb")) {
    const b = readFileSync(file);
    assert.equal(b.toString("ascii", 0, 4), "glTF");
    assert.equal(b.readUInt32LE(8), b.length);
  }
}
const data = JSON.parse(readFileSync("walk-data.json"));
const nav = createNavigation(data);
let count = 0;
for (const [
  zone,
  {
    spawn: [x, y, z],
  },
] of Object.entries(data.zones)) {
  const person = { x, y, z, zone };
  assert.deepEqual(nav.floor(x, z, person), { zone, y });
  for (const target in data.zones) {
    const path = nav.route(person, target);
    assert.equal(
      Boolean(path),
      data.reachable[zone].includes(target),
      zone + " to " + target,
    );
    if (path) {
      for (let i = 1; i < path.length; i++) {
        const a = path[i - 1],
          b = path[i];
        assert.equal(Math.abs(a.x - b.x) + Math.abs(a.z - b.z), 1);
        assert.ok(Math.abs(a.y - b.y) <= 0.45001);
      }
      count++;
    }
  }
}
console.log(
  files.length,
  "original files verified,",
  count,
  "reachable pairs, 221 expected TLS cells",
);
assert.equal(data.tls.length, 221);
