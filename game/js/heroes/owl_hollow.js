// The hollow of a barred owl: where a storm broke off a great limb, the tree grew a thick rim round the wound, and the wood inside rotted away.
// It grows out of the trunk it stands on: its edge follows the real surface of that tree, and it is drawn with the tree's own bark, so the two look like one.
import * as THREE from 'three';
import { clamp, lerp, smooth } from '../util.js';

const ROUND = 144; // points round the hole: enough for every furrow
const RIM = 14; // the ring where the bark ends and the rotten wood begins
const ROT = [0.08, 0.2]; // where the picture of the bark is brownest: rotten wood
const WIDE = 0.95; // how often the picture repeats with every metre round a trunk
const DARK = [0.5, 0.3, 0.12, 0.04, 0, 0]; // how much light of the sky comes in, from the rim to the back
const FLOOR = [0.6, 0.55, 0.5, 0.42, 0.22, 0]; // and how much falls on the rotten wood at the bottom
const { abs, cos, hypot, max, min, sign, sin, PI } = Math;
const mix = (a, b, k) => a.map((v, i) => lerp(v, b[i], k));
const add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k);
const unit = (v) => { const l = hypot(...v) || 1; return v.map((n) => n / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** The bark as one sees it who looks at the trunk from one side: for a spot (to the right, up) how far out it is, its normal, and its place in the picture. All in metres of the world. */
function skin({ head, bodies: [{ index, pos4, nrm4, uv2 }] }, { s }, a, up, r) {
  const [f, e] = [[sin(a), cos(a)], [cos(a), -sin(a)]];
  const turned = (x, y, z) => [x * e[0] + z * e[1], y, x * f[0] + z * f[1]];
  const corner = (v) => {
    const o = v * 4;
    const [x, y, z] = turned(...[0, 1, 2].map((n) => pos4.getComponent(v, n) * head.reach * s));
    return { p: [x, y - up, z], n: turned(...[0, 1, 2].map((n) => nrm4.array[o + n] / 127)), uv: [uv2.getX(v) * head.uvs, uv2.getY(v) * head.uvs] };
  };
  const near = [];
  for (let i = 0; i < index.count; i += 3) {
    const v = [0, 1, 2].map((n) => index.getX(i + n));
    const y = v.map((n) => pos4.getY(n) * head.reach * s - up); // some trunks have triangles of several metres, so all three corners count
    if (nrm4.array[v[0] * 4 + 3] <= 0 && max(...y) > -1.4 && min(...y) < 1.1) near.push(v.map(corner));
  }
  const at = (x, y) => {
    let best = null;
    near.forEach(([a0, b0, c0]) => {
      const [p, q, w] = [a0.p, b0.p, c0.p];
      const area = (q[0] - p[0]) * (w[1] - p[1]) - (w[0] - p[0]) * (q[1] - p[1]);
      if (abs(area) < 1e-8) return;
      const k = ((x - p[0]) * (w[1] - p[1]) - (w[0] - p[0]) * (y - p[1])) / area;
      const l = ((q[0] - p[0]) * (y - p[1]) - (x - p[0]) * (q[1] - p[1])) / area;
      if (k < -0.001 || l < -0.001 || k + l > 1.001) return;
      const z = p[2] + (q[2] - p[2]) * k + (w[2] - p[2]) * l;
      if (z > 0 && z < r * 1.6 && (!best || z > best.z)) best = { z, k, l, a0, b0, c0 };
    });
    if (best) { const { z, k, l, a0, b0, c0 } = best; const mean = (what) => a0[what].map((v, i) => v + (b0[what][i] - v) * k + (c0[what][i] - v) * l); return { z, n: unit(mean('n')), uv: mean('uv') }; }
    return abs(x) > 0.02 ? at(x * 0.92, y) : { z: r, n: [0, 0, 1], uv: [0, 0] };
  };
  return at;
}

/** Rings of points from the bark over the rim into the dark: x to the right, y up from the hollow, z out from the middle of the trunk. out: how far out the owl stands. */
function rings(at, r, out, seed) {
  const list = [];
  const wave = (k, n) => sin(k * n + seed) * 0.6 + sin(k * (n * 2 + 1) + seed * 2.3) * 0.4;
  const wide = min(0.34, r * 0.74);
  const deep = (x, y) => max(at(x, y).z, at(x + 0.04, y).z, at(x - 0.04, y).z);
  for (let i = 0; i < ROUND; i += 1) {
    const a = (i / ROUND) * 2 * PI - PI / 2;
    const [c, s] = [cos(a), sin(a)];
    const q = (s + 1) / 2; // 0 at the lip, 1 above the hole
    // the edge of the swelling on the bark
    const edge = [wide * sign(c) * abs(c) ** 0.9 * (1 + 0.10 * wave(a, 3)), 0.05 + (s > 0 ? 0.64 : 0.98) * s + 0.05 * wave(a, 4) * abs(c), 0];
    const foot = at(edge[0], edge[1]);
    edge[2] = foot.z;
    // the top of the rim: far out where the owl stands, close to the trunk above
    const [x, y] = [min(0.19, wide * 0.62) * sign(c) * abs(c) ** 0.8 * (1 - 0.16 * q), 0.045 + 0.46 * q ** 1.15];
    const rim = [x, y, lerp(at(x, y).z + 0.085, out + 0.04, (1 - q) ** 1.25)];
    const rough = smooth(0.02, 0.2, q);
    rim[1] += 0.022 * wave(a, 7) * rough; rim[2] += 0.018 * wave(a, 5) * rough; // a torn edge, but the lip is worn smooth
    const into = unit([-c, -max(0, s), -max(0, -s)]);
    const face = unit([0, 1 - 0.7 * q, 0.15 + 0.8 * q]);
    // the outside: up along the bark, then out to the rim in one sweep
    const end = add(add(rim, face, -0.035), into, -0.014);
    const mid = mix(edge, rim, 0.55);
    mid[2] = at(mid[0], mid[1]).z + 0.03;
    const back = add(end, unit([0, 0.62, 0.78]), -0.55 * max(0.05, end[2] - at(end[0], end[1]).z));
    const line = [[edge[0], edge[1], edge[2] - 0.12], [edge[0], edge[1], edge[2] - 0.006]];
    for (let k = 1; k <= 10; k += 1) { const t = k / 10; const u = 1 - t; const p = [0, 1, 2].map((n) => u ** 3 * edge[n] + 3 * u * u * t * mid[n] + 3 * u * t * t * back[n] + t ** 3 * end[n]); const lump = 0.013 * wave(a * 2 + p[1] * 3, 5) * sin(PI * t); line.push(add(p, unit([p[0] * 1.5, 0, 0.4]), lump)); }
    line.push(rim, add(add(rim, into, 0.04), face, 0.004), add(add(rim, into, 0.08), face, -0.018));
    // the inside: down behind the lip, and back to the wood of the trunk
    const last = line[line.length - 1];
    const dark = [0, -0.03, 0];
    dark[2] = deep(0, dark[1]) + 0.02;
    [0.16, 0.36, 0.6, 0.85, 1].forEach((k) => { const p = mix(last, dark, k); p[1] -= (0.12 * (1 - q) + 0.02 * wave(a * 3 + k * 9, 4) * max(0, -s)) * sin(PI * min(1, k * 1.05)); p[2] = max(p[2], deep(p[0], p[1]) + 0.016); line.push(p); });
    // furrows between plates of bark, from the trunk up over the rim: from so near the picture alone looks smooth. The plates stay where they are, so the feet of the owl still touch them.
    const cut = line.map((p, j) => {
      const deepest = (1 - abs(sin(a * 15 + 1.5 * sin(a * 3 + seed) + 0.9 * sin(a * 7 + seed * 2) + 0.5 * sin(j * 0.8 + a * 5)))) ** 1.6 * (0.85 + 0.15 * sin(a * 5 + seed * 3));
      const cracks = 0.3 * max(0, sin(a * 37 + j * 0.7 + seed) * sin(j * 1.3 + a * 11));
      return max(deepest, cracks) * smooth(1, 8, j) * (1 - 0.5 * smooth(RIM - 1, RIM + 2, j));
    });
    line.forEach((p, j) => { if (j > 1 && j <= RIM + 1) line[j] = add(p, j < 11 ? unit([p[0] * 1.5, 0, 0.4]) : face, -0.017 * cut[j]); });
    list.push({ line, foot, a, cut });
  }
  return list;
}

function shape(kind, tree, side, up, r, out) {
  const { head } = kind;
  const a = side - tree.turn;
  const at = skin(kind, tree, a, up, r);
  const list = rings(at, r, out, tree.x * 1.7 + tree.z);
  const many = list[0].line.length;
  const P = (j, i) => list[(i + ROUND) % ROUND].line[j];
  const grow = (at(0, 0.6).uv[1] - at(0, -0.9).uv[1]) / 1.5; // how fast the picture climbs the trunk
  const from = at(0, -0.9).uv;
  const [pos, nrm, uv, index] = [[], [], [], []];
  const [f, e] = [[sin(a), cos(a)], [cos(a), -sin(a)]];
  const back = ([x, y, z]) => [x * e[0] + z * f[0], y, x * e[1] + z * f[1]];
  const put = (j, i, [u, v], shade) => {
    const p = P(j, i);
    let n = unit(cross(add(P(j, i + 1), P(j, i - 1), -1), add(P(min(many - 1, j + 1), i), P(max(0, j - 1), i), -1)));
    if (j < 4) n = unit(mix(list[(i + ROUND) % ROUND].foot.n, n, [0, 0, 0.35, 0.75][j])); // the light runs on from the trunk without a seam
    n = unit(mix(n, [0, -0.7, -0.7], j > RIM + 1 ? 1 - shade * 2 : 0)); // no sun shines on what lies deep inside
    pos.push(...back([p[0], p[1] + up, p[2]]).map((v0) => v0 / tree.s / head.reach), shade);
    nrm.push(...back(n), 0);
    uv.push(u / head.uvs, v / head.uvs);
  };
  const nose = (y) => { // how far out the middle of the stub is at one height
    let j = 1;
    while (j < RIM && P(j + 1, 0)[1] < y) j += 1;
    const [p, q] = [P(j, 0), P(min(RIM, j + 1), 0)];
    return lerp(p[2], q[2], clamp((y - p[1]) / (q[1] - p[1] || 1)));
  };
  const around = ([x, y, z]) => sign(x) * hypot(x, max(0, nose(y) - z)); // the way round it on a level line, so that the furrows stay upright and as wide as on the trunk
  const climb = list.map(() => 0);
  for (let j = 0; j <= RIM; j += 1) {
    for (let i = 0; i < ROUND; i += 1) {
      const [p, q] = [P(j, i), P(max(0, j - 1), i)];
      const low = max(0, -sin(list[i].a)) ** 2;
      if (j > 1) climb[i] += (hypot(p[1] - q[1], p[2] - q[2]) - abs(p[1] - q[1])) * low; // under the lip the bark runs outwards, not only up
      put(j, i, [from[0] + (around(p) / tree.s) * WIDE, from[1] + (p[1] + 0.9 + climb[i]) * grow], (j < RIM - 1 ? 1 : 0.8) * (1 - 0.75 * list[i].cut[j]));
    }
  }
  for (let j = RIM; j < many; j += 1) for (let i = 0; i < ROUND; i += 1) { const p = P(j, i); put(j, i, [ROT[0] + (p[0] / tree.s) * WIDE, ROT[1] + (p[1] - p[2] * 0.5) * grow], lerp(DARK[j - RIM], FLOOR[j - RIM], smooth(0.2, 0.8, -sin(list[i].a)))); }
  const join = (first, count) => { for (let j = 0; j < count; j += 1) for (let i = 0; i < ROUND; i += 1) { const [k, l] = [first + j * ROUND, (i + 1) % ROUND]; index.push(k + i, k + l, k + ROUND + l, k + i, k + ROUND + l, k + ROUND + i); } };
  join(0, RIM); join((RIM + 1) * ROUND, many - 1 - RIM);
  return { pos, nrm, uv, index };
}

/** Lets the hollow grow on its tree. It belongs to the plants of the place and goes with them. */
export default function hollow(flora, { tree, side, lip, r }) {
  if (!flora.group) return;
  const { userData: now } = flora.group;
  if (now.hollow === `${tree.x} ${tree.z}`) return;
  now.meshes?.forEach((m) => { m.removeFromParent(); m.geometry.dispose(); });
  const kind = flora.kinds.find((k) => k.id === tree.id);
  const { pos, nrm, uv, index } = shape(kind, tree, side, lip.y - 0.05 - tree.y, r, hypot(lip.x - tree.x, lip.z - tree.z));
  const g = new THREE.InstancedBufferGeometry();
  const small = (list, Kind, most) => Kind.from(list, (v) => Math.round(clamp(v, -1, 1) * most)); // packed like the plants themselves, see tools/garden.mjs
  g.setIndex(new THREE.BufferAttribute(Uint16Array.from(index), 1));
  g.setAttribute('pos4', new THREE.BufferAttribute(small(pos, Int16Array, 32767), 4, true));
  g.setAttribute('nrm4', new THREE.BufferAttribute(small(nrm, Int8Array, 127), 4, true));
  g.setAttribute('uv2', new THREE.BufferAttribute(small(uv, Int16Array, 32767), 2, true));
  g.setAttribute('inst', new THREE.InstancedBufferAttribute(new Float32Array([tree.x, tree.y, tree.z, tree.s]), 4));
  g.setAttribute('more', new THREE.InstancedBufferAttribute(new Float32Array([tree.turn, tree.tone, 1, 0]), 4));
  g.instanceCount = 1;
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(lip.x, lip.y, lip.z), 1.6);
  const { material } = kind.near.mesh;
  const meshes = [[flora.group, material], [flora.casters, material.cast()]].map(([group, m]) => { const mesh = new THREE.Mesh(g, m); group.add(mesh); return mesh; });
  Object.assign(now, { hollow: `${tree.x} ${tree.z}`, meshes });
}
