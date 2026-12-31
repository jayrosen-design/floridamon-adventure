// node tools/plants.mjs [id ...]   Turns Floridamon's plants into game/data/plants/<id>.txt (two bodies) and <id>.webp (leaf colours, leaf shapes and bark, side by side).
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dequantize } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import { Matrix4, Vector3 } from 'three';
import coral from './corals.mjs';
import GARDEN from './garden.mjs';
import grow from './reef.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const models = path.join(process.env.FLORIDAMON ?? path.join(here, '../../floridamon'), 'public/models');
const out = path.join(here, '../game/data/plants');
mkdirSync(out, { recursive: true });
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const TILE = 512;

function random(seed) { let s = seed; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; }

function read(prim, matrix) {
  const get = (name, n) => { const a = prim.getAttribute(name); const r = new Float32Array(a.getCount() * n); const e = []; for (let i = 0; i < a.getCount(); i += 1) { a.getElement(i, e); for (let k = 0; k < n; k += 1) r[i * n + k] = e[k]; } return r; };
  const p = get('POSITION', 3);
  const n = get('NORMAL', 3);
  const v = new Vector3();
  for (let i = 0; i < p.length; i += 3) { v.fromArray(p, i).applyMatrix4(matrix).toArray(p, i); v.fromArray(n, i).transformDirection(matrix).toArray(n, i); }
  return { p, n, uv: get('TEXCOORD_0', 2), index: Uint32Array.from(prim.getIndices().getArray()) };
}

/** Groups of triangles that hang together: single leaves, fronds and twigs. */
function pieces({ p, index }) {
  const parent = Int32Array.from({ length: p.length / 3 }, (_, i) => i);
  const find = (i) => { let k = i; while (parent[k] !== k) { parent[k] = parent[parent[k]]; k = parent[k]; } return k; };
  for (let i = 0; i < index.length; i += 3) { parent[find(index[i])] = find(index[i + 1]); parent[find(index[i + 1])] = find(index[i + 2]); }
  const groups = new Map();
  for (let i = 0; i < index.length; i += 3) { const g = find(index[i]); if (!groups.has(g)) groups.set(g, []); groups.get(g).push(index[i], index[i + 1], index[i + 2]); }
  return [...groups.values()];
}

function build(bark, leaf, tris, top, tall, stems, trunk) {
  const rnd = random(tris * 7919 + 13);
  const V = { p: [], n: [], uv: [], shade: [], leaf: [], i: [] };
  const goal = Math.round(tris * trunk) * 3;
  let wood = bark.index;
  if (wood.length > goal) [wood] = MeshoptSimplifier.simplifyWithAttributes(wood, bark.p, 3, bark.uv, 2, [0.05, 0.05], null, goal, 1, ['Permissive', 'Prune']);
  if (wood.length > goal * 1.3) [wood] = MeshoptSimplifier.simplifySloppy(wood, bark.p, 3, null, goal, 1);
  const seen = new Map();
  wood.forEach((v) => {
    if (!seen.has(v)) { seen.set(v, V.p.length / 3); V.p.push(...bark.p.subarray(v * 3, v * 3 + 3)); V.n.push(...bark.n.subarray(v * 3, v * 3 + 3)); V.uv.push(bark.uv[v * 2], bark.uv[v * 2 + 1]); V.shade.push(1); V.leaf.push(0); }
    V.i.push(seen.get(v));
  });
  const room = tris - V.i.length / 3;
  const solid = stems === 1; // no plant with stems and leaves: keeps its shape and its own light
  let groups = pieces(solid ? { p: leaf.p, index: leaf.index.subarray(0, leaf.index.length / 2) } : leaf); // the plant kit writes the back sides last
  const mid = [0, 1, 2].map((a) => { let s = 0; for (let i = a; i < leaf.p.length; i += 3) s += leaf.p[i]; return s / (leaf.p.length / 3); });
  let far = 0;
  for (let i = 0; i < leaf.p.length; i += 3) far = Math.max(far, Math.hypot(leaf.p[i] - mid[0], leaf.p[i + 1] - mid[1], leaf.p[i + 2] - mid[2]));
  const known = new Set(); // back sides lie exactly on the front sides; the game draws both sides of one leaf
  groups = groups.filter((g) => {
    const c = [0, 0, 0];
    const u = new Set(g);
    u.forEach((v) => { for (let a = 0; a < 3; a += 1) c[a] += leaf.p[v * 3 + a] / u.size; });
    const id = c.map((x) => Math.round((x / top) * 4000)).join();
    if (known.has(id)) return false;
    known.add(id);
    return true;
  });
  // flat leaves are thinned out and enlarged; blades and twigs, which have many segments, are simplified first
  const cards = groups.filter((g) => g.length <= 30);
  let blades = groups.filter((g) => g.length > 30);
  const sum = (list) => list.reduce((n, g) => n + g.length / 3, 0);
  const spare = Math.round(room * (cards.length > 40 ? stems : 1));
  if (sum(blades) > spare) blades = pieces({ p: leaf.p, index: MeshoptSimplifier.simplifyWithAttributes(Uint32Array.from(blades.flat()), leaf.p, 3, leaf.uv, 2, [0.3, 0.3], null, spare * 3, 1, blades.length < 90 ? ['Permissive'] : [])[0] });
  const share = [[cards, room - Math.min(spare, sum(blades))], [blades, spare]].map(([list, most]) => Math.min(1, most / Math.max(1, sum(list))));
  const few = blades.length < 90;
  [...cards, ...blades].forEach((g, i) => {
    const card = i < cards.length;
    // stems that carry the plant always stay, and get thicker so that they can be seen
    const ys = g.map((v) => leaf.p[v * 3 + 1]);
    const [y0, y1] = [Math.min(...ys), Math.max(...ys)];
    const stem = !tall && !card && !solid && y1 - y0 > top * 0.42;
    const thin = card ? share[0] : few || stem ? 1 : share[1]; // eslint-disable-line no-nested-ternary
    if (rnd() > thin) return;
    const grow = Math.min(tall ? 2.0 : 1.9, thin ** -0.44);
    const verts = [...new Set(g)];
    const c = [0, 0, 0];
    verts.forEach((v) => { for (let a = 0; a < 3; a += 1) c[a] += leaf.p[v * 3 + a] / verts.length; });
    // blades and stalks that stand on the ground keep their length and only get wider
    const low = Math.min(...verts.map((v) => leaf.p[v * 3 + 1])) < top * 0.12 && !tall;
    const [s, wide] = low && !solid ? [Math.min(grow, 1.12), Math.max(stems > 0.5 ? 2.2 : 1, Math.min(1.7, grow))] : [grow, 1];
    const lucky = 0.88 + rnd() * 0.12;
    const map = new Map();
    const rows = Array.from({ length: 14 }, () => [0, 0, 0]);
    const row = (v) => rows[Math.min(13, Math.floor(((leaf.p[v * 3 + 1] - y0) / (y1 - y0 + 1e-6)) * 14))];
    if (stem) verts.forEach((v) => { const r = row(v); r[0] += leaf.p[v * 3]; r[1] += leaf.p[v * 3 + 2]; r[2] += 1; });
    verts.forEach((v) => {
      map.set(v, V.p.length / 3);
      const q = [0, 1, 2].map((a) => c[a] + (leaf.p[v * 3 + a] - c[a]) * s * (a === 1 ? 1 : wide));
      if (stem) { const r = row(v); const k = stems > 0.8 ? 4.6 : stems > 0.5 ? 2.6 : 1.5; q[0] = r[0] / r[2] + (leaf.p[v * 3] - r[0] / r[2]) * k; q[1] = leaf.p[v * 3 + 1]; q[2] = r[1] / r[2] + (leaf.p[v * 3 + 2] - r[1] / r[2]) * k; }
      V.p.push(q[0], Math.max(q[1], -0.02 * top), q[2]);
      const d = [0, 1, 2].map((a) => (q[a] - mid[a]) / far);
      const nx = leaf.n.subarray(v * 3, v * 3 + 3);
      const flip = d[0] * nx[0] + d[1] * nx[1] + d[2] * nx[2] < 0 ? -1 : 1;
      const n = new Vector3(d[0] * 1.2 + nx[0] * flip * 0.7, d[1] * 1.2 + nx[1] * flip * 0.7 + 0.45, d[2] * 1.2 + nx[2] * flip * 0.7).normalize();
      V.n.push(...(solid ? nx : [n.x, n.y, n.z]));
      V.uv.push(leaf.uv[v * 2], leaf.uv[v * 2 + 1]);
      V.shade.push(solid ? lucky : (0.42 + 0.58 * Math.min(1, Math.hypot(...d) * 1.35)) * (0.78 + 0.22 * Math.min(1, Math.max(0, d[1] + 0.6))) * lucky);
      V.leaf.push(1);
    });
    g.forEach((v) => V.i.push(map.get(v)));
  });
  return V;
}

/** Spreads leaf colours into the empty space round them, so edges never turn dark. */
async function spread(image) {
  const base = await sharp(image).ensureAlpha().resize(TILE, TILE).raw().toBuffer();
  const seen = new Uint8Array(TILE * TILE);
  let edge = [];
  for (let i = 0; i < seen.length; i += 1) if (base[i * 4 + 3] > 100) { seen[i] = 1; edge.push(i); }
  while (edge.length) {
    const next = [];
    edge.forEach((i) => { const x = i % TILE; [[x > 0, i - 1], [x < TILE - 1, i + 1], [i >= TILE, i - TILE], [i < TILE * (TILE - 1), i + TILE]].forEach(([ok, j]) => { if (ok && !seen[j]) { seen[j] = 1; for (let c = 0; c < 3; c += 1) base[j * 4 + c] = base[i * 4 + c]; next.push(j); } }); });
    edge = next;
  }
  const rgb = Buffer.alloc(TILE * TILE * 3);
  const alpha = Buffer.alloc(TILE * TILE * 3);
  for (let i = 0; i < seen.length; i += 1) for (let c = 0; c < 3; c += 1) { rgb[i * 3 + c] = base[i * 4 + c]; alpha[i * 3 + c] = base[i * 4 + 3]; }
  return [rgb, alpha];
}

/** Many copies of one small thing without leaves, thrown together: a clump of shells. */
function heap(one, { heap: count, size }, tris) {
  const rnd = random(4711);
  const all = { p: [], n: [], uv: [], index: [] };
  const goal = Math.round(tris / count) * 3;
  let [slim] = MeshoptSimplifier.simplify(one.index, one.p, 3, goal, 1, ['Permissive', 'Prune']);
  if (slim.length > goal * 1.3) [slim] = MeshoptSimplifier.simplifySloppy(slim, one.p, 3, null, goal, 1);
  for (let k = 0; k < count; k += 1) {
    const from = all.p.length / 3;
    const far = size * 1.1 * Math.sqrt(k);
    const s = size * (0.75 + rnd() * 0.5);
    const m = new Matrix4().makeRotationY(rnd() * 6.28).multiply(new Matrix4().makeRotationX(0.9 - rnd() * 1.8)).scale(new Vector3(s, s, s)).setPosition(Math.cos(k * 2.4) * far, size * 0.45 - far * 0.12, Math.sin(k * 2.4) * far);
    const v = new Vector3();
    for (let i = 0; i < one.p.length; i += 3) { all.p.push(...v.fromArray(one.p, i).applyMatrix4(m).toArray()); all.n.push(...v.fromArray(one.n, i).transformDirection(m).toArray()); }
    one.uv.forEach((u) => all.uv.push(u));
    slim.forEach((i) => all.index.push(i + from));
  }
  return { p: Float32Array.from(all.p), n: Float32Array.from(all.n), uv: Float32Array.from(all.uv), index: Uint32Array.from(all.index) };
}

/** The triangles of a plant without those that take their picture from one of the boxes [x0, y0, x1, y1] (px): flowers and fruit out of season. */
function drop({ p, n, uv, index }, boxes) {
  const mid = (i, a) => ((uv[index[i] * 2 + a] + uv[index[i + 1] * 2 + a] + uv[index[i + 2] * 2 + a]) / 3) * TILE;
  const back = new Map();
  const left = [];
  for (let i = 0; i < index.length; i += 3) {
    const [x, y] = [mid(i, 0), mid(i, 1)];
    if (!boxes.some(([x0, y0, x1, y1]) => x > x0 && x < x1 && y > y0 && y < y1)) for (let k = i; k < i + 3; k += 1) { if (!back.has(index[k])) back.set(index[k], back.size); left.push(back.get(index[k])); }
  }
  const take = (list, size) => Float32Array.from([...back.keys()].flatMap((v) => [...list.subarray(v * size, v * size + size)]));
  return { p: take(p, 3), n: take(n, 3), uv: take(uv, 2), index: Uint32Array.from(left) };
}

/** Gives a box of the leaf picture another colour, light and dark stay. With red: only what is that much redder than green. */
async function dye(image, boxes) {
  const px = await sharp(image).ensureAlpha().resize(TILE, TILE).raw().toBuffer();
  boxes.forEach(([x0, y0, x1, y1, colour, red = 0]) => {
    const all = [];
    for (let y = y0; y < y1; y += 1) for (let x = x0; x < x1; x += 1) { const i = (y * TILE + x) * 4; if (px[i + 3] > 100 && px[i] >= px[i + 1] * red) all.push(i); }
    const light = (i) => px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11;
    const mean = all.reduce((sum, i) => sum + light(i), 0) / all.length;
    all.forEach((i) => { const l = light(i) / mean; colour.forEach((c, k) => { px[i + k] = Math.min(255, c * l); }); });
  });
  return sharp(px, { raw: { width: TILE, height: TILE, channels: 4 } }).png().toBuffer();
}

async function convert(id) {
  const cfg = GARDEN[id];
  const raw = { raw: { width: TILE, height: TILE, channels: 3 } };
  if (cfg.grown) {
    const made = grow(id);
    const [rgb, alpha] = await spread(await sharp(made.rgba, { raw: { width: TILE, height: TILE, channels: 4 } }).png().toBuffer());
    return pack(id, { ...made, solid: true, tall: false }, [{ input: rgb, ...raw, left: 0, top: 0 }, { input: alpha, ...raw, left: TILE, top: 0 }]);
  }
  const own = path.join(here, 'sculpt/out', `${id}.glb`); // made for this game
  const doc = await io.read(existsSync(own) ? own : path.join(models, `${cfg.from ?? id}.glb`));
  await doc.transform(dequantize());
  if (cfg.solid || cfg.press) {
    const made = await coral(doc, cfg);
    const [rgb, alpha] = await spread(await sharp(made.rgba, { raw: { width: TILE, height: TILE, channels: 4 } }).png().toBuffer());
    if (cfg.solid) alpha.fill(255);
    return pack(id, { ...made, solid: Boolean(cfg.solid), tall: false }, [{ input: rgb, ...raw, left: 0, top: 0 }, { input: alpha, ...raw, left: TILE, top: 0 }]);
  }
  const parts = {};
  doc.getRoot().listNodes().filter((n) => n.getMesh()).forEach((node) => {
    const m = new Matrix4().fromArray(node.getWorldMatrix());
    node.getMesh().listPrimitives().forEach((prim) => { const material = prim.getMaterial(); parts[material.getAlphaMode() === 'MASK' ? 'leaf' : 'bark'] = { ...read(prim, m), material }; });
  });
  if (cfg.deep) for (let i = 1; i < parts.bark.p.length; i += 3) if (parts.bark.p[i] < 0.06) parts.bark.p[i] -= cfg.deep; // prop roots go on down, so that they reach the mud on a slope and under water
  if (cfg.heap) { parts.leaf = parts.bark; delete parts.bark; }
  if (cfg.drop) Object.assign(parts.leaf, drop(parts.leaf, cfg.drop));
  const leaf = cfg.heap ? { ...heap(parts.leaf, cfg, cfg.near), material: parts.leaf.material } : parts.leaf;
  if (cfg.bare === false) delete parts.bark;
  const none = new Float32Array();
  const bark = parts.bark ?? { p: none, n: none, uv: none, index: new Uint32Array(), material: leaf.material };
  let top = 0;
  let wide = 0;
  [bark, leaf].forEach(({ p }) => { for (let i = 0; i < p.length; i += 3) { top = Math.max(top, p[i + 1]); wide = Math.max(wide, Math.hypot(p[i], p[i + 2])); } });
  const tall = top > 3.5;
  const bodies = [cfg.near, cfg.mid].map((t, k) => build(bark, cfg.heap ? heap(parts.leaf, cfg, t) : leaf, t, top, tall, cfg.stems ?? 0.25, (Array.isArray(cfg.wood) ? cfg.wood[k] : cfg.wood) ?? (tall ? 0.27 : 0.2)));
  const [rgb, alpha] = await spread(await dye(leaf.material.getBaseColorTexture().getImage(), cfg.dye ?? []));
  const layers = [{ input: rgb, ...raw, left: 0, top: 0 }, { input: alpha, ...raw, left: TILE, top: 0 }];
  if (parts.bark) layers.push({ input: await sharp(bark.material.getBaseColorTexture().getImage()).removeAlpha().resize(TILE, TILE, { fit: 'fill' }).raw().toBuffer(), ...raw, left: TILE * 2, top: 0 });
  return pack(id, { bodies, top, wide, tall, bark: Boolean(parts.bark) }, layers);
}

/** Writes two bodies and the pictures they share. */
async function pack(id, { bodies, top, wide, tall, bark = false, solid }, layers) {
  const reach = Math.max(top, wide) * 1.05;
  const uvs = bodies.flatMap((b) => b.uv).reduce((m, v) => Math.max(m, Math.abs(v)), 1);
  const q = { pos: [], nrm: [], uv: [], index: [] };
  const lods = bodies.map((b) => {
    const body = Uint32Array.from(b.i);
    const [order, unique] = MeshoptEncoder.reorderMesh(body, true, true);
    const back = new Uint32Array(unique);
    order.forEach((to, from) => { if (to !== 0xffffffff) back[to] = from; });
    const v0 = q.pos.length / 4;
    const i0 = q.index.length;
    back.forEach((v) => {
      for (let k = 0; k < 3; k += 1) q.pos.push(Math.round(Math.max(-1, Math.min(1, b.p[v * 3 + k] / reach)) * 32767));
      q.pos.push(Math.round(b.shade[v] * 32767));
      for (let k = 0; k < 3; k += 1) q.nrm.push(Math.round(b.n[v * 3 + k] * 127));
      q.nrm.push(b.leaf[v] * 127);
      q.uv.push(...[0, 1].map((k) => Math.round((b.uv[v * 2 + k] / uvs) * 32767)));
    });
    body.forEach((v) => q.index.push(v));
    return { v: [v0, unique], i: [i0, body.length] };
  });
  await sharp({ create: { width: TILE * layers.length, height: TILE, channels: 3, background: '#000' } }).composite(layers).webp({ quality: 80 }).toFile(path.join(out, `${id}.webp`));

  const streams = [];
  let offset = 0;
  const views = {};
  const add = (name, array, stride, mode) => { const count = array.byteLength / stride; const packed = MeshoptEncoder.encodeGltfBuffer(new Uint8Array(array.buffer), count, stride, mode); streams.push(Buffer.from(packed)); views[name] = [offset, packed.length, count, stride]; offset += packed.length; };
  add('pos', Int16Array.from(q.pos), 8, 'ATTRIBUTES');
  add('nrm', Int8Array.from(q.nrm), 4, 'ATTRIBUTES');
  add('uv', Int16Array.from(q.uv), 4, 'ATTRIBUTES');
  add('index', Uint32Array.from(q.index), 4, 'TRIANGLES');
  const head = JSON.stringify({ id, top: Number(top.toFixed(3)), wide: Number(wide.toFixed(3)), reach: Number(reach.toFixed(5)), uvs, bark, solid, tall, lods, views });
  const text = Buffer.from(head + ' '.repeat((4 - (Buffer.byteLength(head) % 4)) % 4));
  const size = Buffer.alloc(4);
  size.writeUInt32LE(text.length);
  const file = Buffer.concat([size, text, ...streams]);
  writeFileSync(path.join(out, `${id}.txt`), file.toString('base64'));
  return `${id} ${lods.map((l) => l.i[1] / 3).join('/')} tris ${top.toFixed(1)} m, ${(file.length / 1024).toFixed(0)} KB`;
}

const ids = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(GARDEN);
console.log((await Promise.all(ids.map(convert))).join('\n'));
