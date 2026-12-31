// APP=http://localhost:4173/ node tests/phone.mjs [place ...]   Takes a photo of every kind of animal and plant with the phone of free roam and asks the real app Floridamon what it is.
// APP is a built copy of that project, served on this computer. Needs Playwright with Chromium. --keep=folder saves the pictures, --only=id,id asks for these alone.
// Fails when the phone does not work at all. How many answers are right is a result, not a condition: the app learned from photos, not from this game.
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import PLACES from '../game/js/places.js';
import serve from '../tools/serve.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const flag = (name) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split('=')[1];
const places = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const [keep, only] = [flag('keep'), flag('only')?.split(',')];

/** In the page: all kinds that live and grow here. */
const kinds = () => {
  const { g, view, panel: { roam } } = window.game;
  const animals = new Set(g.life.all.filter((c) => c.alive && roam.known(c)).map((c) => c.s.id));
  g.life.crowd.bands.forEach((b) => { if (g.guide?.[b.s.id] ?? window.game.panel.phone.game.guide[b.s.id]) animals.add(b.s.id); });
  return [...[...animals].map((id) => ({ id })), ...g.place.plants.filter((k, i) => view.land.chunks.some((c) => c.some((p) => p.kind === i))).map(({ id }) => ({ id, plant: true }))];
};

/** In the page: puts the visitor before the nicest free view of one of them. Gives how large it is in the picture, or null. */
async function pose({ id, plant }) {
  const { g, view, panel: { roam, phone }, step } = window.game;
  const { cam } = phone;
  const { land, flora, camera } = view;
  const spots = [];
  if (plant) {
    const n = g.place.plants.findIndex((k) => k.id === id);
    land.chunks.forEach((list, c) => { const at = land.chunkAt(c % 16, Math.floor(c / 16)); if (at) list.forEach((p) => { if (p.kind === n) spots.push({ x: p.x * at.fx + at.ox, y: p.y + flora.kinds[n].top * p.s * 0.5, z: p.z * at.fz + at.oz, long: flora.kinds[n].top * p.s, yaw: 0 }); }); });
    spots.sort((a, b) => b.long - a.long);
  } else {
    g.life.all.forEach((c) => { if (c.alive && c.s.id === id && roam.known(c)) spots.push({ c, long: roam.long(c) }); });
    g.life.crowd.bands.forEach((band) => { if (band.s.id === id) band.list.forEach((m) => { if (m.show > 0.5 && m.out <= 0) spots.push({ c: m, long: band.long * m.size }); }); });
  }
  let best = null;
  spots.slice(0, 8).forEach((s) => {
    const { x, z, yaw } = s.c ?? s;
    const { long } = s;
    const y = s.c ? s.c.y + (g.life.herd.kinds[id].head.high * long) / Math.max(...g.life.herd.kinds[id].head.size) / 2 : s.y;
    const wet = y < 0 && land.height(x, z) < -0.1;
    const zoom = long < 0.25 ? 5 : long < 1 ? 2 : 1; // eslint-disable-line no-nested-ternary
    const d = Math.max(0.12, (long * zoom) / (plant ? 1.1 : 0.54));
    [0.9, -0.9, 1.5, -1.5, 0.4, -0.4, 2.2, -2.2].forEach((turn) => [0.16, 0.45, 0.9].forEach((up) => {
      const way = (yaw ?? 0) + turn;
      const eye = { x: x + Math.sin(way) * Math.cos(up) * d, y: y + Math.sin(up) * d, z: z + Math.cos(way) * Math.cos(up) * d };
      const h = land.height(eye.x, eye.z);
      if (eye.y < h + 0.12 || (wet && eye.y > -0.12) || (!wet && eye.y < 0.12)) return;
      camera.position.copy(eye);
      const score = cam.free({ x, y, z }, Math.max(long * 0.4, 0.1)) - up * 0.25 - Math.abs(Math.abs(turn) - 0.9) * 0.1;
      if (!best || score > best.score) best = { score, eye, zoom, way: Math.atan2(x - eye.x, z - eye.z), tilt: Math.atan2(eye.y - y, Math.hypot(x - eye.x, z - eye.z)) };
    }));
  });
  if (!best) return null;
  roam.choose(null);
  phone.zoom(best.zoom);
  for (let i = 0; i < 3; i += 1) {
    roam.eye.copy(best.eye);
    roam.go.set(0, 0, 0);
    Object.assign(roam, { way: best.way, tilt: best.tilt });
    phone.ready = true;
    phone.sent = 0;
    step(i ? 0.001 : 0.02);
    for (let n = 0; n < 200 && !(phone.ready && phone.sent); n += 1) await new Promise((f) => { setTimeout(f, 20); }); // until the app has taken the picture
  }
  const it = phone.truth().find((s) => s.id === id);
  return it ? { size: it.size, x: it.x, y: it.y } : { size: 0 };
}

const server = await serve();
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const results = [];
const done = new Set();
for (const place of places.length ? places : Object.keys(PLACES)) {
  const page = await browser.newPage({ viewport: { width: 400, height: 811 }, reducedMotion: 'reduce' }); // as tall and narrow as the phone's own picture, and sharp, as if held still
  page.on('pageerror', (e) => { process.exitCode = 1; console.log('PAGE ERROR', e.message); });
  await page.goto(`http://localhost:${server.address().port}/?place=${place}&gpu=webgl&quality=mid&app=${encodeURIComponent(process.env.APP ?? 'http://localhost:4173/')}`);
  await page.waitForFunction(() => window.game?.g.life, null, { timeout: 120000 });
  await page.evaluate(() => { window.requestAnimationFrame = () => 0; Object.defineProperty(window.game.view, 'scale', { get: () => 1, set() {} }); document.getElementById('visit').click(); });
  await page.evaluate(() => { window.game.g.hour = 10; window.game.panel.roam.pace = 'stop'; window.game.panel.roam.weather('clear'); window.game.step(0.03); document.getElementById('toolPhone').click(); });
  const app = await (await page.waitForSelector('#glass iframe', { state: 'attached' })).contentFrame();
  await app.waitForSelector('.poster', { timeout: 60000 });
  await app.evaluate(() => { window.location.hash = '#/identify'; });
  const lens = () => app.locator('.identify > button.plain').first().click();
  await app.locator('.identify > button.plain').first().waitFor({ timeout: 30000 });
  await lens();
  for (const kind of await page.evaluate(kinds)) {
    if (done.has(kind.id) || (only && !only.includes(kind.id))) continue; // eslint-disable-line no-continue
    done.add(kind.id);
    await page.waitForFunction(() => window.game.panel.phone.cam.on, null, { timeout: 30000 });
    const seen = await page.evaluate(pose, kind);
    if (!seen) { results.push({ place, ...kind, how: 'not found' }); continue; } // eslint-disable-line no-continue
    await page.waitForTimeout(300); // the app's video is a little behind
    await page.evaluate(() => { window.game.panel.phone.last = null; });
    if (keep) writeFileSync(`${keep}/${kind.id}.jpg`, Buffer.from((await app.evaluate(() => { const v = document.querySelector('video'); const c = Object.assign(document.createElement('canvas'), { width: v.videoWidth, height: v.videoHeight }); c.getContext('2d').drawImage(v, 0, 0); return c.toDataURL('image/jpeg', 0.9); })).split(',')[1], 'base64'));
    await app.locator('.shutter').click();
    await page.waitForFunction(() => window.game.panel.phone.last && !window.game.panel.phone.last.live, null, { timeout: 60000 });
    const { found } = await page.evaluate(() => window.game.panel.phone.last);
    const said = found.map(({ how, kinds: k, chance }) => ({ how, ids: k.map((x) => x.id), chance: Math.round(chance * 100) }));
    results.push({ place, ...kind, size: Math.round(seen.size * 100) / 100, said });
    console.log(place, kind.id, seen.size.toFixed(2), said.map((s) => `${s.how} ${s.ids.join('/')} ${s.chance}%`).join(' | '));
    await app.locator('[data-again]').click();
    await lens();
  }
  await page.close();
}
if (keep) writeFileSync(`${keep}/results${places.join('_')}.json`, JSON.stringify(results));
await browser.close();
server.close();
