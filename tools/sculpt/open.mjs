// FLORIDAMON=... node tools/sculpt/open.mjs   Makes tools/sculpt/out/sandhill_crane_open.glb: Floridamon's standing crane, with wings that open. It dances and stands up to hunters with this body.
// Floridamon's crane keeps its wings folded, and the wing of flyers.py has no legs to stand on, so the two are joined: the left wing (out/sandhill_crane_wing.glb) and its mirror image, on the shoulders of the standing bird.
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
const ID = 'sandhill_crane_open';
const SHOULDER = new Vector3(0.062, 0.752, 0.112); // where the wing grows on the standing bird
const SLOPE = -0.24; // its back slopes down to the tail
const WIDE = 2048; // the bird keeps the upper two thirds of the picture, the wing gets the rest
const [TOP, LOW] = [1360, 688];

const bird = await Rig.read(path.join(floridamon, 'public/models/sandhill_crane.glb'));
const wing = await Rig.read(path.join(here, 'out/sandhill_crane_wing.glb'));

// ---- skin and bones ----
const names = [...bird.names, ...['L', 'R'].flatMap((s) => [0, 1, 2].map((i) => `open${s}${i}`))];
const parent = [...bird.parents, ...['L', 'R'].flatMap((s) => [bird.index.body, names.indexOf(`open${s}0`), names.indexOf(`open${s}1`)])];
const from = [0, 1, 2].map((i) => wing.at(wing.pose(), `wingL${i}`));
const place = (v, q) => { const p = v.clone().sub(from[0]).applyAxisAngle(new Vector3(1, 0, 0), SLOPE).add(SHOULDER); p.x *= q; return p; };
const joint = [...bird.names.map((n) => bird.at(bird.pose(), n)), ...[1, -1].flatMap((q) => from.map((v) => place(v, q)))];
const V = { p: [], n: [], uv: [], j: [], w: [], index: [] };
const put = (rig, q, high, low) => rig.mesh().forEach((part) => {
  const base = V.p.length / 3;
  const [P, N, UV, J, W] = ['POSITION', 'NORMAL', 'TEXCOORD_0', 'JOINTS_0', 'WEIGHTS_0'].map((k) => part.getAttribute(k));
  for (let i = 0; i < P.getCount(); i += 1) {
    const v = new Vector3().fromArray(P.getElement(i, [])).applyMatrix4(rig.metres);
    const n = new Vector3().fromArray(N.getElement(i, []));
    if (q) { v.copy(place(v, q)); n.applyAxisAngle(new Vector3(1, 0, 0), SLOPE); n.x *= q; }
    V.p.push(...v); V.n.push(...n.normalize());
    const uv = UV.getElement(i, []);
    V.uv.push(uv[0], low + uv[1] * high);
    V.j.push(...J.getElement(i, []).slice(0, 4).map((b) => (q ? names.indexOf(rig.names[b].replace(/^wingL/, q > 0 ? 'openL' : 'openR')) : b)));
    V.w.push(...W.getElement(i, []).slice(0, 4));
  }
  const index = part.getIndices().getArray();
  for (let i = 0; i < index.length; i += 3) V.index.push(...(q < 0 ? [index[i], index[i + 2], index[i + 1]] : index.slice(i, i + 3)).map((k) => base + k));
});
put(bird, 0, TOP / WIDE, 0);
[1, -1].forEach((q) => put(wing, q, LOW / WIDE, TOP / WIDE));

// ---- one picture for both ----
const [own, more] = [bird, wing].map((r) => r.mesh()[0].getMaterial());
const pic = async (which, quality) => {
  const [a, b] = await Promise.all([own, more].map((m, i) => sharp(m[which]().getImage()).removeAlpha().resize(WIDE, i ? LOW : TOP, { fit: 'fill' }).toBuffer()));
  own[which]().setImage(await sharp({ create: { width: WIDE, height: WIDE, channels: 3, background: '#808080' } }).composite([{ input: a, left: 0, top: 0 }, { input: b, left: 0, top: TOP }]).webp({ quality }).toBuffer()).setMimeType('image/webp');
};
await pic('getBaseColorTexture', 92);
await pic('getNormalTexture', 92);
if (own.getOcclusionTexture() === own.getMetallicRoughnessTexture()) await pic('getOcclusionTexture', 88); else throw new Error('two pictures for shade and gloss');

// ---- back into the model ----
const { doc } = bird;
const buffer = doc.getRoot().listBuffers()[0];
const give = (type, list, Kind = Float32Array) => doc.createAccessor().setType(type).setArray(Kind.from(list)).setBuffer(buffer);
const part = bird.mesh()[0];
part.setAttribute('POSITION', give('VEC3', V.p)).setAttribute('NORMAL', give('VEC3', V.n)).setAttribute('TEXCOORD_0', give('VEC2', V.uv)).setAttribute('JOINTS_0', give('VEC4', V.j, Uint16Array)).setAttribute('WEIGHTS_0', give('VEC4', V.w)).setIndices(give('SCALAR', V.index, Uint32Array));
names.slice(bird.names.length).forEach((n, k) => {
  const i = bird.names.length + k;
  const node = doc.createNode(n).setTranslation(joint[i].clone().sub(joint[parent[i]]).toArray());
  bird.joints.push(node);
  bird.joints[parent[i]].addChild(node);
  bird.skin.addJoint(node);
});
bird.skin.setInverseBindMatrices(give('MAT4', joint.flatMap((v) => new Matrix4().makeTranslation(-v.x, -v.y, -v.z).toArray())));
doc.getRoot().listNodes().filter((n) => n.getMesh()).forEach((n) => n.setTranslation([0, 0, 0]).setRotation([0, 0, 0, 1]).setScale([1, 1, 1]));
await doc.transform(prune(), dedup(), quantize({ quantizePosition: 14 }));
doc.getRoot().listExtensionsUsed().filter((e) => e.extensionName === 'EXT_meshopt_compression').forEach((e) => e.dispose());
const file = path.join(here, `out/${ID}.glb`);
writeFileSync(file, await new NodeIO().registerExtensions(ALL_EXTENSIONS).writeBinary(doc));
const box = [0, 1, 2].map((k) => { const all = V.p.filter((_, i) => i % 3 === k); return [all.reduce((a, b) => Math.min(a, b)), all.reduce((a, b) => Math.max(a, b))].map((v) => Number(v.toFixed(4))); });
writeFileSync(path.join(here, `out/${ID}.json`), JSON.stringify({ id: ID, tris: V.index.length / 3, bytes: statSync(file).size, size: box.map(([a, b]) => Number((b - a).toFixed(4))), min: box.map((b) => b[0]), max: box.map((b) => b[1]) }));
console.log(ID, V.index.length / 3, 'tris', names.length, 'bones', (statSync(file).size / 1e3).toFixed(0), 'KB');
