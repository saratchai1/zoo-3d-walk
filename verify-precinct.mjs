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
// Drawing levels refer to the front road. The offset is illustrative.
const top = ({matrix:m}) => m[13]+Math.abs(m[5])/2;
const near = (x,y) => assert.ok(Math.abs(x-y)<1e-4, x+" vs "+y);
const checkBoxes = (name,count,level) => {
  const nodes=find(name);
  assert.equal(nodes.length,count);
  nodes.forEach(n=>near(top(n),level+.12));
};
checkBoxes("PA crown beam",1,29.58);
checkBoxes("Roof glazing",4,14.5);
checkBoxes("Gallery floor",1,2);
checkBoxes("PA upper floor",1,7);
checkBoxes("PB2 roof column",32,12);
const beams=find("PA beam").map(top).sort((a,b)=>a-b);
assert.equal(beams.length,36);
[16.025,17.4,18.7,20,21.275,22.575,23.875,25.175,26.475].forEach((v,j)=>{
  for(let k=0;k<4;k++)near(beams[4*j+k],.12+(j===4&&k>=2?21.3:v));
});
const limits=name=>g.accessors[g.meshes[find(name)[0].mesh].primitives[0].attributes.POSITION];
near(limits("PB2 ground level").max[1],1.12);
near(limits("Radial roof").min[1],14.24);
near(limits("Radial roof").max[1],18.57);
const wing=limits("Crescent roof");
assert.ok(wing.min[1]>12.69 && wing.max[1]<=14.431 && wing.max[1]-wing.min[1]>1.25);
const roof=limits("Radial roof");
near((roof.min[0]+roof.max[0])/2,183.897422);
near((roof.min[2]+roof.max[2])/2,36.462461);
const apex=Math.max(...find("PA AR spire").map(top));
near(apex,39.62+.12);
find("Copper tier").forEach((node,i)=>{
  const v=g.accessors[g.meshes[node.mesh].primitives[0].attributes.POSITION];
  near(v.max[1],16.25+1.3*i+.12);
});
console.log("Verified PA and PB2 structural references in exported GLB");
