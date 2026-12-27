import * as T from "three";

// A pair of shots for each surveyed spawn. Only the aerial camera leaves the grid.
const chapters = [
  ["buffalo", "ควายน้ำ", "เริ่มต้นที่โซนควายน้ำ หนึ่งในสี่พื้นที่สำรวจของสวนสัตว์"],
  ["deer", "เก้ง", "พื้นที่จัดแสดงเก้งและช้างอยู่ในโมเดลสำรวจชุดเดียวกัน"],
  ["elephant", "ช้าง", "จากจุดชมเก้ง แนวเดินในโมเดลต่อเนื่องมาถึงโซนช้าง"],
  ["crane", "นกกระเรียน", "โซนนกกระเรียนอยู่ถัดจากโซนช้างทางฝั่งเอเชีย"],
  ["africa", "แอฟริกา", "ข้ามไปชมฝั่งแอฟริกาด้วยมุมบิน ยังไม่มีทางเดินข้ามฝั่งที่ยืนยันแล้ว"],
];
const length = 7.5,
  duration = length * chapters.length * 2;
export function makeCinema({
  camera,
  scene,
  art,
  person,
  data,
  nav,
  visit,
  setLevel,
  map,
  facts,
  states,
  modelId,
}) {
  const $ = (id) => document.getElementById(id);
  const root = $("cinema"),
    fade = $("dissolve"),
    slider = $("timeline"),
    music = $("score");
  const mapCtx = $("overview").getContext("2d");
  const defaultFov = camera.fov;
  const scratch = new T.Vector3();
  let index = -1,
    t = 0,
    playing = false,
    active = false,
    fading = false;
  const syncSound = () => {
    if (!active || !playing || music.muted) {
      music.pause();
      return;
    }
    music.volume = 0.45;
    music.currentTime = t;
    music.play().catch(() => {
      if (active && playing && music.paused) mute(true);
    });
  };
  function mute(muted) {
    music.muted = muted;
    $("sound").setAttribute("aria-pressed", String(!muted));
    $("sound").title = muted ? "เปิดดนตรี" : "ปิดดนตรี";
    if (muted) music.pause();
  }
  $("sound").onclick = () => {
    mute(!music.muted);
    syncSound();
  };
  function pause(value) {
    playing = !value;
    $("play").textContent = playing ? "Ⅱ" : "▶︎";
    $("play").setAttribute("aria-label", playing ? "พักการนำเสนอ" : "เล่นต่อ");
    syncSound();
  }
  $("play").onclick = () => pause(playing);
  slider.max = duration;
  slider.oninput = () => {
    t = Math.min(duration - 0.001, +slider.value);
    fading = false;
    fade.style.opacity = 0;
    const next = Math.floor(t / length);
    if (next !== index) select(next);
    syncSound();
  };
  function select(i) {
    index = i;
    const [key, name, caption] = chapters[i >> 1];
    const walk = i % 2;
    visit(key, true);
    if (walk) setLevel(0);
    root.classList.toggle("ground", !!walk);
    $("number").textContent = String(i + 1).padStart(2, "0");
    $("heading").textContent = walk ? "จุดชม" + name : "ภูมิทัศน์โซน" + name;
    $("subtitle").textContent = walk ? facts[key][0] : caption;
    $("kind").textContent = walk ? "เดินชม" : "แผนที่และจุดชม";
    $("target").textContent = walk
      ? (key === "africa" ? "ยีราฟ" : name) + "จำลอง"
      : "จุดเริ่มเดิน";
    $("detail").textContent = "แนวเดินในโมเดล";
  }
  function pin(id, point, up) {
    const el = $(id);
    if (!point) {
      el.hidden = true;
      return;
    }
    scratch.copy(point).project(camera);
    const x = (1 + scratch.x) * 0.5,
      y = (1 - scratch.y) * 0.5;
    el.hidden = x < 0.09 || x > 0.91 || y < 0.19 || y > 0.76 || scratch.z > 1;
    if (el.hidden) return;
    el.style.left = x * 100 + "%";
    el.style.top = y * 100 + "%";
    el.classList.toggle(
      "leftward",
      id === "detail" || index === 1 || index === 9,
    );
    el.classList.toggle("below", !up);
  }
  function update(dt) {
    const [key] = chapters[index >> 1];
    const ready = !!states.get(modelId(key)).group;
    if (playing && ready) t = Math.min(t + dt, (index + 1) * length);
    const localTime = t - index * length,
      u = localTime / length;
    slider.value = t;
    slider.style.setProperty("--pct", (t / duration) * 100 + "%");
    const blend = T.MathUtils.smoothstep(localTime, 0, 0.82);
    fade.style.opacity = fading ? 1 - blend : 0;
    root.style.setProperty(
      "--visibility",
      Math.min(blend, T.MathUtils.smoothstep(length - localTime, 0, 0.48)),
    );
    const [x, y, z] = data.zones[key].spawn;
    const walk = index % 2;
    camera.fov = walk
      ? Math.min(
          94,
          Math.max(
            defaultFov,
            (2 * Math.atan(0.49 / camera.aspect) * 180) / Math.PI,
          ),
        )
      : defaultFov;
    const center = new T.Vector3(x, y, z);
    const actor = art.group.getObjectByName("actor-" + key);
    const target = actor?.position.clone();
    if (walk) {
      const yaw = key === "africa" ? -2.85 : -Math.PI * 0.75;
      // Replaying small steps from spawn makes scrubbing deterministic.
      Object.assign(person, { x, y, z, zone: key });
      const travel = u * (key === "deer" ? 0.35 : 1.05);
      for (let s = 0; s < travel; s += 0.1) {
        const d = Math.min(s + 0.1, travel);
        const a = x - Math.sin(yaw) * d,
          b = z - Math.cos(yaw) * d;
        const hit = nav.floor(a, b, person);
        if (!hit) break;
        Object.assign(person, hit, { x: a, z: b });
      }
      camera.position.set(
        person.x,
        T.MathUtils.lerp(y, person.y, u) + 1.65,
        person.z,
      );
      camera.rotation.set(
        key === "deer" ? -0.26 : key === "africa" ? 0.045 : -0.08,
        (camera.aspect < 0.86 && target
          ? Math.atan2(person.x - target.x, person.z - target.z)
          : yaw) +
          (u - 0.5) * (camera.aspect < 0.86 ? 0.07 : 0.21),
        0,
        "YXZ",
      );
      if (target)
        target.y += {
          buffalo: 1.35,
          deer: 0.83,
          elephant: 2.15,
          crane: 1.1,
          africa: 2.7,
        }[key];
    } else {
      const angle = -0.42 + 0.28 * u;
      const r = (59 - 7 * u) / Math.min(1, Math.max(0.66, camera.aspect));
      camera.position.set(
        x + r * Math.sin(angle),
        y + r * 0.67,
        z + r * Math.cos(angle),
      );
      camera.lookAt(center);

      mapCtx.clearRect(0, 0, map.width, map.height);
      mapCtx.drawImage(map, 0, 0);
      mapCtx.strokeStyle = "#ffe2a0";
      mapCtx.lineWidth = 3;
      mapCtx.beginPath();
      mapCtx.arc(46 + x * 0.76, 49 + z * 0.78, 14, 0, 2 * Math.PI);
      mapCtx.stroke();
    }
    camera.far = 3200;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    scene.fog.density = walk ? 0.004 : 0.0025;
    pin("target", walk ? target : center, true);
    pin("detail", walk ? null : secondary(key), false);
  }
  const anchors = {};
  function secondary(key) {
    if (!anchors[key]) {
      const [x, , z] = data.zones[key].spawn;

      let best = Infinity;
      for (const [a, b, h] of data.zones[key].rows) {
        const d = Math.hypot(a - x - 15, b - z - 14);
        if (d < best) {
          best = d;
          anchors[key] = new T.Vector3(a, h / 100, b);
        }
      }
    }
    return anchors[key];
  }
  function afterRender(canvas) {
    if (t < (index + 1) * length) return;
    // Copy only the boundary frame while the WebGL drawing buffer is valid.
    fade.width = canvas.width;
    fade.height = canvas.height;
    fade.getContext("2d").drawImage(canvas, 0, 0);
    fading = true;
    fade.style.opacity = 1;
    if (t >= duration) t = 0;
    select(Math.floor(t / length));
    if (Math.abs(music.currentTime - t) > 0.45) syncSound();
  }
  return {
    get active() {
      return active;
    },
    get running() {
      return playing;
    },
    update,
    afterRender,
    start() {
      active = true;
      t = 0;
      fading = false;
      fade.style.opacity = 0;
      select(0);
      pause(false);
    },
    stop() {
      camera.fov = defaultFov;
      camera.updateProjectionMatrix();
      active = playing = false;
      music.pause();
      fade.width = 1;
      fade.height = 1;
    },
  };
}
