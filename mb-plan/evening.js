import { crown, finish } from "../landscape.js?detail19";
import * as T from "three";

// The light is an illustration inspired by DJI 0065/66, not a solar ephemeris.
export function evening(scene, renderer, root, sun, hemi, mobile) {
  const pond = root.getObjectByName("Pavilion pond"),
    lake = root.getObjectByName("Lake • traced shoreline");
  finish(root.getObjectByName("West garden").material, "courtyard");
  finish(root.getObjectByName("Pavilion bank").material, "alluvium");
  for (const [name, type] of [

    ["Radial roof", "shingle"],
    ["Crescent roof","patina"],
    ["Curtain glass","curtain"],
    ["Copper tier","patina"],
    ["Folded eave","patina"],
    ["Service paving","stone"],
    ["Road shoulder","patina"],
    ["Perimeter soil","alluvium"],
    ["Rear verge","courtyard"],
    ["Rear access","stone"],
    ["Forecourt paving","stone"],
    ["Annex cap","patina"],
    ["Entry canopy","shingle"],
    ["Hall upper cladding","stone"],
    ["Garden path","stone"],
    ["Side walk","stone"],
    ["Court path","stone"],
  ])
    finish(root.getObjectByName(name).material, type);
  const shoreline = root.getObjectByName("Water margin");
  const foliage = new T.Group();
  let seed = 6603;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const atlas = crown(rand),
    trunks = root.getObjectByName("West trunks");
  for (const item of root.children)
    if (item.name === "West canopy") item.visible = false;
  const leaves = new T.InstancedMesh(
    new T.PlaneGeometry(),
    new T.MeshStandardMaterial({
      map: atlas,
      side: T.DoubleSide,
      alphaTest: 0.38,
      roughness: 1,
    }),
    trunks.count * 25,
  );
  const cn = document.createElement("canvas");
  cn.width = cn.height = 96;
  const ctx = cn.getContext("2d"),
    mask = ctx.createRadialGradient(48, 48, 0, 48, 48, 48);
  mask.addColorStop(0, "#100f09bf");
  mask.addColorStop(0.6, "#17160b66");
  mask.addColorStop(1, "#09080000");
  ctx.fillStyle = mask;
  ctx.fillRect(0, 0, 96, 96);
  const shades = new T.InstancedMesh(
    new T.PlaneGeometry(),
    new T.MeshBasicMaterial({
      map: new T.CanvasTexture(cn),
      transparent: true,
      depthWrite: false,
    }),
    trunks.count,
  );
  const m = new T.Matrix4(),
    p = new T.Vector3(),
    q = new T.Quaternion(),
    s = new T.Vector3(),
    o = new T.Object3D();
  for (let i = 0; i < trunks.count; i++) {
    trunks.getMatrixAt(i, m);
    m.decompose(p, q, s);
    o.position.set(p.x, 0.192, p.z);
    o.rotation.set(-Math.PI / 2, 0, 0);
    o.scale.set(s.y*1.69, s.y*1.69, 1);
    o.updateMatrix();
    shades.setMatrixAt(i, o.matrix);
    for (let j = 0; j < 5; j++) {
      const r = Math.min(9 + rand()*6,s.y*1.26);
      o.position.set(
        p.x + rand() * 2 - 1,
        s.y + 0.6 + rand() * 1.8,
        p.z + rand() * 2 - 1,
      );
      o.rotation.set(j > 2 ? -1.17 : -0.12, j * 1.91 + rand() * 0.31, 0, "YXZ");
      o.scale.set(r, r * 0.86, 1);
      o.updateMatrix();
      leaves.setMatrixAt(i * 5 + j, o.matrix);
      leaves.setColorAt(
        i * 5 + j,
        new T.Color().setHSL(.12+rand()*.1,.16+rand()*.29,.59+rand()*.27),
      );
    }
  }
  // Low shrubs around existing tree groups in the presentation layer.
  for (let i=0;i<trunks.count;i++) {
    trunks.getMatrixAt(i,m);
    p.setFromMatrixPosition(m);
    for(let j=0;j<10;j++){
      const a=rand()*6.28, r=rand()*4.6, w=1.15+rand()*2.65;
      o.position.set(p.x+Math.cos(a)*r,.19+w*.2,p.z+Math.sin(a)*r);
      o.scale.set(w,w*.62,1);
      const shade=new T.Color().setScalar(.45+rand()*.53);
      for(let k=0;k<2;k++){
        o.rotation.set(-.58,a+k*1.57,0,"YXZ");
        o.updateMatrix();
        const n=5*trunks.count+20*i+j*2+k;
        leaves.setMatrixAt(n,o.matrix);
        leaves.setColorAt(n,shade);
      }
    }
  }
  leaves.castShadow=!mobile;
  for(const item of root.children){
    if(/^(Gallery|Glass fins|Copper|Roof cross|Bridge|Drum|Crescent|Radial|West wing)/.test(item.name))
      item.castShadow=item.receiveShadow=!mobile;
    if(/^(West garden|Forecourt|Rear access|Service paving|Road shoulder|Perimeter soil)/.test(item.name))item.receiveShadow=true;
  }
  leaves.layers.enable(2);
  foliage.add(leaves, shades);
  scene.add(foliage);
  const lights = new Set(),
    windows = new Set(),
    watch = new Set([
      "West canopy",
      "West trunks",
      "Gallery floor",
      "Gallery plinth",
    ]);
  const sky = new T.Mesh(
    new T.SphereGeometry(1400, 40, 24),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: { dusk: { value: 0 } },
      vertexShader: `varying vec3 ray;
    void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec3 ray;
    uniform float dusk;
    float hash(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711,.005837))));}
    float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
      return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
    void main(){
      vec3 d=normalize(ray);float h=max(d.y+.018,0.);
      float alignment=clamp(dot(d,normalize(vec3(-1.,.095,-.24))),0.,1.);
      vec3 day=mix(vec3(.86,.89,.82),vec3(.16,.42,.71),smoothstep(0.,.79,h));
      vec3 tint=mix(vec3(1.1,.388,.129),vec3(.16,.175,.29),smoothstep(.0,.44,h));
      tint=mix(tint,vec3(.036,.067,.145),smoothstep(.3,1.,h));
      vec2 p=d.xz/(h+.095)*vec2(2.,5.);
      float mist=noise(p)*.5+noise(p*2.1)*.3+noise(p*5.)*.2;
      tint+=smoothstep(.51,.73,mist)*vec3(.28,.101,.048)*smoothstep(.0,.13,h);
      tint+=vec3(1.45,.58,.13)*pow(alignment,25.)+vec3(4.,1.37,.31)*pow(alignment,720.);
      tint+=vec3(9.,6.,2.)*smoothstep(.99980,.99986,alignment);
      float horizon=.009*noise(d.xz*104.)+.014*noise(d.xz*45.)+.018*noise(d.xz*15.)-.018;
      float land=1.-smoothstep(horizon-.028,horizon+.003,d.y);
      vec3 farTone=mix(vec3(.115,.09,.103),vec3(.038,.052,.062),smoothstep(.0,.32,-d.y));
      vec2 haze=d.xz/(.08+abs(d.y));
      float band=noise(haze*6.)*.32+noise(haze*17.)*.28+noise(haze*49.)*.23+noise(haze*92.)*.17;
      tint=mix(tint,farTone*(.62+.56*band),land*.98);
      day=mix(day,mix(vec3(.36,.46,.42),vec3(.072,.106,.073),smoothstep(.0,.56,-d.y))*(.72+.55*band),land);
      day+=vec3(.14,.12,.095)*smoothstep(.44,.73,mist)*smoothstep(.0,.13,h);
      gl_FragColor=vec4(mix(day,tint,dusk),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
    }),
  );
  sky.renderOrder = -100;
  sky.layers.enable(2);
  scene.add(sky);
  for (const item of root.children) {
    if (item === pond) continue;
    const m = item.material;
    if (m.emissive?.getHex() === 0xff9b42) lights.add(m);
    if (m.emissive?.getHex() === 0xff9d49) windows.add(m);
    if (
      item.isInstancedMesh ||
      watch.has(item.name) ||
      /^(Copper|Folded|West garden|Pavilion bank|Arrival court|Court planter)/.test(
        item.name,
      )
    )
      item.layers.enable(2);
  }
  hemi.layers.enable(2);
  sun.layers.enable(2);
  const target = new T.WebGLRenderTarget(
    mobile ? 384 : 768,
    mobile ? 256 : 512,
  );
  const mirror = new T.PerspectiveCamera(),
    vp = new T.Matrix4();
  mirror.layers.set(2);
  const t = { value: 0 },
    dusk = { value: 0 },
    view = { value: vp };
  const water = (reflection) =>
    new T.ShaderMaterial({
      side: T.DoubleSide,
      uniforms: {
        t,
        dusk,
        viewMirror: view,
        mirrorMap: { value: target.texture },
        weight: { value: reflection },
      },
      vertexShader: `varying vec3 wp;
    void main(){wp=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec3 wp;
    uniform float t,dusk,weight;uniform mat4 viewMirror;uniform sampler2D mirrorMap;
    void main(){
      vec2 p=wp.xz;
      vec3 eye=normalize(cameraPosition-wp);
      p+=vec2(sin(p.y*.61+p.x*.15+.3*t),sin(p.x*.27+p.y*.31+.24*t))*.54;
      float wave=sin(p.x*4.2+p.y*1.7+t)*.38+sin(p.y*8.2-p.x*1.4+t*1.36)*.27+
         sin(p.x*16.+p.y*9.-t)*.19+sin(p.x*9.3-p.y*2.-t*.82)*.16;
      float ripple=sin(p.x*3.1+p.y*6.2-t*.9)*.5+sin(p.y*13.+p.x*5.-t*1.8)*.5;
      vec3 n=normalize(vec3(wave*.073,1.,ripple*.057));
      vec3 r=reflect(-eye,n);
      vec4 clip=viewMirror*vec4(wp,1.);
      vec2 uv=clip.xy/clip.w*.5+.5+vec2(ripple*.003,wave*.014);
      vec3 image=texture2D(mirrorMap,clamp(uv,.002,.998)).rgb;
      float fresnel=pow(1.-abs(dot(n,eye)),3.);
      vec3 base=mix(vec3(.032,.029,.017),vec3(.018,.037,.054),dusk);
      vec3 sky=mix(vec3(.31,.47,.57),vec3(.62,.22,.11),dusk);
      vec3 col=mix(base,mix(sky,image,weight),mix(.046,.42,dusk)+.54*fresnel);
      col+=vec3(1.,.49,.16)*pow(max(0.,dot(r,normalize(vec3(-1.,.14,-.24)))),120.)*(.15+dusk*2.);
      col+=.003*wave;
      gl_FragColor=vec4(col,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
    });
  pond.material = water(1);
  const nightLake = water(0);
  let active = false,
    last = "",
    saved;
  const button = document.getElementById("dusk");
  function switchLight(value) {
    active = value;
    last = "";
    button.setAttribute("aria-pressed", String(active));
    button.textContent = active ? "☀ กลางวัน" : "☾ ยามเย็น";
    dusk.value = sky.material.uniforms.dusk.value = active ? 1 : 0;
    hemi.color.setHex(active ? 0xadb4e5 : 0xd7eeff);
    hemi.groundColor.setHex(active ? 0xc58d62 : 0x9b8764);
    hemi.intensity = active ? 0.84 : 1.91;
    sun.color.setHex(active ? 0xffab68 : 0xffebcc);
    sun.intensity = active ? 2.15 : 3.25;
    scene.fog.color.setHex(active ? 0xe79672 : 0xdbdfde);
    for (const m of lights) m.emissiveIntensity = active ? 8 : 0;
    for (const m of windows) m.emissiveIntensity = active ? 0.85 : 0;
    renderer.shadowMap.needsUpdate = true;
  }
  button.onclick = () => switchLight(!active);
  const look = new T.Vector3(),
    focus = new T.Vector3(201, 5, -198);
  let tick = 0;
  const dayDir = new T.Vector3(62, 130, -40),
    duskDir = new T.Vector3(-135, 33, -32);
  return {
    switchLight,
    get enabled() {
      return active;
    },
    update(camera, time, show, planted, district, buffalo) {
      foliage.visible = root.visible && planted;
      trunks.visible = shoreline.visible = planted;
      button.hidden = !show;
      if (!show && active) switchLight(false);
      sky.visible = show && (active || district);
      if (lake.material === nightLake) lake.material = saved;
      if (!show) return;
      const roofLights = (district||buffalo) && camera.position.y < 85;
      if (renderer.shadowMap.enabled !== roofLights) {
        renderer.shadowMap.enabled = roofLights;
        renderer.shadowMap.needsUpdate = roofLights;
      }
      sun.position.copy(sun.target.position).add(active ? duskDir : dayDir);
      sky.position.copy(camera.position);
      t.value = time;
      if (active) {
        saved = lake.material;
        lake.material = nightLake;
        scene.background.setHex(0xce855e);
      }
      const near = camera.position.distanceTo(focus) < 190;
      if (!near) last = "";
      if (!near || camera.position.y < -0.9) {
        pond.material.uniforms.weight.value = 0;
        return;
      }
      pond.material.uniforms.weight.value = 1;
      const key =
        camera.matrixWorld.elements.join(",") + camera.aspect + ":" + planted;
      if (last === key || (last && ++tick % (mobile ? 4 : 2))) return;
      last = key;
      mirror.projectionMatrix.copy(camera.projectionMatrix);
      mirror.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
      mirror.position.copy(camera.position);
      mirror.position.y = -2.16 - camera.position.y;
      camera.getWorldDirection(look);
      look.y *= -1;
      mirror.up.set(0, 1, 0).applyQuaternion(camera.quaternion);
      mirror.up.y *= -1;
      mirror.lookAt(look.add(mirror.position));
      mirror.updateMatrixWorld();
      vp.multiplyMatrices(mirror.projectionMatrix, mirror.matrixWorldInverse);
      const previous = renderer.getRenderTarget();
      sky.visible = true;
      sky.position.copy(mirror.position);
      renderer.setRenderTarget(target);
      renderer.render(scene, mirror);
      renderer.setRenderTarget(previous);
      sky.visible = active || district;
      sky.position.copy(camera.position);
    },
  };
}
