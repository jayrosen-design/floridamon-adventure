// FLORIDAMON=... node tools/sculpt/bison_calf.mjs   Makes tools/sculpt/out/american_bison_calf.glb from Floridamon's grown bison.
// A calf of a few weeks is no small cow: no horns, no hump, no beard and no mane, long legs, a short face and large ears. Its coat is orange-red, paler on the belly and inside the legs, and its nose and eyelids are dark.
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
const ID = 'american_bison_calf';
const SMALL = 0.5; // the length of its body against its mother's
/** How much each part grows or shrinks against the body: across, up, along. */
const SHAPE = [
  [/^root/, [1, 1, 1]], [/^body/, [0.78, 0.82, 0.80]], [/^ribs/, [0.70, 0.80, 0.80]], [/^croup/, [0.78, 0.92, 0.80]], [/^neck/, [0.62, 0.78, 0.86]], [/^head/, [0.92, 1.0, 0.74]], [/^jaw/, [0.90, 0.86, 0.74]], [/^ear/, [1.25, 1.25, 1.2]],
  [/^tail/, [0.9, 0.62, 0.9]], [/^fore.0|^hind.0/, [0.86, 1.04, 0.86]], [/^fore|^hind/, [0.92, 1.12, 0.92]],
];
const rig = await Rig.read(path.join(floridamon, 'public/models/american_bison.glb'));
const shape = rig.names.map((n) => new Vector3(...(SHAPE.find(([like]) => like.test(n))?.[1] ?? [0.2, 0.2, 0.2])));

// ---- body: without horns and without the strands of beard and mane, which are loose pieces ----
const part = rig.mesh()[0];
const [P, UV, J, W] = ['POSITION', 'TEXCOORD_0', 'JOINTS_0', 'WEIGHTS_0'].map((k) => part.getAttribute(k));
const count = P.getCount();
const old = [...Array(count)].map((_, i) => new Vector3().fromArray(P.getElement(i, [])).applyMatrix4(rig.metres));
const strongest = (i) => { const w = W.getElement(i, []); return rig.names[J.getElement(i, [])[w.indexOf(Math.max(...w))]]; };
const bone = old.map((_, i) => strongest(i));
const key = old.map((v) => v.toArray().map((x) => Math.round(x * 2e4)).join());
const all = part.getIndices().getArray();
const up = new Map(key.map((k) => [k, k]));
const top = (a) => { let b = a; while (up.get(b) !== b) b = up.get(b); up.set(a, b); return b; };
for (let i = 0; i < all.length; i += 3) { up.set(top(key[all[i + 1]]), top(key[all[i]])); up.set(top(key[all[i + 2]]), top(key[all[i]])); }
const size3 = new Map();
all.forEach((v) => size3.set(top(key[v]), (size3.get(top(key[v])) ?? 0) + 1));
const HORN = 528 * 3;
const index = [];
for (let i = 0; i < all.length; i += 3) { const n = size3.get(top(key[all[i]])); if (n > 60 && n !== HORN) index.push(all[i], all[i + 1], all[i + 2]); }

const from = rig.names.map((n) => rig.at(rig.pose(), n));
const to = [];
rig.parents.forEach((above, i) => { to[i] = above < 0 ? from[i].clone() : from[i].clone().sub(from[above]).multiply(shape[above]).add(to[above]); });
const flat = (v) => (v.y > 1.3 ? new Vector3(v.x, 1.3 + (v.y - 1.3) * 0.42, v.z) : v.clone()); // no hump, and no knob where the horns grew
const now = old.map((v, i) => { const j = J.getElement(i, []); const w = W.getElement(i, []); return j.reduce((sum, b, k) => sum.addScaledVector(flat(v).sub(from[b]).multiply(shape[b]).add(to[b]), w[k]), new Vector3()); });
const used = new Set(index);
const lift = -Math.min(...now.filter((_, i) => used.has(i)).map((v) => v.y));
now.forEach((v) => { v.y += lift; v.multiplyScalar(SMALL); });
to.forEach((v, i) => { if (rig.parents[i] >= 0) v.y += lift; v.multiplyScalar(SMALL); }); // eslint-disable-line no-param-reassign
const normals = now.map(() => new Vector3());
const seams = new Map(); // vertices that lie in the same place share one normal
key.forEach((k, i) => { if (!seams.has(k)) seams.set(k, i); });
for (let i = 0; i < index.length; i += 3) { const [a, b, c] = [0, 1, 2].map((k) => index[i + k]); const n = now[b].clone().sub(now[a]).cross(now[c].clone().sub(now[a])); [a, b, c].forEach((v) => normals[seams.get(key[v])].add(n)); }

// ---- skin: the pattern of the hair stays, its colors are new ----
const material = part.getMaterial();
const { data, info: { width: size } } = await sharp(material.getBaseColorTexture().getImage()).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const soft = await sharp(data, { raw: { width: size, height: size, channels: 3 } }).blur(size / 90).raw().toBuffer();
const ease = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const done = new Uint8Array(size * size);
function paint(x, y, v, name) {
  const o = (y * size + x) * 3;
  if (done[y * size + x]) return;
  done[y * size + x] = 1;
  if (/eye/.test(name)) return; // the eyes keep their color
  const light = (k) => (data[o + k] + 6) / (soft[o + k] + 6);
  const hair = Math.min(1.35, Math.max(0.68, (light(0) + light(1) + light(2)) / 3)) ** 0.9;
  const low = 1.05 - v.y; // how far below the middle of the body
  let c = [170, 102, 58];
  if (/fore|hind/.test(name)) {
    const inside = ease(0.2, 0.12, Math.abs(v.x)) * ease(0.5, 0.95, low);
    c = mix(mix(c, [178, 122, 78], ease(0.45, 0.8, low)), [204, 174, 136], inside * 0.8);
    c = mix(c, [52, 42, 36], ease(0.095, 0.075, v.y)); // hoofs
  } else if (/body|ribs|croup/.test(name)) c = mix(mix(c, [146, 82, 44], ease(-0.35, -0.7, low)), [196, 154, 112], ease(0.3, 0.42, low));
  else if (/tail/.test(name)) c = mix(c, [104, 60, 36], ease(0.85, 0.65, v.y));
  else if (/head|jaw|ear/.test(name)) {
    c = mix(c, [132, 80, 48], 0.4);
    c = mix(c, [46, 34, 30], ease(1.40, 1.47, v.z)); // the nose
    [-1, 1].forEach((q) => { c = mix(c, [58, 38, 30], 0.85 * ease(0.075, 0.035, Math.hypot(v.x - q * 0.175, v.y - 1.145, v.z - 1.265))); });
  }
  const gray = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
  c.forEach((k, i) => { data[o + i] = Math.min(255, (gray + (k - gray) * 0.62) * hair * 0.92); }); // paler than on photos, because sun and film of the game deepen every color
}
const uv = old.map((_, i) => UV.getElement(i, []).map((v) => v * size));
for (let i = 0; i < index.length; i += 3) {
  const t = [0, 1, 2].map((k) => index[i + k]);
  const [a, b, c] = t.map((v) => uv[v]);
  const area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
  if (Math.abs(area) < 1e-9) continue; // eslint-disable-line no-continue
  const name = size3.get(top(key[t[0]])) === 840 ? 'eye' : bone[t[0]];
  const lo = [0, 1].map((k) => Math.max(0, Math.floor(Math.min(a[k], b[k], c[k])) - 1));
  const hi = [0, 1].map((k) => Math.min(size - 1, Math.ceil(Math.max(a[k], b[k], c[k])) + 1));
  for (let y = lo[1]; y <= hi[1]; y += 1) {
    for (let x = lo[0]; x <= hi[0]; x += 1) {
      const u = ((x + 0.5 - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y + 0.5 - a[1])) / area;
      const w = ((b[0] - a[0]) * (y + 0.5 - a[1]) - (x + 0.5 - a[0]) * (b[1] - a[1])) / area;
      if (u > -0.06 && w > -0.06 && u + w < 1.06) paint(x, y, old[t[0]].clone().multiplyScalar(1 - u - w).addScaledVector(old[t[1]], u).addScaledVector(old[t[2]], w), name);
    }
  }
}
for (let round = 0; round < 6; round += 1) { // the skin runs on a little past its seams
  const was = done.slice();
  for (let y = 1; y < size - 1; y += 1) {
    for (let x = 1; x < size - 1; x += 1) {
      const i = y * size + x;
      const next = was[i] ? undefined : [i - 1, i + 1, i - size, i + size].find((k) => was[k]);
      if (next !== undefined) { data.copyWithin(i * 3, next * 3, next * 3 + 3); done[i] = 1; }
    }
  }
}
material.getBaseColorTexture().setImage(await sharp(data, { raw: { width: size, height: size, channels: 3 } }).resize(512, 512).webp({ quality: 90 }).toBuffer()).setMimeType('image/webp');
material.setNormalTexture(null);

// ---- back into the model: metres, joints without turns, and its walk ----
const { doc } = rig;
const buffer = doc.getRoot().listBuffers()[0];
const put = (type, list, Kind = Float32Array) => doc.createAccessor().setType(type).setArray(Kind.from(list)).setBuffer(buffer);
part.setIndices(put('SCALAR', index, Uint32Array));
part.setAttribute('POSITION', put('VEC3', now.flatMap((v) => v.toArray())));
part.setAttribute('NORMAL', put('VEC3', now.flatMap((_, i) => normals[seams.get(key[i])].clone().normalize().toArray())));
rig.joints.forEach((j, i) => { const above = rig.parents[i]; j.setTranslation(above < 0 ? [0, 0, 0] : to[i].clone().sub(to[above]).toArray()); });
rig.skin.setInverseBindMatrices(put('MAT4', to.flatMap((v) => new Matrix4().makeTranslation(-v.x, -v.y, -v.z).toArray())));
doc.getRoot().listNodes().filter((n) => n.getMesh()).forEach((n) => n.setTranslation([0, 0, 0]).setRotation([0, 0, 0, 1]).setScale([1, 1, 1]));
doc.getRoot().listAnimations().forEach((a) => {
  a.listChannels().filter((c) => c.getTargetPath() === 'translation').forEach((c) => {
    const i = rig.joints.indexOf(c.getTargetNode());
    const rest = rig.parents[i] < 0 ? new Vector3() : to[i].clone().sub(to[rig.parents[i]]);
    const s = c.getSampler();
    const list = [];
    for (let k = 0; k < s.getOutput().getCount(); k += 1) list.push(...new Vector3().fromArray(s.getOutput().getElement(k, [])).sub(rig.rest[i].t).multiplyScalar(SMALL).add(rest).toArray());
    s.setOutput(put('VEC3', list));
  });
  const more = a.getExtras();
  if (more.speed) a.setExtras({ ...more, speed: more.speed * SMALL });
});
await doc.transform(prune(), dedup(), quantize({ quantizePosition: 14 }));
doc.getRoot().listExtensionsUsed().filter((e) => e.extensionName === 'EXT_meshopt_compression').forEach((e) => e.dispose());
const file = path.join(here, `out/${ID}.glb`);
writeFileSync(file, await new NodeIO().registerExtensions(ALL_EXTENSIONS).writeBinary(doc));
const box = [0, 1, 2].map((k) => { const list = [...used].map((i) => now[i].getComponent(k)); return [list.reduce((a, b) => Math.min(a, b)), list.reduce((a, b) => Math.max(a, b))].map((v) => Number(v.toFixed(4))); });
writeFileSync(path.join(here, `out/${ID}.json`), JSON.stringify({ id: ID, tris: index.length / 3, bytes: statSync(file).size, size: box.map(([a, b]) => Number((b - a).toFixed(4))), min: box.map((b) => b[0]), max: box.map((b) => b[1]) }));
console.log(ID, index.length / 3, 'triangles', box, `${(statSync(file).size / 1e3).toFixed(0)} KB`);
