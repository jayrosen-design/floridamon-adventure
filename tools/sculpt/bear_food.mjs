// node tools/sculpt/bear_food.mjs   Draws the pictures for the guide of what a black bear finds and Floridamon does not know: two berry bushes as they stand in the game, a horned passalus and a carpenter ant made from simple shapes.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import * as THREE from 'three';
import { BUSH, bush } from '../../game/js/heroes/bear_things.js';
import { at, Build } from '../../game/js/props.js';

const out = path.join(path.dirname(fileURLToPath(import.meta.url)), 'out');
const [W, H, FINE] = [480, 360, 3];
const lump = (b, colour, x, y, z, w, h, d, rx = 0, ry = 0) => b.add(new THREE.SphereGeometry(1, 40, 28), colour, at(x, y, z, rx, ry).multiply(new THREE.Matrix4().makeScale(w, h, d)));
const leg = (b, colour, points, r) => points.slice(1).forEach((p, i) => { b.rod(points[i], p, r * (1 - i * 0.22), colour); lump(b, colour, ...p, r * (1 - i * 0.22), r * (1 - i * 0.22), r * (1 - i * 0.22)); });

/** z points ahead, one unit is about an inch. */
function passalus() {
  const b = new Build();
  const [black, dark, gold] = [[0.030, 0.026, 0.028], [0.012, 0.010, 0.011], [0.42, 0.27, 0.07]];
  lump(b, black, 0, 0.16, -0.38, 0.255, 0.17, 0.50);
  for (let i = -5; i <= 5; i += 1) if (i) { const pts = Array.from({ length: 15 }, (_, k) => { const z = -0.80 + k * 0.056; const w = Math.sqrt(Math.max(0, 1 - ((z + 0.38) / 0.50) ** 2)); const x = (i / 5.6) * 0.255 * w; return [x, 0.163 + 0.17 * w * Math.sqrt(Math.max(0, 1 - (i / 5.6) ** 2)), z]; }); pts.slice(1).forEach((p, k) => b.rod(pts[k], p, 0.006, dark)); }
  b.rod([0, 0.330, -0.52], [0, 0.332, -0.20], 0.006, dark);
  lump(b, black, 0, 0.17, 0.30, 0.245, 0.155, 0.21);
  b.rod([0, 0.325, 0.24], [0, 0.322, 0.38], 0.007, dark);
  lump(b, black, 0, 0.155, 0.56, 0.155, 0.095, 0.115);
  leg(b, black, [[0, 0.235, 0.55], [0, 0.315, 0.60], [0, 0.330, 0.67]], 0.026);
  [1, -1].forEach((s) => {
    leg(b, black, [[s * 0.07, 0.14, 0.64], [s * 0.085, 0.13, 0.75], [s * 0.03, 0.13, 0.80]], 0.028);
    lump(b, dark, s * 0.145, 0.17, 0.58, 0.02, 0.026, 0.026);
    leg(b, dark, [[s * 0.12, 0.17, 0.63], [s * 0.24, 0.21, 0.70], [s * 0.30, 0.20, 0.80]], 0.013);
    [0, 1, 2].forEach((k) => lump(b, gold, s * (0.31 - k * 0.012), 0.20, 0.82 + k * 0.026, 0.020, 0.008, 0.010));
    [[0.32, 0.55], [0.02, 0.05], [-0.22, -0.42]].forEach(([z, to]) => { leg(b, black, [[s * 0.18, 0.09, z], [s * 0.36, 0.17, z + (to - z) * 0.5], [s * 0.47, 0.02, to]], 0.030); leg(b, black, [[s * 0.47, 0.02, to], [s * 0.55, 0.0, to + (to > 0.3 ? 0.07 : -0.05)]], 0.012); });
    for (let k = 0; k < 16; k += 1) b.rod([s * 0.205, 0.10, 0.18 + k * 0.016], [s * 0.255, 0.075, 0.18 + k * 0.016], 0.0035, gold);
  });
  return b;
}

function ant() {
  const b = new Build();
  const [red, black, hair] = [[0.40, 0.115, 0.030], [0.030, 0.018, 0.015], [0.62, 0.42, 0.14]];
  lump(b, black, 0, 0.36, -0.52, 0.215, 0.205, 0.36, -0.12);
  [-0.66, -0.50, -0.34].forEach((z, i) => b.add(new THREE.TorusGeometry([0.196, 0.214, 0.196][i], 0.006, 6, 40), [0.16, 0.07, 0.03], at(0, 0.36 + (z + 0.52) * 0.12, z, -0.12)));
  lump(b, red, 0, 0.40, -0.13, 0.045, 0.085, 0.040);
  lump(b, red, 0, 0.375, 0.09, 0.105, 0.115, 0.20, 0.1);
  lump(b, red, 0, 0.405, 0.23, 0.10, 0.11, 0.11);
  lump(b, red, 0, 0.42, 0.50, 0.175, 0.135, 0.175, 0.35);
  for (let i = 0; i < 34; i += 1) { const [a, z] = [i * 2.4, -0.82 + (i % 17) * 0.037]; const k = Math.sqrt(Math.max(0, 1 - ((z + 0.52) / 0.36) ** 2)); const [x, y] = [Math.sin(a) * 0.21 * k, Math.abs(Math.cos(a)) * 0.20 * k]; b.rod([x, 0.36 + y, z], [x * 1.35, 0.36 + y * 1.32 + 0.02, z - 0.03], 0.003, hair); }
  [1, -1].forEach((s) => {
    lump(b, [0.02, 0.012, 0.01], s * 0.135, 0.475, 0.51, 0.026, 0.034, 0.034);
    leg(b, red, [[s * 0.07, 0.36, 0.63], [s * 0.075, 0.33, 0.73], [s * 0.015, 0.325, 0.76]], 0.026);
    leg(b, red, [[s * 0.07, 0.45, 0.62], [s * 0.24, 0.60, 0.78], [s * 0.25, 0.46, 1.06]], 0.016);
    [[0.20, 0.62], [0.08, 0.04], [-0.02, -0.52]].forEach(([z, to]) => leg(b, red, [[s * 0.07, 0.31, z], [s * 0.36, 0.46, z + (to - z) * 0.45], [s * 0.52, 0.03, to], [s * 0.58, 0.0, to + (to < 0 ? -0.13 : 0.1)]], 0.024));
  });
  return b;
}

/** A soft studio light on a body, seen from az, el (degrees), without a background. */
async function picture(name, b, az, el, shine, fill = 0.94) {
  const [w, h] = [W * FINE, H * FINE];
  const turn = new THREE.Matrix4().makeRotationX((el * Math.PI) / 180).multiply(new THREE.Matrix4().makeRotationY((az * Math.PI) / 180));
  const v = new THREE.Vector3();
  const p = []; const n = [];
  for (let i = 0; i < b.p.length; i += 3) { p.push(v.set(b.p[i], b.p[i + 1], b.p[i + 2]).applyMatrix4(turn).toArray()); n.push(v.set(b.n[i], b.n[i + 1], b.n[i + 2]).transformDirection(turn).toArray()); }
  const box = [0, 1].map((k) => p.reduce(([lo, hi], q) => [Math.min(lo, q[k]), Math.max(hi, q[k])], [1e9, -1e9]));
  const scale = Math.min((w * fill) / (box[0][1] - box[0][0]), (h * fill) / (box[1][1] - box[1][0]));
  const [cx, cy] = box.map(([lo, hi]) => (lo + hi) / 2);
  const spot = p.map(([x, y, z]) => [w / 2 + (x - cx) * scale, h / 2 - (y - cy) * scale, z]);
  const [img, deep] = [Buffer.alloc(w * h * 4), new Float32Array(w * h).fill(-1e9)];
  const [key, half] = [new THREE.Vector3(-0.45, 0.75, 0.55).normalize(), new THREE.Vector3(-0.45, 0.75, 1.55).normalize()];
  for (let i = 0; i < p.length; i += 3) {
    const [a, c, d] = [spot[i], spot[i + 1], spot[i + 2]];
    const area = (c[0] - a[0]) * (d[1] - a[1]) - (d[0] - a[0]) * (c[1] - a[1]);
    if (Math.abs(area) < 1e-6) continue; // eslint-disable-line no-continue
    const [xs, ys] = [0, 1].map((k) => [a[k], c[k], d[k]]);
    for (let y = Math.max(0, Math.floor(Math.min(...ys))); y <= Math.min(h - 1, Math.ceil(Math.max(...ys))); y += 1) {
      for (let x = Math.max(0, Math.floor(Math.min(...xs))); x <= Math.min(w - 1, Math.ceil(Math.max(...xs))); x += 1) {
        const w1 = ((x - a[0]) * (d[1] - a[1]) - (d[0] - a[0]) * (y - a[1])) / area;
        const w2 = ((c[0] - a[0]) * (y - a[1]) - (x - a[0]) * (c[1] - a[1])) / area;
        const w0 = 1 - w1 - w2;
        const z = w0 * a[2] + w1 * c[2] + w2 * d[2];
        const o = y * w + x;
        if (w0 >= -1e-4 && w1 >= -1e-4 && w2 >= -1e-4 && z > deep[o]) {
          deep[o] = z;
          v.set(0, 0, 0);
          [w0, w1, w2].forEach((k, q) => { v.x += n[i + q][0] * k; v.y += n[i + q][1] * k; v.z += n[i + q][2] * k; });
          v.normalize();
          if (v.z < 0) v.negate();
          const light = 0.55 + 0.35 * v.y + 1.35 * Math.max(0, v.dot(key));
          const gloss = shine * (Math.max(0, v.dot(half)) ** 60 + 0.12 * (1 - v.z) ** 3);
          [0, 1, 2].forEach((k) => { img[o * 4 + k] = 255 * Math.min(1, Math.max(0, b.c[i * 3 + k] * light * 1.25 + gloss)) ** (1 / 2.2); });
          img[o * 4 + 3] = 255;
        }
      }
    }
  }
  await sharp(img, { raw: { width: w, height: h, channels: 4 } }).resize(W, H).webp({ quality: 88 }).toFile(path.join(out, `${name}.webp`));
}

/** Some bushes side by side as one body. */
function thicket(kind) {
  const all = new Build();
  [[0, 0, 0], [0.62, -0.25, 1.9], [-0.60, -0.18, 4.1]].forEach(([x, z, a]) => bush(BUSH[kind]).forEach((b) => { const g = b.done(); g.applyMatrix4(at(x * (BUSH[kind].wide / 0.42), 0, z, 0, a)); ['p', 'n', 'c'].forEach((k, i) => { const { array } = g.attributes[['position', 'normal', 'tint'][i]]; for (let q = 0; q < array.length; q += 1) all[k].push(array[q]); }); }));
  return all;
}
await picture('shiny_blueberry', thicket('blueberry'), 20, 24, 0.05);
await picture('sand_blackberry', thicket('blackberry'), 20, 20, 0.05);
await picture('bess_beetle', passalus(), 52, 34, 0.55);
await picture('florida_carpenter_ant', ant(), 58, 22, 0.30);
