// Corals and other solid growth of the sea floor, for tools/plants.mjs: one closed body without loose leaves (solid), or a lattice too fine for triangles that becomes a picture on a gently bent card (press).
// The models' own pictures are cut into hundreds of pieces, which few triangles cannot follow. So each body is pictured anew from one side: solid says which (top, dome or front).
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import { Matrix3, Matrix4, Vector3 } from 'three';
import Rig from './rig.mjs';

const TILE = 512;
const SKIN = 1024;

/** All parts as one list of vertices in metres. */
function gather(doc) {
  const metres = doc.getRoot().listSkins().length ? new Rig(doc).metres : null;
  const [p, n, uv, index] = [[], [], [], []];
  let material = null;
  const [v, e] = [new Vector3(), []];
  doc.getRoot().listNodes().filter((node) => node.getMesh()).forEach((node) => {
    const m = metres ?? new Matrix4().fromArray(node.getWorldMatrix());
    const turn = new Matrix3().getNormalMatrix(m);
    node.getMesh().listPrimitives().forEach((prim) => {
      const base = p.length / 3;
      const [pos, nrm, tex] = ['POSITION', 'NORMAL', 'TEXCOORD_0'].map((k) => prim.getAttribute(k));
      for (let i = 0; i < pos.getCount(); i += 1) { p.push(...v.fromArray(pos.getElement(i, e)).applyMatrix4(m)); n.push(...v.fromArray(nrm.getElement(i, e)).applyMatrix3(turn).normalize()); uv.push(...tex.getElement(i, e).slice(0, 2)); }
      prim.getIndices().getArray().forEach((k) => index.push(base + k));
      material ??= prim.getMaterial();
    });
  });
  return { p: Float32Array.from(p), n: Float32Array.from(n), uv: Float32Array.from(uv), index: Uint32Array.from(index), material };
}

/** How much of the sky each corner sees past the rest of the body, 0 to 1. */
function light({ p, index }, wide) {
  const N = 40;
  const cell = (wide * 2.1) / N;
  const full = new Uint8Array(N * N * N);
  const at = (x, y, z) => { const [i, j, k] = [x / cell + N / 2, y / cell + 2, z / cell + N / 2].map(Math.floor); return i < 0 || j < 0 || k < 0 || i >= N || j >= N || k >= N ? -1 : (j * N + k) * N + i; };
  for (let t = 0; t < index.length; t += 3) for (let a = 0; a <= 4; a += 1) for (let b = 0; a + b <= 4; b += 1) { const w = [a / 4, b / 4, 1 - (a + b) / 4]; const q = [0, 1, 2].map((c) => w[0] * p[index[t] * 3 + c] + w[1] * p[index[t + 1] * 3 + c] + w[2] * p[index[t + 2] * 3 + c]); const k = at(...q); if (k >= 0) full[k] = 1; }
  const rays = Array.from({ length: 36 }, (_, i) => { const y = 0.12 + (0.88 * (i + 0.5)) / 36; const r = Math.sqrt(1 - y * y); return [Math.cos(i * 2.4) * r, y, Math.sin(i * 2.4) * r]; });
  return (v, n) => rays.reduce((s, d) => { for (let k = 2; k < 26; k += 1) { const c = at(...[0, 1, 2].map((a) => p[v * 3 + a] + n[v * 3 + a] * cell * 1.2 + d[a] * cell * k)); if (c < 0) break; if (full[c]) return s; } return s + 1 / 36; }, 0);
}

/** The colours, with the shade that was baked into the model's own pictures. */
async function skin(material) {
  const { data } = await sharp(material.getBaseColorTexture().getImage()).removeAlpha().resize(SKIN, SKIN).raw().toBuffer({ resolveWithObject: true });
  const ao = material.getOcclusionTexture() && await sharp(material.getOcclusionTexture().getImage()).removeAlpha().resize(SKIN, SKIN).raw().toBuffer();
  if (ao) for (let i = 0; i < data.length; i += 1) data[i] *= 1 - 0.5 * (1 - ao[i - (i % 3)] / 255);
  return data;
}

/** Where a point lies in the new picture, and how far to the front. */
const SIDES = {
  top: (x, y, z, top, wide) => [0.5 + x / (wide * 2.04), 0.5 + z / (wide * 2.04), y],
  front: (x, y, z, top, wide) => [0.5 + x / (wide * 2.04), 1 - y / (top * 1.02), z],
  dome: (x, y, z, top, wide) => { const [f, h] = [Math.hypot(x, z), (y / top) * wide]; const r = Math.atan2(f, h) / 3.7; return [0.5 + (x / (f + 1e-6)) * r, 0.5 + (z / (f + 1e-6)) * r, Math.hypot(f, h)]; },
};

/** Paints the body as seen from one side. Returns the picture and, for each of its points, how far to the front it was. */
function paint({ p, uv, index }, colours, side) {
  const rgba = Buffer.alloc(TILE * TILE * 4);
  const depth = new Float32Array(TILE * TILE).fill(-1e9);
  for (let t = 0; t < index.length; t += 3) {
    const v = [index[t], index[t + 1], index[t + 2]];
    const [a, b, c] = v.map((k) => { const [x, y, z] = side(p[k * 3], p[k * 3 + 1], p[k * 3 + 2]); return [x * TILE, y * TILE, z]; });
    const area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
    if (Math.abs(area) > 1e-6) {
      const span = (k) => [Math.max(0, Math.floor(Math.min(a[k], b[k], c[k]))), Math.min(TILE - 1, Math.ceil(Math.max(a[k], b[k], c[k])))];
      const [[x0, x1], [y0, y1]] = [span(0), span(1)];
      for (let y = y0; y <= y1; y += 1) {
        for (let x = x0; x <= x1; x += 1) {
          const u = ((x + 0.5 - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y + 0.5 - a[1])) / area;
          const s = ((b[0] - a[0]) * (y + 0.5 - a[1]) - (x + 0.5 - a[0]) * (b[1] - a[1])) / area;
          const z = a[2] + u * (b[2] - a[2]) + s * (c[2] - a[2]);
          const o = y * TILE + x;
          if (u >= -0.02 && s >= -0.02 && u + s <= 1.02 && z > depth[o]) {
            depth[o] = z;
            const [tu, tv] = [0, 1].map((k) => Math.min(SKIN - 1, Math.max(0, Math.floor((uv[v[0] * 2 + k] * (1 - u - s) + uv[v[1] * 2 + k] * u + uv[v[2] * 2 + k] * s) * SKIN))));
            for (let k = 0; k < 3; k += 1) rgba[o * 4 + k] = colours[(tv * SKIN + tu) * 3 + k];
            rgba[o * 4 + 3] = 255;
          }
        }
      }
    }
  }
  return { rgba, depth };
}

function solid(part, { near, mid }, side, wide) {
  const { p, n, index } = part;
  const see = light(part, wide);
  return [near, mid].map((tris) => {
    let [body] = MeshoptSimplifier.simplifyWithAttributes(index, p, 3, n, 3, [0.25, 0.25, 0.25], null, tris * 3, 1, ['Permissive', 'Prune']);
    if (body.length > tris * 3.9) [body] = MeshoptSimplifier.simplifySloppy(body, p, 3, null, tris * 3, 1);
    const V = { p: [], n: [], uv: [], shade: [], leaf: [], i: [] };
    const seen = new Map();
    body.forEach((v) => { if (!seen.has(v)) { seen.set(v, V.p.length / 3); V.p.push(...p.subarray(v * 3, v * 3 + 3)); V.n.push(...n.subarray(v * 3, v * 3 + 3)); V.uv.push(...side(...p.subarray(v * 3, v * 3 + 3)).slice(0, 2)); V.shade.push(0.25 + 0.75 * Math.min(1, see(v, n) * 1.35)); V.leaf.push(0); } V.i.push(seen.get(v)); });
    return V;
  });
}

/** A card bent to the shape that was painted. */
function press(depth, top, wide) {
  const lie = (x, y) => { let [s, k] = [0, 0]; for (let j = -40; j <= 40; j += 5) for (let i = -40; i <= 40; i += 5) { const z = depth[Math.min(TILE - 1, Math.max(0, Math.round(y * TILE) + j)) * TILE + Math.min(TILE - 1, Math.max(0, Math.round(x * TILE) + i))]; if (z > -1e8) { s += z; k += 1; } } return k ? s / k : 0; };
  return [7, 2].map((n) => {
    const V = { p: [], n: [], uv: [], shade: [], leaf: [], i: [] };
    for (let j = 0; j <= n; j += 1) for (let i = 0; i <= n; i += 1) { const [x, y] = [i / n, j / n]; V.p.push((x - 0.5) * wide * 2.04, (1 - y) * top * 1.02, lie(x, y)); V.n.push(0, 0.8, 0.6); V.uv.push(x, y); V.shade.push(0.55 + 0.45 * (1 - y)); V.leaf.push(1); if (i < n && j < n) { const a = j * (n + 1) + i; V.i.push(a, a + 1, a + n + 2, a, a + n + 2, a + n + 1); } }
    return V;
  });
}

export default async function coral(doc, cfg) {
  const part = gather(doc);
  let [top, wide] = [0, 0];
  for (let i = 0; i < part.p.length; i += 3) { top = Math.max(top, part.p[i + 1]); wide = Math.max(wide, Math.hypot(part.p[i], part.p[i + 2])); }
  if (cfg.solid) { for (let i = 1; i < part.p.length; i += 3) part.p[i] -= top * 0.11; top *= 0.89; } // it grows out of the rock: the foot of the model is under ground
  const side = (x, y, z) => SIDES[cfg.press ? 'front' : cfg.solid](x, y, z, top, wide);
  const { rgba, depth } = paint(part, await skin(part.material), side);
  return { top, wide, rgba, bodies: cfg.press ? press(depth, top, wide) : solid(part, cfg, side, wide) };
}
