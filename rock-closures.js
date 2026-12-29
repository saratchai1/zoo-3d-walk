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
  layer.userData.ready = Promise.all([
    load(layer, group, "./africa-rocks.bin?v=22"),
    load(layer, group, "./africa-lining.bin?v=23", true).catch(error =>
      console.warn("Optional Africa lining unavailable", error))
  ]).catch(error => {
    group.remove(layer);
    layers.delete(group);
    console.warn("Optional Africa rock crowns unavailable", error);
  });
  return layer.userData.ready;
}

async function load(layer, group, file, lining = false) {
  const response = await fetch(new URL(file, import.meta.url));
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
  // The lining uses one shared sandstone material and one draw call.
  let positions, colors, triangles, vertex = 0, index = 0;
  if (lining) {
    let vertices = 0, indices = 0;
    while (offset < data.byteLength) {
      uint();
      const n = uint(), k = uint();
      vertices += n;
      indices += k;
      offset += n * 12 + k * 2;
    }
    positions = new Float32Array(vertices * 3);
    colors = new Uint16Array(vertices * 3);
    triangles = new Uint32Array(indices);
    offset = 0;
  }
  while (offset < data.byteLength) {
    const id = String(uint()).padStart(3, "0");
    const count = uint(), indices = uint();
    if (lining) {
      const points = read(count * 3, Int16Array);
      for (let i = 0; i < points.length; i++) positions[vertex * 3 + i] = points[i] * .01;
      colors.set(read(count * 3), vertex * 3);
      for (const i of read(indices)) triangles[index++] = vertex + i;
      vertex += count;
      continue;
    }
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
  if (lining) {
    const geometry = new T.BufferGeometry();
    geometry.setAttribute("position", new T.BufferAttribute(positions, 3));
    geometry.setAttribute("color", new T.BufferAttribute(colors, 3, true));
    geometry.setIndex(new T.BufferAttribute(triangles, 1));
    geometry.computeVertexNormals();
    const scan = group.getObjectByName("ROCK__ROCK_001");
    // Draw the continuous lining slightly behind the observed facets. Only
    // depth changes, not the silhouette, world position or covered pixels.
    const source = scan.userData.pretty || scan.material;
    const backing = source.clone();
    backing.customProgramCacheKey = () => "sandstone-backing-24";
    backing.onBeforeCompile = (shader, renderer) => {
      source.onBeforeCompile(shader, renderer);
      shader.vertexShader = shader.vertexShader.replace("#include <project_vertex>", `
        #include <project_vertex>
        if (isPerspectiveMatrix(projectionMatrix) && mvPosition.z < 0.) {
          float shift = min(.165, -.21 * mvPosition.z);
          vec4 inset = projectionMatrix * vec4(mvPosition.xyz - vec3(0.,0.,shift),1.);
          gl_Position.z = inset.z * (gl_Position.w / inset.w);
        }
      `);
    };
    const mesh = new T.Mesh(geometry, backing);
    mesh.name = "Africa • inferred flank and arch lining";
    mesh.castShadow = mesh.receiveShadow = true;
    layer.add(mesh);
    // The fallback above is already closed while the signed normals stream.
    const facets = await fetch(new URL("./africa-facets.bin?v=24", import.meta.url));
    if (!facets.ok) throw Error(facets.status);
    const normals = new Int8Array(await facets.arrayBuffer());
    if (normals.length !== positions.length) throw Error("Mismatched lining normals");
    geometry.setAttribute("normal", new T.BufferAttribute(normals, 3, true));
  }
}

// Back the two independent drone arches with continuous sandstone soffits.
// The centreline and shoulder stations follow the existing portal assemblies.
export function linePortals(derived, finish) {
  // Replace the block placeholders only. Keep the stereo surfaces.
  derived.traverse(o => {
    if (o.name === "Africa sandstone portal" && o.isInstancedMesh) o.visible = false;
  });
  const material = finish(new T.MeshStandardMaterial({
    vertexColors: true, roughness: .96, side: T.DoubleSide,
  }), "sandstone");
  for (const [x,z,u,v,h] of [[196,179,188,172.5,4.95],[193,185.3,181,184.6,5.7]]) {
    const length = Math.hypot(u-x,v-z);
    const dx = (u-x)/length, dz = (v-z)/length;
    const points = [], colors = [], faces = [];
    // Sweep from grade up each support and around the lintel.
    const path = new T.CatmullRomCurve3([
      [.12,-.32],[.12,.52],[.12,.74],[.17,.84],[.30,.86],
      [.5,.86],[.70,.86],[.83,.84],[.88,.74],[.88,.52],[.88,-.32]
    ].map(([t,y])=>new T.Vector3(length*t,h*y,0)));
    const rings = 136, sides = 28;
    for (let j=0; j<=rings; j++) {
      const p = path.getPointAt(j/rings), tangent = path.getTangentAt(j/rings);
      const pier = 1-T.MathUtils.smoothstep(p.y/h,.70,.86);
      const seam = Math.pow(.5+.5*Math.cos(j*.89),8);
      for (let i=0; i<sides; i++) {
        const angle = 2*Math.PI*i/sides;
        const radius = 1+.082*Math.sin(3*angle+j*.31)+.041*Math.cos(7*angle-j*.21)-.083*seam;
        const radial = Math.cos(angle)*radius*(.80+.66*pier);
        const width = Math.sin(angle)*radius*1.39;
        const along = p.x-tangent.y*radial;
        points.push(x+dx*along-dz*width,p.y+tangent.x*radial,z+dz*along+dx*width);
        const tone = .92-.18*seam+.065*Math.sin(angle*4+j*.31);
        colors.push(.34*tone,.15*tone,.095*tone);
        if (j===rings) continue;
        const a=j*sides+i, b=j*sides+(i+1)%sides;
        faces.push(a,b,a+sides,b,b+sides,a+sides);
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute("position",new T.Float32BufferAttribute(points,3));
    g.setAttribute("color",new T.Float32BufferAttribute(colors,3));
    g.setIndex(faces);
    g.computeVertexNormals();
    const mesh = new T.Mesh(g, material);
    mesh.name="Africa • interpreted portal lining";
    mesh.castShadow=mesh.receiveShadow=true;
    derived.add(mesh);
  }
}
