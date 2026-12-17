import * as T from "three";
import {makeZone,dispose} from "./models.js";
import {zones} from "./zones.js";
import {createNavigation} from "./navigation.js?v=tls3";

const $ = id => document.getElementById(id);
const data = await fetch("./walk-data.json?v=tls3").then(r=>{
  if(!r.ok) throw new Error("เปิดข้อมูลทางเดินไม่สำเร็จ");
  return r.json();
});
const nav = createNavigation(data);
const zoneById=new Map(zones.map(zone=>[zone.id,{...zone}]));
zoneById.get("elephant").name="ช้าง";
zoneById.set("deer",{id:"deer",name:"เก้ง",color:"#ffac82"});
const modelId=id=>id==="deer"?"elephant":id;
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

// Only render supplementary cells where a flat TLS sample supports the height.
const patchMaterial=new T.MeshStandardMaterial({color:0x918775,roughness:1});
const patchGeometry=new T.BoxGeometry(1.005,.12,1.005);
const patches=new T.InstancedMesh(patchGeometry,patchMaterial,data.tls.length);
const matrix=new T.Matrix4();
data.tls.forEach(([x,z,h],i)=>patches.setMatrixAt(i,matrix.makeTranslation(x,h/100-.06,z)));
scene.add(patches);

const spawn=data.zones.buffalo.spawn;
const person={x:spawn[0],y:spawn[1],z:spawn[2],zone:"buffalo"};
let yaw=-Math.PI*.75,pitch=-.08;
const states=new Map();
for(const zone of zones){
  states.set(zone.id,{});

}
for(const id of Object.keys(data.zones)){
  $("destination").add(new Option(zoneById.get(id).name,id));
}
$("destination").value="deer";

function stream(now) {
  const current=modelId(person.zone);
  const distances=new Map();
  for(const [id,area] of Object.entries(data.zones)){
    const [x0,z0,x1,z1]=area.bounds;
    const distance=Math.hypot(Math.max(x0-person.x,0,person.x-x1),Math.max(z0-person.z,0,person.z-z1));
    const model=modelId(id);
    distances.set(model,Math.min(distances.get(model)??Infinity,distance));
  }
  const nearby=zones.filter(({id})=>id!==current && distances.get(id)<=(states.get(id).group?60:36))
    .sort((a,b)=>distances.get(a.id)-distances.get(b.id));
  const wanted=level>=3 || flight>=3 ? new Set(zones.map(z=>z.id)) : new Set([current,nearby[0]?.id]);
  let pending=[...states.values()].filter(s=>s.request).length;
  for(const zone of zones){
    const state=states.get(zone.id);
    if(!wanted.has(zone.id)){
      if(state.request){state.request.abort();state.request=null;}
      if(state.group){scene.remove(state.group);dispose(state.group);state.group=null;}
      continue;
    }
    if(pending>=2||state.group||state.request||(state.retry??0)>now) continue;
    const request=new AbortController();
    pending++;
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
  const active=[...states].filter(([,state])=>state.group).map(([id])=>zones.find(zone=>zone.id===id).name);
  const loading=[...states].filter(([,state])=>state.request).map(([id])=>zones.find(zone=>zone.id===id).name);
  $("status").textContent=loading.length?"กำลังโหลด "+loading.join(" · "):
    [...wanted].some(id=>states.get(id)?.error)?"โหลดบางโซนไม่สำเร็จ กำลังลองใหม่":
    active.length?"โหลดแล้ว "+active.join(" · "):"กำลังเตรียมโมเดล";
  $("stage").dataset.loaded=[...states].filter(([,state])=>state.group).map(([id])=>id).join(",");
}

const map=$("map"), ctx=map.getContext("2d");
const mx=x=>46+x*.76;
const mz=z=>49+z*.78;
const plan=document.createElement("canvas");
plan.width=map.width;
plan.height=map.height;
const base=plan.getContext("2d");
for(const zone of nav.surfaces){
  base.fillStyle=zoneById.get(zone.id).color+"4d";
  for(const [x,z] of data.footprints[zone.id]) base.fillRect(mx(x),mz(z),1.65,1.65);
}
for(const zone of nav.surfaces){
  base.fillStyle=zoneById.get(zone.id).color;
  for(const [x,z] of zone.rows) base.fillRect(mx(x),mz(z),1,1);
}
base.font="bold 13px system-ui";
base.lineWidth=3;
base.strokeStyle="#13251f";
for(const zone of nav.surfaces){
  const [x,,z]=zone.spawn;
  const label=zoneById.get(zone.id).name;
  base.strokeText(label,mx(x)+8,mz(z)-6);
  base.fillStyle="#ffffff";
  base.fillText(label,mx(x)+8,mz(z)-6);
}
base.fillText("N ↑",255,22);
function drawMap(){
  ctx.clearRect(0,0,map.width,map.height);
  ctx.drawImage(plan,0,0);
  ctx.strokeStyle="#fff";
  ctx.lineWidth=2;
  ctx.beginPath();ctx.moveTo(mx(person.x),mz(person.z));
  for(const p of path) ctx.lineTo(mx(p.x),mz(p.z));
  ctx.stroke();
  ctx.beginPath();ctx.arc(mx(person.x),mz(person.z),4,0,Math.PI*2);
  ctx.fillStyle="white";ctx.fill();
  ctx.strokeStyle="#182e24";ctx.stroke();
  ctx.beginPath();ctx.moveTo(mx(person.x),mz(person.z));
  ctx.lineTo(mx(person.x)-11*Math.sin(yaw),mz(person.z)-11*Math.cos(yaw));
  ctx.strokeStyle="#fff";ctx.stroke();
}

const pressed=new Set();
let path=[], goal="";
const pointers=new Map();
const explorer=$("explorer");
const fullscreenButton=$("fullscreen");
const zoomIn=$("zoom-in"),zoomOut=$("zoom-out"),zoomReset=$("zoom-reset");
const zoomStep=1.2;
const drone=$("drone");
let level=0,flight=0,orbit=false,azimuth=0,tilt=0;
const all=$("all");
const siteBox=new T.Box3();
for(const area of Object.values(data.zones)){
  const [a,b,c,d]=area.bounds;
  siteBox.expandByPoint(new T.Vector3(a,0,b));
  siteBox.expandByPoint(new T.Vector3(c,0,d));
}
const center=new T.Vector3(),corner=new T.Vector3();
function frameSite(){
  const box=siteBox.clone();
  for(const {group} of states.values()){
    if(group) box.union(group.userData.bounds??=new T.Box3().setFromObject(group));
  }
  box.getCenter(center);
  const inverse=new T.Quaternion().setFromEuler(new T.Euler(-Math.PI/2+tilt,azimuth,0,"YXZ")).invert();
  let distance=1;
  for(const x of [box.min.x,box.max.x]) for(const y of [box.min.y,box.max.y]) for(const z of [box.min.z,box.max.z]){
    corner.set(x,y,z).sub(center).applyQuaternion(inverse);
    distance=Math.max(distance,corner.z+1.17*Math.max(Math.abs(corner.x)/camera.aspect,Math.abs(corner.y))/halfAngle);
  }
  return distance;
}
const pan=new T.Vector2();
const halfAngle=Math.tan(T.MathUtils.degToRad(camera.fov/2));

function setLevel(value){
  level=T.MathUtils.clamp(value,-Math.log(4)/Math.log(zoomStep),8);
  if(Math.abs(level)<.001) level=0;
  if(level<3){orbit=false;tilt=azimuth=0;}
  if(level<=0||level===8) pan.set(0,0);
  all.setAttribute("aria-pressed",String(orbit));
  $("stage").classList.toggle("aerial",level>=3);
  camera.zoom=level<0?Math.pow(zoomStep,-level):1;
  camera.updateProjectionMatrix();
  zoomIn.disabled=camera.zoom>=3.9999;
  zoomOut.disabled=level>=8;
  drone.textContent=level>0&&!orbit?"กลับมาเดิน":"มุมโดรน";
  drone.setAttribute("aria-pressed",String(level>0&&!orbit));
  zoomReset.textContent=level>0?"กลับพื้น":Math.round(camera.zoom*100)+"%";
  $("crosshair").hidden=level>0;
}
function zoomBy(factor){
  setLevel(level-Math.log(factor)/Math.log(zoomStep));
}
function toggleDrone(){
  pan.set(0,0);
  const back=level>0&&!orbit;
  orbit=false;tilt=azimuth=0;
  setLevel(back?0:8);
}
drone.onclick=toggleDrone;
function showSite(){
  halt();pressed.clear();
  orbit=true;azimuth=-.32;tilt=.63;
  setLevel(8);
  stream(performance.now());
}
all.onclick=showSite;
zoomIn.onclick=()=>zoomBy(zoomStep);
zoomOut.onclick=()=>zoomBy(1/zoomStep);
zoomReset.onclick=()=>setLevel(0);

function updateCamera(dt){
  const target=Math.max(0,level);
  flight+=(target-flight)*(1-Math.exp(-dt*9));
  if(Math.abs(target-flight)<.002) flight=target;
  const overhead=T.MathUtils.smoothstep(flight,0,3);
  const overview=T.MathUtils.smoothstep(flight,4,8);
  const distance=overview>0?frameSite():48;
  const lift=flight<=4?4*flight+2*flight*flight:T.MathUtils.lerp(48,distance,overview);
  const angle=tilt*T.MathUtils.smoothstep(flight,3,6);
  const heading=azimuth*T.MathUtils.smoothstep(flight,3,6);
  camera.rotation.set(T.MathUtils.lerp(pitch,-Math.PI/2,overhead)+angle,
    Math.atan2(Math.sin(yaw),Math.cos(yaw))*(1-overhead)+heading,0,"YXZ");
  camera.position.set(T.MathUtils.lerp(person.x,center.x,overview)+pan.x*overhead,
    T.MathUtils.lerp(height,center.y,overview),
    T.MathUtils.lerp(person.z,center.z,overview)+pan.y*overhead);
  if(flight>=3) camera.translateZ(lift);
  else camera.position.y+=lift;
  camera.far=Math.max(900,lift+900);
  camera.updateProjectionMatrix();
  scene.fog.density=.0035*(1-overhead);
}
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
function updateActions(){
  const destination=$("destination").value;
  const crossing=!data.reachable[person.zone].includes(destination);
  $("guide").disabled=crossing;
  $("route").textContent=person.zone==="africa"||destination==="africa"?"ข้ามฝั่งด้วยปุ่มไปยังโซน":"ช่วงนี้ใช้ปุ่มไปยังโซน";
  $("route").hidden=!crossing;
}
$("destination").onchange=updateActions;
$("jump").onclick=()=>{
  setLevel(0);flight=0;
  halt();
  const zone=$("destination").value;
  const [x,y,z]=data.zones[zone].spawn;
  Object.assign(person,{x,y,z,zone});
  height=y+1.65;
  pan.set(0,0);
  yaw=-Math.PI*.75;
  pitch=-.08;
  updateActions();
  stream(performance.now());
  drawMap();
  surface.focus({preventScroll:true});
};
$("guide").onclick=()=>{
  goal=$("destination").value;
  path=nav.route(person,goal)??[];
  $("stop").disabled=!path.length;
  if(!path.length){
    $("route").textContent="เส้นทางขาดช่วง ใช้ปุ่มไปยังโซน";
    $("route").hidden=false;
    return;
  }
  setLevel(0);
  surface.focus({preventScroll:true});
};
updateActions();
window.addEventListener("keydown",e=>{
  const k=e.key.toLowerCase();
  if(k==="escape"){
    if(explorer.classList.contains("full-window")) setFullWindow(false);
    else halt();
    return;
  }
  if(e.ctrlKey||e.altKey||e.metaKey||/^(SELECT|INPUT|TEXTAREA)$/.test(e.target.tagName)||e.target.isContentEditable) return;
  if(k==="v"){if(!e.repeat) showSite();return;}
  if(k==="t"){if(!e.repeat) toggleDrone();return;}
  if(k==="f"){
    e.preventDefault();
    if(!e.repeat) toggleFullscreen();
    return;
  }
  if(["+","=","-","0"].includes(k)){
    e.preventDefault();
    if(k==="0") setLevel(0);
    else zoomBy(k==="-"?1/zoomStep:zoomStep);
    return;
  }
  if(!["w","a","s","d","arrowup","arrowdown","arrowleft","arrowright","shift"].includes(k)||
      /^(SELECT|INPUT)$/.test(e.target.tagName)) return;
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
  if(orbit&&!e.shiftKey){
    azimuth-=(next[0]-previous[0])*.006;
    tilt=T.MathUtils.clamp(tilt+(next[1]-previous[1])*.005,0,1.18);
    return;
  }
  if(level>=3){
    const units=2*halfAngle*Math.max(1,camera.position.y-person.y)/surface.clientHeight;
    pan.x=T.MathUtils.clamp(pan.x-(next[0]-previous[0])*units,-110,110);
    pan.y=T.MathUtils.clamp(pan.y-(next[1]-previous[1])*units,-160,160);
    return;
  }
  const sensitivity=.005/Math.max(1,camera.zoom);
  yaw-=(next[0]-previous[0])*sensitivity;
  pitch=T.MathUtils.clamp(pitch-(next[1]-previous[1])*sensitivity*.8,-1.05,1.05);
};
function navigate(dt) {
  if(level>=3||!states.get(modelId(person.zone)).group) return;
  if(path.length){
    const point=path[0], dx=point.x-person.x,dz=point.z-person.z;
    const length=Math.hypot(dx,dz);
    const step=dt*8;
    if(length<=step){
      Object.assign(person,point);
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

    return;
  }
  const f=Number(pressed.has("w")||pressed.has("arrowup"))-Number(pressed.has("s")||pressed.has("arrowdown"));
  const r=Number(pressed.has("d")||pressed.has("arrowright"))-Number(pressed.has("a")||pressed.has("arrowleft"));
  if(!f&&!r) return;
  const step=dt*(pressed.has("shift")?7:3.7)/Math.hypot(f,r);
  const x=person.x+(-Math.sin(yaw)*f+Math.cos(yaw)*r)*step;
  const z=person.z+(-Math.cos(yaw)*f-Math.sin(yaw)*r)*step;
  const hit=nav.floor(x,z,person);
  if(hit) Object.assign(person,{x,z,y:hit.y,zone:hit.zone});
}

let last=performance.now(), lastStream=-1000, height=person.y+1.65;
function frame(now){
  requestAnimationFrame(frame);
  const dt=Math.min(.08,(now-last)/1000);last=now;
  navigate(dt);
  if(now-lastStream>230){
    stream(now);drawMap();lastStream=now;
    $("position").textContent=orbit?"รวมทุกโซน · ลากเพื่อหมุน":level>=7.99?"มุมสูง · เอเชียและแอฟริกา":zoneById.get(person.zone).name+" · ระดับ "+person.y.toFixed(2)+" ม.";
    $("stage").dataset.zone=person.zone;
    if($("stage").dataset.lastZone!==person.zone){updateActions();$("stage").dataset.lastZone=person.zone;}
    if(goal) $("stop").disabled=false;
  }
  height=T.MathUtils.lerp(height,person.y+1.65,Math.min(1,dt*12));
  updateCamera(dt);
  renderer.render(scene,camera);
}
if(new URLSearchParams(location.search).get("view")==="all"){showSite();flight=8;}
requestAnimationFrame(frame);
