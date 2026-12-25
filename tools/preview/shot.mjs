// node preview/shot.mjs <id>                      six-view sheet  -> modelling/out/<id>.jpg
// node preview/shot.mjs <id> --head x,y,z[,zoom]  same, with a close-up centred on that point (metres). Plants get their own six views
// node preview/shot.mjs <id> --anim [clip] [--side]  eight phases of a clip (idle, eat, move) -> out/<id>_<clip>.jpg
// node preview/shot.mjs <id> --one az,el[,zoom[,x,y,z[,t]]] [--size 1200] [--clear]  a single view -> out/<id>_one.(jpg|png)
import { createRequire } from 'node:module';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(here, '..', 'out');
const [id, ...args] = process.argv.slice(2);
const opt = (name) => {
  const i = args.indexOf(`--${name}`);
  return i < 0 ? null : args[i + 1] ?? '';
};
const nums = (s) => s.split(',').map(Number);

let shots;
let file = `${id}.jpg`;
const view = {};
if (args.includes('--one')) {
  const [az, el, zoom = 1, x, y, z, t = 0] = nums(opt('one'));
  shots = [{ az, el, zoom, at: x === undefined ? null : [x, y, z], t }];
  view.cell = Number(opt('size') ?? 1200);
  if (args.includes('--clear')) view.background = null;
  if (args.includes('--square')) view.aspect = 1;
  if (args.includes('--noshadow')) view.shadow = false;
  file = opt('out') ?? `${id}_one.${args.includes('--clear') ? 'png' : 'jpg'}`;
} else if (args.includes('--anim')) {
  const clip = opt('anim') && !opt('anim').startsWith('--') ? opt('anim') : 'idle';
  const [az, el] = args.includes('--side') ? [90, 5] : [40, 14];
  shots = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => ({ az, el, clip, t: i / 8, label: `${clip} ${(i / 8).toFixed(2)}` }));
  view.columns = 4;
  view.cell = 480;
  file = `${id}_${clip}.jpg`;
} else if (JSON.parse(readFileSync(path.join(out, `${id}.json`), 'utf8')).plant) {
  // A plant: whole, from two sides and from above, then its trunk or foot, a piece of its leaves, and the close-up asked for.
  const { size: [w, tall, d] } = JSON.parse(readFileSync(path.join(out, `${id}.json`), 'utf8'));
  const [x, y, z, zoom] = opt('head') ? nums(opt('head')) : [0, tall * 0.8, d * 0.3, 7];
  shots = [
    { az: 20, el: 4, label: `${tall.toFixed(2)} m tall, ${w.toFixed(2)} m wide` },
    { az: 140, el: 25, label: 'other side' },
    { az: 20, el: 75, label: 'from above' },
    { az: 20, el: 4, at: [0, tall * 0.12, 0], zoom: 4, label: 'foot' },
    { az: 35, el: 8, at: [0, tall * 0.6, d * 0.35], zoom: 4, label: 'leaves' },
    { az: 30, el: 12, at: [x, y, z], zoom: zoom ?? 7, label: 'close-up' },
  ];
} else {
  shots = [
    { az: 38, el: 14, label: 'front 3/4' },
    { az: 90, el: 4, label: 'left side' },
    { az: 215, el: 22, label: 'rear 3/4', t: 0.25 },
    { az: 0, el: 6, label: 'front' },
    { az: 90, el: 88, label: 'top (head left)' },
  ];
  const h = opt('head');
  if (h) {
    const [x, y, z, zoom = 3.5] = nums(h);
    shots.push({ az: 50, el: 10, at: [x, y, z], zoom, label: 'close-up' });
  } else shots.push({ az: 325, el: 30, label: 'other side', t: 0.5 });
}

const bundle = path.join(here, 'viewer.bundle.js');
if (!existsSync(bundle)) throw new Error('Run: npx esbuild modelling/preview/viewer.js --bundle --outfile=modelling/preview/viewer.bundle.js');
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.error('page error:', e.message));
  await page.setContent('<!doctype html><body></body>');
  await page.addScriptTag({ path: bundle });
  const glb = readFileSync(path.join(out, `${id}.glb`)).toString('base64');
  const url = await page.evaluate(([g, s, v]) => window.shoot(g, s, v), [glb, shots, view]);
  const target = path.isAbsolute(file) ? file : path.join(out, file);
  writeFileSync(target, Buffer.from(url.split(',')[1], 'base64'));
  console.log(target);
} finally {
  await browser.close();
}
