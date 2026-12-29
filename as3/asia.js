import * as T from 'three';
// Tileable multi-scale grain in world coordinates. No changes to measured vertices.
function sandstone(){
 const size=256, data=new Uint8Array(size*size);
 let seed=71;
 for(let i=0;i<data.length;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;data[i]=seed>>>24}
 const grain=new T.DataTexture(data,size,size,T.RedFormat);
 grain.wrapS=grain.wrapT=T.RepeatWrapping;
 grain.generateMipmaps=true;grain.minFilter=T.LinearMipmapLinearFilter;grain.magFilter=T.LinearFilter;grain.needsUpdate=true;
 const mat=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:1});
 mat.onBeforeCompile=s=>{
   s.uniforms.grain={value:grain};
   s.vertexShader='varying vec3 stone;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nstone=position;');
   s.fragmentShader='varying vec3 stone; uniform sampler2D grain;\n'+s.fragmentShader.replace('#include <color_fragment>',`
   #include <color_fragment>
   vec2 st=vec2(stone.x+.72*stone.z,stone.y*1.6+.37*stone.z-.24*stone.x);
   float broad=texture2D(grain,st*.0026).r-.5;
   float chips=texture2D(grain,st*.024).r-.5;
   float grit=texture2D(grain,st*.17).r-.5;
   float bed=stone.y+.06*stone.x+.035*stone.z+.19*broad+.026*chips;
   float crack=1.-smoothstep(.0,.065+fwidth(bed)*2.,abs(fract(bed*.86)-.5));
   float shade=1.+.29*broad+.26*chips+.34*grit-.22*crack*(1.-smoothstep(.03,.16,fwidth(bed)));
   diffuseColor.rgb*=shade*mix(.74,1.,smoothstep(-.35,1.5,stone.y));
   `).replace('#include <normal_fragment_maps>',`
   #include <normal_fragment_maps>
   vec3 geo=normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition))); if(!(dot(normal,normal)>.1))normal=geo; if(dot(geo,normal)<0.)normal=-normal; normal=normalize(mix(normal,geo,.21)+vec3(chips-grit,grit+broad*.35,grit+chips)*.24);
   `);
 };
 return mat;
}
const mat=sandstone();
const masks={"buffalo": {"mesh_0": [91176, 599655, 0], "mesh_51_4": [2119, 7575, 24986], "mesh_42_2": [25768, 142245, 25302]}, "deer": {"mesh_17": [256870, 1048041, 0], "mesh_17_1": [11677, 34887, 43669]}, "elephant": {"mesh_0": [243657, 1122009, 0], "mesh_0_1": [8250, 24660, 46751]}, "crane": {"mesh_0": [263657, 1108257, 0], "mesh_0_1": [9110, 27144, 46178]}};
const specs={
 buffalo:[[46,1,6],[81,67,50]],
 deer:[[32,2,63],[72,65,53]],
 elephant:[[59,3,139],[70,65,59]],
 crane:[[16,2,273],[84,75,61]]
};
function region(key){
 const [coords,color]=specs[key],center=new T.Vector3(...coords);
 const layers={},pending=new Set(),failed=new Set();
 let source,edits=[],current,mask;
 async function build(level,scene){
 pending.add(level);
 try{
  if(!mask){
    const r=await fetch('./as3/'+key+'.mask');
    if(!r.ok)throw Error('Missing mask');
    mask=new Uint8Array(await r.arrayBuffer());
   }
   const res=await fetch('./as3/'+key+'-'+level+'.bin?v=2');
  if(!res.ok)throw Error('Rock layer '+res.status);
  const buf=await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const d=new DataView(buf), parts=[];let off=0,n=0,k=0;
  while(off<buf.byteLength){
   const count=d.getUint32(off,true),num=d.getUint32(off+4,true);
   parts.push({off,count,num});n+=count;k+=num;
   off+=32+10*count+num*(count<65536?2:4);
  }
  const pos=new Float32Array(n*3),norm=new Int8Array(n*3),col=new Uint8Array(n*3),idx=new Uint32Array(k);
  let i=0,j=0,tick=performance.now();
  for(const {off,count,num} of parts){
   let p=off+32,u=p+6*count;
   const lo=[0,1,2].map(a=>d.getFloat32(off+8+4*a,true)),step=[0,1,2].map(a=>d.getFloat32(off+20+4*a,true));
   for(let a=0;a<count;a++){
    let light=(d.getUint8(u+3)/155)*(.85+.16*d.getInt8(u+1)/127);
    for(let b=0;b<3;b++,p+=2){
     const x=(i+a)*3+b;
     pos[x]=lo[b]+step[b]*d.getUint16(p,true);
     norm[x]=d.getInt8(u+b);col[x]=Math.min(255,color[b]*light);
    }
    const at=(i+a)*3;if(!norm[at]&&!norm[at+1]&&!norm[at+2])norm[at+1]=127;u+=4;
   }
   const indices=count<65536?new Uint16Array(buf,u,num):new Uint32Array(buf.slice(u,u+4*num));
   for(let a=0;a<num;a++)idx[j++]=indices[a]+i;
   i+=count;
   if(performance.now()-tick>14){await new Promise(requestAnimationFrame);tick=performance.now()}
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.BufferAttribute(pos,3));g.setAttribute('normal',new T.BufferAttribute(norm,3,true));
  g.setAttribute('color',new T.BufferAttribute(col,3,true));g.setIndex(new T.BufferAttribute(idx,1));
  const m=layers[level]=new T.Mesh(g,mat);
  m.name=key+' R82 '+level;m.visible=false;m.castShadow=m.receiveShadow=true;scene.add(m);
 }catch(e){failed.add(level);console.warn(key,e)}
 finally{pending.delete(level)}
}
 function bind(group){
  const list=[];
  for(const [name,[points,size,start]] of Object.entries(masks[key])){
   const mesh=group.getObjectByName(name),g=mesh?.geometry;
   if(!g||g.attributes.position.count!==points||(g.index?.count??points)!==size||start+Math.ceil(size/24)>mask.length){
    console.warn("Source changed",key,name);return [];
   }
   const ids=[];
   for(let j=0;j<size/3;j++)if(mask[start+(j>>3)]&(128>>(j%8))){
    for(let i=3*j;i<3*j+3;i++)ids.push(g.index?g.index.getX(i):i);
   }
   const reduced=new T.BufferGeometry();
   for(const [n,attr] of Object.entries(g.attributes))reduced.setAttribute(n,attr);
   reduced.setIndex(ids);
   list.push([mesh,g,reduced]);
  }
  return list;
 }
 return (scene,states,camera,renderer,enabled,mobile,zone)=>{
  const group=states.get(key==='deer'?'elephant':key)?.group;
  if(source!==group){
   for(const [m,g,r] of edits){m.geometry=g;r.dispose()}
   edits=[];source=group;current=undefined;
  }
  const dist=camera.position.distanceTo(center);
  const request=l=>{if(!layers[l]&&!pending.has(l)&&!failed.has(l))build(l,scene)};
  const level=mobile?'mid':'near';
  if(group&&enabled&&dist<205){
   request('far');
   if(layers.far&&(!mobile||zone===key)&&dist<83&&!navigator.connection?.saveData)request(level);
  }
  if(group&&mask&&!edits.length&&!failed.has('bind')){
   edits=bind(group);if(!edits.length)failed.add('bind');
  }
  const next=enabled&&group&&edits.length?(((!mobile||zone===key)&&dist<98&&layers[level])||layers.far||null):null;
  if(current!==next){
   for(const [m,g,r] of edits)m.geometry=next?r:g;
   for(const m of Object.values(layers))m.visible=m===next;
   current=next;renderer.shadowMap.needsUpdate=true;
   document.body.dataset[key]=next?(next===layers.far?'far':level):'source';
  }
 };
}
const regions=Object.keys(specs).map(region);
export function renderAsia(...args){for(const update of regions)update(...args)}
