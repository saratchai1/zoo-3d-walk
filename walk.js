import * as T from "three";
import {makeZone,dispose} from "./models.js";
import {zones} from "./zones.js";
import {createNavigation} from "./navigation.js";

const $ = id => document.getElementById(id);
const data = await fetch("./walk-data.json").then(r=>{
  if(!r.ok) throw new Error("เปิดข้อมูลทางเดินไม่สำเร็จ");
  return r.json();
});
const nav = createNavigation(data);
const zoneById=new Map(zones.map(zone=>[zone.id,zone]));
const scene=new T.Scene();
scene.background=new T.Color(0xb9d0c9);
scene.fog=new T.FogExp2(0xb9d0c9,.0035);
const camera=new T.PerspectiveCamera(65,1,.08,650);
camera.rotation.order="YXZ";
let renderer;
try {
  renderer=new T.WebGLRenderer({antialias:true,powerPreference:"high-performance"});
} catch(error) {
  $("status").textContent="เบราว์เซอร์ไม่สามารถเปิด WebGL ได้";
  throw error;
}
renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));
renderer.outputColorSpace=T.SRGBColorSpace;
renderer.toneMapping=T.ACESFilmicToneMapping;
renderer.toneMappingExposure=1.23;
$("view").append(renderer.domElement);
new ResizeObserver(()=>{
  const {clientWidth:w,clientHeight:h}=$("view");
  if(!w||!h) return;
  camera.aspect=w/h;
  camera.updateProjectionMatrix();
  renderer.setSize(w,h,false);
}).observe($("view"));
scene.add(new T.HemisphereLight(0xdfeff7,0x877a5c,2.0));
const sun=new T.DirectionalLight(0xffefda,2.0);
sun.position.set(-80,140,-90);
scene.add(sun);

const deck=new T.MeshStandardMaterial({color:0xb8782a,roughness:.88});
const stripes=new T.LineBasicMaterial({color:0xffdf9a});
for(const link of data.links.filter(entry=>entry.virtual)){
  const [a,b]=link.points.map(p=>new T.Vector3(...p));
  const normal=new T.Vector3(b.z-a.z,0,a.x-b.x).normalize().multiplyScalar(1.24);
  const points=[a.clone().add(normal),a.clone().sub(normal),b.clone().add(normal),b.clone().sub(normal)];
  const geom=new T.BufferGeometry().setFromPoints(points);
  geom.setIndex([0,1,2,2,1,3]);
  geom.computeVertexNormals();
  const mesh=new T.Mesh(geom,deck);
  mesh.material.side=T.DoubleSide;
  mesh.position.y=.025;
  scene.add(mesh);
  const rails=[];
  for(let t=0;t<1;t+=3/link.length){
    const end=Math.min(t+1.5/link.length,1);
    for(const sign of [-1,1]){
      for(const fraction of [t,end]){
        const point=a.clone().lerp(b,fraction).addScaledVector(normal,sign);
        point.y+=.07;
        rails.push(point);
      }
    }
  }
  scene.add(new T.LineSegments(new T.BufferGeometry().setFromPoints(rails),stripes));
}

const spawn=data.zones.buffalo.spawn;
const person={x:spawn[0],y:spawn[1],z:spawn[2],zone:"buffalo",bridge:false};
let yaw=-Math.PI*.75,pitch=-.08;
const states=new Map();
for(const zone of zones){
  states.set(zone.id,{});
  $("destination").add(new Option(zone.name,zone.id));
}
$("destination").value="elephant";

function stream(now) {
  const nearby=zones.map(zone=>{
    const [x0,z0,x1,z1]=data.zones[zone.id].bounds;
    const distance=Math.hypot(Math.max(x0-person.x,0,person.x-x1),Math.max(z0-person.z,0,person.z-z1));
    return {zone,distance};
  }).filter(({zone,distance})=>zone.id===person.zone ||
    distance<=(states.get(zone.id).group || states.get(zone.id).request?60:36))
    .sort((a,b)=>Number(b.zone.id===person.zone)-Number(a.zone.id===person.zone)||a.distance-b.distance);
  const wanted=new Set(nearby.slice(0,2).map(o=>o.zone.id));
  for(const zone of zones){
    const state=states.get(zone.id);
    if(!wanted.has(zone.id)){
      if(state.request){state.request.abort();state.request=null;}
      if(state.group){scene.remove(state.group);dispose(state.group);state.group=null;}
      continue;
    }
    if(state.group||state.request||(state.retry??0)>now) continue;
    const request=new AbortController();
    state.request=request;
    makeZone(zone,request.signal).then(group=>{
      if(state.request!==request){dispose(group);return;}
      state.group=group;
      state.error=false;
      scene.add(group);
    }).catch(error=>{
      if(request.signal.aborted) return;
      console.error(error);
      state.error=true;
      state.retry=performance.now()+5000;
    }).finally(()=>{
      if(state.request===request) state.request=null;
    });
  }
  const active=[...states].filter(([,state])=>state.group).map(([id])=>zoneById.get(id).name);
  const loading=[...states].filter(([,state])=>state.request).map(([id])=>zoneById.get(id).name);
  $("status").textContent=loading.length?"กำลังโหลด "+loading.join(" · "):
    states.get(person.zone).error?"โหลดฉากไม่สำเร็จ กำลังลองใหม่":
    active.length?"โหลดแล้ว "+active.join(" · "):"กำลังเตรียมโมเดล";
  $("stage").dataset.loaded=[...states].filter(([,state])=>state.group).map(([id])=>id).join(",");
}

const map=$("map"), ctx=map.getContext("2d");
const scale=.81;
const mx=x=>46+(x+40)*scale-27;
const mz=z=>18+(z+40)*scale;
function drawMap(){
  ctx.clearRect(0,0,map.width,map.height);
  for(const zone of nav.surfaces){
    ctx.fillStyle=zoneById.get(zone.id).color+"65";
    for(const [x,z] of zone.rows) ctx.fillRect(mx(x),mz(z),1.5,1.5);
  }
  ctx.lineWidth=1.7;
  ctx.strokeStyle="#ffd487";
  ctx.setLineDash([4,4]);
  for(const link of data.links){
    const [a,b]=link.points;
    ctx.beginPath();ctx.moveTo(mx(a[0]),mz(a[2]));ctx.lineTo(mx(b[0]),mz(b[2]));ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.font="12px system-ui";
  for(const zone of zones){
    const [x,,z]=data.zones[zone.id].spawn;
    ctx.fillStyle=zone.color;
    ctx.fillText(zone.name,mx(x)+9,mz(z)-4);
  }
  ctx.fillStyle="#fff";
  ctx.beginPath();ctx.arc(mx(person.x),mz(person.z),4,0,Math.PI*2);ctx.fill();
  ctx.strokeStyle="#fff";
  ctx.beginPath();ctx.moveTo(mx(person.x),mz(person.z));
  ctx.lineTo(mx(person.x)-10*Math.sin(yaw),mz(person.z)-10*Math.cos(yaw));ctx.stroke();
  ctx.fillText("N ↑",256,23);
}

const pressed=new Set();
let path=[], goal="";
const pointers=new Map();
const explorer=$("explorer");
const fullscreenButton=$("fullscreen");
const zoomIn=$("zoom-in"),zoomOut=$("zoom-out"),zoomReset=$("zoom-reset");
const zoomStep=1.2,minZoom=.65,maxZoom=4;

function zoomBy(factor) {
  camera.zoom=T.MathUtils.clamp(camera.zoom*factor,minZoom,maxZoom);
  camera.updateProjectionMatrix();
  zoomIn.disabled=camera.zoom>=maxZoom;
  zoomOut.disabled=camera.zoom<=minZoom;
  zoomReset.textContent=Math.round(camera.zoom*100)+"%";
}
zoomIn.onclick=()=>zoomBy(zoomStep);
zoomOut.onclick=()=>zoomBy(1/zoomStep);
zoomReset.onclick=()=>zoomBy(1/camera.zoom);

function updateFullscreenButton(){
  const active=document.fullscreenElement===explorer || explorer.classList.contains("full-window");
  const label=active?"ออกจากเต็มจอ":"เต็มจอ";
  fullscreenButton.setAttribute("aria-pressed",String(active));
  fullscreenButton.querySelector("span").textContent=label;
  fullscreenButton.title=label+" (F)";
}
function setFullWindow(active){
  explorer.classList.toggle("full-window",active);
  document.body.classList.toggle("full-window",active);
  updateFullscreenButton();
}
async function toggleFullscreen(){
  if(explorer.classList.contains("full-window")){
    setFullWindow(false);
  } else if(document.fullscreenElement===explorer){
    await document.exitFullscreen();
  } else {
    if(document.fullscreenEnabled && explorer.requestFullscreen){
      try{
        await explorer.requestFullscreen();
        return;
      } catch {
        // Embedded or mobile browsers may decline native fullscreen.
      }
    }
    setFullWindow(true);
  }
}
fullscreenButton.onclick=toggleFullscreen;
document.addEventListener("fullscreenchange",updateFullscreenButton);
function halt(){
  path=[];goal="";
  $("stop").disabled=true;
}
$("stop").onclick=()=>{halt();renderer.domElement.focus({preventScroll:true});};
$("guide").onclick=()=>{
  if(person.bridge) {
    $("status").textContent="เดินให้ถึงปลายทางเชื่อมก่อนเลือกเส้นทางใหม่";
    return;
  }
  goal=$("destination").value;
  path=nav.route(person,goal)??[];
  $("stop").disabled=!path.length;
  if(path.length) renderer.domElement.focus({preventScroll:true});
};
window.addEventListener("keydown",e=>{
  const k=e.key.toLowerCase();
  if(k==="escape"){
    if(explorer.classList.contains("full-window")) setFullWindow(false);
    else halt();
    return;
  }
  if(e.ctrlKey||e.altKey||e.metaKey||/^(SELECT|INPUT|TEXTAREA)$/.test(e.target.tagName)||e.target.isContentEditable) return;
  if(k==="f"){
    e.preventDefault();
    if(!e.repeat) toggleFullscreen();
    return;
  }
  if(["+","=","-","0"].includes(k)){
    e.preventDefault();
    if(k==="0") setZoom(1);
    else zoomBy(k==="-"?1/zoomStep:zoomStep);
    return;
  }
  if(!["w","a","s","d","arrowup","arrowdown","arrowleft","arrowright","shift"].includes(k)||
      /^(SELECT|BUTTON|INPUT)$/.test(e.target.tagName)) return;
  e.preventDefault();
  halt();
  pressed.add(k);
});
window.addEventListener("keyup",e=>pressed.delete(e.key.toLowerCase()));
window.addEventListener("blur",()=>pressed.clear());
for(const button of document.querySelectorAll("[data-key]")){
  button.onpointerdown=e=>{
    e.preventDefault();halt();button.setPointerCapture(e.pointerId);pressed.add(button.dataset.key);
  };
  button.onlostpointercapture=()=>pressed.delete(button.dataset.key);
  button.onpointerup=()=>pressed.delete(button.dataset.key);
  button.onpointercancel=()=>pressed.delete(button.dataset.key);
}
const surface=renderer.domElement;
surface.tabIndex=0;
surface.setAttribute("aria-label","มุมมองสามมิติ ลากเพื่อหันมอง");
surface.addEventListener("wheel",e=>{
  e.preventDefault();
  const factor=e.deltaMode===1?16:e.deltaMode===2?surface.clientHeight:1;
  zoomBy(Math.exp(-T.MathUtils.clamp(e.deltaY*factor,-160,160)*.002));
},{passive:false});
surface.addEventListener("wheel",e=>{
  e.preventDefault();
  const unit=e.deltaMode===1?16:e.deltaMode===2?surface.clientHeight:1;
  zoomBy(Math.exp(-T.MathUtils.clamp(e.deltaY*unit,-160,160)*.002));
},{passive:false});
surface.onpointerdown=e=>{
  if(e.button!==0) return;
  pointers.set(e.pointerId,[e.clientX,e.clientY]);
  surface.setPointerCapture(e.pointerId);
};
function releasePointer(e){pointers.delete(e.pointerId);}
surface.onlostpointercapture=releasePointer;
surface.onpointercancel=releasePointer;
surface.onpointerup=releasePointer;
surface.onpointermove=e=>{
  const previous=pointers.get(e.pointerId);
  if(!previous) return;
  const next=[e.clientX,e.clientY];
  pointers.set(e.pointerId,next);
  if(pointers.size===2 && e.pointerType==="touch"){
    const other=[...pointers].find(([id])=>id!==e.pointerId)[1];
    const oldDistance=Math.hypot(previous[0]-other[0],previous[1]-other[1]);
    const newDistance=Math.hypot(next[0]-other[0],next[1]-other[1]);
    if(oldDistance>8 && newDistance>8) zoomBy(newDistance/oldDistance);
    return;
  }
  if(pointers.size!==1) return;
  const sensitivity=.005/Math.max(1,camera.zoom);
  yaw-=(next[0]-previous[0])*sensitivity;
  pitch=T.MathUtils.clamp(pitch-(next[1]-previous[1])*sensitivity*.8,-1.05,1.05);
};
function navigate(dt) {
  if(!states.get(person.zone).group && !person.bridge) return;
  if(path.length){
    const point=path[0], dx=point.x-person.x,dz=point.z-person.z;
    const length=Math.hypot(dx,dz);
    const step=dt*8;
    if(length<=step){
      Object.assign(person,point,{bridge:false});
      path.shift();
      if(!path.length) halt();
      return;
    }
    const targetYaw=Math.atan2(-dx,-dz);
    const delta=Math.atan2(Math.sin(targetYaw-yaw),Math.cos(targetYaw-yaw));
    yaw+=delta*Math.min(1,dt*6);
    const fraction=step/length;
    person.x+=dx*fraction;person.z+=dz*fraction;
    person.y+=(point.y-person.y)*fraction;
    if(length>2||person.bridge) person.bridge=true;
    return;
  }
  const f=Number(pressed.has("w")||pressed.has("arrowup"))-Number(pressed.has("s")||pressed.has("arrowdown"));
  const r=Number(pressed.has("d")||pressed.has("arrowright"))-Number(pressed.has("a")||pressed.has("arrowleft"));
  if(!f&&!r) return;
  const step=dt*(pressed.has("shift")?7:3.7)/Math.hypot(f,r);
  const x=person.x+(-Math.sin(yaw)*f+Math.cos(yaw)*r)*step;
  const z=person.z+(-Math.cos(yaw)*f-Math.sin(yaw)*r)*step;
  const hit=nav.floor(x,z,person.y);
  if(hit) Object.assign(person,{x,z,y:hit.y,zone:hit.zone,bridge:hit.bridge??false});
}

let last=performance.now(), lastStream=-1000, height=person.y+1.65;
function frame(now){
  requestAnimationFrame(frame);
  const dt=Math.min(.08,(now-last)/1000);last=now;
  navigate(dt);
  if(now-lastStream>230){
    stream(now);drawMap();lastStream=now;
    $("position").textContent=zoneById.get(person.zone).name+" · ระดับ "+person.y.toFixed(2)+" ม.";
    $("stage").dataset.zone=person.zone;
    $("route").hidden=!person.bridge;
    if(goal) $("stop").disabled=false;
  }
  height=T.MathUtils.lerp(height,person.y+1.65,Math.min(1,dt*12));
  camera.position.set(person.x,height,person.z);
  camera.rotation.set(pitch,yaw,0,"YXZ");
  renderer.render(scene,camera);
}
requestAnimationFrame(frame);

