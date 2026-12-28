import * as T from "three";

// Local x, elevation, -northing in metres. These are derived visual patches
// between observed rims. Keep the source scan available verbatim in survey.
const layers = new WeakMap();
export function closeRocks(group, enabled = true) {
  let layer = layers.get(group);
  if (layer) {
    layer.visible = enabled;
    return layer.userData.ready;
  }
  if (!enabled || group.name !== "africa") return;
  layer = new T.Group();
  layer.name = "Africa • inferred rock crowns";
  layers.set(group, layer);
  group.add(layer);
  layer.userData.ready = load(layer, group).catch(error => {
    group.remove(layer);
    layers.delete(group);
    console.warn("Optional Africa rock crowns unavailable", error);
  });
  return layer.userData.ready;
}

async function load(layer, group) {
  const response = await fetch(new URL("./africa-rocks.bin?v=22", import.meta.url));
  if (!response.ok) throw Error(response.status);
  const data = await response.arrayBuffer();
  const view = new DataView(data);
  let offset = 0;
  function uint() {
    offset += 4;
    return view.getUint32(offset - 4, true);
  }
  function read(count, Type = Uint16Array) {
    const values = new Type(data, offset, count);
    offset += 2 * count;
    return values;
  }
  while (offset < data.byteLength) {
    const id = String(uint()).padStart(3, "0");
    const count = uint(), indices = uint();
    const geometry = new T.BufferGeometry();
    geometry.setAttribute("position", new T.BufferAttribute(Float32Array.from(read(count * 3, Int16Array), v => v * .01), 3));
    geometry.setAttribute("color", new T.BufferAttribute(read(count * 3), 3, true));
    geometry.setIndex(new T.BufferAttribute(read(indices), 1));
    geometry.computeVertexNormals();
    const scan = group.getObjectByName("ROCK__ROCK_" + id);
    if (!scan) throw Error("No matching rock " + id);
    const mesh = new T.Mesh(geometry, scan.userData.pretty || scan.material);
    mesh.name = "Inferred crown R" + id;
    mesh.castShadow = mesh.receiveShadow = true;
    layer.add(mesh);
  }
}
