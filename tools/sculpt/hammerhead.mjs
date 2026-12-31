// FLORIDAMON=... node tools/sculpt/hammerhead.mjs   Makes tools/sculpt/out/great_hammerhead.glb from Floridamon's great hammerhead.
// What tells this shark from other hammerheads is set right: the front of the head is nearly straight with a shallow notch in the middle, the first fin on the back is very tall and curves back, and a grown one has no dark tips below.
import { statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, quantize } from '@gltf-transform/functions';
import sharp from 'sharp';
import { Vector3 } from 'three';
import Rig from '../rig.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const floridamon = process.env.FLORIDAMON ?? path.join(here, '../../../floridamon');
const ID = 'great_hammerhead';
const FIN = { foot: 0.27, high: 0.67, from: 0.12, to: 0.9 }; // the first fin on the back in the model: where it begins, its height, and where it stands along the body, in m
const rig = await Rig.read(path.join(floridamon, `public/models/${ID}.glb`));
const part = rig.mesh()[0];
const [P, UV] = ['POSITION', 'TEXCOORD_0'].map((k) => part.getAttribute(k));
const old = [...Array(P.getCount())].map((_, i) => new Vector3().fromArray(P.getElement(i, [])).applyMatrix4(rig.metres));
const ease = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// ---- body ----
/** How far the head reaches forward this far from its middle, now and as it should be. */
const front = (x) => Math.max(...old.filter((v) => v.z > 1.5 && Math.abs(v.x - x) < 0.022).map((v) => v.z));
const edge = [...Array(45)].map((_, i) => front(-0.55 + i * 0.025));
const now = (x) => { const k = Math.min(43.999, Math.max(0, (x + 0.55) / 0.025)); const i = Math.floor(k); return edge[i] + (edge[i + 1] - edge[i]) * (k - i); };
const true1 = (x) => 1.915 - 0.055 * (Math.abs(x) / 0.54) ** 2 - 0.10 * ease(0.47, 0.56, Math.abs(x)) - 0.02 * Math.exp(-((x / 0.045) ** 2));
const shaped = old.map((v) => {
  const n = v.clone();
  if (v.z > 1.6) n.z += (true1(v.x) - now(v.x)) * ease(1.62, 1.84, v.z);
  if (Math.abs(v.x) < 0.07 && v.y > FIN.foot && v.z > FIN.from && v.z < FIN.to) {
    const t = Math.min(1, (v.y - FIN.foot) / FIN.high);
    n.y += 0.11 * t ** 1.4;
    n.z += 0.05 * Math.sin(Math.PI * t ** 0.8) - 0.16 * t ** 3; // the front edge bulges, the tip hangs back
  }
  return n;
});
const back = rig.metres.clone().invert();
const buffer = rig.doc.getRoot().listBuffers()[0];
part.setAttribute('POSITION', rig.doc.createAccessor().setType('VEC3').setArray(Float32Array.from(shaped.flatMap((v) => v.clone().applyMatrix4(back).toArray()))).setBuffer(buffer));

// ---- skin: the tips of the front fins become as pale as the rest of them ----
const picture = part.getMaterial().getBaseColorTexture();
const { data, info: { width: size } } = await sharp(picture.getImage()).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const uv = old.map((_, i) => UV.getElement(i, []).map((v) => v * size));
const index = part.getIndices().getArray();
/** Calls fn(texel, place on the body) for the skin of all triangles that fit. */
function over(fits, fn) {
  for (let i = 0; i < index.length; i += 3) {
    const t = [0, 1, 2].map((k) => index[i + k]);
    const [a, b, c] = t.map((v) => uv[v]);
    const area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
    if (Math.abs(area) < 1e-9 || !t.some((v) => fits(old[v]))) continue; // eslint-disable-line no-continue
    const lo = [0, 1].map((k) => Math.max(0, Math.floor(Math.min(a[k], b[k], c[k])) - 2));
    const hi = [0, 1].map((k) => Math.min(size - 1, Math.ceil(Math.max(a[k], b[k], c[k])) + 2));
    for (let y = lo[1]; y <= hi[1]; y += 1) {
      for (let x = lo[0]; x <= hi[0]; x += 1) {
        const u = ((x + 0.5 - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y + 0.5 - a[1])) / area;
        const w = ((b[0] - a[0]) * (y + 0.5 - a[1]) - (x + 0.5 - a[0]) * (b[1] - a[1])) / area;
        if (u > -0.4 && w > -0.4 && u + w < 1.4) fn((y * size + x) * 3, old[t[0]].clone().multiplyScalar(1 - u - w).addScaledVector(old[t[1]], u).addScaledVector(old[t[2]], w));
      }
    }
  }
}
const fin = (v) => Math.abs(v.x) > 0.4 && v.z < 0.9 && v.z > 0;
const pale = [];
over(fin, (o, v) => { if (Math.abs(v.x) > 0.42 && Math.abs(v.x) < 0.54) pale.push([data[o], data[o + 1], data[o + 2]]); });
const light = pale.filter(([r]) => r > 120);
const mean = [0, 1, 2].map((k) => light.reduce((s, c) => s + c[k], 0) / light.length);
const done = new Set();
over(fin, (o, v) => {
  if (done.has(o) || data[o] >= mean[0]) return;
  done.add(o);
  const dark = ease(0.46, 0.58, Math.abs(v.x)) * (data[o] < 110 ? 1 : 0.6);
  for (let k = 0; k < 3; k += 1) data[o + k] += (mean[k] - data[o + k]) * dark;
});
picture.setImage(await sharp(data, { raw: { width: size, height: size, channels: 3 } }).webp({ quality: 92 }).toBuffer()).setMimeType('image/webp');

await rig.doc.transform(prune(), dedup(), quantize({ quantizePosition: 14 }));
rig.doc.getRoot().listExtensionsUsed().filter((e) => e.extensionName === 'EXT_meshopt_compression').forEach((e) => e.dispose());
const file = path.join(here, `out/${ID}.glb`);
writeFileSync(file, await new NodeIO().registerExtensions(ALL_EXTENSIONS).writeBinary(rig.doc));
const box = [0, 1, 2].map((k) => { const all = shaped.map((v) => v.getComponent(k)); return [Math.min(...all), Math.max(...all)].map((v) => Number(v.toFixed(4))); });
writeFileSync(path.join(here, `out/${ID}.json`), JSON.stringify({ id: ID, tris: index.length / 3, bytes: statSync(file).size, size: box.map(([a, b]) => Number((b - a).toFixed(4))), min: box.map((b) => b[0]), max: box.map((b) => b[1]) }));
console.log(ID, 'pale skin', mean.map(Math.round), done.size, 'texels', box, (statSync(file).size / 1e3).toFixed(0), 'KB');
