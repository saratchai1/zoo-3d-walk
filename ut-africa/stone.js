import * as T from 'three';
import { updateGround, replacedCrown } from './ground.js';
const covered=new Set(["100", "101", "107", "108", "111", "121", "122", "128", "130", "131", "132", "138", "145", "146", "153", "155", "156", "160", "161", "162", "164", "166", "169", "170", "172", "181", "184", "187", "192", "193", "194", "195", "197", "199", "202", "210", "212", "214", "217", "226", "227", "230", "233", "237", "239", "241", "243", "246", "249", "255", "261", "001", "002", "003", "004", "005", "006", "007", "009", "010", "013", "014", "016", "022", "025", "026", "027", "031", "036", "037", "041", "043", "046", "050", "052", "056", "057", "059", "068", "072", "076", "084", "085", "087", "092", "093", "095"]);
const center=new T.Vector3(171,4,99);
const layers={},pending=new Set(),failed=new Set();
let source,previous=[],current;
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
   float rose=smoothstep(169.,176.,stone.x)*(1.-smoothstep(93.,99.,stone.z));diffuseColor.rgb*=mix(vec3(1.),vec3(1.03,.98,1.19),rose); diffuseColor.rgb*=shade*mix(.74,1.,smoothstep(-.35,1.5,stone.y));
   `).replace('#include <normal_fragment_maps>',`
   #include <normal_fragment_maps>
   vec3 geo=normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition))); if(!(dot(normal,normal)>.1))normal=geo; if(dot(geo,normal)<0.)normal=-normal; normal=normalize(mix(normal,geo,.21)+vec3(chips-grit,grit+broad*.35,grit+chips)*.24);
   `);
 };
 return mat;
}
const mat=sandstone();
// Retain a small fallback at all times. Keep detail for a short revisit,
 // then release its geometry to prevent holding multiple zones in VRAM.
function retire(scene,visible){
 const now=performance.now();
 for(const lod of ['mid','near']){
  const tile=layers[lod];
  if(!tile)continue;
  if(tile===visible){tile.userData.idle=0;continue}
  if(!tile.userData.idle)tile.userData.idle=now;
  if(now-tile.userData.idle<8000)continue;
  scene.remove(tile);
  tile.geometry.dispose();
  delete layers[lod];
 }
}
async function build(level,scene){
 pending.add(level);
 try{
  const res=await fetch(new URL(level==='far'?'./far.bin':'../af3/'+level+'.bin',import.meta.url));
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
     norm[x]=d.getInt8(u+b);col[x]=Math.min(255,[92,54,44][b]*light);
    }
    u+=4;
   }
   // A preceding odd-length Int16 record can leave the next Uint32 offset unaligned.
   if(count>=65536 && u%4){
    for(let a=0;a<num;a++)idx[j++]=d.getUint32(u+4*a,true)+i;
   }else{
    const indices=count<65536?new Uint16Array(buf,u,num):new Uint32Array(buf,u,num);
    for(let a=0;a<num;a++)idx[j++]=indices[a]+i;
   }
   i+=count;
   if(performance.now()-tick>14){await new Promise(requestAnimationFrame);tick=performance.now()}
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.BufferAttribute(pos,3));g.setAttribute('normal',new T.BufferAttribute(norm,3,true));
  g.setAttribute('color',new T.BufferAttribute(col,3,true));g.setIndex(new T.BufferAttribute(idx,1));
  const m=layers[level]=new T.Mesh(g,mat);
  m.name='Africa v8.2 • '+level;m.visible=false;m.castShadow=m.receiveShadow=true;scene.add(m);
 }catch(e){failed.add(level);setTimeout(()=>failed.delete(level),20000);console.warn('Africa',e)}
 finally{pending.delete(level)}
}
export function renderRocks(scene,group,camera,renderer,enabled,mobile,detail,derived,overview){
 if(source!==group){
  source=group;previous=[];current=null;
  group?.traverse(m=>{if(/^ROCK__ROCK_/.test(m.name)&&covered.has(m.name.slice(-3)))previous.push([m,m.visible])});
 }
 const distance=camera.position.distanceTo(center);
 const request=l=>{if(!layers[l]&&!pending.has(l)&&!failed.has(l))build(l,scene)};
 if(group&&enabled&&(distance<300||overview)){
  request('far');
  if(detail&&layers.far&&distance<100&&!navigator.connection?.saveData)request(mobile?"mid":"near");
 }
 const next=group&&enabled?((detail&&distance<119&&(layers.near||layers.mid))||layers.far):null;
 retire(scene,next);
 const terrain = updateGround(group, derived && !!next, renderer);
 if(document.body.dataset.banks!==(terrain?"8.3":"source"))document.body.dataset.banks=terrain?"8.3":"source";
 const old=group?.getObjectByName("Africa • inferred rock crowns");
 if(old){
  old.visible=enabled;
  for(const m of old.children){
   const id=m.name.slice(-3);
   m.visible=!next||(m.name.startsWith("Inferred crown")&&!covered.has(id)&&!(terrain&&replacedCrown(id)));
  }
 }
 if(next!==current||!next){
  for(const [m,visible] of previous)m.visible=visible&&!next;
  for(const m of Object.values(layers))m.visible=m===next;
  if(next!==current)renderer.shadowMap.needsUpdate=true;
  current=next;
  document.body.dataset.rocks=next?(next===layers.near?'detail':next===layers.mid?'mid':'far'):'source';
 }
}
