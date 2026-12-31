// FLORIDAMON=... node tools/sculpt/owl.mjs   Makes the three barred owls of this game out of Floridamon's one, which stands:
// barred_owl: the same bird with eyelids. barred_owl_flying: laid flat in the air, its folded wings taken off and the open ones of owl_wings.py put on, so it has one face, one back and one pair of legs, whether it sits or flies.
// barred_owl_young: just out of the nest, all down, with barred wing feathers and a short tail. Its look follows Audubon's field guide.
import { statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { quantize } from '@gltf-transform/functions';
import sharp from 'sharp';
import { Matrix4, Vector3 } from 'three';
import Rig from '../rig.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const floridamon = process.env.FLORIDAMON ?? path.join(here, '../../../floridamon');
const owl = await Rig.read(path.join(floridamon, 'public/models/barred_owl.glb'));
const open = await Rig.read(path.join(here, 'out/barred_owl_wings.glb'));
const smooth = (from, to, v) => { const u = Math.min(1, Math.max(0, (v - from) / (to - from))); return u * u * (3 - 2 * u); };
const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
const EYE = { x: 0.0262, y: 0.385, z: 0.0865, r: 0.0118 }; // the left one; the other is its mirror

/** A model as plain lists in metres, each point with the name of the bone that moves it most. */
function read(rig) {
  const V = { p: [], n: [], uv: [], j: [], w: [], index: [], main: [] };
  const [a, b, e] = [[], [], []];
  rig.mesh().forEach((part) => {
    const [P, N, U, J, W] = ['POSITION', 'NORMAL', 'TEXCOORD_0', 'JOINTS_0', 'WEIGHTS_0'].map((k) => part.getAttribute(k));
    const base = V.p.length;
    for (let i = 0; i < P.getCount(); i += 1) {
      V.p.push(new Vector3().fromArray(P.getElement(i, e)).applyMatrix4(rig.metres));
      V.n.push(new Vector3().fromArray(N.getElement(i, e)).normalize());
      V.uv.push(U.getElement(i, e).slice(0, 2).map((v) => Math.min(1, Math.max(0, v))));
      J.getElement(i, a); W.getElement(i, b);
      V.j.push(a.slice(0, 4).map((k) => rig.names[k])); V.w.push(b.slice(0, 4)); V.main.push(rig.names[a[b.indexOf(Math.max(...b))]]);
    }
    part.getIndices().getArray().forEach((k) => V.index.push(base + k));
  });
  return V;
}

// ---- the coat as pixels ----
const coat = owl.mesh()[0].getMaterial();
const { data: skin, info: { width: size } } = await sharp(coat.getBaseColorTexture().getImage()).removeAlpha().raw().toBuffer({ resolveWithObject: true });
/** The middle of the evenest patch of the picture that has nearly this colour. */
function patch(colour) {
  let best = 1e9;
  let spot = null;
  for (let y = 8; y < size - 8; y += 4) for (let x = 8; x < size - 8; x += 4) {
    let off = 0;
    for (let j = -7; j <= 7; j += 7) for (let i = -7; i <= 7; i += 7) for (let c = 0; c < 3; c += 1) off += Math.abs(skin[((y + j) * size + x + i) * 3 + c] - colour[c]);
    if (off < best) { best = off; spot = [(x + 0.5) / size, (y + 0.5) / size]; }
  }
  return spot;
}

/** Lids: a thin shell over each eye, with the line where they meet. While the bird is awake their bones keep them small, inside the eyeball. */
function lids(V) {
  const [pale, dark] = [patch([176, 160, 136]), patch([20, 16, 14])];
  [['L', 1], ['R', -1]].forEach(([s, q]) => {
    const rows = [-74, -52, -36, -28, -10, 16, 42, 70];
    const base = V.p.length;
    rows.forEach((up, i) => [0, 1].forEach((twin) => { // two points at each seam, so that the line stays sharp
      for (let k = 0; k <= 8; k += 1) {
        const [a, b] = [((-78 + k * 19.5) * Math.PI) / 180, ((up - 5 * Math.cos((-78 + k * 19.5) * (Math.PI / 180)) * (i === 2 || i === 3)) * Math.PI) / 180];
        const n = new Vector3(Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b));
        V.p.push(new Vector3(q * EYE.x, EYE.y, EYE.z).addScaledVector(n, EYE.r * 1.07)); V.n.push(n);
        V.uv.push(twin ? (i === 2 && dark) || pale : (i === 3 && dark) || pale);
        V.j.push([`lid${s}`, 'root', 'root', 'root']); V.w.push([1, 0, 0, 0]); V.main.push(`lid${s}`);
      }
    }));
    for (let i = 0; i < rows.length - 1; i += 1) for (let k = 0; k < 8; k += 1) { const [a, b] = [base + (i * 2 + 1) * 9 + k, base + (i * 2 + 2) * 9 + k]; V.index.push(a, a + 1, b + 1, a, b + 1, b); }
  });
  return V;
}

// ---- writing ----
/** bones: [name, name of its parent, where, size at rest]. pictures: colour, bumps and shade as jpeg. */
async function write(id, V, bones, pictures, film) {
  const doc = new Document();
  const buffer = doc.createBuffer();
  const names = bones.map(([n]) => n);
  const put = (type, list, Kind = Float32Array) => doc.createAccessor().setType(type).setArray(Kind.from(list)).setBuffer(buffer);
  const texture = (name, image) => doc.createTexture(name).setImage(image).setMimeType('image/jpeg');
  const material = doc.createMaterial('feathers').setBaseColorTexture(texture('colour', pictures.colour)).setMetallicFactor(0).setRoughnessFactor(1);
  if (pictures.bumps) material.setNormalTexture(texture('bumps', pictures.bumps));
  if (pictures.shade) { const t = texture('shade', pictures.shade); material.setOcclusionTexture(t).setMetallicRoughnessTexture(t); }
  const part = doc.createPrimitive().setMaterial(material).setIndices(put('SCALAR', V.index, Uint32Array)).setAttribute('POSITION', put('VEC3', V.p.flatMap((v) => v.toArray()))).setAttribute('NORMAL', put('VEC3', V.n.flatMap((v) => v.toArray())))
    .setAttribute('TEXCOORD_0', put('VEC2', V.uv.flat())).setAttribute('JOINTS_0', put('VEC4', V.j.flatMap((l) => l.map((n) => Math.max(0, names.indexOf(n)))), Uint8Array)).setAttribute('WEIGHTS_0', put('VEC4', V.w.flat()));
  const joints = bones.map(([n, up, at, small = 1]) => { const over = bones.find(([m]) => m === up); return doc.createNode(n).setTranslation((over ? at.clone().sub(over[2]) : at).toArray()).setScale([small, small, small]); });
  bones.forEach(([, up], i) => { if (names.includes(up)) joints[names.indexOf(up)].addChild(joints[i]); });
  const bind = doc.createSkin().setInverseBindMatrices(put('MAT4', bones.flatMap(([,, v]) => new Matrix4().makeTranslation(-v.x, -v.y, -v.z).toArray()))).setSkeleton(joints[0]);
  joints.forEach((j) => bind.addJoint(j));
  doc.createScene().addChild(joints[0]).addChild(doc.createNode(id).setMesh(doc.createMesh(id).addPrimitive(part)).setSkin(bind));
  // the movements of the model it was made from, on bones that may stand elsewhere
  Object.entries(film?.rig.clips ?? {}).forEach(([name, clip]) => {
    const a = doc.createAnimation(name);
    if (clip.speed) a.setExtras({ speed: clip.speed * film.scale });
    clip.tracks.forEach(({ joint, path: way, times, values }) => {
      const i = names.indexOf(film.rig.names[joint]);
      let list = Array.from({ length: values.getCount() }, (_, k) => values.getElement(k, []));
      if (way === 'translation') { const rest = joints[i].getTranslation(); list = list.map((v) => new Vector3().fromArray(v).sub(film.rig.rest[joint].t).multiplyScalar(film.scale).add(new Vector3(...rest)).toArray()); } // eslint-disable-line no-param-reassign
      const s = doc.createAnimationSampler().setInput(put('SCALAR', times)).setOutput(put(way === 'rotation' ? 'VEC4' : 'VEC3', list.flat()));
      a.addSampler(s).addChannel(doc.createAnimationChannel().setTargetNode(joints[i]).setTargetPath(way).setSampler(s));
    });
  });
  await doc.transform(quantize({ quantizePosition: 14 }));
  const file = path.join(here, `out/${id}.glb`);
  writeFileSync(file, await new NodeIO().registerExtensions(ALL_EXTENSIONS).writeBinary(doc));
  const box = ['x', 'y', 'z'].map((k) => V.p.reduce(([lo, hi], v) => [Math.min(lo, v[k]), Math.max(hi, v[k])], [9, -9]).map((v) => Number(v.toFixed(4))));
  writeFileSync(path.join(here, `out/${id}.json`), JSON.stringify({ id, tris: V.index.length / 3, bytes: statSync(file).size, size: box.map(([a, b]) => Number((b - a).toFixed(4))), min: box.map((b) => b[0]), max: box.map((b) => b[1]) }));
  console.log(id, V.index.length / 3, 'triangles', JSON.stringify(box), (statSync(file).size / 1e3).toFixed(0), 'KB');
}
const parentOf = (rig, n) => rig.names[rig.parents[rig.index[n]]];
const jpeg = (image, px, more = {}) => sharp(image, more).removeAlpha().resize(px, px).jpeg({ quality: 91 }).toBuffer();
const shade = (m) => (m.getOcclusionTexture() ?? m.getMetallicRoughnessTexture()).getImage();
const shut = (at) => [['lidL', 'head', at(new Vector3(EYE.x, EYE.y, EYE.z)), 0.72], ['lidR', 'head', at(new Vector3(-EYE.x, EYE.y, EYE.z)), 0.72]];

// ---- 1: on its feet ----
const rest = owl.pose();
const joint = (n) => owl.at(rest, n);
await write('barred_owl', lids(read(owl)), [...owl.names.map((n) => [n, parentOf(owl, n), joint(n)]), ...shut((v) => v)], { colour: await jpeg(coat.getBaseColorTexture().getImage(), 1024), bumps: await jpeg(coat.getNormalTexture().getImage(), 1024), shade: await jpeg(shade(coat), 512) }, { rig: owl, scale: 1 });

// ---- 2: in the air: the neck drawn in, the face looking ahead, the feet under the tail ----
const flat = owl.pose();
owl.turn(flat, 'hips', 74);
owl.turn(flat, 'neck', -30);
owl.turn(flat, 'head', -40);
owl.turn(flat, 'tail', -50);
['L', 'R'].forEach((s, i) => { owl.turn(flat, `thigh${s}`, 22, 0, i ? 3 : -3); owl.turn(flat, `foot${s}`, 60); owl.turn(flat, `toes${s}`, 45); });
const [laid, still] = [owl.matrices(flat), open.matrices(open.pose())];
const middle = owl.at(flat, 'body').add(owl.at(flat, 'chest')).multiplyScalar(0.5).add(new Vector3(0, -0.012, 0));
const LIFT = new Vector3(0, 0.012, 0); // the wings sit high on the shoulders
const TAIL = owl.at(flat, 'tail').y - middle.y + 0.004;
const air = { p: [], n: [], uv: [], j: [], w: [], index: [], main: [] };
/** Under the folded wings the back ends in two lumps. In the air it runs down smoothly into the tail. */
function sleek(v, j, w) {
  const trunk = j.reduce((sum, b, k) => sum + (/^(hips|body|chest)$/.test(b) ? w[k] : 0), 0) * smooth(-0.015, -0.125, v.z);
  return new Vector3(v.x * (1 - 0.42 * trunk), v.y > TAIL ? TAIL + (v.y - TAIL) * (1 - 0.72 * trunk) : v.y, v.z);
}
/** Takes over the triangles that a test lets through. Their picture fills one half of the new one. */
function copy(rig, V, matrices, half, wanted, move) {
  const map = new Map();
  const put = (i) => {
    if (!map.has(i)) {
      const [q, m] = [new Vector3(), new Vector3()];
      V.j[i].forEach((n, k) => { if (V.w[i][k]) { const at = matrices[rig.index[n]]; q.addScaledVector(V.p[i].clone().applyMatrix4(at), V.w[i][k]); m.addScaledVector(V.n[i].clone().transformDirection(at), V.w[i][k]); } });
      map.set(i, air.p.length);
      air.p.push(move(q, V.j[i], V.w[i])); air.n.push(m.normalize()); air.uv.push([half + V.uv[i][0] / 2, V.uv[i][1]]); air.w.push(V.w[i]);
      air.j.push(V.j[i].map((n) => { if (rig === open) return n === 'body' ? 'chest' : n; return /^wing/.test(n) ? 'chest' : n; }));
    }
    return map.get(i);
  };
  for (let i = 0; i < V.index.length; i += 3) { const t = V.index.slice(i, i + 3); if (wanted(t.map((k) => V.main[k]))) air.index.push(...t.map(put)); }
}
copy(owl, read(owl), laid, 0, (on) => !on.every((n) => /^wing/.test(n)), (v, j, w) => sleek(v.sub(middle), j, w));
copy(open, read(open), still, 0.5, () => true, (v) => v.add(LIFT));
const wings = open.mesh()[0].getMaterial();
const pair = async (images, px) => {
  const two = await Promise.all(images.map((m) => sharp(m).removeAlpha().resize(px / 2, px, { fit: 'fill' }).toBuffer()));
  return sharp({ create: { width: px, height: px, channels: 3, background: '#808080' } }).composite(two.map((input, i) => ({ input, left: (i * px) / 2, top: 0 }))).jpeg({ quality: 91 }).toBuffer();
};
await write('barred_owl_flying', air, [
  ...owl.names.filter((n) => !/^wing/.test(n)).map((n) => [n, parentOf(owl, n), n === 'root' ? new Vector3() : owl.at(flat, n).sub(middle)]),
  ...open.names.filter((n) => /^wing/.test(n)).map((n) => [n, /0$/.test(n) ? 'chest' : parentOf(open, n), open.at(open.pose(), n).add(LIFT)]),
], { colour: await pair([coat, wings].map((m) => m.getBaseColorTexture().getImage()), 1024), bumps: await pair([coat, wings].map((m) => m.getNormalTexture().getImage()), 1024), shade: await pair([coat, wings].map(shade), 512) });

// ---- 3: a young one ----
const SMALL = 0.84;
/** How much each part grows or shrinks against the body: across, up, along. */
const SHAPE = [[/^(hips|body|chest)/, [1.05, 1, 1.04]], [/^neck/, [1.12, 0.9, 1.1]], [/^head/, [1.08, 1.04, 1.05]], [/^tail/, [0.8, 0.5, 0.5]], [/^(thigh|shin)/, [1.3, 0.86, 1.25]], [/^wing/, [1.12, 0.86, 1.02]]];
const grow = (n) => new Vector3(...(SHAPE.find(([like]) => like.test(n))?.[1] ?? [1, 1, 1]));
const from = Object.fromEntries(owl.names.map((n) => [n, joint(n)]));
const to = {};
owl.names.forEach((n) => { const up = parentOf(owl, n); to[n] = up ? from[n].clone().sub(from[up]).multiply(grow(up)).add(to[up]) : from[n].clone(); });
const chick = read(owl);
const old = chick.p.map((v) => v.clone());
const face = (v) => v.z > 0.045 && Math.min(...[1, -1].map((q) => Math.hypot(v.x - q * EYE.x, v.y - EYE.y))) < 0.036;
const lump = (v, f) => Math.sin(v.x * f + 1.3 * Math.sin(v.y * f * 0.7)) * Math.sin(v.y * f * 1.1 + 2) * Math.sin(v.z * f * 0.9 + 1);
const downy = (n, v) => /^(hips|body|chest|neck|thigh|shin)/.test(n) || (/^head/.test(n) && !face(v));
chick.p = chick.p.map((v, i) => {
  const sum = new Vector3();
  chick.j[i].forEach((n, k) => { if (chick.w[i][k]) sum.addScaledVector(v.clone().sub(from[n]).multiply(grow(n)).add(to[n]), chick.w[i][k]); });
  return downy(chick.main[i], v) ? sum.addScaledVector(chick.n[i], 0.004 * lump(v, 150) + 0.0025 * lump(v, 330)) : sum; // tufts
});
const lift = -Math.min(...chick.p.map((v) => v.y));
chick.p.forEach((v) => { v.y += lift; v.multiplyScalar(SMALL); });
owl.names.forEach((n) => { if (n !== 'root') to[n].y += lift; to[n].multiplyScalar(SMALL); });
const down = Buffer.from(skin);
const done = new Uint8Array(size * size);
function dab(x, y, v, name) {
  if (done[y * size + x] || x < 0 || y < 0 || x >= size || y >= size) return;
  done[y * size + x] = 1;
  const o = (y * size + x) * 3;
  const was = [...skin.subarray(o, o + 3)];
  if (!downy(name, v)) { if (/^wing|^tail/.test(name)) mix(was, [205, 188, 160], 0.14).forEach((c, k) => { down[o + k] = c; }); return; }
  const back = smooth(0.02, -0.05, v.z);
  const bar = smooth(-0.9, 1, Math.sin(v.y * 430 + 2.6 * lump(v, 70) + 1.5 * lump(v, 210) + 9 * Math.abs(v.x))) * (0.36 + 0.34 * back) * (0.75 + 0.5 * lump(v, 120));
  const base = mix([214, 200, 176], [182, 160, 130], 0.75 * back);
  const tint = 1 + 0.08 * lump(v, 420) + 0.09 * lump(v, 900);
  mix(base, [122, 96, 72], Math.max(0, bar)).forEach((c, k) => { down[o + k] = Math.min(255, c * tint); });
}
for (let i = 0; i < chick.index.length; i += 3) {
  const t = chick.index.slice(i, i + 3);
  const [a, b, c] = t.map((k) => chick.uv[k].map((v) => v * size));
  const area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
  if (Math.abs(area) > 1e-9) {
    const [x0, y0] = [0, 1].map((k) => Math.floor(Math.min(a[k], b[k], c[k])) - 1);
    const [x1, y1] = [0, 1].map((k) => Math.ceil(Math.max(a[k], b[k], c[k])) + 1);
    for (let y = y0; y <= y1; y += 1) for (let x = x0; x <= x1; x += 1) {
      const u = ((x + 0.5 - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y + 0.5 - a[1])) / area;
      const w = ((b[0] - a[0]) * (y + 0.5 - a[1]) - (x + 0.5 - a[0]) * (b[1] - a[1])) / area;
      if (u > -0.08 && w > -0.08 && u + w < 1.08) dab(x, y, old[t[0]].clone().multiplyScalar(1 - u - w).addScaledVector(old[t[1]], u).addScaledVector(old[t[2]], w), chick.main[t[0]]);
    }
  }
}
await write('barred_owl_young', chick, owl.names.map((n) => [n, parentOf(owl, n), to[n]]), { colour: await jpeg(down, 1024, { raw: { width: size, height: size, channels: 3 } }), shade: await jpeg(shade(coat), 512) }, { rig: owl, scale: SMALL });
