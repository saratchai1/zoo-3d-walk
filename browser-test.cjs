const { chromium, webkit } = require("playwright"),
  assert = require("assert");
const url = process.env.ZOO_URL || "http://127.0.0.1:8765/";
async function test(channel, width, height) {
  const b =
    channel === "webkit"
      ? await webkit.launch()
      : await chromium.launch({ channel, args: ["--enable-gpu"] });
  try {
    let mobile = width < 1100,
      p = await b.newPage({
        viewport: { width, height },
        hasTouch: mobile,
        isMobile: mobile,
      });
    p.setDefaultTimeout(8500);
    let errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text().slice(0, 240));
    });
    const click = async (...ids) => {
      for (let id of ids) {
        let l = p.locator(id.startsWith("button") ? id : "#" + id);
        await (mobile ? l.tap() : l.click());
      }
    };
    const shot = async (name) =>
      p.screenshot({
        path: require("node:path").join(
          require("node:os").tmpdir(),
          "wild-atlas-" + channel + name + width + ".jpg",
        ),
        quality: 88,
      });
    await p.goto(url);
    await p.waitForSelector("[data-loaded*=buffalo]");
    await click("pause");
    await shot("home");
    await click("galleryOpen");
    for (const zone of ["buffalo", "elephant", "crane", "africa"]) {
      await p.waitForFunction(
        (zone) =>
          ["plate", "original"].every((id) => {
            const el = document.getElementById(id);
            return el.src.includes(zone) && el.naturalWidth > 0;
          }),
        zone,
      );
      if (zone !== "africa") await click("nextPlate");
    }
    await p.locator("#comparison").evaluate((el) => {
      el.value = 50;
      el.dispatchEvent(new Event("input"));
    });
    assert(await p.isVisible("#splitLine"));
    await click("prevPlate", "exitPlate");
    await click("pause", "start");
    await p.waitForFunction(
      () =>
        document.querySelector("#stage").dataset.loaded.split(",").length === 4,
    );
    await p.waitForTimeout(2200);
    await shot("map");
    await p.locator(".pin").last().click();
    await p.waitForSelector("#stage[data-zone=africa]");
    for (let id of ["buffalo", "elephant", "crane", "africa"]) {
      await click("button[data-zone=" + id + "]");
      await p.waitForSelector("#stage[data-zone=" + id + "]");
      for (let key of ["drone", "orbit", "walk"]) {
        await click(key);
        await p.waitForSelector("#" + key + "[aria-pressed=true]");
        await p.waitForTimeout(400);
      }
      await p.waitForTimeout(1550);
      console.log(channel, width, id, await p.locator("#place").innerText());
    }
    await click("zoom-in", "zoom-out", "zoom-reset", "decor");
    assert.equal(await p.locator("#decor").innerText(), "As-Built");
    await shot("survey");
    await click("decor");
    for (let k of "wasd") await click("button[data-key=" + k + "]");
    await p.keyboard.down("w");
    await p.waitForTimeout(350);
    await p.keyboard.up("w");
    await p.mouse.move(width / 2, height / 2);
    await p.mouse.down();
    await p.mouse.move(width * 0.65, height * 0.55, { steps: 6 });
    await p.mouse.up();
    await click("fold");
    if (!(await p.isVisible("#panel"))) await click("fold");
    await p.selectOption("#destination", "deer");
    assert(await p.isDisabled("#guide"));
    await click("jump");
    await p.waitForTimeout(2100);
    await shot("deer");
    if (!(await p.isVisible("#panel"))) await click("fold");
    await p.selectOption("#destination", "buffalo");
    await click("guide");
    await p.waitForTimeout(950);
    await click("stop");
    if (mobile) await click("fold");
    await click("all", "tour");
    await p.waitForTimeout(2100);
    await shot("tour");
    await click("stop");
    await click("fullscreen");
    await p.waitForTimeout(400);
    await click("fullscreen", "home", "present");
    await p.waitForTimeout(2500);
    await shot("demo");
    await click("play", "sound");
    assert(await p.locator("#score").evaluate((audio) => audio.muted));
    await click("sound");
    for (let index = 0; index < 10; index++) {
      await p.locator("#timeline").evaluate(
        (el, seconds) => {
          el.value = seconds;
          el.dispatchEvent(new Event("input"));
        },
        index * 7.5 + 3,
      );
      assert.equal(
        await p.locator("#number").innerText(),
        String(index + 1).padStart(2, "0"),
      );
      await p.waitForTimeout(180);
      assert.equal(await p.isVisible("#overview"), index % 2 === 0);
    }
    await p.locator("#timeline").evaluate((el) => {
      el.value = 74.7;
      el.dispatchEvent(new Event("input"));
    });
    await click("play");
    await p.waitForFunction(
      () => document.querySelector("#number").textContent === "01",
    );
    await click("stop");
    assert.equal(errors.length, 0, JSON.stringify(errors));
    await p.goto(url + "survey.html");
    await p.waitForSelector("h1");
    console.log(channel, width, "PASS");
  } finally {
    await b.close();
  }
}
(async () => {
  for (let args of [
    ["chrome", 1440, 900],
    ["msedge", 1280, 800],
    ["chrome", 390, 844],
    ["webkit", 390, 844],
    ["webkit", 820, 1180],
  ])
    try {
      await test(...args);
    } catch (e) {
      process.exitCode = 1;
      console.error(args, e.message.slice(0, 800));
    }
})();
