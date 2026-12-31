// node tools/animals.mjs [id ...]   Turns Floridamon's animals into what the game loads: game/data/animals/<id>.txt (body, bones and every pose) and <id>.webp.
// The text is base64: some page hosts give text and pictures to every visitor, but not unknown file types.
// Parts of a model that let light through, such as the wings of a dragonfly, become bodies of their own (glass), so that the game can draw them clear and let them beat.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import { Matrix3, Vector3 } from 'three';
import CAST from './cast.mjs';
import MOVES from './moves.mjs';
import Rig from './rig.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const floridamon = process.env.FLORIDAMON ?? path.join(here, '../../floridamon');
const out = path.join(here, '../game/data/animals');
mkdirSync(out, { recursive: true });
await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const round = (v, n = 5) => Number(v.toFixed(n));

/** All parts of the body as one list of vertices in metres. */
function gather(rig) {
  const V = { p: [], n: [], uv: [], j: [], w: [], index: [], glass: [] };
  const turn = new Matrix3().getNormalMatrix(rig.metres);
  const v = new Vector3();
  const e = [];
  rig.mesh().forEach((part) => {
    const base = V.p.length / 3;
    const [pos, nrm, uv, jo, we] = ['POSITION', 'NORMAL', 'TEXCOORD_0', 'JOINTS_0', 'WEIGHTS_0'].map((k) => part.getAttribute(k));
    for (let i = 0; i < pos.getCount(); i += 1) {
      V.p.push(...v.fromArray(pos.getElement(i, e)).applyMatrix4(rig.metres));
      V.n.push(...v.fromArray(nrm.getElement(i, e)).applyMatrix3(turn).normalize());
      V.uv.push(...uv.getElement(i, e).slice(0, 2));
      V.j.push(...jo.getElement(i, e).slice(0, 4));
      V.w.push(...we.getElement(i, e).slice(0, 4));
    }
    const clear = part.getMaterial().getAlphaMode() === 'BLEND';
    part.getIndices().getArray().forEach((k) => (clear ? V.glass : V.index).push(base + k));
  });
  return V;
}

/** Leaves out what hangs on the root alone: the piece of trunk that a climbing bird was modelled on. */
function bare(V, root) {
  const keep = [];
  for (let i = 0; i < V.p.length / 3; i += 1) if (![0, 1, 2, 3].some((k) => V.j[i * 4 + k] === root && V.w[i * 4 + k] > 0.9)) keep.push(i);
  const to = new Map(keep.map((v, i) => [v, i]));
  const pick = (list, n) => keep.flatMap((v) => list.slice(v * n, v * n + n));
  const index = [];
  for (let i = 0; i < V.index.length; i += 3) { const t = V.index.slice(i, i + 3).map((v) => to.get(v)); if (!t.includes(undefined)) index.push(...t); }
  return { p: pick(V.p, 3), n: pick(V.n, 3), uv: pick(V.uv, 2), j: pick(V.j, 4), w: pick(V.w, 4), index, glass: [] };
}

/** The vertices in a pose, for a body whose resting pose hides a part: a bird with its wings folded away. */
function posed(rig, V, pose) {
  const bones = rig.matrices(pose);
  const v = new Vector3();
  return V.p.map((_, i) => (i % 3 ? 0 : [0, 1, 2, 3].reduce((sum, k) => sum.addScaledVector(v.fromArray(V.p, i).applyMatrix4(bones[V.j[(i / 3) * 4 + k]]), V.w[(i / 3) * 4 + k]), new Vector3()).toArray())).filter(Boolean).flat();
}

/** Fewer bones, for animals that are drawn by the hundred: the skin of a bone that goes follows the one that moves it most nearly the same way, or two of them where that is clearly better. */
function lean(V, rig, keep, poses) {
  const kept = keep.map((n) => rig.index[n]);
  const frames = poses.map((pose) => rig.matrices(pose));
  const v = new Vector3();
  const spots = (at) => frames.flatMap((f) => at.map((k) => (b) => new Vector3().fromArray(V.p, k * 3).applyMatrix4(f[b])));
  const share = rig.names.map((_, b) => {
    if (kept.includes(b)) return [[kept.indexOf(b), 1]];
    const own = [];
    for (let i = 0; i < V.p.length / 3; i += 1) if ([0, 1, 2, 3].some((k) => V.j[i * 4 + k] === b && V.w[i * 4 + k] > 0.3)) own.push(i);
    const seen = spots(own.filter((_, i) => i % Math.ceil(own.length / 12) === 0)).map((at) => ({ to: at(b), by: kept.map(at) }));
    const alone = kept.map((_, i) => [seen.reduce((sum, { to, by }) => sum + by[i].distanceToSquared(to), 0), [[i, 1]]]).reduce((a, b) => (b[0] < a[0] ? b : a));
    let best = alone;
    kept.forEach((_, i) => kept.forEach((__, j) => {
      if (j <= i) return;
      const [up, down] = seen.reduce(([u, d], { to, by }) => { const way = by[j].clone().sub(by[i]); return [u + to.clone().sub(by[i]).dot(way), d + way.lengthSq()]; }, [0, 1e-12]);
      const t = Math.min(1, Math.max(0, up / down));
      const off = seen.reduce((sum, { to, by }) => sum + by[i].clone().lerp(by[j], t).distanceToSquared(to), 0);
      if (off < 0.6 * alone[0] && off < best[0]) best = [off, [[i, 1 - t], [j, t]]];
    }));
    return best[1];
  });
  const lost = { ...V, j: [...V.j], w: [...V.w] };
  for (let i = 0; i < V.p.length / 3; i += 1) {
    const sum = new Map();
    for (let k = i * 4; k < i * 4 + 4; k += 1) if (V.w[k] > 0) share[V.j[k]].forEach(([b, w]) => sum.set(b, (sum.get(b) ?? 0) + w * V.w[k]));
    const top = [...sum].sort((a, b) => b[1] - a[1]).slice(0, 4);
    const all = top.reduce((a, [, w]) => a + w, 0);
    for (let k = 0; k < 4; k += 1) [lost.j[i * 4 + k], lost.w[i * 4 + k]] = top[k] ? [top[k][0], top[k][1] / all] : [0, 0];
  }
  // how far the skin is now from where it was, at worst
  const place = (W, i, f, of) => [0, 1, 2, 3].reduce((a, k) => a.addScaledVector(v.fromArray(V.p, i * 3).applyMatrix4(f[of ? of[W.j[i * 4 + k]] : W.j[i * 4 + k]]), W.w[i * 4 + k]), new Vector3());
  const worst = Math.max(...frames.map((f) => { let m = 0; for (let i = 0; i < V.p.length / 3; i += 5) m = Math.max(m, place(V, i, f).distanceTo(place(lost, i, f, kept))); return m; }));
  return [lost, kept, worst];
}

/** The triangles of the eyeballs, which hang loose on the head and always have 280 each, and all the others. */
function eyes(V) {
  const up = new Map();
  const top = (a) => { let b = a; while (up.get(b) !== b) b = up.get(b); up.set(a, b); return b; };
  const spot = V.index.map((i) => { const s = V.p.slice(i * 3, i * 3 + 3).map((x) => x.toFixed(6)).join(); if (!up.has(s)) up.set(s, s); return s; });
  for (let i = 0; i < spot.length; i += 3) { up.set(top(spot[i + 1]), top(spot[i])); up.set(top(spot[i + 2]), top(spot[i])); }
  const count = new Map();
  spot.forEach((s) => count.set(top(s), (count.get(top(s)) ?? 0) + 1));
  return [V.index.filter((_, i) => count.get(top(spot[i])) !== 840), V.index.filter((_, i) => count.get(top(spot[i])) === 840)];
}

function simplify(V, target, shape = V.p, tidy = false) {
  const index = Uint32Array.from(V.index);
  if (index.length / 3 <= target) return index;
  const n = V.p.length / 3;
  const extra = new Float32Array(n * 5);
  for (let i = 0; i < n; i += 1) { for (let k = 0; k < 3; k += 1) extra[i * 5 + k] = V.n[i * 3 + k]; extra[i * 5 + 3] = V.uv[i * 2]; extra[i * 5 + 4] = V.uv[i * 2 + 1]; }
  const [small] = MeshoptSimplifier.simplifyWithAttributes(index, Float32Array.from(shape), 3, extra, 5, [0.25, 0.25, 0.25, 1.2, 1.2], null, target * 3, 1, tidy ? ['Prune'] : ['Permissive', 'Prune']);
  return small;
}

async function pictures(rig, id, { pic = 512, hero, dye }) {
  const material = rig.mesh()[0].getMaterial();
  const colour = material.getBaseColorTexture().getImage();
  const orm = (material.getOcclusionTexture() ?? material.getMetallicRoughnessTexture())?.getImage();
  const make = async (size, quality, name, shade) => {
    const { data, info } = await sharp(colour).ensureAlpha().resize(size, size).raw().toBuffer({ resolveWithObject: true });
    if (orm && material.getOcclusionTexture()) {
      const ao = await sharp(orm).removeAlpha().resize(size, size).raw().toBuffer();
      for (let i = 0, k = 0; i < data.length; i += 4, k += 3) { const s = 1 - shade * (1 - ao[k] / 255); for (let c = 0; c < 3; c += 1) data[i + c] *= s; }
    }
    if (dye) for (let i = 0; i < data.length; i += 4) dye(data, i);
    await sharp(data, { raw: info }).webp({ quality, alphaQuality: 90 }).toFile(path.join(out, `${name}.webp`));
  };
  await make(pic, 82, id, 0.6);
  let rough = 0.75;
  if (orm) { const { channels } = await sharp(orm).stats(); rough = channels[1].mean / 255; }
  if (hero) {
    await make(1024, 86, `${id}_hero`, 0.5);
    await sharp(material.getNormalTexture().getImage()).resize(1024, 1024).webp({ quality: 88 }).toFile(path.join(out, `${id}_bumps.webp`));
  }
  return { rough: round(rough, 2), cut: material.getAlphaMode() !== 'OPAQUE', glow: Math.max(...material.getEmissiveFactor()) > 0 && Boolean(material.getEmissiveTexture()) };
}

async function pack(id) {
  const spec = CAST[id];
  const rig = await Rig.read(spec.made ? path.join(here, `sculpt/out/${id}.glb`) : path.join(floridamon, `public/models/${spec.of ?? id}.glb`));
  let V = spec.bare ? bare(gather(rig), rig.index.root) : gather(rig);
  const main = Array.from({ length: V.p.length / 3 }, (_, i) => V.j[i * 4 + [0, 1, 2, 3].reduce((a, b) => (V.w[i * 4 + b] > V.w[i * 4 + a] ? b : a))]); // the bone that moves each point most
  let kept = rig.names.map((_, i) => i);
  let slip = 0;
  if (spec.keep) [V, kept, slip] = lean(V, rig, spec.keep, spec.clips.flatMap(([, source]) => Array.from({ length: 16 }, (_, i) => rig.sample(source, (rig.clips[source].seconds * i) / 16))));
  const ys = V.p.filter((_, i) => i % 3 === 1);
  const [lowest, highest] = [ys.reduce((a, b) => Math.min(a, b)), ys.reduce((a, b) => Math.max(a, b))];
  rig.height = highest - lowest;

  // ---- bodies: near, far, and for the ones you play the whole model first ----
  const shape = spec.open && posed(rig, V, rig.sample(...spec.open));
  if (!spec.glass) V.index.push(...V.glass);
  const group = rig.names.map((n) => (spec.mark ?? []).findIndex(([which]) => which.test(n)) + 1);
  const small = (W, far) => { // the far body, with some triangles set aside for what must not get lost
    const parts = [[], ...(spec.mark ?? []).map(() => [])];
    for (let i = 0; i < W.index.length; i += 3) parts[group[main[W.index[i]]]].push(...W.index.slice(i, i + 3));
    const aside = (spec.mark ?? []).map(([, n]) => n);
    return Uint32Array.from([far - aside.reduce((sum, n) => sum + n, 0), ...aside].flatMap((n, k) => [...simplify({ ...W, index: parts[k] }, n, shape)]));
  };
  const large = (W, near) => { // the near body, with 24 triangles set aside for each eye
    if (!spec.eyes) return simplify(W, near, shape, spec.tidy);
    const [rest, balls] = eyes(W);
    return Uint32Array.from([...simplify({ ...W, index: rest }, near - 48, shape, spec.tidy), ...simplify({ ...W, index: balls }, 48, shape)]);
  };
  const sizes = (list, near, far) => { const W = { ...V, index: list }; return [...(spec.hero ? [Uint32Array.from(list)] : []), large(W, near), spec.mark ? small(W, far) : simplify(W, far, shape)]; };
  const bodies = [...sizes(V.index, spec.near, spec.far), ...(spec.glass ? sizes(V.glass, ...spec.glass) : [])];
  const reach = V.p.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  const pos = [];
  const nrm = [];
  const uv = [];
  const joint = [];
  const weight = [];
  const index = [];
  const packed = bodies.map((body) => {
    const map = new Map();
    const v0 = pos.length / 4;
    const i0 = index.length;
    const [order] = MeshoptEncoder.reorderMesh(Uint32Array.from(body), true, true);
    const flat = Uint32Array.from(body);
    flat.forEach((v) => { if (order[v] !== 0xffffffff && !map.has(v)) map.set(v, order[v]); });
    const back = [];
    map.forEach((to, from) => { back[to] = from; });
    back.forEach((v) => {
      for (let k = 0; k < 3; k += 1) pos.push(Math.round((V.p[v * 3 + k] / reach) * 32767));
      pos.push(0);
      for (let k = 0; k < 3; k += 1) nrm.push(Math.round(V.n[v * 3 + k] * 127));
      nrm.push(0);
      uv.push(...[0, 1].map((k) => Math.round(Math.min(1, Math.max(0, V.uv[v * 2 + k])) * 65535)));
      const w = [0, 1, 2, 3].map((k) => V.w[v * 4 + k]);
      const all = w.reduce((a, b) => a + b, 0) || 1;
      const q = w.map((x) => Math.round((x / all) * 255));
      q[q.indexOf(Math.max(...q))] += 255 - q.reduce((a, b) => a + b, 0);
      weight.push(...q);
      joint.push(...[0, 1, 2, 3].map((k) => V.j[v * 4 + k]));
    });
    flat.forEach((v) => index.push(map.get(v)));
    return { v: [v0, back.length], i: [i0, flat.length] };
  });
  const lods = packed.slice(0, spec.hero ? 3 : 2);

  // ---- poses ----
  const bones = kept.length;
  const frames = [];
  const clips = {};
  spec.clips.forEach(([name, source, from = 0, to = null, fps = null]) => {
    const made = MOVES[source];
    const seconds = made ? made.seconds : (to ?? rig.clips[source].seconds) - from;
    const n = Math.max(2, Math.round(seconds * (made?.fps ?? fps)));
    clips[name] = { at: frames.length, n, seconds: round(seconds, 3) };
    const speed = made?.speed ? made.speed * (reach * 2) : rig.clips[source]?.speed;
    if (made?.beats) clips[name].beats = made.beats;
    if (speed) clips[name].speed = round(speed, 3);
    if (rig.clips[source]?.heading) clips[name].heading = round(rig.clips[source].heading, 3);
    for (let k = 0; k <= n; k += 1) { const all = rig.matrices(made ? made.at(rig, k / n) : rig.sample(source, from + (seconds * k) / n)); frames.push(kept.map((b) => all[b])); }
  });
  let far = 1e-6;
  let wide = 2; // the largest turn or stretch: folded wings open to ten times their size
  frames.forEach((f) => f.forEach(({ elements: e }) => e.forEach((v, k) => { if (k > 11) far = k < 15 ? Math.max(far, Math.abs(v)) : far; else wide = Math.max(wide, Math.abs(v)); })));
  wide = round(Math.ceil(wide * 100) / 100);
  const poses = new Int16Array(frames.length * bones * 12);
  let o = 0;
  // one bone after another through all frames, which packs far better than frame after frame
  for (let b = 0; b < bones; b += 1) frames.forEach((f) => { const e = f[b].elements; [0, 4, 8, 12, 1, 5, 9, 13, 2, 6, 10, 14].forEach((k) => { poses[o] = Math.round((k > 11 ? e[k] / far : e[k] / wide) * 32767); o += 1; }); });

  const looks = await pictures(rig, id, spec);
  const rest = rig.pose();
  const names = kept.map((b) => rig.names[b]);
  const streams = [];
  let offset = 0;
  const add = (name, array, stride, mode) => {
    const count = array.byteLength / stride;
    const packed = MeshoptEncoder.encodeGltfBuffer(new Uint8Array(array.buffer, array.byteOffset, array.byteLength), count, stride, mode);
    streams.push([name, packed, count, stride]);
  };
  add('pos', Int16Array.from(pos), 8, 'ATTRIBUTES');
  add('nrm', Int8Array.from(nrm), 4, 'ATTRIBUTES');
  add('uv', Uint16Array.from(uv), 4, 'ATTRIBUTES');
  add('joint', Uint8Array.from(joint), 4, 'ATTRIBUTES');
  add('weight', Uint8Array.from(weight), 4, 'ATTRIBUTES');
  add('index', Uint32Array.from(index), 4, 'TRIANGLES');
  add('poses', poses, 24, 'ATTRIBUTES');
  const views = {};
  streams.forEach(([name, packed, count, stride]) => { views[name] = [offset, packed.length, count, stride]; offset += packed.length; });
  const head = JSON.stringify({
    id, reach: round(reach), far: round(far), ...(wide > 2 ? { wide } : {}), low: round(lowest), high: round(highest), size: rig.metres && [0, 1, 2].map((k) => { let a = 1e9; let b = -1e9; for (let i = k; i < V.p.length; i += 3) { a = Math.min(a, V.p[i]); b = Math.max(b, V.p[i]); } return round(b - a, 4); }), front: round(V.p.reduce((m, v, i) => (i % 3 === 2 ? Math.max(m, v) : m), 0), 4), ...looks, hero: Boolean(spec.hero), lods, ...(spec.glass ? { glass: packed.slice(lods.length) } : {}), bones: names, parents: names.map((n) => { let b = rig.parents[rig.index[n]]; while (b >= 0 && !kept.includes(b)) b = rig.parents[b]; return kept.indexOf(b); }), joints: names.map((n) => rig.at(rest, n).toArray().map((x) => round(x))), clips, frames: frames.length, views,
  });
  const pad = (4 - (Buffer.byteLength(head) % 4)) % 4;
  const text = Buffer.from(head + ' '.repeat(pad));
  const size = Buffer.alloc(4);
  size.writeUInt32LE(text.length);
  const file = Buffer.concat([size, text, ...streams.map((s) => Buffer.from(s[1]))]);
  writeFileSync(path.join(out, `${id}.txt`), file.toString('base64'));
  return `${id}: ${bodies.map((b) => b.length / 3).join('/')} tris, ${frames.length} frames x ${bones} bones, ${(file.length / 1024).toFixed(0)} KB${slip ? `, skin at most ${(slip * 1000).toFixed(1)} mm off` : ''}`;
}

const ids = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(CAST);
let bad = 0;
for (const id of ids) { // eslint-disable-line no-restricted-syntax
  try { console.log(await pack(id)); } catch (e) { bad += 1; console.error(`${id}: ${e.message}`); } // eslint-disable-line no-await-in-loop
}
if (bad || !existsSync(out)) process.exitCode = 1;
