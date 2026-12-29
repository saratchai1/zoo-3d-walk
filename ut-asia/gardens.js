import { touchesRock } from "../rock-clearance.js";
import * as T from "three";
import { asia, africa, overhead } from "../planting.js?r18d";
import { crown, skyDome } from "../landscape.js?r18d";
import { water } from "../habitat.js?r18d";

// Landscape interpretation only. No collision surfaces or changes to navigation.
export function gardens(derived, plantingLevel) {
  const root = new T.Group(),
    sky = skyDome();
  root.name = "Planting study";
  root.add(sky);
  let seed = 914,
    distant = false;
  const limits = [];
  let omitTree = false;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const m = new T.Object3D(),
    up = new T.Vector3(0, 1, 0);
  function batch(geo, mat) {
    const entries = [];
    return {
      add(x, y, z, w, h, d, color, ry = 0, rx = 0) {
        m.position.set(x, y, z);
        m.rotation.set(rx, ry, 0, "YXZ");
        m.scale.set(w, h, d);
        m.updateMatrix();
        if (!omitTree) entries.push([m.matrix.clone(), new T.Color(color), distant]);
      },
      pole(a, b, r, color) {
        const v = b.clone().sub(a);
        m.position.copy(a).lerp(b, 0.5);
        m.scale.set(r, v.length(), r);
        m.quaternion.setFromUnitVectors(up, v.normalize());
        m.updateMatrix();
        if (!omitTree) entries.push([m.matrix.clone(), new T.Color(color), distant]);
      },
      build() {
        entries.sort((a, b) => Number(a[2]) - Number(b[2]));
        const inst = new T.InstancedMesh(geo, mat, entries.length);
        entries.forEach(([x, c], i) => {
          inst.setMatrixAt(i, x);
          inst.setColorAt(i, c);
        });
        // Fade out new planting at the eye so a trunk cannot obscure a surveyed walk cell.
        inst.material.onBeforeCompile = (shader) => {
          shader.vertexShader =
            "varying float eyeDist;\n" +
            shader.vertexShader.replace(
              "#include <project_vertex>",
              "#include <project_vertex>\neyeDist=length(mvPosition.xyz);",
            );
          shader.fragmentShader =
            "varying float eyeDist;\n" +
            shader.fragmentShader.replace(
              "#include <clipping_planes_fragment>",
              "#include <clipping_planes_fragment>\nif(eyeDist<1.75)discard;",
            );
        };
        limits.push([
          inst,
          entries.length,
          entries.filter((e) => !e[2]).length,
        ]);
        root.add(inst);
        return inst;
      },
    };
  }
  const twig = batch(
    new T.CylinderGeometry(0.8, 1, 1, 7),
    new T.MeshStandardMaterial(),
  );
  const leaf = batch(
    new T.PlaneGeometry(),
    new T.MeshBasicMaterial({
      map: crown(rand),
      alphaTest: 0.48,
      side: T.DoubleSide,
    }),
  );
  const rocks = batch(
    new T.DodecahedronGeometry(1, 0),
    new T.MeshStandardMaterial({ flatShading: true }),
  );
  const cn = document.createElement("canvas");
  cn.width = cn.height = 64;
  const ctx = cn.getContext("2d"),
    gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, "white");
  gradient.addColorStop(1, "black");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);
  const shadows = batch(
    new T.PlaneGeometry(),
    new T.MeshBasicMaterial({
      alphaMap: new T.CanvasTexture(cn),
      transparent: true,
      depthWrite: false,
      opacity: 0.52,
    }),
  );
  // A fan frond has a folded central rib and split tips.
  const fan = [],
    grass = [];
  for (let i = 0; i < 19; i++) {
    const t = (i - 9) * 0.111,
      w = Math.cos(t),
      x = Math.sin(t);
    fan.push(
      0,
      0,
      0,
      x * 0.95 - w * 0.055,
      0.25,
      0.95 * w,
      x,
      0.32,
      w,
      0,
      0,
      0,
      x,
      0.32,
      w,
      x * 0.95 + w * 0.055,
      0.25,
      0.95 * w,
    );
  }
  for (let i = 0; i < 26; i++) {
    const a = rand() * 6.28,
      x = Math.sin(a),
      z = Math.cos(a),
      r = rand() * 0.6;
    grass.push(
      x * r,
      0,
      z * r,
      x * r + 0.065 * z,
      0.02,
      z * r - 0.065 * x,
      x * (r + 0.22),
      0.38 + rand() * 0.64,
      z * (r + 0.22),
    );
  }
  function blades(array) {
    const geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.Float32BufferAttribute(array, 3));
    geo.computeVertexNormals();
    return batch(
      geo,
      new T.MeshStandardMaterial({ side: T.DoubleSide, roughness: 1 }),
    );
  }
  const frond = blades(fan),
    reed = blades(grass);
  const pick = (a) => a[Math.floor(rand() * a.length)];
  const green = [0x768342, 0x95a958, 0x526831, 0x636d32],
    bark = 0x654b32;
  const mature = [];
  for (const [group, isAsia] of [
    [asia, true],
    [africa, false],
    [overhead, true],
  ]) {
    distant = group === overhead;
    for (const [x, originalY, z, strength] of group) {
      const level = plantingLevel ? plantingLevel(x, originalY, z) : originalY;
      const y = level ?? originalY;
      if (!isAsia && ((x-190)/10)**2 + ((z-180)/11)**2 < 1) continue;
      const palm = isAsia && z < 40 && rand() < 0.55;
      const big =
        (palm || strength > 57) &&
        !mature.some(([i, j]) => (x - i) ** 2 + (z - j) ** 2 < 24);
      if (big) mature.push([x, z]);
      const height = big
        ? palm
          ? 7 + rand() * 5
          : 4.2 + rand() * 4
        : 0.8 + rand() * 1.6;
      const radius = big
        ? palm
          ? 2.5
          : 1.9 + rand() * 1.7
        : 0.65 + rand() * 0.85;
      // Consume the original random sequence even when an entire tree is omitted.
      omitTree = level === null || touchesRock(x,y,z,1.62*radius+.38,height-radius,big ? 1.26 : .5);
      shadows.add(
        x,
        y + 0.09,
        z,
        radius * 3.4,
        radius * 3.4,
        1,
        0x172008,
        0,
        -Math.PI / 2,
      );
      const base = new T.Vector3(x, y - 0.34, z),
        top = new T.Vector3(x + 0.35 * rand(), y + height, z + 0.25);
      twig.pole(base, top, big ? 0.19 : 0.08, bark);
      // Timber braces visible in the Africa planting beds (01:05, 02:06).
      if (big && (!isAsia || z > 115 || palm)) {
        const legs = Array.from(
          { length: 4 },
          (_, k) =>
            new T.Vector3(
              x + (k < 2 ? -1 : 1) * 0.85,
              y - 0.12,
              z + (k === 0 || k === 3 ? -0.85 : 0.85),
            ),
        );
        const tie = base.clone().lerp(top, 2.25 / (height + 0.34));
        for (let k = 0; k < 4; k++) {
          const a = legs[k],
            b = legs[(k + 1) % 4];
          twig.pole(a, tie, 0.045, 0x8e6546);
          twig.pole(
            a.clone().lerp(tie, 0.29),
            b.clone().lerp(tie, 0.29),
            0.048,
            0x765137,
          );
        }
      }
      if (palm) {
        for (let j = 0; j < 27; j++) {
          const a = j * 2.4,
            angle = 0.98 - j * 0.086;
          const tip = top
            .clone()
            .add(
              new T.Vector3(
                Math.sin(a) * Math.cos(angle),
                -Math.sin(angle),
                Math.cos(a) * Math.cos(angle),
              ).multiplyScalar(1.1),
            );
          twig.pole(top, tip, 0.045, 0x695328);
          frond.add(...tip.toArray(), 1.45, 1.45, 1.45, pick(green), a, angle);
        }
      } else {
        const tint = pick(
          isAsia
            ? [0xb9b5a0, 0xbac6ad, 0xd7c4ac]
            : [0xe2bc94, 0xc6b396, 0xe9cdab],
        );
        for (let j = 0; j < (big ? 5 : 3); j++) {
          const a = j * 2.4 + rand() * 0.6,
            r = radius * (j === 0 ? 0 : 0.52),
            p = top
              .clone()
              .add(new T.Vector3(r * Math.cos(a), -r * 0.52, r * Math.sin(a)));
          if (big && j) twig.pole(top.clone().lerp(base, 0.4), p, 0.092, bark);
          const size = radius * (1.7 + rand() * 0.45);
          for (let i = 0; i < 3; i++)
            leaf.add(
              ...p.toArray(),
              size,
              size * (isAsia ? 0.92 : 0.73),
              1,
              tint,
              a + i * 1.57,
              i === 2 ? 1.57 : 0.08,
            );
        }
      }
      if (isAsia || rand() < 0.3)
        for (let j = 0; j < 5; j++) {
          const a = j * 2.4,
            r = 0.25 + rand() * 0.65;
          reed.add(
            x + r * Math.sin(a),
            y - 0.12,
            z + r * Math.cos(a),
            0.72,
            0.48 + rand() * 0.72,
            0.72,
            pick(green),
            a,
          );
        }
    }
  }
  omitTree = false;
  distant = false;
  // Rock and grass pockets on the traced crest, leaving landing and crossing clear.
  const shore =
    derived.getObjectByName("Shore slope").geometry.attributes.position;
  for (let i = shore.count / 2; i < shore.count; i++) {
    const x = shore.getX(i),
      z = shore.getZ(i);
    if (z > 380 || (z > 53 && z < 77 && x > 108) || rand() < 0.32) continue;
    for (let j = 0; j < 4; j++) {
      const r = 0.16 + rand() * 0.5,
        dx = rand() * 1.2 - 0.6,
        dz = rand() * 1.2 - 0.6;
      rocks.add(
        x + dx,
        -0.07,
        z + dz,
        r * 1.3,
        r * 0.7,
        r,
        pick([0x796750, 0x998065, 0x88755c, 0x796e58]),
        rand() * 6,
      );
      if (j < 2)
        reed.add(
          x + dx,
          0.01,
          z + dz,
          0.76,
          0.46 + rand() * 0.6,
          0.74,
          pick(green),
          rand() * 6,
        );
    }
  }
  // Additional loose stones are illustrative and follow the sloping bank.
  const bank=derived.getObjectByName("Africa • landward bank").geometry.attributes.position;
  const steps=bank.count/2;
  const at=(i,f)=>new T.Vector3().fromBufferAttribute(bank,i)
    .lerp(new T.Vector3().fromBufferAttribute(bank,i+steps),f);
  let state=773;
  const roll=()=> (state=state*16807%2147483647)/2147483647;
  for(let i=1;i<steps-2;i++){
    for(let j=0;j<13;j++){
      const t=roll(),f=roll()*.87;
      const p=at(i,f).lerp(at(i+1,f),t),r=.055+.17*roll();
      rocks.add(p.x,p.y-.03,p.z,r*1.3,r*.61,r,[0x766652,0x99836c,0xaa967b][j%3],roll()*6);
      if(j%5===0&&i%4!==0)reed.add(p.x,p.y-.05,p.z,.49,.22+.39*roll(),.57,0x808047,roll()*6);
    }
  }
  const wood = 0x805633;
  for (const name of ["Bank walk", "Landing"]) {
    const edge = derived.getObjectByName(name).geometry.attributes.position;
    for (let start of [0, edge.count / 2]) {
      let prev;
      for (let i = start; i < start + edge.count / 2; i++) {
        const p = new T.Vector3().fromBufferAttribute(edge, i);
        if (
          prev &&
          prev.distanceTo(p) < 1.8 &&
          i !== start + edge.count / 2 - 1
        )
          continue;
        twig.pole(p, p.clone().addScaledVector(up, 0.93), 0.07, wood);
        if (prev)
          for (const h of [0.44, 0.87])
            twig.pole(
              prev.clone().addScaledVector(up, h),
              p.clone().addScaledVector(up, h),
              0.052,
              wood,
            );
        prev = p;
      }
    }
  }
  twig.build();
  leaf.build();
  frond.build();
  shadows.build();
  const grassMesh = reed.build(),
    stoneMesh = rocks.build();
  const active = { value: 1 };
  const terrain = derived.getObjectByName("Graded site").material.map;
  const lake = derived.getObjectByName("Lake • traced shoreline");
  const originalLake = lake.material;
  const rippledLake = originalLake.clone();
  water(rippledLake);
  const pools = new Set();
  const observed = new WeakSet();
  function bind(g) {
    g.traverse((o) => {
      const mat = o.material;
      if (!o.isMesh || o.isInstancedMesh || !mat || observed.has(mat)) return;
      // Preserve sandstone shader on the scan and its matching inferred crown.
      if (g.name === "africa" && o.name.startsWith("ROCK__")) return;
      observed.add(mat);
      if (mat.color?.getHex() === 0x456c64) {
        if (o.userData.pretty) pools.add(o);
        return;
      }
      // At altitude, feather the survey colour toward the registered terrain.
      mat.customProgramCacheKey = () => "plan-projection-v1";
      mat.onBeforeCompile = (s) => {
        s.uniforms.sitePhoto = { value: terrain };
        s.uniforms.planMix = active;
        s.vertexShader =
          "varying vec3 planPoint;\n" +
          s.vertexShader.replace(
            "#include <project_vertex>",
            "#include <project_vertex>\nplanPoint=(modelMatrix*vec4(transformed,1.)).xyz;",
          );
        s.fragmentShader =
          "varying vec3 planPoint; uniform float planMix; uniform sampler2D sitePhoto;\n" +
          s.fragmentShader.replace(
            "#include <color_fragment>",
            `#include <color_fragment>
 vec2 ij=vec2((planPoint.z+60.)*950./420.,(240.-planPoint.x)*679./300.);
 vec2 xy=mat2(.813165,-.00416855,.00416855,.813165)*ij+vec2(47.54507,-4.33082);
 vec3 aerial=texture2D(sitePhoto,vec2(xy.x/960.,1.-xy.y/533.)).rgb;
 float ratio=planMix*smoothstep(14.,140.,cameraPosition.y)*.64*(1.-smoothstep(3.,9.,planPoint.y));
 diffuseColor.rgb=mix(diffuseColor.rgb,aerial,ratio);`,
          );
      };
    });
  }
  return {
    root,
    bind,
    update(camera, enabled, wide, twilight) {
      root.visible = enabled;
      for (const [inst, all, ground] of limits)
        inst.count = camera.position.y > 13 ? all : ground;
      lake.material = enabled ? rippledLake : originalLake;
      for (const pool of pools) {
        let parent = pool;
        while (parent.parent) parent = parent.parent;
        if (!parent.isScene) {
          pools.delete(pool);
          continue;
        }
        if (derived.visible)
          pool.material = enabled
            ? pool.userData.pretty
            : pool.userData.original;
      }
      active.value = enabled ? 1 : 0;
      sky.visible = !wide && !twilight;
      sky.position.copy(camera.position);
      grassMesh.visible = stoneMesh.visible = camera.position.y < 190;
    },
  };
}
