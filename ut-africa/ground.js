import { loadFile, dispose } from "../models.js?r24";
import { finish } from "../landscape.js?rock24";
import { water } from "../habitat.js?r23";

// Reconcile the legacy GLB with the v6–v7d archives in Africa v8.2. Twelve
// partially trimmed objects have replacements in AF82_Trim. Other listed
// objects were retired entirely. Do not hide anything until decoding succeeds.
const replaced = new Set([
  "MEMBER__MEMBERS_FromScan",
  ...["080","089","109","125","129","150","156","168","182","183","198","203",
    "225","227","230","231","255","257","260","262","268","270","285","286",
    "124","018","043","191","194","222","264"].map(id => "BUILT__BUILT_" + id),
  ...["029","045","047","060","066","069","080","115","150","154","168","174",
    "038","118","127","149","180","183","221","262","263","049"].map(id => "ROCK__ROCK_" + id),
]);
const required = ["Ground", "Infill", "LakeTie", "ArchFloor", "Margin", "Frames", "Trim", "PondWall", "PondBank",
  "PondPaving", "PondStones", "Pool", "Yard"];
const states = new WeakMap();
let backdrop;

export function finishBank(derived) {
  // Recess the drone-only background beneath the +0.09 m yard pond.
  // Use a separate geometry so streaming out or failing to load the new
  // ground restores the complete old site, including its normals.
  const site = derived.getObjectByName("Graded site");
  const lowered = site.geometry.clone();
  const points = lowered.attributes.position;
  for (let i = 0; i < points.count; i++) {
    const x = points.getX(i), z = points.getZ(i);
    const distance = Math.hypot(Math.max(176 - x, x - 189, 0), Math.max(139.7 - z, z - 151.6, 0));
    if (distance < 4.5) {
      const blend = Math.min(1, (4.5 - distance) / 2.3);
      const y = points.getY(i);
      points.setY(i, y + (Math.min(y, -.32) - y) * blend);
    }
  }
  lowered.computeVertexNormals();
  backdrop = { site, source: site.geometry, lowered };
  const bank = derived.getObjectByName("Africa • landward bank");
  const bankMat = finish(bank.material, "alluvium");
  const slope = derived.getObjectByName("Shore slope");
  // Use the same granular earth finish on both sides of this bank only.
  // The shoreline ribbon has two triangles per segment in crest order.
  const g = slope.geometry, p = g.attributes.position;
  const lip = bank.geometry.attributes.position;
  const start = Array.from({length: p.count / 2}, (_, i) => i + p.count / 2)
    .find(i => p.getX(i) === lip.getX(0) && p.getZ(i) === lip.getZ(0));
  if (start === undefined) return;
  const first = (start - p.count / 2) * 6, count = (lip.count / 2 - 1) * 6;
  g.addGroup(0, first, 0);
  g.addGroup(first, count, 1);
  g.addGroup(first + count, g.index.count - first - count, 0);
  slope.material = [slope.material, bankMat];
}

export function replacedCrown(id) {
  return replaced.has("ROCK__ROCK_" + id);
}

async function prepare(group, state) {
  let layer;
  try {
    layer = await loadFile("../ut-africa/banks-v82.glb");
    if (!group.parent) return dispose(layer);
    const parts = required.map(name => {
      const parent = layer.getObjectByName("AF82_" + name);
      const mesh = parent?.isMesh ? parent : parent?.children.find(o => o.isMesh);
      if (!mesh?.geometry.index?.count) throw Error("Missing Africa surface " + name);
      return [name, mesh];
    });
    const pool = group.getObjectByName("WATER_POOL__WATER_measured_m0_90");
    if (!pool) throw Error("Missing source pool");
    group.traverse(o => {
      if (o === pool || replaced.has(o.name) || o.name.startsWith("GROUND__GROUND_T_"))
        state.originals.push([o, o.visible]);
    });
    const earth = parts[0][1].material;
    const silt = earth.clone();
    finish(earth, "stone");
    finish(silt, "alluvium");
    const surface = pool.userData.original.clone();
    water(surface);
    for (const [name, mesh] of parts) {
      const level = name === "Pool" ? -.90 : name === "Yard" ? .09 : null;
      mesh.receiveShadow = true;
      mesh.castShadow = level === null;
      if (level !== null) {
        // Correct millimetre-scale quantization of the horizontal planes.
        // Preserve the recessed rim under the bank.
        mesh.geometry.computeBoundingBox();
        mesh.position.y = level - mesh.geometry.boundingBox.max.y * mesh.scale.y;
        mesh.material = surface;
      } else {
        mesh.material = name === "LakeTie" ? silt : earth;
      }
    }
    layer.name = "Africa • v8.2 terrain";
    layer.visible = false;
    group.add(layer);
    state.layer = layer;
  } catch (error) {
    if (layer) dispose(layer);
    state.retryAt = performance.now() + 20000;
    console.warn("Africa terrain unavailable, retaining original tiles", error);
  }
}

// Keep the legacy meshes active until the entire replacement has decoded.
// The layer belongs to its streaming group and is disposed with that group.
export function updateGround(group, enabled, renderer) {
  let state = states.get(group);
  if (group && enabled && (!state || performance.now() >= state.retryAt)) {
    state = { originals: [] };
    states.set(group, state);
    prepare(group, state);
  }
  if (backdrop)
    backdrop.site.geometry = state?.layer && enabled ? backdrop.lowered : backdrop.source;
  if (!state?.layer) return false;
  if (state.layer.visible !== enabled) {
    for (const [mesh, visible] of state.originals) mesh.visible = visible && !enabled;
    state.layer.visible = enabled;
    renderer.shadowMap.needsUpdate = true;
  }
  return enabled;
}
