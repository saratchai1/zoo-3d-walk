import assert from 'node:assert/strict';
for(const z of ['a','f','w']){
 const {default:{p,c,t}}=await import('./mvs-'+z+'.js');
 assert(p.length>1500 && p.length%3===0 && c.length===p.length);
 assert(p.every(Number.isFinite));
 assert(c.every(v=>Number.isInteger(v)&&v>=0&&v<=255));
 assert(t.length%3===0 && t.every(i=>Number.isInteger(i)&&i>=0&&i<p.length/3));
 const bounds={a:[44,84,176,210],f:[170,205,155,200],w:[154,215,4,69]}[z];
 const [xmin,xmax,zmin,zmax]=bounds;
 for(let i=0;i<p.length;i+=3){
  assert(p[i]>xmin&&p[i]<xmax&&p[i+2]>zmin&&p[i+2]<zmax);
  assert(p[i+1]>-1&&p[i+1]<20);
 }
 console.log(z,p.length/3,'vertices',t.length/3,'triangles');
}
