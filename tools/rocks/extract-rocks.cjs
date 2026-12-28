const { chromium } = require('playwright');
const { writeFileSync, appendFileSync } = require('fs');
const { resolve, join } = require('path');
const root = resolve(process.argv[2] || '.');
(async () => {
  const browser = await chromium.launch({ channel: 'chrome', args:['--enable-gpu'] });
  try {
    const page = await browser.newPage();
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if(url.host !== '127.0.0.1:8765') return route.abort();
      return route.fulfill({path: join(root, url.pathname)});
    });
    await page.goto('http://127.0.0.1:8765/survey.html');
    await page.evaluate(() => {
      const map = document.createElement('script');
      map.type = 'importmap';
      map.textContent = JSON.stringify({imports: {three: './vendor/three.module.js'}});
      document.head.append(map);
    });
    writeFileSync('rock-vertices.bin', Buffer.alloc(0));
    await page.exposeFunction('chunk', data => appendFileSync('rock-vertices.bin', Buffer.from(data, 'base64')));
    await page.evaluate(async () => {
      const { makeZone } = await import('./models.js');
      const { zones } = await import('./zones.js');
      const africa = await makeZone(zones.find(z => z.id === 'africa'), undefined, false);
      const pieces = [];
      africa.traverse(m => { if (m.isMesh && /^ROCK__ROCK_[0-9]+$/.test(m.name)) pieces.push(m); });
      for (const m of pieces) {
        const id = Number(m.name.split('_').pop());
        const g = m.geometry.clone().applyMatrix4(m.matrixWorld);
        const { position, color } = g.attributes;
        const rgb = Float32Array.from({length:position.array.length},(_,i)=>color.getComponent(Math.floor(i/3),i%3));
        const buf = new Uint8Array(await new Blob([new Uint32Array([id, rgb.length, g.index.count]),position.array,rgb,new Uint32Array(g.index.array)]).arrayBuffer());
        for (let i=0;i<buf.length;i+=30000) await window.chunk(btoa(String.fromCharCode(...buf.subarray(i,i+30000))));
      }
    });
  } finally {
    await browser.close();
  }
})();
