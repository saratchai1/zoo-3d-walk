import { touchesRock } from "./rock-clearance.js";
import * as T from "three";

// All terrain in this file is illustrative and stays below the survey grid.
function random(seed) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}
function grain() {
  const rand = random(314),
    size = 256,
    bytes = new Uint8Array(size * size);
  for (let i = 0; i < bytes.length; i++) bytes[i] = rand() * 255;
  const tex = new T.DataTexture(bytes, size, size, T.RedFormat);
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.magFilter = T.LinearFilter;
  tex.minFilter = T.LinearMipMapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}
const noise = grain();
export function finish(mat, kind = "stone", clock) {
  mat.customProgramCacheKey = () => kind;
  mat.onBeforeCompile = (s) => {
    s.uniforms.grainTex = { value: noise };
    s.uniforms.moment = clock || { value: 0 };
    s.vertexShader =
      "varying vec3 world;\n" +
      s.vertexShader.replace(
        "#include <project_vertex>",
        `
 #include <project_vertex>
 vec4 localPoint=vec4(transformed,1.);
 #ifdef USE_INSTANCING
 localPoint=instanceMatrix*localPoint;
 #endif
 world=(modelMatrix*localPoint).xyz;
 `,
      );
    const look = {
      stone: `float fleck=texture2D(grainTex,p*.36).r;
 float grit=texture2D(grainTex,p*.075).r;
 float stain=texture2D(grainTex,p*.006).r;
 diffuseColor.rgb*=.54+.38*fleck+.27*grit+.28*stain;
 diffuseColor.rgb*=mix(vec3(.78,.82,.74),vec3(1.),smoothstep(-1.,2.,world.y));`,
      ribs: `
 float seam=fract((world.z+.34*world.x)*1.34);
 float lod=1.-smoothstep(.21,1.05,fwidth((world.z+.34*world.x)*1.34));
 diffuseColor.rgb*=.86+lod*(.37*smoothstep(.65,.98,seam)-.44*(1.-smoothstep(.0,.23,seam)));
 normal=normalize(normal+vec3(.08,0.,.03)*lod*sin(seam*6.283));`,
      patina: `
 float grainVal=texture2D(grainTex,p*.17).r;
 float blotch=texture2D(grainTex,p*.014).r;
 diffuseColor.rgb*=.52+grainVal*.55+blotch*.38;
 normal=normalize(normal+vec3(dFdx(grainVal),dFdy(grainVal),0.)*.19);`,
      courtyard: `
 float wide=texture2D(grainTex,p*.0017).r;
 float sod=texture2D(grainTex,p*.009).r;
 float speck=texture2D(grainTex,p*.125).r;
 vec3 base=mix(vec3(.027,.046,.009),vec3(.102,.124,.013),smoothstep(.08,.86,wide*.79+sod*.21));
 diffuseColor.rgb=base*(.46+.88*speck+.29*sod);
 normal=normalize(normal+vec3(dFdx(speck),dFdy(speck),0.)*.24);`,
      curtain: `
 vec3 sight=normalize(cameraPosition-world);
 vec3 reflected=reflect(-sight,inverseTransformDirection(normal,viewMatrix));
 float haze=texture2D(grainTex,reflected.xz*.027+p*.00018).r;
 float high=smoothstep(-.26,.18,reflected.y+.27*haze);
 float sheen=pow(1.-abs(dot(normal,normalize(vViewPosition))),3.);
 diffuseColor.rgb=mix(vec3(.099,.144,.115),vec3(.38,.46,.47),high)*(.72+.52*haze);
 totalEmissiveRadiance+=vec3(.27,.34,.36)*(.16+sheen)*(.38+haze);
 diffuseColor.a=clamp(.29+.49*sheen+.14*haze,.29,.9);`,
      shingle: `
 float grit=texture2D(grainTex,p*.11).r;
 float spot=texture2D(grainTex,p*.032).r;
 float band=texture2D(grainTex,p*.006).r;
 diffuseColor.rgb*=.18+.76*grit+.49*spot+.22*band;
 normal=normalize(normal+vec3(dFdx(grit),dFdy(grit),0.)*.45);`,
      tile: `
 float block=texture2D(grainTex,p*.021).r;
 diffuseColor.rgb*=.66+.36*block+.12*texture2D(grainTex,p*.19).r;`,
      alluvium: `
 float bed=texture2D(grainTex,p*.005).r;
 float grit=texture2D(grainTex,p*.094).r;
 float clay=texture2D(grainTex,p*.029).r;
 float scrub=smoothstep(.42,.75,.38*clay+.62*bed);
 vec3 silt=mix(vec3(.29,.207,.142),vec3(.128,.119,.049),scrub);
 diffuseColor.rgb=silt*(.5+.68*grit+.26*clay)*(.64+.36*smoothstep(-1.,0.,world.y));
 normal=normalize(normal+vec3(dFdx(grit),dFdy(grit),0.)*.22);`,
      sandstone: `
 // December drone palette, with a rose seam along the service building.
 float grit=texture2D(grainTex,p*.165).r;
 float sediment=texture2D(grainTex,p*.011).r;
 float stain=texture2D(grainTex,p*.0027).r;
 float heightBand=world.y+.057*world.x+.12*sin(world.z*1.2)+.16*sediment;
 float strata=sin(heightBand*8.+.34*grit);
 float fissure=1.-smoothstep(.015,.105,abs(fract(heightBand*.67)-.5));
 float rose=(1.-smoothstep(2.1,3.8,abs(world.z-85.+.18*(world.x-161.))))
            *(1.-smoothstep(7.,9.,abs(world.x-162.)));
 float lum=dot(diffuseColor.rgb,vec3(.28,.58,.14));
 vec3 clay=mix(vec3(.43,.218,.143),vec3(.46,.285,.215),smoothstep(.27,.72,stain));
 clay=mix(clay,vec3(.45,.274,.315),rose*.90);
 float bedding=texture2D(grainTex,p*.032).r;
 float relief=.63+.29*grit+.30*sediment+.18*bedding+.066*strata-.19*fissure;
 diffuseColor.rgb=clay*(.46+1.94*clamp(lum,.028,.50))*relief;
 diffuseColor.rgb*=mix(.51,1.,smoothstep(.15,2.55,world.y+.5*sediment));
 normal=normalize(normal+vec3(dFdx(relief),dFdy(relief),0.)*.46);`,
      thatch: `
 vec2 hub=world.z<117.25?vec2(143.7,112.9):vec2(138.6,121.3);
 vec2 radial=world.xz-hub;
 float a=atan(radial.y,radial.x);
 float fibre=texture2D(grainTex,vec2(a*0.95492966,world.y*.027)).r;
 float row=fract(world.y*3.2+.43*fibre);
 float l=dot(diffuseColor.rgb,vec3(.26,.58,.16));
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.2,.85,.52)*l,.57)
   *(.36+.39*fibre+.12*smoothstep(.0,.34,row));
 normal=normalize(normal+vec3(dFdx(fibre),dFdy(fibre),0.)*.22);`,
      timber: `
 float fibre=texture2D(grainTex,vec2((world.x+world.z)*.012,world.y*.25)).r;
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.096,.05,.021),.6)*(.72+.42*fibre);`,
      meadow: `float band=texture2D(grainTex,p*.0006).r;
 float turf=texture2D(grainTex,p*.007).r;
 float blade=texture2D(grainTex,p*.13).r;
 diffuseColor.rgb=mix(vec3(.028,.068,.032),vec3(.23,.265,.072),band*.65+turf*.35)*(.62+.65*blade);
 diffuseColor.rgb=mix(vec3(.21,.172,.093),diffuseColor.rgb,smoothstep(-4.15,-3.65,world.y));`,
      water: `vec2 uv=world.xz*vec2(.008,.023);
 float ripples=texture2D(grainTex,uv+vec2(.001,.002)*moment).r;
 float lightWave=texture2D(grainTex,uv*.64-vec2(.003,.001)*moment).r;
 float fresnel=pow(1.-abs(dot(normal,normalize(vViewPosition))),3.);
 vec3 tint=mix(vec3(.012,.065,.061),vec3(.06,.15,.139),texture2D(grainTex,uv*.013).r);
 diffuseColor.rgb=mix(tint,vec3(.48,.66,.82),fresnel*.8)+pow(ripples*lightWave,4.)*.75;
 normal=normalize(normal+vec3(ripples-.5,lightWave-.5,0.)*.18);`,
    };
    if (kind === "sandstone") {
      s.fragmentShader = s.fragmentShader.replace("#include <opaque_fragment>", `
        // Screen-space face orientation limits sun leaks on thin two-sided rims.
        vec3 faceWorld = normalize(cross(dFdx(world),dFdy(world)));
        float exposure = smoothstep(-.55,.64,faceWorld.y);
        vec3 indirect = reflectedLight.indirectDiffuse;
        vec3 direct = outgoingLight - indirect;
        // Keep highlight roll-off soft on the sheltered underside of R004.
        float arch = (1.-smoothstep(5.4,7.3,abs(world.x-147.)))
                   * (1.-smoothstep(2.6,4.4,abs(world.z-101.8-.71*(world.x-146.))))
                   * (1.-smoothstep(3.7,4.85,world.y));
        float sunWeight = mix(.055,.86,exposure)*mix(1.,.055,arch);
        outgoingLight = indirect + direct * sunWeight;
        outgoingLight *= 1.-.20*arch;
        #include <opaque_fragment>
      `);
    }
    s.fragmentShader =
      "uniform sampler2D grainTex; uniform float moment; varying vec3 world;\n" +
      s.fragmentShader.replace(
        "#include <normal_fragment_maps>",
        `
 #include <normal_fragment_maps>
 vec2 p=world.xz+world.y*vec2(.38,.89);
 ${look[kind]}
 `,
      );
  };
  return mat;
}
export function skyDome() {
  return new T.Mesh(
    new T.SphereGeometry(1500, 42, 24),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: { grainTex: { value: noise } },
      vertexShader:
        "varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
      fragmentShader: `varying vec3 v;uniform sampler2D grainTex;
 float f(vec2 p){return texture2D(grainTex,p).r;}
 void main(){
 vec3 d=normalize(v);
 vec2 p=d.xz/(max(0.,d.y)+.14)*.009;
 float n=.5*f(p)+.27*f(2.1*p)+.14*f(4.4*p)+.07*f(9.*p)+.04*f(p*19.);
 float h=smoothstep(-.06,.65,d.y);
 vec3 sky=mix(vec3(.95,.926,.84),vec3(.265,.53,.79),sqrt(h));
 vec3 cloud=mix(vec3(.79,.832,.876),vec3(1.,.997,.96),smoothstep(.47,.72,n));
 sky=mix(sky,cloud,smoothstep(.46,.68,n)*smoothstep(.015,.17,d.y)*.94);
 float sun=max(0.,dot(d,normalize(vec3(-.86,.7,-.65))));
 gl_FragColor=vec4(sky+vec3(1.,.84,.64)*(.32*pow(sun,16.)+pow(sun,180.)),1.);
 }`,
    }),
  );
}
// Shaded leaf clusters rendered into an alpha atlas once, then instanced in 3D.
export function crown(rand) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 384;
  const c = canvas.getContext("2d");
  for (let i = 0; i < 180; i++) {
    const a = rand() * 6.283,
      r = Math.sqrt(rand()) * 135;
    const x = 192 + Math.cos(a) * r,
      y = 192 + Math.sin(a) * r;
    const size = 15 + rand() * 34;
    const light = 0.62 - y / 600 + rand() * 0.32;
    c.fillStyle = "hsl(86 41% " + light * 31 + "%)";
    c.beginPath();
    c.arc(x, y, size * 0.62, 0, 6.284);
    c.fill();
    for (let j = 0; j < 150; j++) {
      const b = rand() * 6.28,
        d = rand() * size;
      const dy = Math.sin(b) * d;
      c.fillStyle =
        "hsl(" +
        (74 + rand() * 31) +
        " 40% " +
        (light * 46 + rand() * 21 - dy * 0.26) +
        "%)";
      c.beginPath();
      c.ellipse(
        x + Math.cos(b) * d,
        y + dy,
        1 + rand() * 5,
        1 + rand() * 2,
        b,
        0,
        6.284,
      );
      c.fill();
    }
  }
  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}
function shore(x, z) {
  const asia = Math.hypot(
    (x - 41 + Math.max(0, z - 200) * 0.18) / 76,
    (z - 144) / 234,
  );
  const east = Math.hypot((x - 186) / 68, (z - 83) / 89);
  const edge =
    Math.min(asia, east) +
    0.031 * Math.sin(0.17 * x + 0.12 * z) +
    0.037 * Math.sin(z * 0.21);
  const u = Math.abs(x - 89) / 196,
    v = Math.abs(z - 151) / 266;
  const outer =
    205 * (Math.pow(u ** 3.6 + v ** 3.6, 1 / 3.6) - 1) +
    10 * Math.sin(0.067 * x + 0.04 * z) +
    5 * Math.cos(0.123 * z - 0.03 * x) +
    3 * Math.sin(0.18 * x - 0.09 * z);
  return (
    -5.4 +
    3.8 * (1 - T.MathUtils.smoothstep(edge, 0.91, 1.18)) +
    T.MathUtils.smoothstep(outer, -24, 54) * 10 +
    T.MathUtils.smoothstep(outer, 12, 160) *
      (43 + 16 * Math.sin(x * 0.031 + z * 0.015) + 10 * Math.sin(z * 0.043)) +
    Math.sin(x * 0.27) * Math.sin(z * 0.23) * 0.24
  );
}
export function landscape(group, clock) {
  const rand = random(8723),
    sky = skyDome();
  const lake = new T.Mesh(
    new T.PlaneGeometry(2000, 2000),
    finish(new T.MeshStandardMaterial({ roughness: 0.32 }), "water", clock),
  );
  lake.rotation.x = -Math.PI / 2;
  lake.position.y = -4.2;
  const land = new T.PlaneGeometry(1500, 1500, 320, 320);
  land.rotateX(-Math.PI / 2);
  const v = land.attributes.position;
  for (let i = 0; i < v.count; i++) v.setY(i, shore(v.getX(i), v.getZ(i)));
  land.computeVertexNormals();
  const terrain = new T.Mesh(
    land,
    finish(new T.MeshStandardMaterial(), "meadow"),
  );
  terrain.receiveShadow = true;
  group.add(sky, lake, terrain);
  const trees = [],
    tmp = new T.Object3D();
  for (let i = 0; i < 7000; i++) {
    const x = rand() * 654 - 243,
      z = rand() * 800 - 250;
    const y = shore(x, z);
    if (
      y < -3.95 ||
      (x > -42 && x < 104 && z > -43 && z < 350) ||
      (x > 127 && x < 228 && z > 10 && z < 150)
    )
      continue;
    trees.push({ x, y, z, h: 5 + rand() * 12 });
  }
  // A broken green belt masks the edges of the scan without inventing paths.
  for (let i = 0; i < 2800; i++) {
    const x = rand() * 300 - 65,
      z = rand() * 420 - 55;
    const y = shore(x, z);
    const margin = Math.min(
      Math.hypot((x - 52) / 48, z / 49),
      Math.hypot((x - 50) / 55, (z - 120) / 111),
      Math.hypot((x - 18) / 63, (z - 272) / 75),
      Math.hypot((x - 177) / 52, (z - 80) / 66),
    );
    if (y < -3.8 || margin < 0.925 || margin > 1.45) continue;
    const h = 3 + rand() * 8;
    if (!touchesRock(x,y,z,h*.45,h*.34)) trees.push({ x, y, z, h });
  }
  const resolution = matchMedia("(max-width:1000px)").matches ? 3 : 5;
  const bough = new T.PlaneGeometry(1, 1, resolution, resolution);
  const points = bough.attributes.position;
  for (let i = 0; i < points.count; i++) {
    const x = points.getX(i),
      y = points.getY(i);
    points.setZ(i, 0.25 - 0.83 * (x * x + y * y) + rand() * 0.08);
  }
  bough.computeVertexNormals();
  const leaves = new T.InstancedMesh(
    bough,
    new T.MeshStandardMaterial({
      map: crown(rand),
      alphaTest: 0.39,
      side: T.DoubleSide,
      roughness: 1,
    }),
    trees.length * 3,
  );
  const trunks = new T.InstancedMesh(
    new T.CylinderGeometry(0.09, 0.18, 1, 5),
    new T.MeshStandardMaterial({ color: 0x504332 }),
    trees.length,
  );
  trees.forEach(({ x, y, z, h }, i) => {
    tmp.position.set(x, y + 0.37 * h, z);
    tmp.rotation.set(0, 0, 0);
    tmp.scale.set(1, h * 0.76, 1);
    tmp.updateMatrix();
    trunks.setMatrixAt(i, tmp.matrix);
    const angle = rand() * Math.PI,
      tint = new T.Color().setHSL(
        0.19 + rand() * 0.17,
        0.26,
        0.46 + rand() * 0.35,
      );
    for (let j = 0; j < 3; j++) {
      tmp.position.set(x, y + h * (j === 2 ? 0.83 : 0.7), z);
      tmp.rotation.set(j === 2 ? -0.95 : -0.4, angle + j * 2.35, 0, "YXZ");
      tmp.scale.set(1.05 * h, 0.93 * h, 1);
      tmp.updateMatrix();
      leaves.setMatrixAt(i * 3 + j, tmp.matrix);
      leaves.setColorAt(i * 3 + j, tint);
    }
  });
  leaves.castShadow = leaves.receiveShadow = true;
  group.add(trunks, leaves);

  // Keep the understory separate from both the scanned vegetation and the interactive grid.
  function undergrowth(root, spots, data) {
    const navCells = new Set();
    for (const key of spots)
      for (const [x, z] of data.zones[key].rows)
        for (let i = -1; i <= 1; i++)
          for (let j = -1; j <= 1; j++) navCells.add((x + i) * 4096 + z + j);
    const occupied = new Set(),
      p = new T.Vector3(),
      normal = new T.Vector3();
    const shrubs = new T.InstancedMesh(bough, leaves.material, 2100);
    let count = 0;
    root.children[0].traverse((m) => {
      if (!m.isMesh || m.material.map || m.isInstancedMesh) return;
      const attr = m.geometry.attributes;
      if (!attr.normal) return;
      const step = Math.max(1, Math.floor(attr.position.count / 3200));
      for (let i = 0; i < attr.position.count && count < 2100; i += step) {
        p.fromBufferAttribute(attr.position, i).applyMatrix4(m.matrixWorld);
        if (
          p.y < -0.6 ||
          p.y > 2.35 ||
          navCells.has(Math.round(p.x) * 4096 + Math.round(p.z))
        )
          continue;
        if (
          spots.some((k) => {
            const [x, , z] = data.zones[k].spawn;
            return Math.hypot(p.x - x, p.z - z) < 9;
          })
        )
          continue;
        normal
          .fromBufferAttribute(attr.normal, i)
          .transformDirection(m.matrixWorld);
        if (normal.y < 0.56) continue;
        const cell = Math.round(p.x / 2.8) * 4096 + Math.round(p.z / 2.8);
        if (occupied.has(cell) || rand() > 0.28) continue;
        occupied.add(cell);
        const size = 1.2 + rand() * 2.5;
        const color = new T.Color().setHSL(
          0.17 + rand() * 0.14,
          0.41,
          0.46 + rand() * 0.31,
        );
        if (spots.includes("africa") && touchesRock(p.x,p.y,p.z,size*.58,0)) continue;
        for (let j = 0; j < 3; j++) {
          tmp.position.copy(p);
          tmp.position.y += size * 0.14;
          tmp.rotation.set(-0.5, j * 2.09, 0, "YXZ");
          tmp.scale.set(size, size * 0.68, 1);
          tmp.updateMatrix();
          shrubs.setMatrixAt(count, tmp.matrix);
          shrubs.setColorAt(count++, color);
        }
      }
    });
    shrubs.count = count;
    shrubs.onBeforeRender = (_r, _s, camera) => {
      shrubs.count = camera.position.y > 135 ? 0 : count;
    };
    shrubs.castShadow = shrubs.receiveShadow = true;
    group.add(shrubs);
  }
  return { sky, undergrowth };
}
