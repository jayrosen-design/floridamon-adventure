// FLORIDAMON=... node tools/sculpt/key_deer.mjs   Makes tools/sculpt/out/key_deer.glb and key_deer_fawn.glb from Floridamon's Key deer, which is a buck with full antlers, and a dog from its coyote.
// The game plays on 21 May: a doe never has antlers, and a buck has only short soft ones then. A fawn of a few weeks is no small doe: long legs, a short face, large ears, a red coat and white spots, in two rows along the back and scattered on the sides. The dog is somebody's pet: folded ears, a brown and white coat and a red collar.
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
const EYE = 280; // triangles
const EAR = 576;

/** A model without its small loose pieces: antlers, claws and whiskers. Eyes and ears are pieces too, and they stay. */
async function bare(id) {
  const rig = await Rig.read(path.join(floridamon, `public/models/${id}.glb`));
  const [part] = rig.mesh();
  const P = part.getAttribute('POSITION');
  const back = rig.metres.clone().invert();
  const points = [...Array(P.getCount())].map((_, i) => new Vector3().fromArray(P.getElement(i, [])).applyMatrix4(rig.metres));
  const key = points.map((v) => v.toArray().map((x) => Math.round(x * 2e4)).join());
  const all = part.getIndices().getArray();
  const up = new Map(key.map((k) => [k, k]));
  const top = (a) => { let b = a; while (up.get(b) !== b) b = up.get(b); up.set(a, b); return b; };
  for (let i = 0; i < all.length; i += 3) { up.set(top(key[all[i + 1]]), top(key[all[i]])); up.set(top(key[all[i + 2]]), top(key[all[i]])); }
  const many = new Map();
  for (let i = 0; i < all.length; i += 3) { const k = top(key[all[i]]); many.set(k, (many.get(k) ?? 0) + 1); }
  const piece = (v) => many.get(top(key[v]));
  const index = [];
  for (let i = 0; i < all.length; i += 3) { const n = piece(all[i]); if (n === EYE || n >= EAR) index.push(all[i], all[i + 1], all[i + 2]); }
  // the knobs on which the antlers stood
  if (id === 'key_deer') points.forEach((v, i) => { const x = Math.abs(v.x); const top = 0.946 - 0.012 * (x / 0.04) ** 2; if (piece(i) > EAR && v.z > 0.40 && v.z < 0.47 && x < 0.045 && v.y > top) { v.y = top + (v.y - top) * 0.12; P.setElement(i, v.clone().applyMatrix4(back).toArray()); } });
  return { rig, part, points, key, index, piece };
}

const put = ({ doc }, type, list, Kind = Float32Array) => doc.createAccessor().setType(type).setArray(Kind.from(list)).setBuffer(doc.getRoot().listBuffers()[0]);

async function save({ rig: { doc }, index }, id, points) {
  await doc.transform(prune(), dedup(), quantize({ quantizePosition: 14 }));
  doc.getRoot().listExtensionsUsed().filter((e) => e.extensionName === 'EXT_meshopt_compression').forEach((e) => e.dispose());
  const file = path.join(here, `out/${id}.glb`);
  writeFileSync(file, await new NodeIO().registerExtensions(ALL_EXTENSIONS).writeBinary(doc));
  const box = [0, 1, 2].map((k) => index.reduce(([a, b], i) => [Math.min(a, points[i].getComponent(k)), Math.max(b, points[i].getComponent(k))], [9, -9]).map((v) => Number(v.toFixed(4))));
  writeFileSync(path.join(here, `out/${id}.json`), JSON.stringify({ id, tris: index.length / 3, bytes: statSync(file).size, size: box.map(([a, b]) => Number((b - a).toFixed(4))), min: box.map((b) => b[0]), max: box.map((b) => b[1]) }));
  console.log(id, index.length / 3, 'triangles', box, `${(statSync(file).size / 1e3).toFixed(0)} KB`);
}

/** The tail hangs in the shadow of the body only while it rests. That painted shadow goes, or the raised flag would be dark. Its light hair becomes as white as it is in life. */
async function unshade({ part, points, index }) {
  const dark = part.getMaterial().getOcclusionTexture();
  const { data, info: { width, height } } = await sharp(dark.getImage()).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const UV = part.getAttribute('TEXCOORD_0');
  const free = Buffer.alloc(width * height);
  for (let i = 0; i < index.length; i += 3) {
    const { x: across, y: up, z: along } = points[index[i]];
    if (Math.abs(across) > 0.045 || along > -0.40 || up < 0.42) continue; // eslint-disable-line no-continue
    const [a, b, c] = [0, 1, 2].map((k) => { const [u, v] = UV.getElement(index[i + k], []); return [u * width, v * height]; });
    const area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
    const lo = [0, 1].map((k) => Math.max(0, Math.floor(Math.min(a[k], b[k], c[k])) - 1));
    const hi = [Math.min(width - 1, Math.ceil(Math.max(a[0], b[0], c[0])) + 1), Math.min(height - 1, Math.ceil(Math.max(a[1], b[1], c[1])) + 1)];
    for (let y = lo[1]; y <= hi[1]; y += 1) {
      for (let x = lo[0]; x <= hi[0]; x += 1) {
        const u = ((x + 0.5 - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y + 0.5 - a[1])) / area;
        const w = ((b[0] - a[0]) * (y + 0.5 - a[1]) - (x + 0.5 - a[0]) * (b[1] - a[1])) / area;
        if (u > -0.1 && w > -0.1 && u + w < 1.1) free[y * width + x] = 255;
      }
    }
  }
  const soft = await sharp(free, { raw: { width, height, channels: 1 } }).blur(width / 170).toColourspace('b-w').raw().toBuffer();
  for (let i = 0; i < width * height; i += 1) data[i * 3] += (255 - data[i * 3]) * Math.min(1, soft[i] / 190);
  dark.setImage(await sharp(data, { raw: { width, height, channels: 3 } }).webp({ quality: 92 }).toBuffer()).setMimeType('image/webp');
  const skin = part.getMaterial().getBaseColorTexture();
  const { data: hair, info: { width: wide, height: high } } = await sharp(skin.getImage()).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const where = await sharp(soft, { raw: { width, height, channels: 1 } }).resize(wide, high).toColourspace('b-w').raw().toBuffer();
  for (let i = 0; i < wide * high; i += 1) {
    const light = Math.min(1, Math.max(0, (hair[i * 3 + 2] - 105) / 40)) * Math.min(1, where[i] / 190); // brown hair has little blue
    for (let k = 0; k < 3; k += 1) hair[i * 3 + k] += (252 - hair[i * 3 + k]) * light * 0.85;
  }
  skin.setImage(await sharp(hair, { raw: { width: wide, height: high, channels: 3 } }).webp({ quality: 92 }).toBuffer()).setMimeType('image/webp');
}

// ---- the doe ----
const doe = await bare('key_deer');
await unshade(doe);
doe.part.setIndices(put(doe.rig, 'SCALAR', doe.index, Uint32Array));
await save(doe, 'key_deer', doe.points);

// ---- a new body from an old one ----
const ease = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** small: its length against the old one. shape: how much each part grows or shrinks against the body: across, up, along. bend(v, bone, piece): moves a point. coat(model): gives the function that paints one dot of the skin. */
async function remake(model, { id, small, shape: list, bend = () => {}, coat }) {
  const { rig, part, points: old, key, index, piece } = model;
  const [UV, J, W] = ['TEXCOORD_0', 'JOINTS_0', 'WEIGHTS_0'].map((k) => part.getAttribute(k));
  const shape = rig.names.map((n) => new Vector3(...list.find(([like]) => like.test(n))[1]));
  const bone = old.map((_, i) => { const w = W.getElement(i, []); return rig.names[J.getElement(i, [])[w.indexOf(Math.max(...w))]]; });
  const from = rig.names.map((n) => rig.at(rig.pose(), n));
  const to = [];
  rig.parents.forEach((above, i) => { to[i] = above < 0 ? from[i].clone() : from[i].clone().sub(from[above]).multiply(shape[above]).add(to[above]); });
  const bent = old.map((v, i) => { const q = v.clone(); bend(q, bone[i], piece(i)); return q; });
  const now = bent.map((v, i) => { const j = J.getElement(i, []); const w = W.getElement(i, []); return j.reduce((sum, b, k) => sum.addScaledVector(v.clone().sub(from[b]).multiply(shape[b]).add(to[b]), w[k]), new Vector3()); });
  const used = [...new Set(index)];
  const lift = -Math.min(...used.map((i) => now[i].y));
  now.forEach((v) => { v.y += lift; v.multiplyScalar(small); });
  to.forEach((v, i) => { if (rig.parents[i] >= 0) v.y += lift; v.multiplyScalar(small); }); // eslint-disable-line no-param-reassign
  const normals = now.map(() => new Vector3());
  const seams = new Map(); // points that lie in the same place share one normal
  key.forEach((k, i) => { if (!seams.has(k)) seams.set(k, i); });
  for (let i = 0; i < index.length; i += 3) { const t = [0, 1, 2].map((k) => index[i + k]); const n = now[t[1]].clone().sub(now[t[0]]).cross(now[t[2]].clone().sub(now[t[0]])); t.forEach((v) => normals[seams.get(key[v])].add(n)); }

  // the skin, dot by dot
  const material = part.getMaterial();
  const { data, info: { width: size } } = await sharp(material.getBaseColorTexture().getImage()).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const soft = await sharp(data, { raw: { width: size, height: size, channels: 3 } }).blur(size / 90).raw().toBuffer();
  const color = coat({ old, bone, used });
  const done = new Uint8Array(size * size);
  const paint = (x, y, v, name) => {
    const at = y * size + x;
    if (done[at]) return;
    done[at] = 1;
    const o = at * 3;
    const was = [...data.subarray(o, o + 3)];
    const [c, much] = color(v, name, was) ?? [was, 0];
    const hair = Math.min(1.3, Math.max(0.72, ((was[0] + 6) / (soft[o] + 6) + (was[1] + 6) / (soft[o + 1] + 6)) / 2)); // light and dark of the old hair
    c.forEach((q, i) => { data[o + i] = Math.min(255, was[i] + (q * hair * 0.94 - was[i]) * much); });
  };
  const uv = old.map((_, i) => UV.getElement(i, []).map((v) => v * size));
  for (let i = 0; i < index.length; i += 3) {
    const t = [0, 1, 2].map((k) => index[i + k]);
    const [a, b, c] = t.map((v) => uv[v]);
    const area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
    if (Math.abs(area) < 1e-9) continue; // eslint-disable-line no-continue
    const name = piece(t[0]) === EYE ? 'eye' : bone[t[0]];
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
  material.getBaseColorTexture().setImage(await sharp(data, { raw: { width: size, height: size, channels: 3 } }).resize(768, 768).webp({ quality: 90 }).toBuffer()).setMimeType('image/webp');
  material.setNormalTexture(null);

  // back into the model: metres, joints without turns, and its walk
  const { doc } = rig;
  part.setIndices(put(rig, 'SCALAR', index, Uint32Array));
  part.setAttribute('POSITION', put(rig, 'VEC3', now.flatMap((v) => v.toArray())));
  part.setAttribute('NORMAL', put(rig, 'VEC3', now.flatMap((_, i) => normals[seams.get(key[i])].clone().normalize().toArray())));
  rig.joints.forEach((j, i) => { const above = rig.parents[i]; j.setTranslation(above < 0 ? [0, 0, 0] : to[i].clone().sub(to[above]).toArray()); });
  rig.skin.setInverseBindMatrices(put(rig, 'MAT4', to.flatMap((v) => new Matrix4().makeTranslation(-v.x, -v.y, -v.z).toArray())));
  doc.getRoot().listNodes().filter((n) => n.getMesh()).forEach((n) => n.setTranslation([0, 0, 0]).setRotation([0, 0, 0, 1]).setScale([1, 1, 1]));
  doc.getRoot().listAnimations().forEach((a) => {
    a.listChannels().filter((c) => c.getTargetPath() === 'translation').forEach((c) => {
      const i = rig.joints.indexOf(c.getTargetNode());
      const rest = rig.parents[i] < 0 ? new Vector3() : to[i].clone().sub(to[rig.parents[i]]);
      const s = c.getSampler();
      const moves = [];
      for (let k = 0; k < s.getOutput().getCount(); k += 1) moves.push(...new Vector3().fromArray(s.getOutput().getElement(k, [])).sub(rig.rest[i].t).multiplyScalar(small).add(rest).toArray());
      s.setOutput(put(rig, 'VEC3', moves));
    });
    const more = a.getExtras();
    if (more.speed) a.setExtras({ ...more, speed: more.speed * small });
  });
  await save(model, id, now);
}

// ---- the fawn ----
const noise = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
/** Spots on its mother's measures, in meters: how far from the spine or how far below the back, z along the body, size. */
const SPOTS = [];
for (let z = -0.43; z < 0.30; z += 0.044) SPOTS.push([0.026, null, z + 0.008 * noise(z, 1), 0.0105]); // beside the spine
for (let row = 0; row < 5; row += 1) for (let z = -0.42; z < 0.27; z += 0.064) { const [a, b, c] = [1, 2, 3].map((k) => noise(row * 7.3 + k, z * 9.1)); if (c > 0.15) SPOTS.push([null, 0.052 + row * 0.041 + (a - 0.5) * 0.024, z + (row % 2) * 0.032 + (b - 0.5) * 0.030, 0.0085 + 0.005 * c]); } // on the sides

const small = await bare('key_deer');
await unshade(small);
await remake(small, {
  id: 'key_deer_fawn',
  small: 0.5,
  shape: [
    [/^root/, [1, 1, 1]], [/^spine|^ribs/, [0.88, 0.86, 0.78]], [/^neck/, [0.92, 0.80, 0.88]], [/^head|^jaw/, [1.26, 1.24, 0.98]], [/^ear/, [1.30, 1.22, 1.25]], [/^tail/, [0.9, 0.86, 0.9]],
    [/^(arm|thigh)/, [0.84, 1.10, 0.84]], [/^(forearm|shin|cannon|hind)/, [0.92, 1.16, 0.92]], [/^(hoof|heel)/, [1, 1.02, 1]],
  ],
  coat({ old, bone, used }) {
    const line = []; // how high its back is along the body
    used.forEach((i) => { const k = Math.round(old[i].z * 40); if (/spine|ribs|tail|thigh/.test(bone[i])) line[k + 40] = Math.max(line[k + 40] ?? 0, old[i].y); });
    const under = (v) => { const k = v.z * 40 + 40; const a = Math.floor(k); return (line[a] ?? 0.7) + ((line[a + 1] ?? line[a] ?? 0.7) - (line[a] ?? 0.7)) * (k - a) - v.y; };
    const spot = (v) => { const [far, low] = [Math.abs(v.x), under(v)]; return SPOTS.reduce((most, [x, y, z, r]) => ((x === null) === (low > 0.03 || far > 0.055) ? Math.max(most, ease(r * 1.3, r * 0.7, Math.hypot(x === null ? low - y : (far - x) * 0.9, (v.z - z) * 0.85))) : most), 0); };
    return (v, name, was) => {
      const [most, least] = [Math.max(...was), Math.min(...was)];
      const brown = ease(0.24, 0.42, (most - least) / Math.max(most, 1)); // white parts, nose, hoofs and eyes keep their color
      if (name === 'eye' || !brown) return null;
      const c = /arm|cannon|hoof|shin|hind|heel/.test(name) ? [164, 124, 92] : [146, 100, 68];
      const k = /spine|ribs|thigh|arm/.test(name) ? 0.9 * spot(v) * ease(0.44, 0.50, v.y) : 0;
      return [c.map((q, i) => q + ([240, 232, 218][i] - q) * k), brown];
    };
  },
});

// ---- the dog ----
const FOLD = 0.612; // m: from here on its ears hang down
await remake(await bare('coyote'), {
  id: 'dog',
  small: 0.94,
  shape: [
    [/^root/, [1, 1, 1]], [/^spine|^ribs/, [1.06, 0.98, 0.94]], [/^neck/, [0.92, 0.98, 0.95]], [/^head|^jaw/, [1.16, 1.12, 0.92]], [/^ear/, [1.1, 1.05, 1.1]], [/^tail/, [0.55, 0.9, 0.55]], [/^(arm|thigh|forearm|shin|paw|foot)/, [1.1, 0.96, 1.05]],
  ],
  bend(v, name, piece) { if (piece !== EAR || v.y < FOLD) return; const far = v.y - FOLD; v.set(v.x + Math.sign(v.x) * (0.004 + far * 0.42), FOLD + 0.008 - far * 0.95, v.z + far * 0.12); },
  coat: () => (v, name) => {
    if (name === 'eye') return [[34, 22, 14], 0.8];
    const nose = v.z > 0.49 && v.y > 0.50;
    if (nose) return null;
    const low = /arm|paw|shin|foot/.test(name) && v.y < 0.13 + 0.02 * Math.sin(v.z * 60);
    const chest = /neck|spine2|head|jaw/.test(name) && v.y < 0.37 + (v.z - 0.2) * 0.72 + 0.012 * Math.sin(v.x * 90);
    const blaze = name === 'head' && Math.abs(v.x) < 0.010 + 0.05 * ease(0.45, 0.50, v.z);
    const tip = /tail[34]/.test(name) && v.y < 0.2;
    const collar = /neck/.test(name) && Math.abs((v.y - 0.478) * 0.62 + (v.z - 0.275) * 0.78) < 0.011;
    if (collar) return [[176, 30, 26], 1];
    return [low || chest || blaze || tip ? [226, 218, 204] : [124, 80, 46], 0.94];
  },
});
