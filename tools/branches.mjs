// node tools/branches.mjs [id ...]   Finds places on the limbs of packed trees where a large bird can stand, for BRANCH in game/js/places/trees.js.
// Looks for wood that faces up, lies well away from the trunk and has few leaves in front of it, and prints [x, height, z] in metres for each tree.
import { readFileSync } from 'node:fs';
import { openPack } from '../game/js/load.js';

globalThis.fetch = async (url) => { const b = readFileSync(new URL(`../game/${url}`, import.meta.url)); return { ok: true, arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.length) }; };

const spots = async (id) => {
  const { head, read } = await openPack(`data/plants/${id}.txt`);
  const [pos, nrm, index] = [read('pos', Int16Array), read('nrm', Int8Array), read('index', Uint32Array)];
  const at = (v) => [0, 1, 2].map((k) => (pos[v * 4 + k] / 32767) * head.reach);
  const [i0, n] = head.lods[0].i;
  const leaves = [];
  const wood = [];
  for (let i = i0; i < i0 + n; i += 3) {
    const t = [index[i], index[i + 1], index[i + 2]].map((v) => v + head.lods[0].v[0]);
    const p = t.map(at);
    const mid = [0, 1, 2].map((k) => (p[0][k] + p[1][k] + p[2][k]) / 3);
    if (nrm[t[0] * 4 + 3] > 60) leaves.push(mid);
    else wood.push({ mid, up: t.reduce((s, v) => s + nrm[v * 4 + 1], 0) / 381 });
  }
  const rated = wood.filter(({ mid: [x, y, z], up }) => up > 0.72 && y > head.top * 0.14 && y < head.top * 0.8 && Math.hypot(x, z) > 0.055 * head.wide + 0.35)
    .map(({ mid, up }) => ({ mid, score: leaves.filter((l) => Math.hypot(l[0] - mid[0], (l[1] - mid[1] - 0.25) * 0.8, l[2] - mid[2]) < 0.6).length + (mid[1] / head.top) * 5 - up * 3 }))
    .sort((a, b) => a.score - b.score);
  const out = [];
  rated.forEach(({ mid }) => { if (out.length < 5 && out.every((o) => Math.hypot(o[0] - mid[0], o[1] - mid[1], o[2] - mid[2]) > head.wide * 0.3)) out.push(mid); });
  return `  ${id}: [${out.map((o) => `[${o.map((v) => Number(v.toFixed(2))).join(', ')}]`).join(', ')}],`;
};

for (const id of process.argv.slice(2)) console.log(await spots(id)); // eslint-disable-line no-await-in-loop
