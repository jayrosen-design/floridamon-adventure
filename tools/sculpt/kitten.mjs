// FLORIDAMON=... node tools/sculpt/kitten.mjs   Makes tools/sculpt/out/florida_panther_kitten.glb from Floridamon's grown panther.
// A kitten of two months is no small grown cat: large head and ears, short thick legs, short tail. Its coat has dark spots, its tail rings, and its eyes are blue.
import { statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, quantize } from '@gltf-transform/functions';
import sharp from 'sharp';
import { Matrix4, Vector3 } from 'three';
import Rig from '../rig.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const floridamon = process.env.FLORIDAMON ?? path.join(here, '../../../floridamon');
const ID = 'florida_panther_kitten';
const SMALL = 0.5; // the length of its body against its mother's
/** How much each part grows or shrinks against the body: across, up, along. */
const SHAPE = [
  [/^spine|^ribs/, [1.2, 1.08, 0.9]], [/^neck/, [1.12, 1.06, 0.8]], [/^head|^jaw/, [1.4, 1.38, 1.24]], [/^ear/, [1.5, 1.42, 1.4]],
  [/^tail/, [1.12, 0.74, 0.74]], [/^arm|^thigh/, [1.14, 0.8, 1.04]], [/^forearm|^shin/, [1.26, 0.7, 1.0]], [/^paw|^foot/, [1.34, 0.82, 1.12]],
];
const rig = await Rig.read(path.join(floridamon, 'public/models/florida_panther.glb'));
const shape = rig.names.map((n) => new Vector3(...(SHAPE.find(([like]) => like.test(n))?.[1] ?? [1, 1, 1])));

// ---- body ----
const from = rig.names.map((n) => rig.at(rig.pose(), n));
const to = [];
rig.parents.forEach((up, i) => { to[i] = up < 0 ? from[i].clone() : from[i].clone().sub(from[up]).multiply(shape[up]).add(to[up]); });
const part = rig.mesh()[0];
const [P, N, UV, J, W] = ['POSITION', 'NORMAL', 'TEXCOORD_0', 'JOINTS_0', 'WEIGHTS_0'].map((k) => part.getAttribute(k));
const count = P.getCount();
const old = [...Array(count)].map((_, i) => new Vector3().fromArray(P.getElement(i, [])).applyMatrix4(rig.metres));
const now = old.map((v, i) => { const j = J.getElement(i, []); const w = W.getElement(i, []); return j.reduce((sum, b, k) => sum.addScaledVector(v.clone().sub(from[b]).multiply(shape[b]).add(to[b]), w[k]), new Vector3()); });
const lift = -Math.min(...now.map((v) => v.y)); // the short legs still stand on the ground
now.forEach((v) => { v.y += lift; v.multiplyScalar(SMALL); });
to.forEach((v, i) => { if (rig.parents[i] >= 0) v.y += lift; v.multiplyScalar(SMALL); });
const index = part.getIndices().getArray();
const normals = now.map(() => new Vector3());
const seams = new Map(); // vertices that lie in the same place share one normal
const key = old.map((v) => v.toArray().map((x) => Math.round(x * 2e4)).join());
key.forEach((k, i) => { if (!seams.has(k)) seams.set(k, i); });
for (let i = 0; i < index.length; i += 3) { const [a, b, c] = [0, 1, 2].map((k) => index[i + k]); const n = now[b].clone().sub(now[a]).cross(now[c].clone().sub(now[a])); [a, b, c].forEach((v) => normals[seams.get(key[v])].add(n)); }

// ---- skin: spots in rows along the body, rings on the tail, blue eyes ----
const material = part.getMaterial();
const { data, info: { width: size } } = await sharp(material.getBaseColorTexture().getImage()).removeAlpha().raw().toBuffer({ resolveWithObject: true });
let seed = 7;
const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const strongest = (i) => { const w = W.getElement(i, []); return rig.names[J.getElement(i, [])[w.indexOf(Math.max(...w))]]; };
const bone = [...Array(count)].map((_, i) => strongest(i));
const spots = [];
const tries = [...Array(count).keys()].sort(() => random() - 0.5);
tries.forEach((i) => {
  if (!/spine|ribs|neck|arm|thigh|shin/.test(bone[i]) || (/spine|ribs/.test(bone[i]) && old[i].y < 0.4)) return;
  const wide = /spine|ribs/.test(bone[i]) ? 0.012 + 0.017 * random() : 0.008 + 0.011 * random();
  if (spots.every((s) => s.at.distanceTo(old[i]) > (s.wide + wide) * 1.35 + 0.006)) spots.push({ at: old[i], wide, long: 1.1 + 0.9 * random(), turn: 6.3 * random() });
});
const tail = rig.names.map((n, i) => (n.startsWith('tail') ? from[i] : null)).filter(Boolean);
const along = (v) => { let best = [9, 0]; tail.slice(1).forEach((b, i) => { const a = tail[i]; const ab = b.clone().sub(a); const u = Math.min(1.6, Math.max(0, v.clone().sub(a).dot(ab) / ab.lengthSq())); const d = a.clone().addScaledVector(ab, u).distanceTo(v); if (d < best[0]) best = [d, i + u]; }); return best[1]; };
const ease = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const done = new Uint8Array(size * size);
function paint(x, y, v, name) {
  const o = (y * size + x) * 3;
  if (done[y * size + x]) return;
  done[y * size + x] = 1;
  let [r, g, b] = data.subarray(o, o + 3);
  const olive = /head/.test(name) && r > 60 && g > r * 0.86 && b < g * 0.72 && r < 190;
  if (olive) { [r, g, b] = [g * 0.62, g * 0.95, g * 1.45]; } else {
    const grey = (r + g + b) / 3;
    const pale = grey > 40 ? 0.26 : 0;
    [r, g, b] = [r + (grey * 1.05 - r) * pale, g + (grey * 1.0 - g) * pale, b + (grey * 0.94 - b) * pale]; // a kitten's coat is grayer than its mother's
    let dark = 0;
    if (/tail/.test(name)) dark = 0.72 * ease(0.1, 0.5, Math.sin(along(v) * 6.9 - 0.6));
    else if (/head/.test(name)) dark = v.y > 0.72 && Math.abs(v.x) < 0.05 ? 0.5 * ease(0.2, 0.7, Math.sin(v.x * 260 + 1.57)) * ease(0.72, 0.75, v.y) : 0; // stripes on the forehead
    else spots.forEach((s) => { const a = Math.atan2(v.y - s.at.y, v.z - s.at.z); const d = Math.hypot(v.x - s.at.x, v.y - s.at.y, (v.z - s.at.z) / s.long) * (1 + 0.14 * Math.sin(3 * a + s.turn) + 0.09 * Math.sin(5 * a + 2 * s.turn)); if (d < s.wide * 1.2) dark = Math.max(dark, 0.8 * (1 - ease(s.wide * 0.6, s.wide * 1.2, d))); });
    [r, g, b] = [r + (50 - r) * dark, g + (36 - g) * dark, b + (27 - b) * dark];
  }
  data[o] = Math.min(255, r); data[o + 1] = Math.min(255, g); data[o + 2] = Math.min(255, b);
}
const uv = [...Array(count)].map((_, i) => UV.getElement(i, []).map((v) => v * size));
for (let i = 0; i < index.length; i += 3) {
  const t = [0, 1, 2].map((k) => index[i + k]);
  const [a, b, c] = t.map((v) => uv[v]);
  const area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
  if (Math.abs(area) < 1e-9) continue;
  const lo = [0, 1].map((k) => Math.max(0, Math.floor(Math.min(a[k], b[k], c[k])) - 1));
  const hi = [0, 1].map((k) => Math.min(size - 1, Math.ceil(Math.max(a[k], b[k], c[k])) + 1));
  for (let y = lo[1]; y <= hi[1]; y += 1) for (let x = lo[0]; x <= hi[0]; x += 1) {
    const u = ((x + 0.5 - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y + 0.5 - a[1])) / area;
    const w = ((b[0] - a[0]) * (y + 0.5 - a[1]) - (x + 0.5 - a[0]) * (b[1] - a[1])) / area;
    if (u > -0.06 && w > -0.06 && u + w < 1.06) paint(x, y, old[t[0]].clone().multiplyScalar(1 - u - w).addScaledVector(old[t[1]], u).addScaledVector(old[t[2]], w), bone[t[0]]);
  }
}
for (let round = 0; round < 6; round += 1) { // the skin runs on a little past its seams
  const was = done.slice();
  for (let y = 1; y < size - 1; y += 1) for (let x = 1; x < size - 1; x += 1) {
    const i = y * size + x;
    const next = was[i] ? undefined : [i - 1, i + 1, i - size, i + size].find((k) => was[k]);
    if (next !== undefined) { data.copyWithin(i * 3, next * 3, next * 3 + 3); done[i] = 1; }
  }
}
material.getBaseColorTexture().setImage(await sharp(data, { raw: { width: size, height: size, channels: 3 } }).resize(512, 512).webp({ quality: 90 }).toBuffer()).setMimeType('image/webp');
material.setNormalTexture(null);

// ---- back into the model: metres, joints without turns, and its walk ----
const { doc } = rig;
const buffer = doc.getRoot().listBuffers()[0];
const put = (type, list, Kind = Float32Array) => doc.createAccessor().setType(type).setArray(Kind.from(list)).setBuffer(buffer);
part.setAttribute('POSITION', put('VEC3', now.flatMap((v) => v.toArray())));
part.setAttribute('NORMAL', put('VEC3', now.flatMap((_, i) => normals[seams.get(key[i])].clone().normalize().toArray())));
rig.joints.forEach((j, i) => { const up = rig.parents[i]; j.setTranslation(up < 0 ? [0, 0, 0] : to[i].clone().sub(to[up]).toArray()); });
rig.skin.setInverseBindMatrices(put('MAT4', to.flatMap((v) => new Matrix4().makeTranslation(-v.x, -v.y, -v.z).toArray())));
doc.getRoot().listNodes().filter((n) => n.getMesh()).forEach((n) => n.setTranslation([0, 0, 0]).setRotation([0, 0, 0, 1]).setScale([1, 1, 1]));
doc.getRoot().listAnimations().forEach((a) => {
  a.listChannels().filter((c) => c.getTargetPath() === 'translation').forEach((c) => {
    const i = rig.joints.indexOf(c.getTargetNode());
    const rest = rig.parents[i] < 0 ? new Vector3() : to[i].clone().sub(to[rig.parents[i]]);
    const s = c.getSampler();
    const all = [];
    for (let k = 0; k < s.getOutput().getCount(); k += 1) all.push(...new Vector3().fromArray(s.getOutput().getElement(k, [])).sub(rig.rest[i].t).multiplyScalar(SMALL * 0.8).add(rest).toArray());
    s.setOutput(put('VEC3', all));
  });
  const more = a.getExtras();
  if (more.speed) a.setExtras({ ...more, speed: more.speed * SMALL * 0.8 });
});
await doc.transform(prune(), dedup(), quantize({ quantizePosition: 14 }));
doc.getRoot().listExtensionsUsed().filter((e) => e.extensionName === 'EXT_meshopt_compression').forEach((e) => e.dispose());
const file = path.join(here, `out/${ID}.glb`);
writeFileSync(file, await new NodeIO().registerExtensions(ALL_EXTENSIONS).writeBinary(doc));
const box = [0, 1, 2].map((k) => { const all = now.map((v) => v.getComponent(k)); return [Math.min(...all), Math.max(...all)].map((v) => Number(v.toFixed(4))); });
writeFileSync(path.join(here, `out/${ID}.json`), JSON.stringify({ id: ID, tris: index.length / 3, bytes: statSync(file).size, size: box.map(([a, b]) => Number((b - a).toFixed(4))), min: box.map((b) => b[0]), max: box.map((b) => b[1]) }));
console.log(ID, spots.length, 'spots', box, (statSync(file).size / 1e3).toFixed(0), 'KB');
