import {renderAsia,plantingLevel} from "./ut-asia/asia.js";
import { renderRocks } from "./ut-africa/stone.js";import { prepareR18 } from "./pb1-site.js?v=steps3";
import { GLTFLoader as PB1Loader } from "./vendor/jsm/loaders/GLTFLoader.js";
import { finishBank } from "./ut-africa/ground.js";
import { africaClear, africaRoute } from "./ut-africa/clearance.js";
import { separateTrees } from "./ut-africa/africa-trees.js";
import { closeRocks, linePortals } from "./rock-closures.js?v=24";
import { evening } from "./mb-plan/evening.js";
import { drawingOverlay } from "./cad-view.js";
import { gardens } from "./ut-asia/gardens.js";
import { reconstruct, syncProxies } from "./reconstruction.js?pb21";
import { setupRenders } from "./renders.js";
import { makeCinema } from "./cinema.js?v=r18d";
import { habitat, water } from "./habitat.js?r23";
import { finish } from "./landscape.js?rock24";
import * as T from "three";
import { makeZone, dispose } from "./models.js?r24";
import { zones } from "./zones.js";
import { createNavigation } from "./ut-nav/navigation.js";

const $ = (id) => document.getElementById(id);
const data = await fetch("./walk-data.json?v=tls3").then((r) => {
  if (!r.ok) throw new Error("เปิดข้อมูลทางเดินไม่สำเร็จ");
  return r.json();
});
const nav = createNavigation(data);
const zoneById = new Map(zones.map((zone) => [zone.id, { ...zone }]));
zoneById.get("elephant").name = "ช้าง";
zoneById.set("deer", { id: "deer", name: "เก้ง", color: "#ffac82" });
const modelId = (id) => (id === "deer" ? "elephant" : id);
const scene = new T.Scene();
scene.background = new T.Color(0xdbdfde);
scene.fog = new T.FogExp2(0xdbdfde, 0.0035);
const camera = new T.PerspectiveCamera(65, 1, 0.08, 650);
camera.rotation.order = "YXZ";
let renderer;
try {
  renderer = new T.WebGLRenderer({
    antialias: true,
    powerPreference: "high-performance",
  });
} catch (error) {
  $("status").textContent = "เบราว์เซอร์ไม่สามารถเปิด WebGL ได้";
  throw error;
}
if (!renderer.capabilities.isWebGL2) { renderer.dispose(); throw new Error("WebGL 2 required"); }
renderer.setPixelRatio(
  Math.min(
    devicePixelRatio,
    matchMedia("(max-width:1000px)").matches ? 1.25 : 1.5,
  ),
);
renderer.outputColorSpace = T.SRGBColorSpace;
renderer.toneMapping = T.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.02;
$("view").append(renderer.domElement);
new ResizeObserver(() => {
  const { clientWidth: w, clientHeight: h } = $("view");
  if (!w || !h) return;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h, false);
}).observe($("view"));
const hemi=new T.HemisphereLight(0xd7eeff, 0x9b8764, 1.58);
scene.add(hemi);
const sun = new T.DirectionalLight(0xffebcc, 3.6);
sun.position.set(-80, 140, -90);

scene.add(sun, sun.target);
const art = habitat(scene),
  mobile = matchMedia("(max-width:1000px)").matches;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFShadowMap;
renderer.shadowMap.autoUpdate = false;
sun.castShadow = true;
sun.shadow.mapSize.setScalar(mobile ? 1024 : 2048);
Object.assign(sun.shadow.camera, {
  left: -64,
  right: 64,
  top: 64,
  bottom: -64,
  far: 360,
});
sun.shadow.bias = -0.00025;
sun.shadow.normalBias = 0.045;
function light(x, z) {
  sun.target.position.set(x, 0, z);
  sun.position.set(x - 86, 110, z - 65);
  renderer.shadowMap.needsUpdate = true;
}
light(52, 0);
const illustrated = new Set();
let intro = true,
  paused = false,
  local = false,
  auto = false,
  elapsed = 0,
  chapter = 0,
  time = 0,
  transition,
  ready = false;
const facts = {
  buffalo: [
    "ควายน้ำมักลงแช่ปลัก จึงมักเห็นโคลนติดอยู่ตามตัว",
    "https://animaldiversity.org/accounts/Bubalus_bubalis/",
  ],
  elephant: [
    "ปลายงวงช่วยให้ช้างหยิบจับสิ่งของได้",
    "https://animals.sandiegozoo.org/animals/elephant",
  ],
  deer: [
    "เมื่อพบผู้ล่า เก้งแดงอาจส่งเสียงคล้ายสุนัขเห่า",
    "https://animaldiversity.org/accounts/Muntiacus_muntjak/",
  ],
  crane: [
    "นกกระเรียนทั้งวัยเด็กและโตเต็มวัยเต้นด้วยการก้มและกระโดด",
    "https://animals.sandiegozoo.org/animals/crane",
  ],
  africa: [
    "ยีราฟใช้คอยาวเอื้อมกินใบอ่อนบนกิ่งสูง • ตัวอย่างสัตว์แอฟริกา",
    "https://animals.sandiegozoo.org/animals/giraffe",
  ],
};
function decorate(on) {
  art.group.visible = on;
  $("decor").textContent = on ? "ภาพจำลอง" : "As-Built";
  $("decor").setAttribute("aria-pressed", on);
  for (const state of states.values())
    state.group?.traverse((m) => {
      if (m.userData.original)
        m.material = on || (derived.visible && m.userData.droneFinish)
          ? m.userData.pretty : m.userData.original;
    });
  renderer.shadowMap.enabled = on || (derived.visible && !mobile);
  renderer.shadowMap.needsUpdate = true;
}
$("decor").onclick = () =>
  layer(derived.visible ? "survey" : art.group.visible ? "derived" : "art");
renderer.domElement.addEventListener("webglcontextlost", fail);

// Only render supplementary cells where a flat TLS sample supports the height.
const patchMaterial = new T.MeshStandardMaterial({
  color: 0x918775,
  roughness: 1,
});
const patchGeometry = new T.BoxGeometry(1.005, 0.12, 1.005);
const patches = new T.InstancedMesh(
  patchGeometry,
  patchMaterial,
  data.tls.length,
);
const matrix = new T.Matrix4();
data.tls.forEach(([x, z, h], i) =>
  patches.setMatrixAt(i, matrix.makeTranslation(x, h / 100 - 0.06, z)),
);
scene.add(patches);

const spawn = data.zones.buffalo.spawn;
const person = { x: spawn[0], y: spawn[1], z: spawn[2], zone: "buffalo" };
let yaw = -Math.PI * 0.75,
  pitch = -0.08;
const states = new Map();
const derived = reconstruct();
linePortals(derived, finish);
finishBank(derived);
scene.add(derived);
prepareR18(derived);
for (const item of derived.children)
  if (/^R18 CAD [|] (Road|Paving|Court|Apron|Planter)/.test(item.name)) finish(item.material,"stone");
const pb1Status = document.getElementById("pb1badge");
let pb1Loading=false,pb1At=0,overviewTicket=null,pb1FarPending=false;
function locateTicket(asset){
  const assembly = asset.getObjectByName("PB1_BUILDING_R18");
  if (!assembly || !assembly.userData.already_placed || assembly.userData.pb1_profile !== "R18_ASIA_RAW")
    throw Error("Missing PB1 R18 parent");
  const anchor = new T.Group();
  anchor.name = "PB1 R18 | E0 687400 N0 1550150";
  anchor.position.set(100,0,-50);
  anchor.add(asset);
  asset.traverse(o => {
    if (!o.isMesh) return;
    o.receiveShadow = true;
    o.castShadow = !o.material.transparent;
    if (o.material.map) o.material.map.anisotropy = 4;
  });
  return anchor;
}
function clearOverviewTicket(){
 if(!overviewTicket)return;
 derived.remove(overviewTicket);
 overviewTicket.traverse(o=>{if(o.isMesh){o.geometry.dispose();o.material.dispose()}});
 overviewTicket=null;
}
async function farTicket(){
 if(pb1Status.dataset.ready||pb1FarPending||overviewTicket||pb1Loading)return;
 pb1FarPending=true;
 try{
  const asset=await new PB1Loader().loadAsync("./mb-plan/r18-overview.glb");
  overviewTicket=locateTicket(asset.scene);
  if(pb1Status.dataset.ready){clearOverviewTicket();return}
  derived.add(overviewTicket);
  pb1Status.dataset.preview="1";renderer.shadowMap.needsUpdate=true;
 }catch(e){console.warn(e);ensureTicket()}
 finally{pb1FarPending=false}
}
function ensureTicket(){
 if(pb1Status.dataset.ready||pb1Loading||performance.now()<pb1At)return;
 pb1Loading=true;pb1Status.hidden=false;pb1Status.textContent="กำลังเปิดอาคารขายบัตร R18…";
 new PB1Loader().loadAsync("./PB1_BUILDING_R18_Web.glb").then(({scene:asset})=>{
  const anchor=locateTicket(asset);
  clearOverviewTicket();delete pb1Status.dataset.preview;
  derived.add(anchor);anchor.updateMatrixWorld(true);renderer.shadowMap.needsUpdate=true;
  pb1Status.hidden=true;pb1Status.dataset.ready="true";
 }).catch(e=>{
    console.warn("PB1",e);pb1At=performance.now()+12000;
    pb1Status.textContent="เปิดอาคารขายบัตรไม่ได้ · ลองใหม่";
    pb1Status.style.pointerEvents="auto";pb1Status.style.cursor="pointer";
 }).finally(()=>{pb1Loading=false});
}
pb1Status.hidden=true;
pb1Status.onclick=()=>{pb1At=0;ensureTicket()};
const external = () => !!shot && ['17','18','19','21','22','23','24','25','26','R','S','F','K','L','M','J','B','C','A'].includes(shot.n);
const ticketCenter=new T.Vector3(130,2,-80);
const tickets = () => !!shot && ['18','19','21','22','23','24','25','26'].includes(shot.n);
const placemarks=[
 ['18','PB1',130,-80],['J','PA',201,-198],['L','PB2',185,36]
];
function entranceWalk(){
 if(!tickets())return;
 if(shot.n==='26'){playing=!playing;return}
 $('angles').value='26';$('angles').dispatchEvent(new Event('change'));
}

const lighting=evening(scene,renderer,derived,sun,hemi,mobile);
const garden = gardens(derived,plantingLevel);
scene.add(garden.root);
const drawSurvey = drawingOverlay(scene);
let shot = null,
  showDrawing = false;
// Reframed on observed subjects. Angles use DJI gimbal tags, not a camera solve.
// Keep raw photo and telemetry files off the public site.
const looks = {
  D53:["deer", 5.9, 1.82, 80.5, 13.24052, 4.746197, 7.009736],
  D70:["deer", 31.94, 0.91, 86.72, -38.483437, 19.962854, 3.778439],
  D02:["deer", 28.2, 2.1, 80.5, -49.6859, 1.32366, 4.328972],
  D04:["deer", 20.1, 2.45, 29.1, -57.449997, 40.427328, 7.324787],
  S2:["elephant", 64, 1.65, 137, 158.376804, 8.103049, 24.12136],
  D1:["elephant", 65, -0.25, 145.4, 122.195734, 25.54616, 7.072659],
  C01:["crane", 47, 2.1, 290, -18.434949, 59.876217, 12.601984],
  C02:["crane", 16.6, 3.7, 288.4, -146.309932, 21.067107, 6.954854],
  P:["africa", 172, 0, 107.7, 0, 21, 11.8],
  Q:["africa", 139, 0, 105, 60, 26.01, 18.31179],
  T:["africa", 155.552, 1.7, 120.048, 180, 21.8014, 5.38516],
  U:["africa", 160.2, 2, 158.31, -4.9218, 6.12133, 9.37785],
  Z0:["buffalo", 43, 0, 5, -31.86597769360368, 41.09620551386191, 50.87282968343711],Z1:["buffalo", 53, 0, 22, 144, 17, 15],Z2:["buffalo", 67, 1, 30, 146.30993247402023, 6.330509401162716, 15.961754289551008],Z3:["deer", 21, 2, 43, -34.99202019855866, 45.29599822347156, 45.8107410985677],Z4:["deer", 10, 4, 29, -45.0, 2.381817284751597, 21.174928571308097],Z5:["deer", 27, 3, 77, -109.98310652189998, 16.647989156271958, 21.501553432252283],Z6:["elephant", 55, 3, 120, -43.31531568210371, 40.44158622471212, 55.6212908875729],Z7:["elephant", 62, 4, 131, -41.82016988013577, 15.35294889462336, 23.265975156868024],Z8:["elephant", 49, 5, 108, -135.0, 18.405179607117567, 22.297192648403072],Z9:["crane", 13, 2, 286, -53.36588612403259, 40.83325510038653, 56.52587372168607],Z10:["crane", 17, 2, 256, -45.0, 5.051152528017927, 19.989757377216964],Z11:["crane", 7, 4, 293, -49.899092453787766, 11.381116902034424, 22.297192648403072], W:["africa",169,3.6,88,-166,33,46], V:["africa",171,1.8,125,171.87,15.79,14.7],
  26: ["africa",130,2,-80,-153.06,16,88],
  A: ["buffalo", 106, 1, -4, 76, 37, 24],
  C: ["crane", 57, 3.4, 419, 8, 9, 26],
  E: ["elephant", 70, 0.3, 194, 129, 32, 29],
  // Calibrated for 16:9 using correspondences in DJI 0374 and 0372.
  R: ["africa",197.097603,1,-170.347485,26.974131,49.625729,91.995966],
  S: ["africa",167.227604,9,43.301537,70.671407,40.773985,105.393444],
  M: ["africa", 201, 11, -198, -93, 15, 68],
  J: ["africa", 201.67, 17, -198.38, 12, 18, 74],
  K: ["africa", 193, 8, -181, 20, 23, 82],
  L: ["africa", 185, 8, 36, 53, 30, 88],
  H: ["africa", 142, 4, 115, 265, 28, 22],
  N: ["africa", 168, 7, 84, 90, 60, 40],
  G: ["africa", 148, 3, 104, 200, 28, 24],
  F: ["africa", 185, 11, 36, 215, 49, 87],
  D: ["africa", 189, 3, 179, 134, 35, 32],
  B: ["crane", 48, 2, 389, 53, 37, 43],
  17: ["africa", 187, 6, 35, 47.9, 45.5, 86],
  18: ["africa",130,2,-80,-153.06,16,88],
  19: ["africa",131,1,-78,0,90,96],
  21: ["africa",119,.6,-84,-63,4,10],
  22: ["africa",115,.6,-92,-147,3,10],
  23: ["africa",146,.1,-71.6,116,4,10],
  24: ["africa",125,3,-75,-140,28,94],
  25: ["africa",130,0,-76,180,90,102],
  20: ["crane", 43, 3, 316, 42.8, 45.8, 91],
};
$("angles").onchange = (e) => {
  const n = e.target.value;
  if (!n) {
    showSite();
    return;
  }
  const [zone, x, y, z, a, p, d] = looks[n];
  if(!derived.visible&&["26","M","18","19","21","22","23","24","25","R","S","J","K","L","17","F"].includes(n))layer("derived");
  visit(zone);
  shot = { n, x, y, z, d };
  light(x,z);
  if(derived.visible&&tickets())ensureTicket();
  if(n==="26")startFeet();
  updateActions();
  if (n === "M") lighting.switchLight(true);
  fold(false);
  $("angles").value = n;
  tilt = T.MathUtils.degToRad(90 - p);
  azimuth = -T.MathUtils.degToRad(a);
  setLevel(8);
};
$("cadToggle").onclick = () => {
  showDrawing = !showDrawing;
  $("cadToggle").setAttribute("aria-pressed", showDrawing);
  if (showDrawing && level < 3) showSite();
};
let planted = true;
$("plants").onclick = () => {
  planted = !planted;
  $("plants").setAttribute("aria-pressed", planted);
  $("plants").textContent = planted ? "ภูมิทัศน์จำลอง ✓" : "เพิ่มภูมิทัศน์จำลอง";
};
// December aerial review and 20 cm height bands from the tree meshes.
// Presentation-only horizontal scales and azimuth. Keep trunk origin and height.
function layer(mode) {
  if(mode!=="derived"&&external()){playing=false;showSite()}

  derived.visible = mode === "derived";
  $("plants").hidden = !derived.visible;
  $("planTools").hidden = false;
  $("cadToggle").hidden = !derived.visible;
  for (const state of states.values())
    if (state.group) syncProxies(state.group, derived.visible);
  const africa = states.get("africa")?.group;
  if (africa) {
    separateTrees(africa, mode !== "survey");
    closeRocks(africa, mode !== "survey");
  }
  decorate(mode === "art");
  $("decor").textContent = derived.visible
    ? "ผังรวม 3D"
    : mode === "art"
      ? "สัตว์จำลอง"
      : "As-Built";
  $("decor").setAttribute("aria-pressed",mode!=="survey");
  $("decor").title = "สลับผังรวม 3D / ข้อมูลสำรวจเดิม / สัตว์จำลอง";
  $("decor").dataset.layer = mode;
}
layer("derived");
for (const zone of zones) {
  states.set(zone.id, {});
}
for (const id of Object.keys(data.zones)) {
  $("destination").add(new Option(zoneById.get(id).name, id));
}
$("destination").value = "deer";

function stream(now) {
  const current = modelId(person.zone);
  const distances = new Map();
  for (const [id, area] of Object.entries(data.zones)) {
    const [x0, z0, x1, z1] = area.bounds;
    const distance = Math.hypot(
      Math.max(x0 - person.x, 0, person.x - x1),
      Math.max(z0 - person.z, 0, person.z - z1),
    );
    const model = modelId(id);
    distances.set(model, Math.min(distances.get(model) ?? Infinity, distance));
  }
  const nearby = zones
    .filter(
      ({ id }) =>
        id !== current && distances.get(id) <= (states.get(id).group ? 60 : 36),
    )
    .sort((a, b) => distances.get(a.id) - distances.get(b.id));
  const wanted =
    intro && time < 6
      ? new Set(["buffalo"])
      : intro || (orbit&&!local) || external() || auto || (transition&&states.get("crane")?.group&&states.get("africa")?.group) || (local&&level<5)
        ? new Set(zones.map((z) => z.id))
        : new Set([current, nearby[0]?.id]);
  let pending = [...states.values()].filter((s) => s.request).length;
  for (const zone of [...zones].sort(
    (a, b) => Number(b.id === current) - Number(a.id === current),
  )) {
    const state = states.get(zone.id);
    const fullDeck=zone.id==="crane"&&(derived.visible||art.group.visible);
    if (!wanted.has(zone.id)||state.fullDeck!==undefined&&state.fullDeck!==fullDeck) {
      if (state.request) {
        state.request.abort();
        state.request = null;
      }
      if (state.group) {
        scene.remove(state.group);
        dispose(state.group);
        state.group = null;
      }
      if(!wanted.has(zone.id))continue;
    }
    if (
      pending >= 2 ||
      state.group ||
      state.request ||
      (state.retry ?? 0) > now
    )
      continue;
    const request = new AbortController();
    pending++;
    state.request = request;
    state.fullDeck=fullDeck;
    const tile=fullDeck?{...zone,files:["../ut-crane/crane-standard.glb",zone.files[1]]}:zone;
    makeZone(tile, request.signal)
      .then((group) => {
        if (state.request !== request) {
          dispose(group);
          return;
        }
        group.userData.fullDeck=fullDeck;
        state.group = group;
        if(zone.id==="crane")document.body.dataset.deck=fullDeck?"R83":"source";
        state.error = false;

        group.traverse((m) => {
          if (!m.isMesh) return;
          m.castShadow = m.receiveShadow = true;
          if(fullDeck&&m.name.startsWith("CR_WALK_Deck_")){
            // Display tint only. Keep per-vertex sampled colours and the complete deck surface.
            const deck=new T.MeshStandardMaterial({side:T.DoubleSide,roughness:.95,vertexColors:true});
            finish(deck,"stone");
            const grain=deck.onBeforeCompile;
            deck.customProgramCacheKey=()=>"ut-deck";
            deck.onBeforeCompile=s=>{
              grain(s);
              s.fragmentShader=s.fragmentShader.replace("#include <color_fragment>",
              "#include <color_fragment>\ndiffuseColor.rgb=mix(vec3(.31,.227,.152),diffuseColor.rgb,.33);");
            };
            m.userData.original=m.material;m.userData.pretty=deck;m.material=deck;m.userData.droneFinish=true;
            return;
          }
          if (zone.id==="buffalo" && ["mesh_42_2","mesh_0_6"].includes(m.name)){
            const base=new T.MeshStandardMaterial({roughness:1,side:T.DoubleSide});
            finish(base,"alluvium");
            m.userData.original=m.material;m.userData.pretty=base;m.userData.droneFinish=true;
            if(derived.visible||art.group.visible)m.material=base;
            return;
          }
          if (m.material.map)
            m.material.map.anisotropy = Math.min(
              4,
              renderer.capabilities.getMaxAnisotropy(),
            );
          if (
            m.material.map ||
            m.isInstancedMesh ||
            !m.material.isMeshStandardMaterial
          )
            return;
          const mat = m.material.clone();
          if (m.material.color?.getHex() === 0x456c64) {water(mat);if(zone.id==="buffalo")m.userData.droneFinish=true;}
          else if (zone.id === "africa" && /^(THATCH__BUILT_|ROCK__|RAIL__)/.test(m.name)) {
            m.userData.droneFinish = true;
            const kind = m.name.startsWith("ROCK") ? "sandstone" :
              m.name.startsWith("RAIL") ? "timber" : "thatch";
            mat.roughness = 0.94;
            finish(mat, kind);
          } else finish(mat);

          m.userData.original = m.material;
          m.userData.pretty = mat;
          if (art.group.visible || (derived.visible && m.userData.droneFinish)) m.material = mat;
        });
        garden.bind(group);
        if(zone.id==="buffalo") for(const name of ["mesh_42_2","mesh_0_6"]){
          const surface=group.getObjectByName(name)?.userData.pretty;
          if(surface)finish(surface,"alluvium");
        }
        if (zone.id === "africa") closeRocks(group, derived.visible || art.group.visible);
        syncProxies(group, derived.visible);
        separateTrees(group, derived.visible || art.group.visible);
        scene.add(group);
        renderer.shadowMap.needsUpdate = true;
        if (!illustrated.has(zone.id)) {
          illustrated.add(zone.id);
          art.populate(zone.id, group, data);
          if (!ready) {
            ready = true;
            clearTimeout(timeoutId);
          }
        }
      })
      .catch((error) => {
        if (request.signal.aborted) return;
        console.error(error);
        state.error = true;
        state.retry = performance.now() + 5000;
      })
      .finally(() => {
        if (state.request === request) state.request = null;
      });
  }

  $("status").textContent = [...wanted].some((id) => states.get(id)?.error)
    ? "โหลดบางโซนไม่สำเร็จ กำลังลองใหม่"
    : !ready
      ? "กำลังเปิดฉาก 3D…"
      : states.get(current).request
        ? "กำลังโหลด " + zoneById.get(current).name
        : "";

  if(derived.visible){
    if(tickets()||cinema.active||(!intro&&!transition&&orbit&&!local&&camera.position.y>0&&camera.position.distanceTo(ticketCenter)<122))ensureTicket();
    else if(intro&&time>6||!intro&&orbit&&!local||external())farTicket();
  }
  pb1Status.hidden=!!pb1Status.dataset.ready||!derived.visible||!tickets();
  $("stage").dataset.loaded = [...states]
    .filter(([, state]) => state.group)
    .map(([id]) => id)
    .join(",");
}

const map = $("map"),
  ctx = map.getContext("2d");
const mx = (x) => 81 + x * .46;
const mz = (z) => 127 + z * .46;
const plan = document.createElement("canvas");
plan.width = map.width;
plan.height = map.height;
const base = plan.getContext("2d");
for (const zone of nav.surfaces) {
  base.fillStyle = zoneById.get(zone.id).color + "4d";
  for (const [x, z] of data.footprints[zone.id])
    base.fillRect(mx(x), mz(z), 1.65, 1.65);
}
for (const zone of nav.surfaces) {
  base.fillStyle = zoneById.get(zone.id).color;
  for (const [x, z] of zone.rows) base.fillRect(mx(x), mz(z), 1, 1);
}
base.font = "bold 13px system-ui";
base.lineWidth = 3;
base.strokeStyle = "#13251f";
for (const zone of nav.surfaces) {
  const [x, , z] = zone.spawn;
  const label = zoneById.get(zone.id).name;
  base.strokeText(label, mx(x) + 8, mz(z) - 6);
  base.fillStyle = "#ffffff";
  base.fillText(label, mx(x) + 8, mz(z) - 6);
}
base.fillText("N ↑", 255, 22);
for(const [,label,x,z] of placemarks){
 base.fillStyle="#efca77";base.fillRect(mx(x)-3,mz(z)-3,6,6);
 base.fillText(label,mx(x)+8,mz(z)+4);
}

function drawMap() {
  ctx.clearRect(0, 0, map.width, map.height);
  ctx.drawImage(plan, 0, 0);
  const focus=shot?.n==="26"?camera.position:shot||person;
  if(!local&&orbit&&!shot)return;
  const sx=mx(focus.x),sz=mz(focus.z);
  if(path.length){
    ctx.strokeStyle="#fff";ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(sx,sz);
    for(const p of path)ctx.lineTo(mx(p.x),mz(p.z));
    ctx.stroke();
  }
  ctx.beginPath();ctx.arc(sx,sz,6,0,Math.PI*2);
  ctx.fillStyle=shot?"#ffd276":"#fff";ctx.fill();
  ctx.strokeStyle="#134039";ctx.lineWidth=2;ctx.stroke();
  if(!shot||shot.n==="26"){
   const ahead=camera.getWorldDirection(new T.Vector3());
   ctx.beginPath();ctx.moveTo(sx,sz);ctx.lineTo(sx+14*ahead.x,sz+14*ahead.z);
   ctx.strokeStyle="#fff";ctx.stroke();
  }
}

const pressed = new Set();
let path = [],
  goal = "";
const pointers = new Map();
const explorer = $("explorer");
$("siteChecks").onchange=e=>{
 const view=e.target.value;if(!view)return;
 if(!derived.visible)layer("derived");
 $("angles").value=view;$("angles").dispatchEvent(new Event("change"));e.target.value="";
 if(mobile)expand(false);
};
const info=$("info"),summary=$("summary");
function expand(open){
  info.classList.toggle("compact",!open);
  summary.textContent=open?"−":"+";
  summary.setAttribute("aria-expanded",String(open));
  summary.title=open?"ย่อแผง":"ขยายแผง";
}
summary.onclick=()=>expand(info.classList.contains("compact"));
expand(!mobile);

const fullscreenButton = $("fullscreen");
const zoomIn = $("zoom-in"),
  zoomOut = $("zoom-out"),
  zoomReset = $("zoom-reset");
const zoomStep = 1.32;
const drone = $("drone");
let level = 0,
  flight = 0,
  orbit = false,
  azimuth = 0,
  tilt = 0;
const all = $("all");
const siteBox = new T.Box3();
for (const area of Object.values(data.zones)) {
  const [a, b, c, d] = area.bounds;
  siteBox.expandByPoint(new T.Vector3(a, 0, b));
  siteBox.expandByPoint(new T.Vector3(c, 0, d));
}
const center = new T.Vector3(),
  corner = new T.Vector3();
function frameSite() {
  if (local) {
    if (shot) {
      center.set(shot.x, shot.y, shot.z);
      if(["D53","D70","D02","D04","D1","S2","C01","C02"].includes(shot.n))return shot.d*(camera.aspect<.85&&["D04","C01","C02"].includes(shot.n)?1.45:1);
      if (["R","S"].includes(shot.n)) return shot.d * Math.max(1,1.17/camera.aspect);
      return shot.d * (mobile ? (shot.n==="V" ? 2.35 : ["J","K","L","M"].includes(shot.n) ? 1.84 : 1.45) : 1);
    }
    center.set(person.x, person.y, person.z);
    return 70;
  }
  // Fit only the surveyed districts and principal campus, excluding backdrop geometry.
  const box = siteBox.clone();
  if(derived.visible) {
    box.expandByPoint(new T.Vector3(-39,0,-242));
    box.expandByPoint(new T.Vector3(242,25,435));
  }
  box.getCenter(center);
  const inverse = new T.Quaternion()
    .setFromEuler(new T.Euler(-Math.PI / 2 + tilt, azimuth, 0, "YXZ"))
    .invert();
  let distance = 1;
  for (const x of [box.min.x, box.max.x])
    for (const y of [box.min.y, box.max.y])
      for (const z of [box.min.z, box.max.z]) {
        corner.set(x, y, z).sub(center).applyQuaternion(inverse);
        distance = Math.max(
          distance,
          corner.z +
            (1.17 *
              Math.max(
                Math.abs(corner.x) / camera.aspect,
                Math.abs(corner.y),
              )) /
              halfAngle,
        );
      }
  center.z += camera.aspect<1 ? 23 : 5;
  return distance * (camera.aspect<1 ? .985 : .98);
}
const pan = new T.Vector2();
const halfAngle = Math.tan(T.MathUtils.degToRad(camera.fov / 2));

function setLevel(value) {
  level = T.MathUtils.clamp(value, -Math.log(4) / Math.log(zoomStep), 8);
  if (Math.abs(level) < 0.001) level = 0;
  if (level < 3) {
    shot = null;
    $("angles").value = "";
    local = false;
    orbit = false;
    tilt = azimuth = 0;
  }
  if (level <= 0 || level === 8) pan.set(0, 0);

  for (const [id, on] of Object.entries({
    all: orbit && !local,
    orbit: orbit && local,
    walk: !level,
    drone: level > 0 && !orbit,
    tour: auto,
  }))
    $(id).setAttribute("aria-pressed", on);

  $("stage").classList.toggle("aerial", level >= 3);
  camera.zoom = level < 0 ? Math.pow(zoomStep, -level) : 1;
  camera.updateProjectionMatrix();
  zoomIn.disabled = shot ? shot.n==="26"||shot.d<=2 : camera.zoom >= 3.9999;
  zoomOut.disabled = shot ? shot.n==="26"||shot.d>=350 : level >= 8;

  drone.setAttribute("aria-pressed", String(level > 0 && !orbit));
  zoomReset.textContent =
    level > 0 ? "กลับพื้น" : Math.round(camera.zoom * 100) + "%";
}
function zoomBy(factor) {
  if(external()&&level>=3&&level-Math.log(factor)/Math.log(zoomStep)<3)return;
  if(external()&&shot.n==="26")return;
  if(shot&&level===8){
    shot.d=T.MathUtils.clamp(shot.d/factor,2,350);
    zoomIn.disabled=shot.d<=2;zoomOut.disabled=shot.d>=350;return;
  }
  if (auto) halt();
  setLevel(level - Math.log(factor) / Math.log(zoomStep));
}
function begin() {
  shot = null;
  $("angles").value = "";
  intro = false;
  explorer.classList.remove("intro");
  transition = {
    p: camera.position.clone(),
    q: camera.quaternion.clone(),
    t: 0,
  };
  pressed.clear();
  pan.set(0, 0);
}
function visit(zone, keep = false) {
  if (!keep) halt();
  begin();
  const [x, y, z] = data.zones[zone].spawn;
  Object.assign(person, { x, y, z, zone });
  height = y + 1.65;
  yaw = zone === "africa" ? -2.95 : zone === "deer" ? -0.78 : -Math.PI * 0.75;
  pitch = zone === "buffalo" ? -0.23 : zone === "deer" ? -0.395 : -0.08;
  local = orbit = true;
  azimuth = -0.42;
  tilt = 0.98;
  setLevel(6);
  light(x, z);
  updateActions();
  stream(performance.now());
  drawMap();
  if (mobile) fold(false);
}
function toggleDrone() {
  if(external()){
   if(shot.n==="26"){$("angles").value="19";$("angles").dispatchEvent(new Event("change"))}
   tilt=.015;azimuth=0;drone.setAttribute("aria-pressed",true);$("orbit").setAttribute("aria-pressed",false);return
  }
  halt();
  begin();
  local = true;
  orbit = false;
  tilt = azimuth = 0;
  setLevel(8);
}
function showSite() {
  fold(false);halt();
  begin();
  local = false;
  orbit = true;
  azimuth = innerWidth<innerHeight?-.11:-1.39;
  tilt = innerWidth<innerHeight?.52:.62;
  setLevel(8);
  stream(performance.now());
}
function fold(open) {
  $("panel").hidden = !open;
  $("fold").textContent = open ? "แผนที่ย่อ −" : "แผนที่ +";
  $("fold").setAttribute("aria-expanded", open);
}
fold(!mobile);
$("fold").onclick = () => fold($("panel").hidden);
$("home").onclick = () => {
  halt();
  visit("buffalo");
  intro = true;
  explorer.classList.add("intro");
  time = 0;
};
$("pause").onclick = () => {
  paused = !paused;
  $("pause").textContent = paused ? "▶" : "Ⅱ";
  $("pause").setAttribute("aria-label", paused ? "เล่นต่อ" : "หยุดภาพเคลื่อนไหว");
};
$("start").onclick = showSite;

// Image-space labels only. Never project a photo pixel into the survey grid.
const photoCenters = {
  buffalo: [160, 335],
  elephant: [444, 327],
  crane: [645, 351],
  africa: [410, 112],
};
const flightDialog = $("flight"),
  sheet = $("sheet"),
  viewport = $("viewport");
for (const { id, name } of zones) {
  const [x, y] = photoCenters[id];
  const pin = document.createElement("button");
  pin.style.left = (x / 960) * 100 + "%";
  pin.style.top = (y / 449.3) * 100 + "%";
  pin.textContent = name + " ↗";
  pin.onclick = () => {
    flightDialog.close();
    layer("derived");
    visit(id);
  };
  sheet.append(pin);
}
let magnification = 1;
function sizePhoto(next) {
  const { clientWidth: w, clientHeight: h } = viewport;
  const cx = (viewport.scrollLeft + w / 2) / Math.max(w, sheet.offsetWidth);
  const cy = (viewport.scrollTop + h / 2) / Math.max(h, sheet.offsetHeight);
  magnification = Math.max(1, Math.min(8, next));
  sheet.style.width = Math.min(w, (h * 4096) / 1917) * magnification + "px";
  viewport.scrollLeft = cx * sheet.offsetWidth - w / 2;
  viewport.scrollTop = cy * sheet.offsetHeight - h / 2;
  $("less").disabled = magnification <= 1;
  $("more").disabled = magnification >= 8;
}
$("photoMap").onclick = () => {
  halt();
  pressed.clear();
  flightDialog.showModal();
  sizePhoto(1);
  if (viewport.clientWidth < 650) sizePhoto(1.21);
};
$("more").onclick = () => sizePhoto(magnification * 1.6);
$("less").onclick = () => sizePhoto(magnification / 1.6);
$("fit").onclick = () => sizePhoto(1);
$("closeFlight").onclick = () => flightDialog.close();
flightDialog.onkeydown = (e) => e.stopPropagation();
window.addEventListener("resize", () => {
  if (flightDialog.open) sizePhoto(magnification);
});
let dragPhoto;
viewport.onpointerdown = (e) => {
  if (e.pointerType !== "mouse" || e.target.closest("button")) return;
  viewport.setPointerCapture(e.pointerId);
  dragPhoto = [viewport.scrollLeft + e.clientX, viewport.scrollTop + e.clientY];
};
viewport.onpointermove = (e) => {
  if (dragPhoto && viewport.hasPointerCapture(e.pointerId))
    viewport.scrollTo(dragPhoto[0] - e.clientX, dragPhoto[1] - e.clientY);
};
viewport.onlostpointercapture = () => (dragPhoto = null);
all.onclick = showSite;
drone.onclick = toggleDrone;
$("walk").onclick = () => {
  if(external()){entranceWalk();return}
  halt();
  begin();
  setLevel(0);
};
$("orbit").onclick = () => {
  if(external()){$("angles").dispatchEvent(new Event("change"));return}
  visit(person.zone);
};
for (const b of document.querySelectorAll("button[data-zone]"))
  b.onclick = () => visit(b.dataset.zone);

// Pin anchors use the same walk-data coordinates as navigation.
const pins = zones.map(({ id, name }, i) => {
  const button = document.createElement("button");
  button.className = "pin";
  button.hidden = true;
  button.textContent = "0" + (i + 1) + "  " + name;
  button.onclick = () => visit(id);
  explorer.append(button);
  return { button, anchor: new T.Vector3(...data.zones[id].spawn) };
});
for (const [n,name,x,z] of placemarks) {
 const button=document.createElement("button");
 button.className="pin building";button.textContent=name;button.hidden=true;
 button.onclick=()=>{$("angles").value=n;$("angles").dispatchEvent(new Event("change"))};
 explorer.append(button);pins.push({button,anchor:new T.Vector3(x,5,z),building:true});
}
const projected = new T.Vector3();
function drawPins() {
  camera.updateMatrixWorld();
  for (const { button, anchor, building } of pins) {
    button.hidden = intro || !orbit || local || !!transition || (building&&!derived.visible);
    if (button.hidden) continue;
    projected.copy(anchor).project(camera);
    button.hidden =
      Math.abs(projected.x) > 0.94 ||
      Math.abs(projected.y) > 0.94 ||
      projected.z > 1;
    button.style.left = (projected.x + 1) * 50 + "%";
    button.classList.toggle("raise",!!building&&button.textContent==="PB2"&&innerWidth>innerHeight);
    button.style.top = (1 - projected.y) * 50 + "%";
  }
}
map.onclick = (e) => {
  const box = map.getBoundingClientRect();
  const x = ((e.clientX - box.left) * map.width) / box.width;
  const z = ((e.clientY - box.top) * map.height) / box.height;
  let nearest = 18,
    choice;
  for (const {
    id,
    spawn: [a, , b],
  } of nav.surfaces) {
    const d = Math.hypot(mx(a) - x, mz(b) - z);
    if (d < nearest) {
      nearest = d;
      choice = id;
    }
  }
  for(const [n,,a,b] of placemarks){
    if(Math.hypot(mx(a)-x,mz(b)-z)<nearest){
      if(!derived.visible)layer("derived");
      $("angles").value=n;$("angles").dispatchEvent(new Event('change'));return;
    }
  }
  if (choice) {
    $("destination").value = choice;
    visit(choice);
  }
};
const itinerary = ["buffalo", "deer", "elephant", "crane", "africa"];

setupRenders(
  zones,
  (id) => {
    visit(id);
    setLevel(0);
  },
  () => modelId(person.zone),
);
$("score").muted=true;
const cinema = makeCinema({
  camera,
  scene,
  art,
  person,
  data,
  nav,
  visit,
  setLevel,
  facts,
  states,
  modelId,
});
function tour(present) {
  halt();
  auto = true;
  $("stop").disabled = false;
  elapsed = chapter = 0;
  if (present) {
    if(!derived.visible)layer("derived");ensureTicket();
    explorer.classList.add("show");
    $("dissolve").hidden = false;
    cinema.start();
    if (
      !document.fullscreenElement &&
      !explorer.classList.contains("full-window")
    )
      toggleFullscreen();
  }
  if (!present) visit(itinerary[0], true);
}
$("present").onclick = () => tour(true);
$("tour").onclick = () => tour(false);
zoomIn.onclick = () => zoomBy(zoomStep);
zoomOut.onclick = () => zoomBy(1 / zoomStep);
zoomReset.onclick = $("walk").onclick;
function updateCamera(dt) {
  const matched = shot && ({J:51.872434,R:51.872434,S:42.610554,D1:54})[shot.n];
  camera.fov = matched && !intro && !cinema.active ? matched : 65;
  if (cinema.active) {
    if (cinema.running) time += dt;
    cinema.update(dt);
    return;
  }
  if (ready && (!paused || !intro)) time += dt;
  camera.far = 3200;
  if (intro) {
    $("opening").style.opacity = 1 - T.MathUtils.smoothstep(time, 5, 6.5);
    $("opening").style.transform =
      "scale(" + (1 + Math.min(time, 7) * 0.009) + ")";
    const a = 0.48 + Math.sin(time * 0.11) * 0.42;
    camera.position.set(
      56 + Math.sin(a) * 54,
      24 + Math.cos(time * 0.16) * 5,
      1 + Math.cos(a) * 54,
    );

    const phase = time % 46;
    const wide =
      T.MathUtils.smootherstep(phase, 9, 21) *
      (1 - T.MathUtils.smootherstep(phase, 29, 45));
    camera.position.lerp(
      new T.Vector3(
        10 + Math.sin(time * 0.12) * 85,
        255 / Math.min(1, camera.aspect),
        388,
      ),
      wide,
    );
    camera.lookAt(44 - 42 * wide, 2, 1 + 153 * wide);
    scene.fog.density = 0.006 - 0.005 * wide;

    camera.updateProjectionMatrix();
    return;
  }
  if (auto && states.get(modelId(person.zone)).group) {
    elapsed += dt;
    if (elapsed > 14) {
      elapsed = 0;
      chapter = (chapter + 1) % itinerary.length;
      visit(itinerary[chapter], true);
    }
    azimuth = -0.55 + elapsed * 0.095;
    tilt = 1.03;
    if (elapsed > 9 && level > 0) {
      begin();
      setLevel(0);
    }
    if (elapsed > 9) yaw += dt * 0.025;
  }
  flight = T.MathUtils.damp(flight, level, 9, dt);
  if (Math.abs(flight - level) < 0.002) flight = level;
  const value = transition ? level : flight;
  const overhead = T.MathUtils.smoothstep(value, 0, 3);
  const overview = T.MathUtils.smoothstep(value, 4, 8);
  const dist = overview > 0 ? frameSite() : 48;
  const lift =
    value <= 4
      ? 4 * value + 2 * value * value
      : T.MathUtils.lerp(48, dist, overview);
  const angle = tilt * T.MathUtils.smoothstep(value, 3, 6);
  camera.rotation.set(
    T.MathUtils.lerp(pitch, -Math.PI / 2, overhead) + angle,
    Math.atan2(Math.sin(yaw), Math.cos(yaw)) * (1 - overhead) +
      azimuth * T.MathUtils.smoothstep(value, 3, 6),
    0,
    "YXZ",
  );
  camera.position.set(
    T.MathUtils.lerp(person.x, center.x, overview) + pan.x * overhead,
    T.MathUtils.lerp(height, center.y, overview),
    T.MathUtils.lerp(person.z, center.z, overview) + pan.y * overhead,
  );
  if (value >= 3) camera.translateZ(lift);
  else camera.position.y += lift;
  if (transition) {
    transition.t += dt;
    const f = T.MathUtils.smootherstep(transition.t, 0, 1.8);
    const distance = transition.p.distanceTo(camera.position);
    camera.position.lerp(transition.p, 1 - f);
    camera.position.y += Math.min(85, distance * 0.28) * Math.sin(Math.PI * f);
    camera.quaternion.slerp(transition.q, 1 - f);
    if (f === 1) transition = null;
  }
  camera.updateProjectionMatrix();
  scene.fog.density = 0.004 * Math.min(1, 60 / Math.max(1, camera.position.y));
}

function updateFullscreenButton() {
  const active =
    document.fullscreenElement === explorer ||
    explorer.classList.contains("full-window");
  const label = active ? "ออกจากเต็มจอ" : "เต็มจอ";
  fullscreenButton.setAttribute("aria-pressed", String(active));
  fullscreenButton.querySelector("span").textContent = label;
  fullscreenButton.title = label + " (F)";
}
function setFullWindow(active) {
  explorer.classList.toggle("full-window", active);
  document.body.classList.toggle("full-window", active);
  updateFullscreenButton();
}
async function toggleFullscreen() {
  if (explorer.classList.contains("full-window")) {
    setFullWindow(false);
  } else if (document.fullscreenElement === explorer) {
    await document.exitFullscreen();
  } else {
    if (document.fullscreenEnabled && explorer.requestFullscreen) {
      try {
        await explorer.requestFullscreen();
        return;
      } catch {
        // Embedded or mobile browsers may decline native fullscreen.
      }
    }
    setFullWindow(true);
  }
}
fullscreenButton.onclick = toggleFullscreen;
document.addEventListener("fullscreenchange", updateFullscreenButton);
function halt() {
  if (cinema.active) {
    cinema.stop();
    if (
      document.fullscreenElement === explorer ||
      explorer.classList.contains("full-window")
    )
      toggleFullscreen();
    $("dissolve").hidden = true;
    transition = null;
    flight = level;
  }
  path = [];
  goal = "";
  auto = false;
  explorer.classList.remove("show");
  $("tour").setAttribute("aria-pressed", false);
  $("stop").disabled = true;
}
$("stop").onclick = () => {
  halt();
  renderer.domElement.focus({ preventScroll: true });
};
let unavailable=null;
function updateActions() {
  const destination = $("destination").value;
  const stranded=person.zone==="africa"&&destination==="africa"&&unavailable&&
    Math.hypot(unavailable.x-person.x,unavailable.z-person.z)<.15;
  const crossing = !!stranded || external() || !data.reachable[person.zone].includes(destination);

  $("guide").disabled = crossing;
  $("route").textContent =
    stranded?"ยังไม่มีเส้นทางกลับ · ใช้ไปยังจุด":external()? "เลือกจุดหมายเพื่อย้ายไปโซนเดิน" : person.zone === "africa" || destination === "africa"
      ? "ข้ามฝั่งด้วยปุ่มไปยังจุด"
      : "ยังไม่ยืนยันทางเดินโล่ง · ใช้ไปยังจุด";
  $("route").hidden = !crossing;
}
$("destination").onchange = updateActions;
$("jump").onclick = () => {
  visit($("destination").value);
  setLevel(0);
};
$("guide").onclick = () => {
  halt();
  goal = $("destination").value;
  path = (person.zone==="africa"&&goal==="africa"?africaRoute(nav,person,data.zones.africa.spawn):nav.route(person,goal))??[];
  $("stop").disabled = !path.length;
  if (!path.length) {
    $("route").textContent = "ช่วงนี้ไม่มีเส้นทางต่อเนื่อง · ใช้ไปยังจุด";
    unavailable={x:person.x,z:person.z};goal="";
    $("route").hidden = false;
    return;
  }
  setLevel(0);
  surface.focus({ preventScroll: true });
};
updateActions();
window.addEventListener("keydown", (e) => {
  const k = e.key.toLowerCase();
  if (k === "escape") {
    halt();
    if (explorer.classList.contains("full-window")) setFullWindow(false);
    return;
  }
  if (
    e.ctrlKey ||
    e.altKey ||
    e.metaKey ||
    /^(SELECT|INPUT|TEXTAREA)$/.test(e.target.tagName) ||
    e.target.isContentEditable
  )
    return;
  if (cinema.active && k !== "f") {
    if (k === " " && e.target.tagName !== "BUTTON") {
      e.preventDefault();
      $("play").click();
    }
    return;
  }
  if (intro && k !== "f") return;
  if (k === "v") {
    if (!e.repeat) showSite();
    return;
  }
  if (k === "t") {
    if (!e.repeat) toggleDrone();
    return;
  }
  if (k === "f") {
    e.preventDefault();
    if (!e.repeat) toggleFullscreen();
    return;
  }
  if (["+", "=", "-", "0"].includes(k)) {
    e.preventDefault();
    if (k === "0") $("walk").click();
    else zoomBy(k === "-" ? 1 / zoomStep : zoomStep);
    return;
  }
  if (
    ![
      "w",
      "a",
      "s",
      "d",
      "arrowup",
      "arrowdown",
      "arrowleft",
      "arrowright",
      "shift",
    ].includes(k) ||
    /^(SELECT|INPUT)$/.test(e.target.tagName)
  )
    return;
  e.preventDefault();
  halt();
  pressed.add(k);
});
window.addEventListener("keyup", (e) => pressed.delete(e.key.toLowerCase()));
window.addEventListener("blur", () => pressed.clear());
for (const button of document.querySelectorAll("[data-key]")) {
  button.onpointerdown = (e) => {
    e.preventDefault();
    halt();
    button.setPointerCapture(e.pointerId);
    pressed.add(button.dataset.key);
  };
  button.onlostpointercapture = () => pressed.delete(button.dataset.key);
  button.onpointerup = () => pressed.delete(button.dataset.key);
  button.onpointercancel = () => pressed.delete(button.dataset.key);
}
const surface = renderer.domElement;
surface.tabIndex = 0;
surface.setAttribute("aria-label", "มุมมองสามมิติ ลากเพื่อหันมอง");
surface.addEventListener(
  "wheel",
  (e) => {
    e.preventDefault();
    if (intro || auto) return;
    const unit =
      e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? surface.clientHeight : 1;
    zoomBy(Math.exp(-T.MathUtils.clamp(e.deltaY * unit, -160, 160) * 0.002));
  },
  { passive: false },
);
surface.onpointerdown = (e) => {
  if (intro || auto || e.button !== 0) return;
  pointers.set(e.pointerId, [e.clientX, e.clientY]);
  surface.setPointerCapture(e.pointerId);
};
function releasePointer(e) {
  pointers.delete(e.pointerId);
}
surface.onlostpointercapture = releasePointer;
surface.onpointercancel = releasePointer;
surface.onpointerup = releasePointer;
surface.onpointermove = (e) => {
  const previous = pointers.get(e.pointerId);
  if (!previous) return;
  const next = [e.clientX, e.clientY];
  pointers.set(e.pointerId, next);
  if (pointers.size === 2 && e.pointerType === "touch") {
    const other = [...pointers].find(([id]) => id !== e.pointerId)[1];
    const oldDistance = Math.hypot(
      previous[0] - other[0],
      previous[1] - other[1],
    );
    const newDistance = Math.hypot(next[0] - other[0], next[1] - other[1]);
    if (oldDistance > 8 && newDistance > 8) zoomBy(newDistance / oldDistance);
    return;
  }
  if (pointers.size !== 1) return;
  if (orbit && !e.shiftKey) {
    azimuth -= (next[0] - previous[0]) * 0.006;
    tilt = T.MathUtils.clamp(tilt + (next[1] - previous[1]) * 0.005, 0, 1.18);
    return;
  }
  if (level >= 3) {
    const units =
      (2 * halfAngle * Math.max(1, camera.position.y - person.y)) /
      surface.clientHeight;
    pan.x = T.MathUtils.clamp(
      pan.x - (next[0] - previous[0]) * units,
      -110,
      110,
    );
    pan.y = T.MathUtils.clamp(
      pan.y - (next[1] - previous[1]) * units,
      -160,
      160,
    );
    return;
  }
  const sensitivity = 0.005 / Math.max(1, camera.zoom);
  yaw -= (next[0] - previous[0]) * sensitivity;
  pitch = T.MathUtils.clamp(
    pitch - (next[1] - previous[1]) * sensitivity * 0.8,
    -1.05,
    1.05,
  );
};
function navigate(dt) {
  if (
    intro ||
    transition ||
    level >= 3 ||
    !states.get(modelId(person.zone)).group
  )
    return;
  if (path.length) {
    const point = path[0],
      dx = point.x - person.x,
      dz = point.z - person.z;
    const length = Math.hypot(dx, dz);
    const step = dt * 3;
    if (length <= step) {
      Object.assign(person, point);
      path.shift();
      if (!path.length) halt();
      return;
    }
    const targetYaw = Math.atan2(-dx, -dz);
    const delta = Math.atan2(
      Math.sin(targetYaw - yaw),
      Math.cos(targetYaw - yaw),
    );
    yaw += delta * Math.min(1, dt * 6);
    const fraction = step / length;
    person.x += dx * fraction;
    person.z += dz * fraction;
    person.y += (point.y - person.y) * fraction;

    return;
  }
  const walking = auto && elapsed > 10.9 && elapsed < 13.1;
  const f =
    Number(walking || pressed.has("w") || pressed.has("arrowup")) -
    Number(pressed.has("s") || pressed.has("arrowdown"));
  const r =
    Number(pressed.has("d") || pressed.has("arrowright")) -
    Number(pressed.has("a") || pressed.has("arrowleft"));
  if (!f && !r) return;
  const step =
    (dt * (walking ? 0.48 : pressed.has("shift") ? 7 : 3.7)) / Math.hypot(f, r);
  const x = person.x + (-Math.sin(yaw) * f + Math.cos(yaw) * r) * step;
  const z = person.z + (-Math.cos(yaw) * f - Math.sin(yaw) * r) * step;
  const hit = (person.zone!=="africa"||africaClear(person.x,person.z,x,z)) && nav.floor(x, z, person);
  if (hit) Object.assign(person, { x, z, y: hit.y, zone: hit.zone });
}

let last = performance.now(),
  lastStream = -1000,
  height = person.y + 1.65;

// Eye-level inspection only. This alignment is not part of the surveyed walk graph.
const trace = [[79, 177], [84, 174], [88, 171], [95.8, 167.45], [98.5, 168.18], [105.1, 171.48], [106.37, 172.65], [109.4, 179.0], [112.55, 186.05], [116, 187], [119, 185], [123, 174], [129, 161], [136, 149], [144, 139], [148, 129], [148, 121], [144, 108], [140, 99], [137.7, 93], [135, 89], [129, 85], [126, 83.6], [123.5, 83.65]];
const offsets=[0];
for(let i=1;i<trace.length;i++)offsets.push(offsets[i-1]+Math.hypot(trace[i][0]-trace[i-1][0],trace[i][1]-trace[i-1][1]));
const metres=offsets.at(-1);
const atDistance=d=>{
  let i=1;
  while(i<offsets.length-1 && offsets[i]<d)i++;
  const u=(d-offsets[i-1])/(offsets[i]-offsets[i-1]);
  return trace[i].map((v,k)=>T.MathUtils.lerp(trace[i-1][k],v,u));
};
function slope(x,n){
  return T.MathUtils.clamp(Math.min((x-108)/19,(184-x)/20,(n-79)/11,(214-x*.5-n)/44),0,1);
}
function adjustPlanting(){
  const tmp=new T.Matrix4();
  const trunks=derived.getObjectByName("West trunks");
  // Only adjust the decorative vegetation and contact shadows in this page.
  const crownBatch=scene.children.find(g=>g.children.some(o=>o.isInstancedMesh && o.count===25*trunks.count));
  if(!crownBatch)return;
  const corridor=Array.from({length:Math.ceil(metres*2)},(_,i)=>atDistance(i/2));
  for(const m of [trunks,...crownBatch.children]){
    if(!m.isInstancedMesh)continue;
    for(let i=0;i<m.count;i++){
      m.getMatrixAt(i,tmp);
      const e=tmp.elements,x=e[12],n=-e[14];
      e[13]-=1.986*slope(x,n);
      if(m.count===trunks.count*25 && i>=5*trunks.count && corridor.some(([a,b])=>
        (a-x)**2+(b-n)**2 < (a>114 && b>140 ? 51.84 : b<140 ? 23 : 8.41)))
        tmp.makeScale(0,0,0);
      m.setMatrixAt(i,tmp);
    }
    m.instanceMatrix.needsUpdate=true;m.boundingSphere=null;
  }
}
adjustPlanting();
const panel=$("footTour"),scrub=$("footDistance"),play=$("footPlay");
scrub.max=metres;
let cursor=0,playing=false;
function startFeet(){
  cursor=0;playing=true;transition=null;
}
function footCamera(dt){
  const active=shot?.n==="26" && derived.visible && !cinema.active && !intro;
  panel.hidden=!active;
  if(!active)return;
  if(playing && pb1Status.dataset.ready)cursor=Math.min(metres,cursor+dt*1.55);
  if(cursor>=metres)playing=false;
  const [x,n]=atDistance(cursor);
  const [a,b]=atDistance(cursor+2.4),[p,q]=atDistance(cursor-1.6);
  const y=.196-2.002*slope(x,n)+1.62;
  camera.position.set(x,y,-n);
  camera.lookAt(x+a-p,y-.58+.99*T.MathUtils.smoothstep(cursor,metres-6,metres),-n-b+q);
  camera.fov=70;camera.zoom=1;camera.updateProjectionMatrix();
  scrub.value=cursor;
  play.textContent=playing?"หยุด":cursor>=metres?"เริ่มใหม่":"เดินต่อ";
  $("footRead").textContent=Math.round(cursor)+" / "+Math.round(metres)+" ม.";
  $("hint").textContent="แนวตรวจจำลอง • สายตา 1.62 ม.";
  if(Math.hypot(sun.target.position.x-x,sun.target.position.z+n)>16)light(x,-n);
}
play.onclick=()=>{if(cursor>=metres)cursor=0;playing=!playing};
scrub.oninput=()=>{cursor=+scrub.value;playing=false};
$("footExit").onclick=()=>{$("angles").value="18";$("angles").dispatchEvent(new Event("change"))};
panel.onpointerdown=e=>e.stopPropagation();
panel.onwheel=e=>e.stopPropagation();


function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.12, (now - last) / 1000);
  last = now;
  if ($("gallery").open || $("flight").open) return;
  if (!cinema.active) navigate(dt);
  scene.background.setHex(
    derived.visible && !intro && !local && orbit && !cinema.active
      ? 0x193633
      : 0xdbdfde,
  );
  if (now - lastStream > 230) {
    stream(now);
    drawMap();
    lastStream = now;

    const id = person.zone;
    const [x, , z] = data.zones[id].spawn;
    const near = Math.hypot(x - person.x, z - person.z) < 24;
    const remote=external();
    const overview=orbit&&!local&&!shot;
    document.body.dataset.layer=$("decor").dataset.layer;
    $("walk").disabled=remote&&!tickets();
    $("walk").textContent=tickets()?"เดินจากลาน":"เดิน";
    zoomReset.disabled=remote&&!tickets();
    if(remote)zoomReset.textContent=tickets()?"เดินจากลาน":"นอกทางเดิน";
    document.body.classList.toggle("overview",overview&&!intro);
    document.body.classList.toggle("buffaloView",id==="buffalo"&&!overview&&!intro);
    $("position").textContent = remote ? (derived.visible ? (tickets()?"R18 · ระดับรอตรวจหมุด":"มุมจำลอง · นอกแนวเดิน") : "ผังเดิม · ไม่มีข้อมูลครบในมุมนี้")
      : overview ? (derived.visible?"R18　/　R83 + 8.3":"ผังสำรวจเดิม") : derived.visible
      ? id==="buffalo"?"HAE04　/　ผิวจำลอง":id==="africa"?"HFE07　/　v8.3":"HAE01　/　R83"
      : art.group.visible
        ? "ภาพประกอบจำลอง"
        : shot?"As-Built · โซนสำรวจเดิม":"As-Built • " + person.y.toFixed(2) + " ม.";
    $("place").textContent = shot
      ? ({ D53:"เก้ง · ศาลา D-R053",D70:"เก้ง · ผนัง D-R070",D02:"เก้ง · ทางลอด D02",D04:"เก้ง · สะพาน 04",S2:"ช้าง · ทางลาด S2",D1:"ช้าง · พื้น D1",C01:"นกกระเรียน · ทางเดิน",C02:"นกกระเรียน · รอยต่อหิน",P:"แอฟริกา · ริมบ่อ",Q:"แอฟริกา · ตลิ่ง",T:"แอฟริกา · หิน R014",U:"แอฟริกา · ใต้ซุ้ม",Z0:"ควายน้ำ · ภาพรวม",Z1:"ควายน้ำ · แนวหิน",Z2:"ควายน้ำ · มุมเฉียง",Z3:"เก้ง · ภาพรวม",Z4:"เก้ง · แนวหิน",Z5:"เก้ง · มุมเฉียง",Z6:"ช้าง · ภาพรวม",Z7:"ช้าง · แนวหิน",Z8:"ช้าง · มุมเฉียง",Z9:"นกกระเรียน · ภาพรวม",Z10:"นกกระเรียน · แนวหิน",Z11:"นกกระเรียน · มุมเฉียง",W:"แอฟริกา · แนวผาหิน", V:"แอฟริกา · เพิงหิน",18:"PB1 · จากลาน",19:"PB1 · ภาพบน",21:"PB1 · ช่องขายตั๋ว",22:"PB1 · ปีกตรงข้าม",23:"PB1 · เคาน์เตอร์",24:"PB1 · ลาน R18",25:"PB1 · เทียบผัง",26:"PB1 · เดินไปเคาน์เตอร์", A: "ทางเดินริมบ่อ", B: "สะพานโค้ง", C: "ชานริมน้ำ", D: "ซุ้มหินคู่", E: "แนวขอบบ่อ", F: "หลังคารัศมี", N: "แอฟริกา · ยอดหิน", G: "ซุ้มหินริมน้ำ", H: "ศาลามุงจาก", J: "PA · มุมเต็มยอด", K: "สะพานสู่ลาน", L: "อาคารทรงกลม", M: "แสงสุดท้ายริมบ่อ", R:"หลังคาแดง · 0374", S:"อาคารกลม · 0372" }[shot.n] ??
        "มุมโดรน " + shot.n + " • จำลอง")
      : orbit && !local
        ? "ผังรวมสวนสัตว์"
        : zoneById.get(id).name;
    $("zoneRender").hidden = !!shot || (orbit && !local);
    $("fact").hidden = !!shot || !near || (orbit && !local);
    $("fact").textContent = facts[id][0] + " ↗";
    $("fact").href = facts[id][1];
    $("hint").textContent =
      level >= 3
        ? orbit
          ? "ลากเพื่อหมุน • เลื่อนเพื่อซูม"
          : "ลากเพื่อเลื่อน • เลื่อนเพื่อซูม"
        : "WASD เพื่อเดิน • ลากเพื่อมองรอบตัว";
    document
      .querySelectorAll("[data-zone]")
      .forEach((b) =>
        b.setAttribute(
          "aria-pressed",
          !intro && !remote && (!orbit || local) && b.dataset.zone === id,
        ),
      );

    $("stage").dataset.zone = person.zone;
    if ($("stage").dataset.lastZone !== person.zone) {
      updateActions();
      $("stage").dataset.lastZone = person.zone;
    }
    if(goal)$("stop").disabled=false;
    if(!goal)updateActions();
    if(!remote&&(zoomReset.textContent.includes("ลาน")||zoomReset.textContent==="นอกทางเดิน"))zoomReset.textContent=level>0?"กลับพื้น":"100%";
    $("layerNote").hidden=!derived.visible||remote;
    const descriptions={
     elephant:"S2 · ทางลาดและดินรอบโคนต้นไม้",deer:"ศาลา · ทางลอด · สะพาน 04",
     crane:"ทางเดินเต็ม · รอยต่อหิน 42 คู่",africa:"ริมบ่อ · ซุ้มหิน · ตลิ่งจำลอง"
    };
    const quality=document.body.dataset.buffalo;
    $("layerNote").title=overview||id!=="buffalo"?"รุ่นตรวจร่วม · มีผิวจำลอง เลือก As-Built เพื่อเทียบข้อมูลต้นทาง":"ชั้นแสดงผลเกลี่ยดิน 9 จุดและปรับปลายผิวหิน 2 ชิ้น เลือก As-Built เพื่อดูต้นทาง";
    const levels=["buffalo","elephant","deer","crane","rocks"].filter(k=>document.body.dataset[k]&&document.body.dataset[k]!=="source"&&(k!=="rocks"||document.body.dataset.banks==="8.3")).length;
    document.body.dataset.regions=levels;
    $("layerNote").textContent=overview?(levels===5?"4 โซน · 5 พื้นที่จัดแสดง":"ชั้นผิวปรับปรุง "+levels+" / 5 · แสดงพื้นเดิมระหว่างโหลด"):id!=="buffalo"?([undefined,"source"].includes(document.body.dataset[id==="africa"?"rocks":id])?"กำลังแสดงชั้นเดิม":descriptions[id]):quality==="near"||quality==="mid"?"R83 · ผิวจำลอง　น้ำ −1.12 ม.":quality==="far"?"ผิว R83 · ภาพรวม":"กำลังแสดงผิวเดิม";
  }
  height = T.MathUtils.lerp(height, person.y + 1.65, Math.min(1, dt * 12));
  updateCamera(dt);
  const detail=(!intro&&(!orbit||local)&&!external()&&!transition)||cinema.active;
  // At site scale compose each review surface only after its own matching LOD is ready.
  const overviewMode=orbit&&!local&&!intro&&!cinema.active&&!transition;
  renderAsia(scene,states,camera,renderer,derived.visible||art.group.visible,mobile,detail?person.zone:overviewMode?"overview":null);

  renderRocks(scene,states.get("africa")?.group,camera,renderer,derived.visible||art.group.visible,mobile,detail&&person.zone==="africa",derived.visible,overviewMode); drawPins();
  art.update(time, camera);
  const district=!!shot && ["J","K","L","M","R","S","18","19","21","22","23","24","25","26"].includes(shot.n);
  garden.update(
    camera,
    derived.visible && planted,
    !intro && !local && orbit && !cinema.active,
    lighting.enabled || district,
  );
  const tracing =
    derived.visible &&
    showDrawing &&
    level >= 3 &&
    !intro &&
    !cinema.active &&
    !auto;
  $("cadKey").hidden = !tracing;
  footCamera(dt);
  camera.updateMatrixWorld();
  lighting.update(camera,time,derived.visible && !intro && !cinema.active,planted,district,detail&&person.zone!=="africa"&&!mobile);
  drawSurvey(camera, tracing);
  renderer.render(scene, camera);
  if (cinema.active) cinema.afterRender(renderer.domElement);
}
if ((new URLSearchParams(location.search).get("view")||"all") === "all") {
  showSite();
  flight = 8;
  transition = null;
}
requestAnimationFrame(frame);
const preset = new Map([...Object.keys(looks).map(id=>[id,id]),["D53", "D53"],["D70", "D70"],["D02", "D02"],["D04", "D04"],["S2", "S2"],["D1", "D1"],["C01", "C01"],["C02", "C02"],["P", "P"],["Q", "Q"],["T", "T"],["U", "U"],[ "pool","P" ],["lake","Q"],["tree","T"],["archbase","U"],["Z0","Z0"],["Z1","Z1"],["Z2","Z2"],["Z3","Z3"],["Z4","Z4"],["Z5","Z5"],["Z6","Z6"],["Z7","Z7"],["Z8","Z8"],["Z9","Z9"],["Z10","Z10"],["Z11","Z11"],["walk-pb1","26"],["ticket","18"],["pb1top","19"],["desks","21"],["wing","22"],["counter","23"],["court","24"],["compare","25"],["cliffs","W"],["cave","V"],["rocks","N"],["asia","A"],["landing","C"],["0374","R"],["0372","S"],["pavilion","J"],["bridge","K"],["rotunda","L"],["sunset","M"],["lagoon","G"],["shelter","H"],["arches","D"],["shore","E"],["radial","F"]]).get(new URLSearchParams(location.search).get("view") || "all");
if(new URLSearchParams(location.search).get("view")==="buffalo-walk"){
 visit("buffalo");$("walk").click();flight=0;transition=null;
}
if (preset) {
  if (new URLSearchParams(location.search).get("light") === "sunset") lighting.switchLight(true);
  $("angles").value = preset;
  $("angles").dispatchEvent(new Event("change"));
  flight = 8;
  transition = null;
}

if (new URLSearchParams(location.search).get("view") === "rockwalk") {
  const cell = data.zones.africa.rows.find(([x,z]) => x === 145 && z === 106);
  if (cell) {
    visit("africa");
    $("walk").click();
    Object.assign(person, {x:cell[0], y:cell[2]/100, z:cell[1]});
    height = person.y + 1.65;
    yaw = 0;
    pitch = Math.atan2(2.5-height,7);
    flight = 0;
    transition = null;
  }
}
