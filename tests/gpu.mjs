// node tests/gpu.mjs [place ...]   Draws the same moments with WebGL and with WebGPU and compares them: every place with every animal, by night and under water. Needs Playwright with Chromium.
// Fails when a picture differs too much, when the card reports an error, or when a shader is not translated. --keep=folder saves the pictures of what differs most, --all all of them.
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import PLACES from '../game/js/places.js';
import serve from '../tools/serve.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const flag = (name) => process.argv.find((a) => a.startsWith(`--${name}`))?.split('=')[1] ?? process.argv.includes(`--${name}`);
const places = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const MEAN = 1.5; // of 255: how much two pictures may differ on average
const WORST = 40; // and in the worst spot of 8 x 8 points
const [W, H] = [480, 304];

/** In the page: takes over the clock and the dice, so that both ways get the same world. */
function prepare() {
  let seed = 1;
  Math.random = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; // eslint-disable-line no-bitwise
  window.dice = (n) => { seed = n; };
  window.wrong = [];
}

/** In the page: one animal at one hour. The world runs for a while unseen, then two frames are drawn. */
async function moment({ animal, hour, under, day }) {
  const { game } = window;
  const { g, view, follow } = game;
  window.requestAnimationFrame = () => 0;
  const { renderer } = view;
  if (renderer.device) renderer.device.onuncapturederror = ({ error }) => window.wrong.push(error.message.slice(0, 700));
  g.time = 5;
  view.frame = 0;
  game.settle(animal);
  await game.view.herd.dress(animal).catch(() => {});
  window.dice(7);
  game.settle(animal);
  game.start(day);
  if (hour !== undefined) g.hour = hour;
  game.ui.view('play');
  const { draw } = view;
  const { update } = follow;
  if (under) follow.update = (...a) => { update.apply(follow, a); const c = view.camera.position; c.y = Math.max(view.land.height(c.x, c.z) + 0.25, -1.2); view.camera.lookAt(g.player.x, g.player.y, g.player.z); return c.y < -0.05; };
  view.draw = () => {};
  for (let i = 0; i < 40; i += 1) game.step(0.05);
  view.draw = draw;
  for (let i = 0; i < 2; i += 1) game.step(0.02);
  delete follow.update;
  renderer.flush?.();
  const c = Object.assign(document.createElement('canvas'), { width: view.canvas.width, height: view.canvas.height });
  const p = c.getContext('2d');
  p.drawImage(view.canvas, 0, 0);
  const { memory, render } = renderer.info;
  return { url: c.toDataURL('image/png'), points: btoa(Array.from(p.getImageData(0, 0, c.width, c.height).data, (v) => String.fromCharCode(v)).join('')), w: c.width, h: c.height, geometries: memory.geometries, textures: memory.textures, triangles: render.triangles, wrong: window.wrong.splice(0), missing: [...renderer.missing ?? []], under: view.under };
}

/** The difference of two pictures in squares of 8 x 8 points, so that the grain of the film and single blades do not count. */
function compare(a, b) {
  const [p, q] = [a, b].map((x) => Buffer.from(x.points, 'base64'));
  let [sum, worst, n] = [0, 0, 0];
  for (let y = 0; y + 8 <= a.h; y += 8) {
    for (let x = 0; x + 8 <= a.w; x += 8) {
      const d = [0, 0, 0];
      for (let j = 0; j < 8; j += 1) for (let i = 0; i < 8; i += 1) for (let c = 0; c < 3; c += 1) { const o = ((y + j) * a.w + x + i) * 4 + c; d[c] += (p[o] - q[o]) / 64; }
      const m = Math.max(...d.map(Math.abs));
      sum += m; n += 1;
      worst = Math.max(worst, m);
    }
  }
  return [sum / n, worst];
}

const server = await serve();
const browser = await chromium.launch({ args: ['--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-vulkan=swiftshader', '--use-webgpu-adapter=swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let bad = 0;
for (const id of places.length ? places : Object.keys(PLACES)) {
  const { animals } = PLACES[id];
  const scenes = [...animals.map((animal) => ({ animal })), { animal: animals[0], hour: 23 }, { animal: animals[0], hour: 12, under: true }, { animal: animals[0], hour: 1, under: true, day: 3 }];
  const [gl, gpu] = await Promise.all(['webgl', 'webgpu'].map(async (way) => { // eslint-disable-line no-await-in-loop
    const page = await browser.newPage({ viewport: { width: W, height: H } });
    const wrong = [];
    page.on('pageerror', (e) => wrong.push(e.message));
    await page.addInitScript(prepare);
    await page.goto(`http://localhost:${server.address().port}/?quality=high&gpu=${way}&place=${id}`);
    await page.waitForFunction(() => window.game?.g.life, null, { timeout: 60000 });
    const list = [];
    for (const s of scenes) list.push(await page.evaluate(moment, s)); // eslint-disable-line no-await-in-loop
    await page.close();
    list[0].wrong.push(...wrong);
    return list;
  }));
  scenes.forEach((s, i) => {
    const [mean, worst] = compare(gl[i], gpu[i]);
    const wrong = [...gl[i].wrong, ...gpu[i].wrong, ...gpu[i].missing.map((k) => `shader ${k} is missing`)];
    const ok = mean < MEAN && worst < WORST && !wrong.length && gl[i].triangles === gpu[i].triangles;
    if (!ok) bad += 1;
    const name = `${id}_${s.animal}${s.hour === undefined ? '' : `_${s.hour}h`}${s.under ? '_under' : ''}`;
    console.log(ok ? 'same ' : 'FAIL ', name.padEnd(48), `mean ${mean.toFixed(2)}`, `worst ${worst.toFixed(0)}`.padStart(9), `triangles ${gl[i].triangles} ${gpu[i].triangles}`, `textures ${gl[i].textures} ${gpu[i].textures}`, s.under && !gpu[i].under ? '(no water here)' : '');
    [...new Set(wrong)].slice(0, 5).forEach((w) => console.log('     ', w));
    if (flag('keep') && (!ok || flag('all'))) [gl[i], gpu[i]].forEach((x, k) => writeFileSync(`${flag('keep')}/${name}_${k ? 'webgpu' : 'webgl'}.png`, Buffer.from(x.url.split(',')[1], 'base64')));
  });
}
await browser.close();
server.close();
process.exitCode = bad ? 1 : 0;
