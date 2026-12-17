import * as T from 'three';
import {OrbitControls} from './OrbitControls.js';
const $=id=>document.getElementById(id), canvas=$('scene'),plan=$('plan'),ctx=plan.getContext('2d');
const scene=new T.Scene(), camera=new T.PerspectiveCamera(48,1,.025,900);
let renderer;
try{renderer=new T.WebGLRenderer({canvas})}catch(e){$('count').textContent='เปิด WebGL ไม่สำเร็จ ลองใช้ Chrome หรือ Edge';throw e}
const controls=new OrbitControls(camera,canvas);
controls.minDistance=.25;controls.maxDistance=400;controls.zoomToCursor=true;controls.maxPolarAngle=Math.PI*.51;
const mat=new T.ShaderMaterial({
uniforms:{mode:{value:0},scale:{value:1}},
vertexShader:`attribute vec3 rgb;varying vec3 col;uniform float scale;uniform int mode;
void main(){vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;
gl_PointSize=clamp(scale*0.092/max(.01,-p.z),1.2,16.);
col=mode==0?pow(rgb,vec3(.63)):rgb;
if(mode==2){float h=clamp((position.y+4.2)/12.,0.,1.);col=mix(mix(vec3(.19,.49,.92),vec3(.14,.87,.72),smoothstep(0.,.36,h)),vec3(1.,.67,.23),smoothstep(.36,1.,h));}}`,
fragmentShader:`varying vec3 col;void main(){if(length(gl_PointCoord-.5)>.5)discard;gl_FragColor=vec4(col,1.);}`
});
const base=document.createElement('canvas');base.width=220;base.height=240;const pen=base.getContext('2d');
function render(){
 mat.uniforms.scale.value=canvas.height*Number($('size').value);
 renderer.render(scene,camera);
 ctx.clearRect(0,0,220,240);ctx.drawImage(base,0,0);
 ctx.beginPath();ctx.arc(110+controls.target.x*2.25,120+controls.target.z*2.25,8,0,7);ctx.strokeStyle='#ffbd5e';ctx.lineWidth=4;ctx.stroke();
}
let preset='home';
function fit(mode){
 preset=mode;
 const distance=Math.max(56,49/camera.aspect)/Math.tan(Math.PI*48/360);
 controls.target.set(0,0,0);
 camera.position.copy(mode==='top'?new T.Vector3(0,1,.0001):new T.Vector3(.42,.92,.79)).normalize().multiplyScalar(distance);
 controls.update();render();
}
new ResizeObserver(()=>{
 const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
 renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.setSize(w,h,false);
 camera.aspect=w/h;camera.updateProjectionMatrix();if(preset)fit(preset);else render()
}).observe(canvas);
controls.addEventListener('start',()=>preset='');controls.addEventListener('change',render);
$('home').onclick=()=>fit('home');$('top').onclick=()=>fit('top');
$('full').onclick=async()=>{if(document.fullscreenElement)await document.exitFullscreen();else if(document.documentElement.requestFullscreen)await document.documentElement.requestFullscreen();else $('hint').textContent='เบราว์เซอร์นี้ไม่รองรับเต็มจอ'};
document.onfullscreenchange=()=>$('full').textContent=document.fullscreenElement?'ออกจากเต็มจอ':'เต็มจอ';
function zoom(f){preset='';camera.position.sub(controls.target).multiplyScalar(f).add(controls.target);controls.update()}
$('plus').onclick=()=>zoom(.76);$('minus').onclick=()=>zoom(1/.76);
$('mode').onchange=()=>{mat.uniforms.mode.value=$('mode').selectedIndex;render()};$('size').oninput=render;
plan.onclick=e=>{preset='';const p=new T.Vector3((e.offsetX*220/plan.clientWidth-110)/2.25,-2,(e.offsetY*240/plan.clientHeight-120)/2.25);camera.position.sub(controls.target).setLength(29).add(p);controls.target.copy(p);controls.update();render()};
let loaded=0,index=0,meta;
async function fetchOK(url){const r=await fetch(url);if(!r.ok)throw Error(url);return r}
async function load(limit){
 $('more').hidden=true;
 try{
 meta??=await (await fetchOK('cloud.json')).json();
 while(index<Math.min(meta.parts,limit)){
 const buf=await (await fetchOK('p'+index+'.bin')).arrayBuffer();
 const v=new DataView(buf),n=buf.byteLength/9;if(!Number.isInteger(n))throw Error('size');
 const p=new Float32Array(n*3),c=new Uint8Array(n*3);
 pen.fillStyle='#9bd8be55';
 for(let i=0;i<n;i++){
 const j=i*9,k=i*3;
 p[k]=v.getInt16(j,true)/500;p[k+1]=v.getInt16(j+4,true)/500;p[k+2]=-v.getInt16(j+2,true)/500;
 for(let a=0;a<3;a++)c[k+a]=v.getUint8(j+6+a);
 if(index===0)pen.fillRect(110+p[k]*2.25,120+p[k+2]*2.25,1,1);
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(p,3));g.setAttribute('rgb',new T.BufferAttribute(c,3,true));
 scene.add(new T.Points(g,mat));loaded+=n;index++;render();
 $('count').textContent=loaded.toLocaleString('en')+' / '+meta.points.toLocaleString('en')+' จุด';
 await new Promise(requestAnimationFrame);
 }
 $('more').hidden=index===meta.parts;
 }catch(err){console.error(err);$('count').textContent='โหลดไม่ครบ · '+loaded+' จุด';$('more').hidden=false;$('more').textContent='ลองอีกครั้ง'}
}
$('more').onclick=()=>load(5);fit('home');load(matchMedia('(max-width:760px)').matches?2:5);