import * as T from "three";
import { GLTFLoader } from "./vendor/jsm/loaders/GLTFLoader.js";
import { DRACOLoader } from "./vendor/jsm/loaders/DRACOLoader.js";
import { MeshoptDecoder } from "./vendor/jsm/libs/meshopt_decoder.module.js";

const decoder = new DRACOLoader();
decoder.setDecoderPath(
  new URL("./vendor/jsm/libs/draco/gltf/", import.meta.url).href,
);
decoder.setWorkerLimit(2);
const loader = new GLTFLoader()
  .setDRACOLoader(decoder)
  .setMeshoptDecoder(MeshoptDecoder);
const tile = (path) => new URL("./tiles/" + path, import.meta.url).href;

export async function loadFile(path, signal) {
  const url = tile(path);
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(path + " · " + response.status);
  return (
    await loader.parseAsync(
      await response.arrayBuffer(),
      url.slice(0, url.lastIndexOf("/") + 1),
    )
  ).scene;
}

async function addAfricaTrees(group, signal) {
  const lib = await loadFile("africa/trees_lib.glb", signal);
  const response = await fetch(tile("africa/trees.json"), { signal });
  if (!response.ok) throw new Error("Africa tree inventory");
  const { instances } = await response.json();
  lib.updateMatrixWorld(true);
  const byType = new Map();
  for (const tree of instances) {
    if (!byType.has(tree.lib)) byType.set(tree.lib, []);
    byType.get(tree.lib).push(tree);
  }
  const matrix = new T.Matrix4(),
    position = new T.Vector3(),
    scale = new T.Vector3();
  const rotation = new T.Quaternion(),
    up = new T.Vector3(0, 1, 0);
  lib.traverse((part) => {
    if (!part.isMesh) return;
    let parent = part;
    while (parent && !parent.name.startsWith("VAR__")) parent = parent.parent;
    const trees = byType.get(parent?.name.split("__")[1]);
    if (!trees?.length) return;
    part.material.side = T.DoubleSide;
    if (part.material.map)
      Object.assign(part.material, {
        alphaTest: 0.45,
        transparent: false,
        depthWrite: true,
      });
    const copies = new T.InstancedMesh(
      part.geometry,
      part.material,
      trees.length,
    );
    trees.forEach(({ p, r, s }, i) => {
      position.set(p[0], p[2], -p[1]);
      rotation.setFromAxisAngle(up, r);
      scale.set(s[0], s[2], s[1]);
      copies.setMatrixAt(
        i,
        matrix.compose(position, rotation, scale).multiply(part.matrixWorld),
      );
    });
    copies.userData.treeOrigins = trees.map((t) => [t.p[0], -t.p[1]]);
    copies.userData.treeIds = trees.map(t => t.info?.id);
    copies.userData.treeProfiles = trees.map(({p,info}) => [
      p[2], (info?.crown_d ?? 3) * .55, (info?.height ?? 4) * .36,
    ]);
    group.add(copies);
  });
}

export async function makeZone(zone, signal, trees = true) {
  const group = new T.Group();
  group.position.fromArray(zone.origin);
  group.name = zone.id;
  try {
    for (const path of zone.files) {
      const layer = await loadFile(path, signal);
      layer.userData.water = /(?:water|pond)\.glb$/.test(path);
      group.add(layer);
      layer.traverse((mesh) => {
        if (!mesh.isMesh) return;
        const water = layer.userData.water || mesh.name.startsWith("WATER");
        if (water)
          mesh.material = new T.MeshStandardMaterial({
            color: 0x456c64,
            roughness: 0.38,
            metalness: 0.05,
            side: T.DoubleSide,
          });
      });
    }
    if (zone.id === "africa" && trees) await addAfricaTrees(group, signal);
    group.updateMatrixWorld(true);
    return group;
  } catch (error) {
    dispose(group);
    throw error;
  }
}

export function dispose(group) {
  const geometries = new Set(),
    materials = new Set(),
    textures = new Set();
  group.traverse((object) => {
    if (!object.isMesh) return;
    geometries.add(object.geometry);
    if (object.userData.original) materials.add(object.userData.original);
    if (object.userData.pretty) materials.add(object.userData.pretty);
    for (const material of [object.material].flat()) {
      materials.add(material);
      for (const value of Object.values(material))
        if (value?.isTexture) textures.add(value);
    }
    if (object.isInstancedMesh) object.dispose();
  });
  for (const texture of textures) texture.dispose();
  for (const material of materials) material.dispose();
  for (const geometry of geometries) geometry.dispose();
}
