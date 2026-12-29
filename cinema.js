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

  // Draw the surveyed footprints once per chapter. No inferred paths between zones.
  function drawPlan(active) {
    const c = mapCtx;
    const scale = 1.56;
    const px = (x) => 94 + x * scale,
      pz = (z) => 115 + z * scale;
    c.canvas.width = 484;
    c.canvas.height = 706;
    c.strokeStyle = "#b4a675";
    c.lineWidth = 2;
    c.strokeRect(10, 10, 464, 686);
    for (const { id, rows } of nav.surfaces) {
      c.fillStyle = id === active ? "#678273" : "#354d42";
      for (const [x, z] of data.footprints[id]) c.fillRect(px(x), pz(z), 3, 3);
      c.fillStyle = id === active ? "#f8dd95" : "#a6b9a1";
      for (const [x, z] of rows) c.fillRect(px(x), pz(z), 1.8, 1.8);
    }
    c.font = "bold 27px Tahoma";
    c.fillStyle = "#f7dc98";
    c.fillText("N ↑", 389, 54);
    chapters.forEach(([key, name], i) => {
      const [x, , z] = data.zones[key].spawn;
      const a = px(x),
        b = pz(z);
      c.beginPath();
      c.arc(a, b, key === active ? 28 : 17, 0, 2 * Math.PI);
      c.fillStyle = key === active ? "#ffe1a3" : "#14262a";
      c.fill();
      c.strokeStyle = "#eacf8f";
      c.lineWidth = 2;
      c.stroke();
      c.fillStyle = key === active ? "#102525" : "#f4ddb2";
      c.font = "bold 20px Arial";
      c.textAlign = "center";
      c.fillText(String(i * 2 + 1).padStart(2, "0"), a, b + 7);
      c.textAlign = "left";
      c.font = "bold 27px Tahoma";
      c.lineWidth = 7;
      c.strokeStyle = "#14262a";
      c.strokeText(name, a + 29, b + 8);
      c.fillStyle = "#fff5d4";
      c.fillText(name, a + 29, b + 8);
    });
  }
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

    const plate = $("cinemaPlate");
    plate.hidden = true;
    if (art.group.visible && !walk && key !== "deer")
      plate.src = "renders/" + key + ".webp";
    visit(key, true);
    if (!walk) drawPlan(key);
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
      id === "detail" || index === 3 || index === 9,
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

    const img = $("cinemaPlate");
    const visible =
      art.group.visible &&
      index % 2 === 0 &&
      key !== "deer" &&
      img.complete &&
      img.naturalWidth > 0;
    const opacity = visible
      ? 1 - T.MathUtils.smoothstep(localTime, 3.0, 4.2)
      : 0;
    img.hidden = opacity === 0;
    img.style.opacity = opacity;
    root.classList.toggle("rendered", opacity > 0.5);
    $("kind").textContent =
      $("decor").dataset.layer === "derived"
        ? $("plants").getAttribute("aria-pressed") === "true"
          ? "3D โดรน • ภูมิทัศน์จำลอง"
          : "3D จากโดรน • โดยประมาณ"
        : !art.group.visible
          ? index % 2
            ? "เดินชม • โมเดลสำรวจ"
            : "โมเดลสำรวจ"
          : opacity > 0.5
            ? "ภาพเรนเดอร์จำลอง"
            : index % 2
              ? "เดินชม"
              : "แผนที่และจุดชม";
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
      : camera.aspect > 1
        ? 54
        : defaultFov;
    const center = new T.Vector3(x, y, z);
    const actor = art.group.getObjectByName("actor-" + key);
    const target = art.group.visible ? actor?.position.clone() : null;
    if (walk) {
      const yaw =
        key === "africa" ? -2.95 : key === "deer" ? -0.78 : -Math.PI * 0.75;
      // Replaying small steps from spawn makes scrubbing deterministic.
      Object.assign(person, { x, y, z, zone: key });
      const travel =
        u * (key === "deer" ? 0.22 : key === "buffalo" ? 0.45 : 1.05);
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
        key === "buffalo"
          ? -0.27
          : key === "deer"
            ? -0.47
            : key === "africa"
              ? 0.085
              : -0.08,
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
      const angle =
        {
          buffalo: 0.04,
          deer: -0.28,
          elephant: -0.66,
          crane: -0.2,
          africa: -0.16,
        }[key] +
        (u - 0.5) * 0.23;
      const r = (54 - 6 * u) / Math.min(1, Math.max(0.66, camera.aspect));
      camera.position.set(
        x + r * Math.sin(angle),
        y + r * 0.65,
        z + r * Math.cos(angle),
      );
      if (key === "africa") center.z -= 12;
      camera.lookAt(center);
    }
    camera.far = 3200;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    scene.fog.density = walk ? 0.0055 : 0.004;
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
      $("cinemaPlate").hidden = true;
      active = playing = false;
      music.pause();
      fade.width = 1;
      fade.height = 1;
    },
  };
}
