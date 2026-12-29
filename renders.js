// Concept plates remain independent of the georeferenced WebGL scene.
export function setupRenders(zones, enterWalk, getZone) {
  const byId = (id) => document.getElementById(id);
  const gallery = byId("gallery"),
    photo = byId("plate"),
    title = byId("plateTitle");
  let selected = 0;
  function show(i) {
    selected = (i + zones.length) % zones.length;
    const zone = zones[selected];
    title.textContent = zone.name;
    byId("count").textContent = "0" + (selected + 1) + "  /  04";
    photo.alt = "ภาพเรนเดอร์จำลองโซน" + zone.name;
    photo.src = "renders/" + zone.id + ".webp";
    byId("original").src = "renders/" + zone.id + "-source.webp";
    byId("comparison").value = 0;
    split();
  }
  function split() {
    const pct = +byId("comparison").value;
    gallery.style.setProperty("--reveal", pct + "%");
    byId("splitLine").hidden = !pct || pct === 100;
    byId("comparison").setAttribute(
      "aria-valuetext",
      "ภาพจากโมเดล " + pct + "%",
    );
  }
  byId("comparison").oninput = split;
  byId("prevPlate").onclick = () => show(selected - 1);
  byId("nextPlate").onclick = () => show(selected + 1);
  byId("exitPlate").onclick = () => gallery.close();
  byId("enterPlate").onclick = () => {
    gallery.close();
    enterWalk(zones[selected].id);
  };
  for (const id of ["galleryOpen", "zoneRender"]) {
    byId(id).onclick = () => {
      show(
        id === "galleryOpen" ? 0 : zones.findIndex((z) => z.id === getZone()),
      );
      gallery.showModal();
    };
  }
  gallery.addEventListener("keydown", (e) => {
    e.stopPropagation();
    if (e.target === byId("comparison")) return;
    if (e.key === "ArrowRight") show(selected + 1);
    if (e.key === "ArrowLeft") show(selected - 1);
  });
}
