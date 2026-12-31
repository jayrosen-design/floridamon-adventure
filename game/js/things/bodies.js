// How every thing looks: real sizes in metres, standing on y = 0 with its front to +z. Plants that already grow in a place use their own models and are not here.
import * as THREE from 'three';
import { at, guest } from '../props.js';
import { clamp, lerp, smooth, TAU } from '../util.js';
import { Body, mix, scaled, spots, write } from './shapes.js';

const STEEL = [0.30, 0.31, 0.32];
const BLACK = [0.022, 0.022, 0.024];
const RUST = [0.16, 0.055, 0.02];
const PINE = [0.27, 0.19, 0.11];
const CEDAR = [0.20, 0.125, 0.07];
const WHITE = [0.38, 0.38, 0.36];
const PIPE = [0.37, 0.37, 0.35];
const ORANGE = [0.40, 0.075, 0.004];
const rusty = (base, much = 0.5) => (x, y, z) => mix(base, RUST, clamp(smooth(1 - much, 1, spots(x, y, z, 21))));
/** Grey, cracked wood in the sun. */
const old = (base, k = 1) => (x, y, z) => mix(base, [0.22, 0.20, 0.17], 0.45 + 0.4 * spots(x * k, y * 0.3, z * k, 40)).map((v) => v * (0.75 + 0.4 * spots(z * k, y * 0.2, x * k, 70)));
/** A pole that stands in the ground: wood that is darker below. */
const pole = (b, high, r, colour = PINE) => b.stick([0, -1.2, 0], [0, high, 0], r, r * 0.88, (x, y, z) => old(colour)(x, y, z).map((v) => v * lerp(0.55, 1, smooth(-0.2, 0.5, y))), 10);

// ---- things that do not belong ----
function cone() {
  const b = new Body(3);
  b.soft([0, 0.018, 0], [0.37, 0.036, 0.37], 0.012, BLACK);
  b.turned([[0.150, 0.034], [0.150, 0.046], [0.132, 0.055], [0.128, 0.06], [0.112, 0.17], [0.1111, 0.172], [0.091, 0.30], [0.0905, 0.302], [0.0815, 0.37], [0.081, 0.372], [0.066, 0.475], [0.0655, 0.477], [0.034, 0.69], [0.030, 0.705], [0.024, 0.706], [0.022, 0.69], [0.05, 0.4], [0.115, 0.05]], (x, y, z) => { const white = (y > 0.301 && y < 0.3715) || (y > 0.171 && y < 0.301 && y > 0.21) || (y > 0.476 && y < 0.6); return Math.hypot(x, z) < 0.105 - y * 0.14 ? [0.10, 0.02, 0.003] : mix(white && y > 0.4 ? WHITE : ORANGE, [0.05, 0.04, 0.035], 0.7 * smooth(0.72, 0.95, spots(x, y * 0.4, z, 33))); }, null, 28);
  b.turned([[0.0915, 0.302], [0.0823, 0.369]], WHITE, null, 28); // the second reflecting band
  return b.dirty(0.3, 0.4);
}

function barrel() {
  const b = new Body(4);
  const rows = [];
  for (let i = 0; i <= 40; i += 1) { const y = 0.05 + i * 0.0225; const step = [0.30, 0.52, 0.74].reduce((r, s) => r - 0.012 * smooth(s - 0.006, s + 0.006, y), 0.292); rows.push([step - 0.006 * smooth(0.5, 1, Math.cos((y - 0.05) * 57)), y]); }
  b.turned([...rows, [0.245, 0.965], [0.23, 0.985], [0.0, 0.99]], (x, y, z) => mix(y < 0.18 || (y > 0.34 && y < 0.50) || (y > 0.66 && y < 0.82) || y > 0.955 ? ORANGE : WHITE, [0.05, 0.045, 0.04], 0.6 * smooth(0.68, 0.98, spots(x, y * 0.5, z, 17))), null, 30);
  b.turned([[0.30, 0], [0.37, 0.004], [0.385, 0.03], [0.375, 0.065], [0.31, 0.075], [0.292, 0.09]], BLACK, null, 30);
  b.frame([[-0.085, 0.97, 0], [-0.085, 1.045, 0], [0.085, 1.045, 0], [0.085, 0.97, 0]], 0.014, ORANGE);
  return b.dirty(0.4, 0.38);
}

function ball() {
  const b = new Body(5);
  const paint = [[0.38, 0.05, 0.03], WHITE, [0.04, 0.13, 0.36], WHITE, [0.40, 0.29, 0.02], WHITE];
  for (let i = 0; i < 6; i += 1) b.add(new THREE.SphereGeometry(0.2, 7, 20, (i * TAU) / 6, TAU / 6, 0.2, Math.PI - 0.4), (x, y, z) => mix(paint[i], [0.10, 0.085, 0.06], 0.4 * smooth(0.6, 0.95, spots(x, y, z, 26))));
  [1, -1].forEach((s) => b.add(new THREE.SphereGeometry(0.2015, 18, 3, 0, TAU, 0, 0.22), WHITE, at(0, 0, 0, s > 0 ? 0 : Math.PI)));
  b.stick([0, 0.198, 0], [0, 0.212, 0], 0.012, 0.009, [0.33, 0.35, 0.36], 8);
  return b;
}

function cooler({ open }) {
  const b = new Body(6);
  const red = (x, y, z) => mix([0.30, 0.028, 0.022], [0.36, 0.15, 0.12], 0.5 * spots(x, y, z, 11));
  b.soft([0, 0.175, 0], [0.60, 0.33, 0.36], 0.035, red);
  b.soft([0, 0.352, 0], [0.615, 0.03, 0.375], 0.012, WHITE);
  [1, -1].forEach((s) => { b.soft([s * 0.305, 0.27, 0], [0.03, 0.05, 0.17], 0.012, WHITE); b.frame([[s * 0.32, 0.27, -0.13], [s * 0.345, 0.19, -0.12], [s * 0.345, 0.19, 0.12], [s * 0.32, 0.27, 0.13]], 0.009, WHITE); });
  b.stick([0.24, 0.05, 0.175], [0.24, 0.05, 0.195], 0.018, 0.018, WHITE, 10);
  if (!open) { b.soft([0, 0.395, 0], [0.625, 0.06, 0.385], 0.022, WHITE); b.soft([0, 0.39, 0.193], [0.09, 0.035, 0.02], 0.007, [0.24, 0.24, 0.23]); return b.dirty(0.2, 0.45); }
  b.soft([0, 0.366, 0], [0.54, 0.006, 0.30], 0.002, [0.05, 0.07, 0.08]); // a look inside
  [[-0.12, 0.03], [0.08, -0.05], [0.18, 0.06]].forEach(([x, z], i) => b.soft([x, 0.372, z], [0.11, 0.03, 0.1], 0.01, i === 1 ? [0.27, 0.17, 0.08] : [0.33, 0.35, 0.36], [0, i, 0.2]));
  b.soft([0, 0.20, -0.25], [0.625, 0.06, 0.385], 0.022, WHITE, [1.75, 0, 0]); // the lid hangs open
  b.soft([0.25, 0.018, 0.40], [0.12, 0.03, 0.11], 0.01, [0.30, 0.19, 0.09], [0, 0.7, 0]);
  b.soft([-0.08, 0.02, 0.34], [0.13, 0.035, 0.1], 0.012, [0.34, 0.36, 0.37], [0, -0.4, 0]);
  return b.dirty(0.2, 0.45);
}

function chair() {
  const b = new Body(7);
  const tube = [0.33, 0.335, 0.34];
  const S = 0.27;
  [1, -1].forEach((s) => {
    b.frame([[s * S, 0.012, 0.26], [s * S, 0.40, -0.20], [s * S * 0.99, 0.86, -0.36]], 0.0125, tube, 8); // back leg into the back rest
    b.frame([[s * S * 1.07, 0.012, -0.26], [s * S * 1.07, 0.60, 0.24], [s * S * 1.07, 0.61, -0.27]], 0.0125, tube, 8);
    b.soft([s * S * 1.07, 0.625, 0], [0.045, 0.02, 0.36], 0.008, [0.30, 0.30, 0.28]);
    b.stick([s * S, 0.40, -0.20], [s * S, 0.43, 0.25], 0.0125, 0.0125, tube, 8);
  });
  b.frame([[-S, 0.012, 0.26], [S, 0.012, 0.26]], 0.0125, tube, 8);
  b.frame([[-S * 1.07, 0.012, -0.26], [S * 1.07, 0.012, -0.26]], 0.0125, tube, 8);
  b.frame([[-S, 0.86, -0.36], [S, 0.86, -0.36]], 0.0125, tube, 8);
  b.frame([[-S, 0.43, 0.25], [S, 0.43, 0.25]], 0.0125, tube, 8);
  // woven bands, each over one and under the next
  const green = [0.03, 0.17, 0.10];
  const strap = (p, q, wide, colour, lift) => { const n = 12; for (let i = 0; i < n; i += 1) { const [t, u] = [i / n, (i + 1) / n]; const up = (v) => lift * 0.0035 * Math.sin(v * Math.PI * 6); const e = (v, s) => [lerp(p[0], q[0], v) + wide[0] * s, lerp(p[1], q[1], v) + wide[1] * s + up(v), lerp(p[2], q[2], v) + wide[2] * s]; b.sheet([...e(t, -1), ...e(u, -1), ...e(t, 1), ...e(t, 1), ...e(u, -1), ...e(u, 1)], colour); } };
  const seat = (t) => [0.40 + 0.03 * t, -0.20 + 0.45 * t];
  for (let i = 0; i < 6; i += 1) { const [y, z] = seat((i + 0.5) / 6); strap([-S, y + 0.012, z], [S, y + 0.012, z], [0, 0, 0.029], i % 2 ? WHITE : green, i % 2 ? 1 : -1); }
  for (let i = 0; i < 6; i += 1) { const t = (i + 0.5) / 6; strap([-S, lerp(0.43, 0.84, t), lerp(-0.21, -0.352, t)], [S, lerp(0.43, 0.84, t), lerp(-0.21, -0.352, t)], [0, 0.029, -0.01], i % 2 ? green : WHITE, i % 2 ? 1 : -1); }
  for (let i = 0; i < 7; i += 1) { const x = -S + 0.045 + i * 0.075; strap([x, 0.414, -0.20], [x, 0.444, 0.25], [0.026, 0, 0], i % 2 ? green : WHITE, 1.4); strap([x, 0.42, -0.205], [x, 0.86, -0.355], [0.026, 0, 0], i % 2 ? WHITE : green, 1.4); }
  return b.dirty(0.25, 0.35);
}

function tire() {
  const b = new Body(8);
  const [y, w] = [0.105, 0.1];
  const side = (s) => [[0.195, y + s * 0.075], [0.205, y + s * 0.092], [0.222, y + s * 0.094], [0.235, y + s * w], [0.26, y + s * (w + 0.004)], [0.262, y + s * (w + 0.007)], [0.268, y + s * (w + 0.007)], [0.27, y + s * (w + 0.003)], [0.295, y + s * 0.088], [0.305, y + s * 0.072]];
  const rubber = (x, h, z) => { const k = 0.75 + 0.5 * spots(x, h, z, 19); return [0.024 * k, 0.023 * k, 0.022 * k]; };
  b.turned([...side(-1), ...side(1).reverse()], rubber, null, 40);
  b.turned([[0.195, y + 0.075], [0.20, y + 0.06], [0.285, y + 0.05], [0.292, y], [0.285, y - 0.05], [0.20, y - 0.06], [0.195, y - 0.075]], [0.014, 0.014, 0.014], null, 40);
  for (let i = 0; i < 44; i += 1) [-0.052, -0.018, 0.018, 0.052].forEach((h, k) => { const a = ((i + (k % 2) * 0.5) / 44) * TAU; b.add(new THREE.BoxGeometry(0.014, 0.028, 0.034), rubber, at(Math.sin(a) * 0.308, y + h, Math.cos(a) * 0.308, 0, a + Math.PI / 2 + (k < 2 ? 0.25 : -0.25), 0)); });
  b.turned([[0, 0.055], [0.25, 0.055]], [0.045, 0.045, 0.03], null, 24); // rain water with leaves inside
  for (let i = 0; i < 9; i += 1) { const [a, r] = [i * 2.4, 0.06 + (i % 4) * 0.035]; b.leaf([Math.sin(a) * r, 0.058, Math.cos(a) * r], [0.05, 0.022], [0.14, 0.085, 0.03], [0, a * 3, 0]); }
  return b.dirty(0.12, 0.22);
}

function cart() {
  const b = new Body(9);
  const chrome = rusty([0.30, 0.31, 0.32], 0.45);
  const top = (t, s) => [s * lerp(0.255, 0.205, t), lerp(0.97, 0.90, t), lerp(-0.38, 0.42, t)];
  const low = (t, s) => [s * lerp(0.215, 0.17, t), lerp(0.48, 0.60, t), lerp(-0.30, 0.36, t)];
  const between = (t, s, u) => { const [p, q] = [low(t, s), top(t, s)]; return p.map((v, i) => lerp(v, q[i], u)); };
  [1, -1].forEach((s) => {
    for (let i = 0; i <= 13; i += 1) b.wire(low(i / 13, s), top(i / 13, s), 0.0032, chrome);
    for (let k = 0; k <= 6; k += 1) b.wire(between(0, s, k / 6), between(1, s, k / 6), k % 6 ? 0.0032 : 0.006, chrome);
    // the frame below and the wheels
    b.frame([[s * 0.235, 0.98, -0.40], [s * 0.225, 0.46, -0.31], [s * 0.23, 0.15, -0.36], [s * 0.17, 0.14, 0.42], [s * 0.16, 0.56, 0.28]], 0.0125, chrome);
    [[0.23, -0.34], [0.17, 0.40]].forEach(([x, z]) => { b.stick([s * x, 0.14, z], [s * x, 0.10, z], 0.016, 0.016, STEEL); b.add(new THREE.CylinderGeometry(0.06, 0.06, 0.026, 14), BLACK, at(s * x, 0.06, z - 0.02, 0, 0, Math.PI / 2)); });
  });
  [0, 1].forEach((t) => { for (let i = 0; i <= 8; i += 1) { const [p, q] = [low(t, 1), top(t, 1)]; const x = 1 - i / 4; b.wire([p[0] * x, p[1], p[2]], [q[0] * x, q[1], q[2]], 0.0032, chrome); } for (let k = 0; k <= 6; k += 1) b.wire(between(t, 1, k / 6), between(t, -1, k / 6), k % 6 ? 0.0032 : 0.006, chrome); });
  for (let i = 0; i <= 13; i += 1) b.wire(low(i / 13, 1), low(i / 13, -1), 0.0032, chrome);
  for (let i = -3; i <= 3; i += 1) { b.wire([low(0, 1)[0] * (i / 4), 0.48, -0.30], [low(1, 1)[0] * (i / 4), 0.60, 0.36], 0.0032, chrome); b.wire([i * 0.05, 0.145, -0.34], [i * 0.04, 0.14, 0.40], 0.004, chrome); }
  b.stick([-0.25, 1.0, -0.42], [0.25, 1.0, -0.42], 0.017, 0.017, [0.02, 0.09, 0.24], 10);
  b.soft([0, 0.80, -0.36], [0.34, 0.16, 0.012], 0.005, [0.02, 0.09, 0.24], [0.35, 0, 0]);
  return b.dirty(0.7, 0.45, [0.10, 0.07, 0.04]);
}

function gnome() {
  const b = new Body(10);
  const worn = (c, k = 0.7) => (x, y, z) => mix(c, [0.24, 0.22, 0.19], k * smooth(0.7, 0.92, spots(x, y, z, 48)));
  b.turned([[0.13, 0], [0.135, 0.012], [0.12, 0.028], [0, 0.03]], worn([0.10, 0.15, 0.04]), null, 20);
  [1, -1].forEach((s) => {
    b.add(new THREE.SphereGeometry(0.05, 12, 8), worn([0.05, 0.03, 0.018]), scaled(s * 0.048, 0.045, 0.03, 0.8, 0.7, 1.35));
    b.stick([s * 0.045, 0.05, 0], [s * 0.045, 0.13, 0], 0.036, 0.042, worn([0.09, 0.07, 0.05]), 10);
    b.stick([s * 0.105, 0.245, 0], [s * 0.115, 0.165, 0.055], 0.03, 0.026, worn([0.03, 0.09, 0.22]), 9);
    b.ball([s * 0.103, 0.247, 0], 0.031, worn([0.03, 0.09, 0.22]), 12);
    b.ball([s * 0.112, 0.155, 0.065], 0.024, worn([0.34, 0.20, 0.13]));
  });
  b.turned([[0.10, 0.10], [0.112, 0.125], [0.108, 0.18], [0.092, 0.24], [0.06, 0.285], [0, 0.29]], worn([0.03, 0.09, 0.22]), at(0, 0, 0), 18);
  b.turned([[0.1125, 0.140], [0.116, 0.142], [0.116, 0.162], [0.112, 0.164]], [0.045, 0.025, 0.012], null, 18);
  b.soft([0, 0.152, 0.113], [0.035, 0.03, 0.01], 0.004, [0.34, 0.25, 0.05]);
  b.ball([0, 0.315, 0.01], 0.062, worn([0.34, 0.20, 0.13]), 16);
  b.ball([0, 0.312, 0.074], 0.017, worn([0.38, 0.17, 0.11]));
  [1, -1].forEach((s) => { b.ball([s * 0.024, 0.334, 0.063], 0.007, [0.01, 0.01, 0.012], 6); b.add(new THREE.SphereGeometry(0.02, 8, 6), WHITE, scaled(s * 0.022, 0.296, 0.068, 1.2, 0.6, 0.6, 0, 0, -s * 0.4)); });
  b.add(new THREE.SphereGeometry(0.075, 16, 12), worn(WHITE, 0.5), scaled(0, 0.245, 0.055, 0.82, 1.15, 0.52, 0.2)); // the beard
  b.add(new THREE.ConeGeometry(0.045, 0.1, 12), worn(WHITE, 0.5), at(0, 0.165, 0.09, Math.PI - 0.25));
  b.turned([[0.069, 0.335], [0.076, 0.338], [0.074, 0.352], [0.064, 0.37], [0.045, 0.43], [0.022, 0.485], [0.004, 0.52]], worn([0.33, 0.025, 0.02]), at(0, 0, 0.0, -0.05), 18);
  return b.dirty(0.12, 0.45, [0.07, 0.08, 0.04]);
}

function flamingo() {
  const b = new Body(11);
  const pink = (x, y, z) => mix([0.40, 0.085, 0.13], [0.40, 0.23, 0.24], clamp(0.75 * spots(x, y, z, 13) + 0.4 * smooth(0.5, 0.75, y) * smooth(0.0, 0.1, z)));
  [1, -1].forEach((s) => b.stick([s * 0.03, -0.12, s * 0.02], [s * 0.028, 0.50, 0], 0.004, 0.004, rusty(STEEL, 0.6), 5));
  b.add(new THREE.SphereGeometry(0.1, 20, 14), pink, scaled(0, 0.56, -0.02, 0.85, 0.95, 2.05, -0.12));
  b.add(new THREE.ConeGeometry(0.055, 0.16, 12), pink, scaled(0, 0.585, -0.25, 1, 1, 0.6, -1.75));
  [1, -1].forEach((s) => { for (let i = 0; i < 4; i += 1) b.add(new THREE.SphereGeometry(0.05, 10, 6), pink, scaled(s * (0.078 + i * 0.001), 0.585 - i * 0.022, -0.02 - i * 0.05, 0.22, 0.45, 1.9, -0.1)); }); // moulded feathers
  b.pipe([[0, 0.60, 0.13], [0, 0.66, 0.205], [0, 0.735, 0.205], [0, 0.79, 0.15], [0, 0.845, 0.135], [0, 0.885, 0.17], [0, 0.885, 0.21]], 0.021, pink, 10, 28);
  b.add(new THREE.SphereGeometry(0.031, 12, 9), pink, scaled(0, 0.882, 0.212, 0.85, 0.95, 1.3));
  b.add(new THREE.ConeGeometry(0.018, 0.05, 10), [0.38, 0.30, 0.12], at(0, 0.868, 0.258, 1.95));
  b.add(new THREE.ConeGeometry(0.014, 0.04, 10), BLACK, at(0, 0.845, 0.276, 2.75));
  [1, -1].forEach((s) => b.ball([s * 0.0255, 0.89, 0.222], 0.005, BLACK, 6));
  return b;
}

function balloon() {
  const b = new Body(12);
  const red = (x, y, z) => mix([0.36, 0.02, 0.03], [0.40, 0.16, 0.17], 0.8 * smooth(0.7, 1, (x * 2 + y * 3 + z) * 1.8) + 0.2 * smooth(0.5, 0.9, spots(x, y, z, 30)));
  b.turned([[0.001, -0.165], [0.014, -0.16], [0.03, -0.145], [0.075, -0.09], [0.115, -0.02], [0.128, 0.04], [0.118, 0.095], [0.085, 0.14], [0.04, 0.162], [0, 0.166]], red, null, 26);
  b.turned([[0.004, -0.162], [0.018, -0.178], [0.013, -0.181], [0.003, -0.172]], [0.28, 0.015, 0.02], null, 12);
  b.pipe([[0, -0.17, 0], [0.02, -0.28, 0.02], [-0.03, -0.42, 0.01], [0.03, -0.58, -0.02], [-0.01, -0.75, 0.02], [0.04, -0.88, 0]], 0.0028, WHITE, 4, 26);
  return b;
}

function bag() {
  const b = new Body(13);
  const g = new THREE.SphereGeometry(1, 30, 20, 0, TAU, 0, 2.3);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i += 1) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const a = Math.atan2(x, z);
    const k = 1 + 0.07 * Math.sin(a * 7 + y * 5) + 0.05 * Math.sin(a * 13 - y * 9) + 0.04 * Math.cos(y * 15 + a * 3);
    p.setXYZ(i, x * k * 0.18, y * 0.20 + 0.02 * Math.sin(a * 3), z * k * 0.095);
  }
  g.computeVertexNormals();
  const white = (x, y, z) => mix([0.38, 0.385, 0.385], [0.30, 0.315, 0.32], spots(x, y, z, 31));
  b.add(g, white);
  [1, -1].forEach((s) => b.pipe([[-0.085, -0.12, s * 0.045], [-0.075, -0.23, s * 0.06], [0, -0.285, s * 0.065], [0.075, -0.23, s * 0.06], [0.085, -0.12, s * 0.045]], 0.0095, white, 5));
  return b;
}

function line() {
  const b = new Body(14);
  const clear = [0.26, 0.33, 0.27];
  const path = [];
  for (let i = 0; i < 46; i += 1) { const [a, r] = [i * 1.15 + b.rnd() * 0.5, 0.09 + 0.16 * b.rnd()]; path.push([Math.sin(a) * r * 1.3, 0.012 + 0.05 * b.rnd(), Math.cos(a) * r]); }
  path.push([0.36, 0.012, 0.10], [0.48, 0.03, 0.20], [0.55, 0.012, 0.34]);
  b.pipe(path, 0.0022, clear, 4, 260);
  b.add(new THREE.SphereGeometry(0.024, 14, 6, 0, TAU, 0, Math.PI / 2), [0.38, 0.03, 0.02], at(0.36, 0.026, 0.10, 0.9)); // a float
  b.add(new THREE.SphereGeometry(0.024, 14, 6, 0, TAU, Math.PI / 2, Math.PI / 2), WHITE, at(0.36, 0.026, 0.10, 0.9));
  b.add(new THREE.SphereGeometry(0.011, 8, 6), [0.09, 0.09, 0.095], scaled(0.49, 0.016, 0.21, 1, 1, 1.6));
  b.pipe([[0.55, 0.014, 0.34], [0.57, 0.012, 0.375], [0.56, 0.011, 0.40], [0.535, 0.013, 0.395], [0.53, 0.016, 0.375]], 0.0025, STEEL, 5, 14);
  return b;
}

/** A trap of wire, with its line up to the float at the top of the water. */
function trap({ deep = 1 }) {
  const b = new Body(15);
  const net = rusty([0.035, 0.05, 0.04], 0.4);
  const S = 0.29;
  for (let i = 0; i <= 8; i += 1) {
    const t = -S + (i * 2 * S) / 8;
    [0.01, 0.23, 0.45].forEach((y) => { if (y !== 0.23 || i % 8 === 0) { b.wire([t, y, -S], [t, y, S], i % 8 ? 0.002 : 0.004, net); b.wire([-S, y, t], [S, y, t], i % 8 ? 0.002 : 0.004, net); } });
    [-S, S].forEach((e) => { b.wire([t, 0.01, e], [t, 0.45, e], 0.002, net); b.wire([e, 0.01, t], [e, 0.45, t], 0.002, net); });
    if (i < 7) [-S, S].forEach((e) => { const y = 0.01 + i * 0.073; b.wire([-S, y, e], [S, y, e], 0.002, net); b.wire([e, y, -S], [e, y, S], 0.002, net); });
  }
  [1, -1].forEach((s) => { b.turned([[0.10, 0], [0.055, 0.08]], [0.03, 0.045, 0.035], scaled(0, 0.13, s * S, 1.2, 1, 0.6, s > 0 ? -Math.PI / 2 : Math.PI / 2)); });
  b.turned([[0.05, 0], [0.05, 0.12], [0, 0.12]], net, at(0, 0.16, 0), 10); // the bait box
  const up = deep - 0.03;
  b.pipe([[S, 0.45, S], [S + 0.12, lerp(0.45, up, 0.3), S + 0.05], [S - 0.08, lerp(0.45, up, 0.65), S + 0.2], [S + 0.05, up, S + 0.1]], 0.005, [0.20, 0.19, 0.13], 5, 24);
  b.add(new THREE.SphereGeometry(0.1, 14, 10), (x, y, z) => mix(y > deep ? WHITE : [0.38, 0.09, 0.01], [0.06, 0.08, 0.03], 0.6 * smooth(deep + 0.02, deep - 0.06, y) + 0.3 * spots(x, y, z, 30)), scaled(S + 0.05, deep, S + 0.1, 0.85, 1.35, 0.85, 0.3));
  return b;
}

function worklight() {
  const b = new Body(16);
  const yellow = [0.38, 0.25, 0.01];
  [0, 2.09, 4.19].forEach((a) => { b.stick([0, 0.62, 0], [Math.sin(a) * 0.42, 0.012, Math.cos(a) * 0.42], 0.013, 0.013, yellow); b.stick([0, 0.28, 0], [Math.sin(a) * 0.24, 0.30, Math.cos(a) * 0.24], 0.007, 0.007, STEEL); });
  b.stick([0, 0.25, 0], [0, 1.55, 0], 0.017, 0.014, STEEL, 9);
  b.stick([-0.24, 1.55, 0], [0.24, 1.55, 0], 0.012, 0.012, yellow);
  [-0.15, 0.15].forEach((x) => {
    b.soft([x, 1.66, 0.0], [0.23, 0.18, 0.07], 0.015, BLACK, [0.22, 0, 0]);
    b.soft([x, 1.655, 0.036], [0.195, 0.145, 0.012], 0.004, [3.3, 3.3, 3.25], [0.22, 0, 0]);
    for (let i = -2; i <= 2; i += 1) { b.wire([x + i * 0.04, 1.58, 0.066], [x + i * 0.04, 1.735, 0.030], 0.002, STEEL); b.box(x, 1.67, -0.045, 0.2, 0.012, 0.03, BLACK); }
    b.frame([[x - 0.12, 1.55, 0], [x - 0.12, 1.66, 0]], 0.006, STEEL); b.frame([[x + 0.12, 1.55, 0], [x + 0.12, 1.66, 0]], 0.006, STEEL);
  });
  b.pipe([[0, 1.5, -0.02], [0.05, 0.9, -0.06], [0.02, 0.3, -0.1], [0.3, 0.012, -0.4], [0.7, 0.012, -0.5], [0.9, 0.012, -0.9]], 0.006, [0.35, 0.09, 0.01], 5, 30);
  return b.dirty(0.3, 0.3);
}

function mirror() {
  const b = new Body(17);
  const tilt = at(0, 0, 0, -0.13);
  const add = (g, c, m) => b.add(g, c, tilt.clone().multiply(m));
  // glass: the ground below, bushes in the middle and the sky on top, with two bright streaks
  add(new THREE.PlaneGeometry(0.50, 1.46, 26, 76), (x, y) => { const s = 0.5 + 0.3 * Math.sin(x * 19) + 0.2 * Math.sin(x * 47 + 1); const low = mix([0.13, 0.125, 0.075], [0.045, 0.075, 0.03], smooth(0.42, 0.62, y)); return mix(low, mix([0.27, 0.33, 0.38], [0.17, 0.27, 0.38], smooth(0.9, 1.5, y)), smooth(0.80 + 0.12 * s, 0.86 + 0.14 * s, y)); }, at(0, 0.80, 0.017));
  [[0.52, 0.13], [0.80, 0.045]].forEach(([y, w]) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.246, y, 0.0185, 0.246, y + 0.42, 0.0185, -0.246, y + w, 0.0185, -0.246, y + w, 0.0185, 0.246, y + 0.42, 0.0185, 0.246, y + 0.42 + w, 0.0185], 3)); g.computeVertexNormals(); add(g, (x, h) => mix([0.36, 0.39, 0.40], h > 0.85 ? [0.33, 0.37, 0.40] : [0.25, 0.27, 0.23], 0.5), new THREE.Matrix4()); });
  const wood = (x, y, z) => mix([0.10, 0.045, 0.02], [0.17, 0.09, 0.04], spots(x * 2, y * 0.4, z, 45));
  [[0, 0.045, 0.60, 0.05], [0, 1.555, 0.60, 0.05]].forEach(([x, y, w, h]) => add(new THREE.BoxGeometry(w, h, 0.04), wood, at(x, y, 0)));
  [1, -1].forEach((s) => { add(new THREE.BoxGeometry(0.05, 1.5, 0.04), wood, at(s * 0.275, 0.80, 0)); add(new THREE.BoxGeometry(0.012, 1.46, 0.052), [0.24, 0.16, 0.05], at(s * 0.246, 0.80, 0)); });
  add(new THREE.BoxGeometry(0.56, 1.52, 0.012), [0.11, 0.08, 0.05], at(0, 0.80, -0.018));
  [1, -1].forEach((s) => b.stick([s * 0.17, 1.2, -0.19], [s * 0.2, 0.0, -0.52], 0.013, 0.013, wood)); // two legs behind it
  return b.dirty(0.2, 0.3);
}

// ---- food ----
function acorns() {
  const b = new Body(20);
  for (let i = 0; i < 26; i += 1) {
    const [a, r, up] = [b.rnd() * TAU, 0.24 * Math.sqrt(b.rnd()), b.rnd() * 3];
    const m = at(Math.sin(a) * r, 0.011, Math.cos(a) * r, 1.4, up, 0);
    b.add(new THREE.SphereGeometry(0.0095, 9, 7), i % 5 ? [0.085, 0.038, 0.012] : [0.08, 0.10, 0.025], m.clone().multiply(new THREE.Matrix4().makeScale(1, 1.65, 1)));
    b.add(new THREE.SphereGeometry(0.0108, 9, 5, 0, TAU, 0, 1.35), [0.13, 0.10, 0.065], m.clone().multiply(at(0, 0.006, 0)));
  }
  for (let i = 0; i < 14; i += 1) { const [a, r] = [b.rnd() * TAU, 0.32 * Math.sqrt(b.rnd())]; b.leaf([Math.sin(a) * r, 0.006 + b.rnd() * 0.01, Math.cos(a) * r], [0.024, 0.075], b.rnd() < 0.5 ? [0.15, 0.09, 0.035] : [0.08, 0.075, 0.025], [b.rnd() * 0.4 - 0.2, b.rnd() * 6, b.rnd() * 0.4]); }
  return b;
}

function berries() {
  const b = new Body(21);
  for (let i = 0; i < 5; i += 1) { const a = i * 1.26; b.pipe([[0, 0.02, 0], [Math.sin(a) * 0.12, 0.05, Math.cos(a) * 0.12], [Math.sin(a) * 0.25, 0.016, Math.cos(a) * 0.25]], 0.004, [0.30, 0.16, 0.03], 5, 10); }
  for (let i = 0; i < 60; i += 1) { const [a, r] = [Math.floor(b.rnd() * 5) * 1.26 + (b.rnd() - 0.5) * 0.5, 0.05 + 0.21 * b.rnd()]; b.add(new THREE.SphereGeometry(0.0095, 8, 6), i % 6 ? [0.012, 0.010, 0.022] : [0.30, 0.17, 0.02], scaled(Math.sin(a) * r, 0.011 + 0.022 * b.rnd(), Math.cos(a) * r, 0.9, 1, 1.35, 0, a, 0)); }
  return b;
}

function fish() {
  const b = new Body(22);
  const m = at(0, 0.045, 0, 0, 0, Math.PI / 2 - 0.12); // on its side
  const ribs = [];
  for (let i = 0; i <= 20; i += 1) {
    const t = i / 20;
    const high = 0.052 * Math.sin(Math.PI * clamp(t * 0.93 + 0.05)) ** 0.62 * (1 - 0.35 * smooth(0.65, 1, t));
    ribs.push(Array.from({ length: 13 }, (_, k) => { const a = (k / 12) * TAU; return [Math.sin(a) * high * 0.72, Math.cos(a) * high, 0.19 - t * 0.34]; }));
  }
  const skin = (x, y, z) => { const up = x; return mix([0.33, 0.34, 0.34], [0.10, 0.125, 0.13], smooth(-0.01, -0.035, up)).map((v) => v * (0.82 + 0.3 * spots(x, y, z, 120))); };
  const lay = (f) => { const from = b.p.length; f(); const v = new THREE.Vector3(); for (let i = from; i < b.p.length; i += 3) { v.set(b.p[i], b.p[i + 1], b.p[i + 2]).applyMatrix4(m); [b.p[i], b.p[i + 1], b.p[i + 2]] = [v.x, v.y, v.z]; v.set(b.n[i], b.n[i + 1], b.n[i + 2]).transformDirection(m); [b.n[i], b.n[i + 1], b.n[i + 2]] = [v.x, v.y, v.z]; } };
  lay(() => {
    b.skin(ribs, [0, 0, 0]);
    const fin = (list, c = [0.12, 0.125, 0.11]) => b.sheet(list.flat(), c);
    fin([[0, 0.018, -0.14], [0, 0.072, -0.235], [0, 0.002, -0.19], [0, -0.018, -0.14], [0, 0.002, -0.19], [0, -0.07, -0.235], [0, 0.018, -0.14], [0, 0.002, -0.19], [0, -0.018, -0.14]]);
    fin([[0, 0.05, 0.03], [0, 0.085, 0.0], [0, 0.048, -0.02], [0, 0.036, -0.065], [0, 0.066, -0.095], [0, 0.028, -0.1], [0, -0.036, -0.06], [0, -0.062, -0.09], [0, -0.028, -0.1]]);
    fin([[0.036, 0.0, 0.10], [0.055, 0.012, 0.045], [0.037, -0.014, 0.07]]);
    [1, -1].forEach((s) => { b.ball([s * 0.026, 0.012, 0.155], 0.009, [0.30, 0.29, 0.22], 10); b.ball([s * 0.0315, 0.012, 0.156], 0.0052, BLACK, 8); });
  });
  for (let i = 0; i < b.p.length; i += 3) if (b.c[i] + b.c[i + 1] + b.c[i + 2] === 0) { const c = skin(-(b.p[i] - 0) * 1, b.p[i + 1], b.p[i + 2]); [b.c[i], b.c[i + 1], b.c[i + 2]] = c; }
  return b;
}

function bread() {
  const b = new Body(23);
  const crumb = (x, y, z) => mix([0.38, 0.33, 0.22], [0.30, 0.24, 0.14], spots(x, y, z, 150));
  const slice = (k, thick) => { const o = new THREE.Shape(); const [w, h] = [0.052 * k, 0.05 * k]; o.moveTo(-w, -h); o.lineTo(w, -h); o.lineTo(w, h * 0.45); o.bezierCurveTo(w * 1.35, h * 0.75, w * 1.05, h * 1.35, 0, h * 1.3); o.bezierCurveTo(-w * 1.05, h * 1.35, -w * 1.35, h * 0.75, -w, h * 0.45); o.closePath(); return new THREE.ExtrudeGeometry(o, { depth: thick, bevelEnabled: true, bevelSize: 0.0025, bevelThickness: 0.0025, bevelSegments: 2, curveSegments: 8 }).translate(0, 0, -thick / 2); };
  [[0, 0, 0], [0.16, 0.05, 1.2], [-0.12, 0.12, 2.6], [0.05, -0.17, 4], [-0.2, -0.08, 0.7]].forEach(([x, z, a], i) => {
    const m = at(x, 0.012 + (i % 2) * 0.006, z, 0.05 * i, a, 0.06).multiply(at(0, 0, 0, -Math.PI / 2));
    b.add(slice(1, 0.012), [0.18, 0.095, 0.04], m.clone());
    b.add(slice(0.9, 0.0135), crumb, m);
  });
  for (let i = 0; i < 30; i += 1) { const [a, r] = [b.rnd() * TAU, 0.12 + 0.22 * b.rnd()]; b.chip([Math.sin(a) * r, 0.008, Math.cos(a) * r], [0.014, 0.009, 0.012], crumb, [b.rnd(), b.rnd() * 6, 0]); }
  return b;
}

function chicken() {
  const b = new Body(24);
  b.soft([0, 0.012, 0], [0.34, 0.02, 0.24], 0.008, [0.37, 0.37, 0.36]);
  b.frame([[-0.165, 0.028, -0.115], [0.165, 0.028, -0.115], [0.165, 0.028, 0.115], [-0.165, 0.028, 0.115], [-0.165, 0.028, -0.115]], 0.007, [0.37, 0.37, 0.36]);
  for (let i = 0; i < 5; i += 1) { const m = at(-0.10 + i * 0.05, 0.045 + (i % 2) * 0.018, (i % 2) * 0.03 - 0.02, Math.PI / 2, 0, 0.2 * (i - 2)); b.turned([[0.001, -0.075], [0.022, -0.065], [0.030, -0.04], [0.026, -0.01], [0.012, 0.03], [0.008, 0.055], [0.011, 0.066], [0.001, 0.072]], (x, y, z) => mix([0.36, 0.19, 0.15], [0.38, 0.30, 0.24], spots(x, y, z, 60)), m, 12); }
  return b;
}

// ---- helps ----
function nestbox({ used }) {
  const b = new Body(30);
  pole(b, 1.9, 0.05);
  b.turned([[0.052, 1.30], [0.30, 1.06], [0.305, 1.058], [0.05, 1.29]], (x, y, z) => mix([0.28, 0.29, 0.30], [0.17, 0.17, 0.17], spots(x, y, z, 12)), null, 24); // the cone nobody climbs past
  const wood = old(CEDAR);
  b.box(0, 2.15, 0, 0.27, 0.62, 0.27, wood);
  [-1, 1].forEach((s) => b.box(s * 0.139, 2.15, 0, 0.012, 0.60, 0.25, old([0.24, 0.15, 0.085])));
  b.add(new THREE.BoxGeometry(0.35, 0.022, 0.40), old([0.17, 0.11, 0.07]), at(0, 2.49, 0.03, 0.16));
  b.add(new THREE.SphereGeometry(0.05, 16, 10), [0.012, 0.009, 0.007], scaled(0, 2.30, 0.134, 1.05, 0.78, 0.09)); // the way in
  b.add(new THREE.TorusGeometry(0.052, 0.006, 6, 20), [0.13, 0.08, 0.045], scaled(0, 2.30, 0.137, 1.05, 0.78, 1));
  for (let i = 0; i < 4; i += 1) b.box(0, 1.95 + i * 0.07, 0.137, 0.16, 0.008, 0.006, [0.09, 0.055, 0.03]); // steps for the ducklings
  if (used) for (let i = 0; i < 9; i += 1) b.leaf([(b.rnd() - 0.5) * 0.09, 2.268 + b.rnd() * 0.012, 0.145], [0.03, 0.02], WHITE, [0, i, i]); // down in the hole
  return b;
}

function bathouse() {
  const b = new Body(31);
  pole(b, 4.2, 0.055);
  const wood = old([0.13, 0.085, 0.055]);
  b.box(0, 3.95, 0.09, 0.46, 0.72, 0.025, wood);
  b.box(0, 3.85, 0.0, 0.46, 0.92, 0.025, wood);
  [0.03, 0.055].forEach((z) => b.box(0, 3.98, z, 0.42, 0.62, 0.008, [0.07, 0.05, 0.035]));
  [1, -1].forEach((s) => b.box(s * 0.218, 3.95, 0.045, 0.025, 0.72, 0.07, wood));
  b.add(new THREE.BoxGeometry(0.56, 0.02, 0.24), old([0.20, 0.14, 0.09]), at(0, 4.335, 0.05, 0.12));
  b.box(0, 3.72, 0.104, 0.36, 0.012, 0.004, [0.03, 0.02, 0.015]); // the slot that lets air in
  b.box(0, 3.6, 0.045, 0.40, 0.012, 0.055, [0.015, 0.012, 0.01]);
  for (let i = 0; i < 9; i += 1) b.box(0, 3.42 + i * 0.022, 0.014, 0.40, 0.004, 0.004, [0.05, 0.035, 0.022]); // grooves to land on
  [3.65, 4.1].forEach((y) => b.stick([-0.09, y, -0.02], [0.09, y, -0.02], 0.012, 0.012, STEEL));
  return b;
}

/** s: how much of the stick nest is there. */
function platform({ s = 0 }) {
  const b = new Body(32);
  pole(b, 6.2, 0.13, [0.20, 0.15, 0.10]);
  const wood = old(PINE);
  [0, Math.PI / 2].forEach((a) => b.box(0, 6.16, 0, 1.15, 0.09, 0.09, wood, a));
  for (let i = -4; i <= 4; i += 1) b.box(i * 0.135, 6.23, 0, 0.105, 0.028, 1.2, wood);
  [[0, 0.6], [0, -0.6]].forEach(([, z]) => b.box(0, 6.28, z, 1.25, 0.11, 0.035, wood));
  [0.6, -0.6].forEach((x) => b.box(x, 6.28, 0, 0.035, 0.11, 1.2, wood));
  [0, 1, 2, 3].forEach((i) => { const a = i * (Math.PI / 2); b.stick([Math.sin(a) * 0.1, 5.65, Math.cos(a) * 0.1], [Math.sin(a) * 0.5, 6.13, Math.cos(a) * 0.5], 0.026, 0.026, wood, 6); });
  b.stick([0.55, 6.25, 0.5], [0.75, 6.95, 0.62], 0.024, 0.02, wood); b.stick([0.42, 6.93, 0.62], [1.08, 6.95, 0.62], 0.02, 0.018, wood); // a perch beside the nest
  const n = Math.round(s * 150);
  for (let i = 0; i < n; i += 1) {
    const [a, up] = [b.rnd() * TAU, (i / 150) * 0.36];
    const r = 0.36 + 0.16 * b.rnd() + up * 0.25;
    const [l, turn] = [0.28 + 0.3 * b.rnd(), a + Math.PI / 2 + (b.rnd() - 0.5) * 0.9];
    const [x, y, z] = [Math.sin(a) * r, 6.27 + up + b.rnd() * 0.05, Math.cos(a) * r];
    b.stick([x - Math.sin(turn) * l, y - 0.03, z - Math.cos(turn) * l], [x + Math.sin(turn) * l, y + 0.05 * b.rnd(), z + Math.cos(turn) * l], 0.011, 0.006, mix([0.15, 0.11, 0.075], [0.24, 0.21, 0.17], b.rnd()), 4);
  }
  if (s > 0.6) b.add(new THREE.SphereGeometry(0.42, 16, 6, 0, TAU, 0, Math.PI / 2), [0.15, 0.13, 0.06], scaled(0, 6.36, 0, 1, 0.45, 1)); // moss and grass inside
  return b;
}

const STAKES = [[-0.55, -0.55], [0.55, -0.55], [0.55, 0.55], [-0.55, 0.55]];
function turtlenest({ dug }) {
  const b = new Body(33);
  const sand = (x, y, z) => mix([0.33, 0.28, 0.20], [0.25, 0.21, 0.15], spots(x, y, z, 23));
  b.add(new THREE.SphereGeometry(0.5, 22, 8, 0, TAU, 0, Math.PI / 2), sand, scaled(0.04, -0.03, 0, 1, dug ? 0.1 : 0.22, 0.85));
  if (dug) { b.add(new THREE.SphereGeometry(0.17, 14, 6, 0, TAU, 0, Math.PI / 2), [0.05, 0.04, 0.03], scaled(0, 0.012, 0.05, 1, 0.08, 1)); for (let i = 0; i < 9; i += 1) { const [a, r] = [i * 2.4, 0.2 + 0.05 * i]; b.add(new THREE.SphereGeometry(0.021, 9, 6, 0, TAU, 0, 1.7), WHITE, at(Math.sin(a) * r, 0.03, Math.cos(a) * r, i, a, 1)); } }
  STAKES.forEach(([x, z], i) => { const [e, f] = STAKES[(i + 1) % 4]; b.box(x, 0.38, z, 0.038, 1.05, 0.02, old([0.33, 0.25, 0.15])); [0.62, 0.80].forEach((y) => { const n = 6; for (let k = 0; k < n; k += 1) { const p = (t) => [lerp(x, e, t), y - 0.035 * Math.sin(Math.PI * t), lerp(z, f, t)]; const [q, r] = [p(k / n), p((k + 1) / n)]; b.sheet([...q, ...r, q[0], q[1] + 0.03, q[2], q[0], q[1] + 0.03, q[2], ...r, r[0], r[1] + 0.03, r[2]], [0.40, 0.13, 0.03]); } }); });
  b.soft([0, 0.62, 0.57], [0.30, 0.22, 0.008], 0.003, [0.38, 0.29, 0.02]);
  write(b, 'TURTLE', [0, 0.675, 0.575], 0.042, BLACK); write(b, 'NEST', [0, 0.615, 0.575], 0.042, BLACK); write(b, 'KEEP OFF', [0, 0.555, 0.575], 0.030, BLACK);
  return b;
}

function cage() {
  const b = new Body(34);
  const net = rusty([0.27, 0.28, 0.28], 0.4);
  const [S, H] = [0.46, 0.36];
  for (let i = 0; i <= 9; i += 1) {
    const t = -S + (i * 2 * S) / 9;
    b.wire([t, H, -S], [t, H, S], 0.0028, net); if (i % 1 === 0) b.wire([-S, H, t], [S, H, t], 0.0028, net);
    [-S, S].forEach((e) => { b.wire([t, -0.1, e], [t, H, e], 0.0028, net); b.wire([e, -0.1, t], [e, H, t], 0.0028, net); });
  }
  [0.12, 0.24].forEach((y) => [-S, S].forEach((e) => { b.wire([-S, y, e], [S, y, e], 0.0028, net); b.wire([e, y, -S], [e, y, S], 0.0028, net); }));
  STAKES.forEach(([x, z]) => b.pipe([[x * 0.84, -0.1, z * 0.84], [x * 0.86, 0.02, z * 0.86], [x * 0.95, 0.03, z * 0.95], [x, -0.1, z]], 0.005, STEEL, 5, 10)); // hooks in the sand
  return b;
}

function bollard() {
  const b = new Body(35);
  const bronze = (x, y, z) => mix([0.06, 0.045, 0.03], [0.10, 0.08, 0.055], spots(x, y, z, 17));
  b.turned([[0.085, 0], [0.085, 0.025], [0.066, 0.03], [0.062, 0.035], [0.062, 0.68], [0.066, 0.685]], bronze, null, 22);
  b.turned([[0.045, 0.685], [0.045, 0.80]], [2.7, 1.95, 1.5], null, 18);
  [0.70, 0.735, 0.77].forEach((y) => b.turned([[0.045, y + 0.012], [0.080, y - 0.006], [0.081, y - 0.003], [0.046, y + 0.016]], bronze, null, 22));
  b.turned([[0.088, 0.795], [0.09, 0.80], [0.088, 0.845], [0.06, 0.875], [0, 0.885]], bronze, null, 22); // the hood sends all light down
  return b.dirty(0.15, 0.4);
}

function sign({ deep = 1 }) {
  const b = new Body(36);
  const [low, top] = [-0.8, deep + 2.75];
  b.stick([0, low, 0], [0, top, 0], 0.13, 0.11, (x, y, z) => mix(old([0.17, 0.12, 0.08])(x, y, z), [0.055, 0.06, 0.035], smooth(deep + 0.35, deep - 0.05, y)), 12);
  for (let i = 0; i < 40; i += 1) { const a = b.rnd() * TAU; b.add(new THREE.IcosahedronGeometry(0.016 + 0.014 * b.rnd(), 0), [0.27, 0.26, 0.23], scaled(Math.sin(a) * 0.13, deep - 0.45 + b.rnd() * 0.5, Math.cos(a) * 0.13, 1, 1.4, 1)); } // barnacles up to the tide line
  const y = deep + 1.95;
  b.soft([0, y, 0.135], [1.0, 1.25, 0.012], 0.005, WHITE);
  [[0, 0.585, 0.94, 0.045], [0, -0.585, 0.94, 0.045]].forEach(([x, v, w, h]) => b.box(x, y + v, 0.143, w, h, 0.004, ORANGE));
  b.add(new THREE.TorusGeometry(0.175, 0.02, 5, 34), ORANGE, scaled(0, y + 0.345, 0.143, 1, 1, 0.2));
  b.add(new THREE.SphereGeometry(0.09, 16, 8), BLACK, scaled(0.02, y + 0.345, 0.143, 1.15, 0.52, 0.04, 0, 0, 0.15)); b.add(new THREE.SphereGeometry(0.045, 12, 6), BLACK, scaled(-0.1, y + 0.318, 0.143, 1.2, 0.9, 0.08)); // a manatee
  write(b, 'SLOW SPEED', [0, y + 0.075, 0.147], 0.12, BLACK);
  write(b, 'MINIMUM WAKE', [0, y - 0.10, 0.147], 0.10, BLACK);
  write(b, 'MANATEE ZONE', [0, y - 0.32, 0.147], 0.085, ORANGE);
  b.box(0, y + 0.3, 0.12, 0.7, 0.07, 0.03, STEEL); b.box(0, y - 0.3, 0.12, 0.7, 0.07, 0.03, STEEL);
  return b;
}

function oysters({ s = 1 }) {
  const b = new Body(37);
  for (let i = 0; i < 13; i += 1) { const [x, z] = [((i % 5) - 2) * 0.42 + (b.rnd() - 0.5) * 0.12 + (i > 9 ? 0.4 : 0), (Math.floor(i / 5) - 1) * 0.55 + (b.rnd() - 0.5) * 0.1]; b.add(new THREE.SphereGeometry(0.3, 12, 7), (px, py, pz) => (spots(px, py, pz, 60) > 0.5 ? [0.15, 0.14, 0.115] : [0.06, 0.06, 0.05]), scaled(x, 0.04, z, 0.95, 0.42, 1.05, 0, b.rnd(), 0)); }
  const n = Math.round(60 + 70 * s);
  for (let i = 0; i < n; i += 1) { // clumps of shells that grow upwards, dark below and pale at the edge
    const [x, z] = [(b.rnd() - 0.5) * 2.25, (b.rnd() - 0.5) * 1.65];
    const y = 0.15 * Math.sqrt(clamp(1 - (x / 1.35) ** 2)) * (1.1 + 0.2 * b.rnd());
    const old2 = b.rnd();
    for (let k = 0; k < 3; k += 1) {
      const l = (0.045 + 0.03 * b.rnd()) * (0.7 + 0.5 * s);
      const [turn, lean] = [b.rnd() * 6.28, (0.15 + 0.9 * b.rnd()) * (s > 0.5 ? 1 : 1.5)];
      const g = new THREE.SphereGeometry(l, 6, 5);
      const p = g.attributes.position;
      for (let j = 0; j < p.count; j += 1) { const [u, v, w] = [p.getX(j) / l, p.getY(j) / l, p.getZ(j) / l]; const r = 1 + 0.16 * Math.sin(v * 9 + k + i) + 0.1 * Math.sin(u * 7 + i); p.setXYZ(j, u * l * 0.62 * r * (0.75 + 0.35 * v), (v + 0.7) * l * 1.35, (w * 0.26 + 0.12 * u * u) * l * r); }
      g.computeVertexNormals();
      const base = mix([0.125, 0.12, 0.10], [0.19, 0.18, 0.155], old2);
      b.add(g, (px, py, pz) => mix(mix(base, [0.055, 0.055, 0.05], 0.8 * spots(px, py * 2, pz, 110)), [0.31, 0.30, 0.265], smooth(y + l * 1.2, y + l * 2.4, py)), at(x + (b.rnd() - 0.5) * 0.07, y, z + (b.rnd() - 0.5) * 0.07, lean * Math.cos(turn), turn, lean * Math.sin(turn)));
    }
  }
  return b;
}

/** Pieces of staghorn coral on lines; s: how far they have grown. */
function coraltree({ s = 0.3 }) {
  const b = new Body(38);
  const algae = (x, y, z) => mix(PIPE, [0.14, 0.15, 0.08], 0.7 * smooth(0.45, 0.95, spots(x, y, z, 15)));
  b.box(0, 0.09, 0, 0.4, 0.22, 0.4, (x, y, z) => mix([0.20, 0.20, 0.18], [0.10, 0.11, 0.07], spots(x, y, z, 18)));
  b.wire([0, 0.2, 0], [0, 0.55, 0], 0.006, [0.25, 0.22, 0.13]);
  b.stick([0, 0.55, 0], [0, 2.45, 0], 0.024, 0.024, algae, 9);
  b.wire([0, 2.45, 0], [0, 2.75, 0], 0.005, [0.25, 0.22, 0.13]);
  b.add(new THREE.SphereGeometry(0.14, 14, 10), (x, y, z) => mix([0.36, 0.35, 0.30], [0.12, 0.13, 0.07], 0.6 * spots(x, y, z, 14)), at(0, 2.87, 0));
  for (let i = 0; i < 9; i += 1) {
    const [y, a] = [0.75 + i * 0.2, i * 1.92];
    const [dx, dz] = [Math.sin(a), Math.cos(a)];
    b.stick([-dx * 0.62, y, -dz * 0.62], [dx * 0.62, y, dz * 0.62], 0.012, 0.012, algae, 7);
    [-0.56, -0.32, 0.32, 0.56].forEach((r) => {
      const [x, z, foot] = [dx * r, dz * r, y - 0.1];
      b.wire([x, y, z], [x, foot + 0.02, z], 0.0018, [0.27, 0.29, 0.29]);
      const long = 0.05 + 0.11 * s;
      const twig = [0.30, 0.19, 0.085];
      for (let k = 0; k < 3 + Math.round(3 * s); k += 1) { const [u, v, w] = [b.rnd() * TAU, (b.rnd() - 0.25) * 1.5, long * (0.6 + 0.5 * b.rnd())]; const e = [x + Math.sin(u) * Math.cos(v) * w, foot + Math.sin(v) * w, z + Math.cos(u) * Math.cos(v) * w]; b.stick([x, foot, z], e, 0.010, 0.006, twig, 6); b.ball(e, 0.0065, [0.38, 0.33, 0.25], 6); }
    });
  }
  return b;
}

function dome() {
  const b = new Body(39);
  const crust = (x, y, z) => { const k = spots(x, y, z, 7); return mix(mix([0.21, 0.205, 0.18], [0.10, 0.12, 0.065], smooth(0.3, 0.8, k)), [0.23, 0.10, 0.12], 0.7 * smooth(0.84, 0.95, spots(z, x, y, 9))).map((v) => v * (0.8 + 0.4 * spots(x, y, z, 45))); };
  // a thick shell with round windows: rows and columns of a sphere, left out where a hole is
  const holes = [];
  for (let i = 0; i < 6; i += 1) holes.push([i * (TAU / 6), 0.28, 0.21], [(i + 0.5) * (TAU / 6), 0.68, 0.15]);
  holes.push([0, 1.6, 0.26]);
  const spot = (a, e, r) => [Math.sin(a) * Math.cos(e) * r, Math.sin(e) * r, Math.cos(a) * Math.cos(e) * r];
  const dir = (a, e) => new THREE.Vector3(...spot(a, e, 1));
  const centre = holes.map(([a, e, r]) => [dir(a, e), r]);
  const inside = (a, e) => centre.some(([q, r]) => q.angleTo(dir(a, e)) < r);
  const edge = (a, e, r) => { const d = dir(a, e); const c = centre.find(([q, k]) => Math.abs(q.angleTo(d) - k) < 0.052); if (c) { const [q, k] = c; d.addScaledVector(q, -q.dot(d)).normalize().multiplyScalar(Math.sin(k)).addScaledVector(q, Math.cos(k)); } return d.multiplyScalar(r).toArray(); }; // corners near a hole move onto its rim
  const [n, m] = [96, 32];
  [[0.95, 1], [0.80, -1]].forEach(([r, out]) => {
    const [p, q] = [[], []];
    for (let i = 0; i < n; i += 1) {
      for (let k = 0; k < m; k += 1) {
        const [a, c, e, f] = [(i / n) * TAU, ((i + 1) / n) * TAU, (k / m) * 1.57, ((k + 1) / m) * 1.57];
        if (!inside((a + c) / 2, (e + f) / 2)) [[a, e], [c, e], [a, f], [a, f], [c, e], [c, f]].forEach(([u, v]) => { p.push(...edge(u, v, r)); q.push(...spot(u, v, out)); });
      }
    }
    b.sheet(p, out > 0 ? crust : [0.05, 0.055, 0.04], q);
  });
  centre.forEach(([q, r]) => { const g = new THREE.CylinderGeometry(0.95 * Math.sin(r), 0.80 * Math.sin(r), 0.15 * Math.cos(r), 20, 1, true); g.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), q))); const c = 0.875 * Math.cos(r); b.add(g, crust, at(q.x * c, q.y * c, q.z * c)); });
  b.turned([[0.80, -0.1], [1.02, -0.1], [1.0, 0.06], [0.95, 0.08]], crust, null, 30);
  for (let i = 0; i < 26; i += 1) { const [a, e] = [b.rnd() * TAU, 0.2 + b.rnd() * 1.1]; if (!inside(a, e)) { const [x, y, z] = spot(a, e, 0.96); const c = b.rnd() < 0.5 ? [0.28, 0.13, 0.03] : [0.20, 0.07, 0.16]; for (let k = 0; k < 4; k += 1) { const w = 0.05 + 0.08 * b.rnd(); b.stick([x, y, z], [x * (1 + w) + (b.rnd() - 0.5) * 0.06, y + w * (0.6 + b.rnd()), z * (1 + w) + (b.rnd() - 0.5) * 0.06], 0.012, 0.005, c, 5); } } }
  return b;
}

function brush() {
  const b = new Body(40);
  const bark = (x, y, z) => mix([0.075, 0.055, 0.04], [0.17, 0.14, 0.11], spots(x * 1.3, y * 2, z * 0.6, 37));
  const log = (p, q, ra, rb) => { // bark that is not quite round, and pale ends with rings
    const n = 7;
    const s = b.rnd() * 9;
    for (let i = 0; i < n; i += 1) { const e = (t) => [lerp(p[0], q[0], t) + 0.012 * Math.sin(t * 9 + s), lerp(p[1], q[1], t), lerp(p[2], q[2], t) + 0.012 * Math.sin(t * 7 + s)]; const r = (t) => lerp(ra, rb, t) * (1 + 0.05 * Math.sin(t * 17 + s)); b.stick(e(i / n), e((i + 1) / n), r(i / n), r((i + 1) / n), bark, 11); }
    [[p, ra, -1], [q, rb, 1]].forEach(([c, r, way]) => { const d = new THREE.Vector3(q[0] - p[0], q[1] - p[1], q[2] - p[2]).normalize().multiplyScalar(way * 0.004); [1, 0.72, 0.4].forEach((k, j) => b.stick([c[0], c[1], c[2]], [c[0] + d.x * (j + 2), c[1] + d.y * (j + 2), c[2] + d.z * (j + 2)], r * 0.93 * k, r * 0.93 * k, j % 2 ? [0.20, 0.13, 0.07] : [0.27, 0.19, 0.115], 11)); });
  };
  for (let i = 0; i < 4; i += 1) { const x = -0.6 + i * 0.4; log([x, 0.10, -1.0 + 0.1 * i], [x + 0.06, 0.11, 0.95 - 0.12 * i], 0.105, 0.085); }
  for (let i = 0; i < 3; i += 1) { const z = -0.55 + i * 0.55; log([-1.0 + 0.1 * i, 0.27, z], [0.98, 0.28, z + 0.05], 0.085, 0.065); }
  for (let i = 0; i < 88; i += 1) {
    const [a, up] = [b.rnd() * TAU, i / 88];
    const reach = 0.55 + 0.5 * b.rnd();
    const [x, z] = [(b.rnd() - 0.5) * 1.1 * (1 - up * 0.6), (b.rnd() - 0.5) * 1.1 * (1 - up * 0.6)];
    const y = 0.36 + up * 0.55;
    const [p, q] = [[x - Math.sin(a) * reach, y - 0.28 * reach, z - Math.cos(a) * reach], [x + Math.sin(a) * reach, y - 0.2 * reach + 0.1 * b.rnd(), z + Math.cos(a) * reach]];
    p[1] = Math.max(0.03, p[1]); q[1] = Math.max(0.03, q[1]);
    const mid = [x, y + 0.02, z];
    b.stick(p, mid, 0.018, 0.013, bark, 5); b.stick(mid, q, 0.013, 0.004, bark, 5);
    for (let k = 0; k < 3; k += 1) { const t = 0.3 + 0.5 * b.rnd(); const f = mid.map((v, j) => lerp(v, q[j], t)); b.stick(f, [f[0] + (b.rnd() - 0.5) * 0.5, Math.max(0.03, f[1] + (b.rnd() - 0.35) * 0.3), f[2] + (b.rnd() - 0.5) * 0.5], 0.006, 0.002, bark, 4); }
    for (let k = 0; k < 11; k += 1) { const t = 0.35 + 0.65 * b.rnd(); const c = mix(b.rnd() < 0.7 ? [0.15, 0.09, 0.04] : [0.085, 0.09, 0.035], [0.09, 0.06, 0.035], b.rnd()); b.leaf([lerp(mid[0], q[0], t) + (b.rnd() - 0.5) * 0.1, lerp(mid[1], q[1], t) + (b.rnd() - 0.4) * 0.06, lerp(mid[2], q[2], t) + (b.rnd() - 0.5) * 0.1], [0.035 + 0.02 * b.rnd(), 0.09], c, [b.rnd() * 3, b.rnd() * 6, b.rnd() * 3]); }
  }
  return b;
}

function camera() {
  const b = new Body(41);
  b.box(0, 0.45, 0, 0.09, 1.1, 0.09, old(PINE));
  const camo = (x, y, z) => { const k = spots(x * 1.4, y, z, 55); return k > 0.62 ? [0.045, 0.05, 0.025] : k > 0.35 ? [0.13, 0.11, 0.065] : [0.075, 0.08, 0.04]; }; // eslint-disable-line no-nested-ternary
  b.soft([0, 0.80, 0.085], [0.105, 0.145, 0.07], 0.012, camo);
  b.stick([0, 0.80, 0.118], [0, 0.80, 0.128], 0.019, 0.017, BLACK, 14); b.ball([0, 0.80, 0.122], 0.0135, [0.03, 0.04, 0.07], 12);
  b.soft([0, 0.848, 0.12], [0.075, 0.024, 0.006], 0.002, [0.05, 0.015, 0.018]);
  b.add(new THREE.SphereGeometry(0.014, 10, 7), [0.24, 0.24, 0.23], scaled(0, 0.757, 0.119, 1, 1, 0.5));
  [0.775, 0.83].forEach((y) => b.box(0, y, 0, 0.112, 0.016, 0.105, [0.035, 0.035, 0.03]));
  b.add(new THREE.BoxGeometry(0.16, 0.012, 0.19), old(CEDAR), at(0, 1.01, 0.03, 0.12));
  return b.dirty(0.2, 0.4);
}

function linetube() {
  const b = new Body(42);
  b.box(0, 0.5, -0.115, 0.09, 1.5, 0.09, old(PINE));
  const white = (x, y, z) => mix(PIPE, [0.22, 0.20, 0.15], 0.45 * smooth(0.6, 0.95, spots(x, y * 0.4, z, 24)));
  b.stick([0, 0.32, 0], [0, 1.12, 0], 0.076, 0.076, white, 20);
  b.turned([[0.001, 0.29], [0.086, 0.292], [0.087, 0.36], [0.077, 0.365]], white, null, 20);
  b.turned([[0.077, 1.09], [0.086, 1.095], [0.086, 1.16], [0.077, 1.165]], white, null, 20);
  b.pipe([[0, 1.14, 0], [0, 1.20, 0.012], [0, 1.255, 0.05], [0, 1.275, 0.115]], 0.077, white, 18, 10);
  b.turned([[0.088, 0], [0.089, 0.045], [0.074, 0.046], [0.072, 0]], white, at(0, 1.276, 0.10, Math.PI / 2), 20);
  b.add(new THREE.CircleGeometry(0.073, 18), BLACK, at(0, 1.276, 0.12));
  b.soft([0, 0.78, 0.076], [0.115, 0.2, 0.012], 0.004, [0.02, 0.10, 0.25]);
  write(b, 'LINE', [0, 0.835, 0.084], 0.03, WHITE); write(b, 'HERE', [0, 0.79, 0.084], 0.03, WHITE);
  [0.45, 1.0].forEach((y) => b.box(0, y, -0.03, 0.165, 0.022, 0.13, STEEL));
  b.pipe([[0.02, 1.27, 0.14], [0.05, 1.2, 0.19], [0.01, 1.12, 0.17], [0.045, 1.05, 0.18]], 0.0022, [0.26, 0.33, 0.27], 4, 20);
  return b.dirty(0.3, 0.35);
}

/** A drip torch in the grass beside a sign. */
function torch() {
  const b = new Body(43);
  const red = (x, y, z) => mix([0.32, 0.025, 0.018], [0.12, 0.05, 0.03], smooth(0.6, 0.95, spots(x, y, z, 28)));
  b.turned([[0.001, 0], [0.072, 0.002], [0.076, 0.01], [0.076, 0.25], [0.07, 0.27], [0.025, 0.285], [0.022, 0.31], [0.001, 0.31]], red, null, 20);
  b.pipe([[0, 0.30, 0], [0.01, 0.38, 0.02], [0.05, 0.42, 0.04], [0.06, 0.37, 0.09], [0.03, 0.36, 0.13], [0.02, 0.45, 0.17], [0.02, 0.50, 0.24]], 0.008, STEEL, 7, 26);
  b.stick([0.02, 0.50, 0.23], [0.02, 0.51, 0.29], 0.016, 0.018, [0.03, 0.026, 0.024], 9);
  b.pipe([[0, 0.25, -0.074], [0, 0.25, -0.12], [0, 0.12, -0.125], [0, 0.08, -0.076]], 0.008, STEEL, 6, 14);
  [1, -1].forEach((s) => b.stick([0.5 + s * 0.22, -0.1, 0], [0.5, 1.0, 0], 0.012, 0.012, STEEL)); b.stick([0.5, 0.0, -0.4], [0.5, 1.0, 0], 0.012, 0.012, STEEL);
  b.add(new THREE.BoxGeometry(0.62, 0.62, 0.008), ORANGE, at(0.5, 0.72, 0.03, 0, 0, Math.PI / 4));
  write(b, 'BURN', [0.5, 0.80, 0.037], 0.11, BLACK); write(b, 'AHEAD', [0.5, 0.65, 0.037], 0.11, BLACK);
  return b;
}

// ---- plants from other countries ----
function pepper({ s = 1 }) {
  const b = new Body(50);
  const wood = [0.14, 0.11, 0.08];
  const tips = [];
  for (let i = 0; i < 9; i += 1) { const [a, w] = [i * 2.4 + b.rnd() * 0.5, 0.35 + 0.45 * b.rnd()]; const e = [Math.sin(a) * w, 1.0 + 0.75 * b.rnd(), Math.cos(a) * w]; b.stick([Math.sin(a) * 0.05, -0.05, Math.cos(a) * 0.05], e.map((v) => v * 0.55), 0.03, 0.02, wood, 6); b.stick(e.map((v) => v * 0.55), e, 0.02, 0.008, wood, 5); }
  for (let i = 0; i < 230; i += 1) { const [a, up] = [b.rnd() * TAU, b.rnd()]; const r = (0.55 + 0.45 * Math.sqrt(b.rnd())) * 1.02 * Math.sin(Math.PI * (0.18 + 0.80 * up)) ** 0.6 * (0.85 + 0.25 * Math.sin(a * 3 + 1) + 0.12 * Math.sin(a * 5 + up * 7)); tips.push([Math.sin(a) * r, 0.28 + 1.55 * up * (0.92 + 0.12 * Math.sin(a * 2)), Math.cos(a) * r]); } // a round, closed crown down to the ground
  tips.forEach(([x, y, z], i) => {
    const [p, n] = [[], []];
    const out = new THREE.Vector3(x, (y - 0.85) * 1.2 + 0.35, z).normalize();
    for (let k = 0; k < 3; k += 1) { // a leaf with seven leaflets and a red rib
      const [a, dip] = [b.rnd() * TAU, -0.5 + b.rnd() * 0.8];
      const way = new THREE.Vector3(Math.sin(a) + out.x * 0.8, dip, Math.cos(a) + out.z * 0.8).normalize();
      const wide = new THREE.Vector3(way.z, 0, -way.x).normalize();
      const o = [x + (b.rnd() - 0.5) * 0.1, y + (b.rnd() - 0.5) * 0.1, z + (b.rnd() - 0.5) * 0.1];
      const tilt = new THREE.Vector3(b.rnd() - 0.5, b.rnd() - 0.5, b.rnd() - 0.5).multiplyScalar(1.3).add(out);
      for (let f = 0; f < 7; f += 1) {
        const [side, along] = [f === 6 ? 0 : f % 2 ? 1 : -1, f === 6 ? 0.15 : 0.035 + Math.floor(f / 2) * 0.046]; // eslint-disable-line no-nested-ternary
        const c = way.clone().multiplyScalar(along).add(new THREE.Vector3(...o));
        const d = wide.clone().multiplyScalar(side).add(way.clone().multiplyScalar(side ? 0.35 : 1)).normalize().multiplyScalar(0.082);
        const e = new THREE.Vector3().crossVectors(d, tilt).normalize().multiplyScalar(0.023);
        const [m, t] = [c.clone().addScaledVector(d, 0.5), c.clone().add(d)];
        [c, m.clone().add(e), m.clone().sub(e), m.clone().add(e), t, m.clone().sub(e)].forEach((q) => { p.push(q.x, q.y, q.z); n.push(out.x, out.y, out.z); });
      }
    }
    b.sheet(p, mix([0.035, 0.085, 0.018], [0.075, 0.13, 0.03], b.rnd()).map((v) => v * lerp(0.55, 1.1, smooth(0.3, 1.6, y))), n);
    if (i % 4 === 0) for (let k = 0; k < 10; k += 1) b.add(new THREE.OctahedronGeometry(0.0105, 0), [0.34, 0.018, 0.015], at(x * 1.06 + (b.rnd() - 0.5) * 0.11, y - 0.02 - b.rnd() * 0.1, z * 1.06 + (b.rnd() - 0.5) * 0.11));
  });
  for (let i = 0; i < b.p.length; i += 1) b.p[i] *= s;
  return b;
}

function vine({ s = 1 }) {
  const b = new Body(51);
  const hill = (x, z) => 0.95 * Math.exp(-((((x + 0.15) ** 2 + z * z) * 2.2) ** 1.6)) + 0.55 * Math.exp(-((((x - 0.5) ** 2 + (z + 0.35) ** 2) * 5) ** 1.4)) + 0.12 * Math.sin(x * 5 + 1) * Math.sin(z * 6) * Math.exp(-(x * x + z * z)) + 0.06;
  for (let i = 0; i < 9; i += 1) { const [a, bend] = [i * 0.7, b.rnd() * 2]; b.pipe(Array.from({ length: 7 }, (_, k) => { const r = 1.05 - k * 0.17; const c = a + bend * k * 0.12; const [x, z] = [Math.sin(c) * r, Math.cos(c) * r]; return [x, hill(x, z), z]; }), 0.006, [0.10, 0.13, 0.04], 4, 18); }
  const [p, n, tone] = [[], [], []];
  for (let i = 0; i < 900; i += 1) { // leaves like hearts
    const [a, r] = [b.rnd() * TAU, 1.02 * Math.sqrt(b.rnd())];
    const [x, z] = [Math.sin(a) * r, Math.cos(a) * r];
    const y = hill(x, z) + 0.02 + 0.05 * b.rnd();
    const out = new THREE.Vector3((hill(x - 0.08, z) - hill(x + 0.08, z)) / 0.16, 1, (hill(x, z - 0.08) - hill(x, z + 0.08)) / 0.16).normalize();
    const down = new THREE.Vector3(Math.sin(a) + (b.rnd() - 0.5), -0.9, Math.cos(a) + (b.rnd() - 0.5)).projectOnPlane(out).normalize();
    const side = new THREE.Vector3().crossVectors(out, down);
    const l = 0.06 + 0.05 * b.rnd() ** 2;
    const q = (u, v, w = 0) => [x + down.x * u * l + side.x * v * l + out.x * w * l, y + down.y * u * l + side.y * v * l + out.y * w * l, z + down.z * u * l + side.z * v * l + out.z * w * l];
    [1, -1].forEach((e) => [q(-0.12, 0), q(-0.42, e * 0.26, 0.1), q(-0.30, e * 0.58, 0.16), q(-0.12, 0), q(-0.30, e * 0.58, 0.16), q(0.08, e * 0.64, 0.14), q(-0.12, 0), q(0.08, e * 0.64, 0.14), q(0.45, e * 0.36, 0.06), q(-0.12, 0), q(0.45, e * 0.36, 0.06), q(1, 0, -0.08)].forEach((c) => { p.push(...c); n.push(out.x, out.y, out.z); tone.push(0.7 + 0.5 * (i % 7) / 7); }));
  }
  let k = 0;
  b.sheet(p, () => { const t = tone[k]; k += 1; return [0.075 * t, 0.155 * t, 0.03 * t]; }, n);
  for (let i = 0; i < 13; i += 1) { const [a, r] = [i * 2.1, 0.35 + 0.6 * b.rnd()]; const [x, z] = [Math.sin(a) * r, Math.cos(a) * r]; b.add(new THREE.SphereGeometry(0.03 + 0.018 * b.rnd(), 9, 7), (u, v, w) => mix([0.13, 0.095, 0.055], [0.19, 0.145, 0.09], spots(u, v, w, 90)), scaled(x, hill(x, z) + 0.015, z, 1.1, 0.85, 0.95, 0, i)); }
  for (let i = 0; i < b.p.length; i += 1) b.p[i] *= s;
  return b;
}

// ---- boats: the water is at y = 0 ----
const GEL = (x, y, z) => mix(WHITE, [0.27, 0.26, 0.21], 0.8 * smooth(0.22, -0.05, y) * (0.5 + 0.5 * spots(x, y, z, 6)));
const rail = (b, points, r = 0.014) => b.frame(points, r, [0.31, 0.32, 0.33]);
function outboard(b, z, y = 0.62, big = 1) {
  b.soft([0, y + 0.16 * big, z - 0.10], [0.28 * big, 0.36 * big, 0.42 * big], 0.07, [0.03, 0.032, 0.036]);
  b.soft([0, y + 0.02, z - 0.10], [0.285 * big, 0.035, 0.425 * big], 0.012, [0.24, 0.25, 0.26]);
  b.soft([0, y - 0.32, z - 0.12], [0.12, 0.55, 0.2], 0.03, [0.035, 0.037, 0.04]);
  b.soft([0, y - 0.05, z + 0.12], [0.2, 0.26, 0.1], 0.02, [0.04, 0.04, 0.045]);
  b.box(0, -0.28, z - 0.18, 0.03, 0.22, 0.2, BLACK);
  [0, 2.09, 4.19].forEach((a) => b.add(new THREE.SphereGeometry(0.09, 8, 5), STEEL, scaled(Math.sin(a) * 0.08, -0.28 + Math.cos(a) * 0.08, z - 0.30, 0.5, 1, 0.12, 0, 0.4, -a)));
}

function skiff() {
  const b = new Body(60);
  b.hull([[-2.6, 0.92, -0.12, 0.02, 0.42], [-1.2, 1.0, -0.17, 0.0, 0.43], [0.6, 0.97, -0.18, 0.03, 0.47], [1.9, 0.66, -0.13, 0.16, 0.56], [2.6, 0.27, 0.08, 0.36, 0.63], [2.85, 0.02, 0.45, 0.52, 0.66]], (x, y, z) => (Math.abs(y - 0.40 - 0.05 * smooth(0, 2.8, z)) < 0.03 ? [0.06, 0.14, 0.17] : mix([0.27, 0.34, 0.33], [0.20, 0.23, 0.20], 0.7 * smooth(0.2, 0, y))), [0.24, 0.25, 0.23], [0.33, 0.33, 0.30], 0.13);
  b.soft([0, 0.60, 0.05], [0.56, 0.66, 0.42], 0.05, GEL); // console
  b.add(new THREE.BoxGeometry(0.5, 0.3, 0.012), [0.10, 0.13, 0.14], at(0, 1.06, 0.16, -0.35));
  b.add(new THREE.TorusGeometry(0.15, 0.014, 6, 20), BLACK, at(0, 0.88, -0.22, 0.5));
  b.soft([0, 0.52, -0.95], [0.72, 0.42, 0.45], 0.06, [0.34, 0.34, 0.31]); b.soft([0, 0.76, -0.95], [0.72, 0.09, 0.45], 0.035, [0.17, 0.22, 0.22]);
  [-0.55, 0.55].forEach((x) => [-2.35, -1.55].forEach((z) => rail(b, [[x, 0.38, z], [x * 0.85, 1.32, z * 0.98]], 0.02))); // the stand to look over the flats
  b.soft([0, 1.35, -1.92], [1.05, 0.045, 0.95], 0.02, GEL);
  outboard(b, -2.65);
  guest(b, 0, 0.32, -0.55, 0, [0.29, 0.33, 0.35], true);
  guest(b, 0.12, 0.38, 1.35, 0.5, [0.34, 0.28, 0.12], true);
  b.stick([0.38, 1.38, 1.62], [1.75, 2.55, 3.7], 0.011, 0.003, BLACK, 6); b.stick([0.42, 1.34, 1.72], [0.5, 1.3, 1.78], 0.03, 0.03, [0.24, 0.24, 0.24], 8);
  b.wire([1.75, 2.55, 3.7], [2.5, 0.0, 6.6], 0.0016, [0.30, 0.34, 0.31]);
  b.soft([-0.45, 0.46, 0.9], [0.42, 0.26, 0.28], 0.03, WHITE);
  return b;
}

function airboat() {
  const b = new Body(61);
  b.hull([[-2.35, 1.08, -0.06, -0.03, 0.40], [0.8, 1.1, -0.06, -0.03, 0.42], [1.7, 1.05, 0.02, 0.06, 0.46], [2.3, 0.98, 0.26, 0.30, 0.54], [2.5, 0.95, 0.42, 0.44, 0.56]], (x, y, z) => mix([0.25, 0.27, 0.27], [0.14, 0.15, 0.13], spots(x, y, z, 8)), [0.18, 0.19, 0.18], [0.17, 0.18, 0.17], 0.22);
  const bar = (list, r = 0.018) => b.frame(list, r, [0.22, 0.03, 0.02], 7);
  // the seats stand high, to see over the grass
  [1, -1].forEach((s) => { bar([[s * 0.42, 0.2, 0.75], [s * 0.38, 1.35, 0.28], [s * 0.38, 1.35, -0.32], [s * 0.45, 0.2, -0.55]]); bar([[s * 0.8, 0.2, 1.25], [s * 0.8, 0.62, 1.1]]); });
  bar([[-0.38, 1.35, 0.28], [0.38, 1.35, 0.28]]); bar([[-0.42, 0.75, 0.52], [0.42, 0.75, 0.52]]);
  const seat = (x, y, z, w) => { b.soft([x, y, z], [w, 0.1, 0.44], 0.04, [0.03, 0.03, 0.033]); b.soft([x, y + 0.3, z - 0.24], [w, 0.5, 0.09], 0.035, [0.03, 0.03, 0.033], [-0.15, 0, 0]); };
  seat(0, 1.42, 0.0, 0.52); seat(0, 0.62, 1.1, 1.5);
  guest(b, 0, 1.47, 0.0, 0, [0.16, 0.18, 0.10]);
  guest(b, -0.42, 0.67, 1.1, 0.1, [0.33, 0.12, 0.08]); guest(b, 0.42, 0.67, 1.1, -0.15, [0.10, 0.22, 0.32]);
  b.stick([-0.42, 1.0, 0.25], [-0.42, 1.95, 0.32], 0.014, 0.014, STEEL); // the rudder stick
  // the engine, the propeller in its cage, and two rudders behind it
  b.soft([0, 1.0, -0.95], [0.62, 0.5, 0.72], 0.06, [0.10, 0.10, 0.105]); [1, -1].forEach((s) => { for (let i = 0; i < 3; i += 1) b.pipe([[s * 0.3, 1.15, -0.72 - i * 0.2], [s * 0.45, 1.12, -0.74 - i * 0.2], [s * 0.5, 0.95, -0.9 - i * 0.12], [s * 0.5, 0.88, -1.3]], 0.028, rusty([0.22, 0.20, 0.17], 0.5), 7, 14); });
  bar([[-0.5, 0.2, -0.65], [-0.4, 0.75, -0.75], [0.4, 0.75, -0.75], [0.5, 0.2, -0.65]]); bar([[-0.5, 0.2, -1.3], [-0.4, 0.75, -1.2], [0.4, 0.75, -1.2], [0.5, 0.2, -1.3]]);
  const ring = (z, r, w) => b.add(new THREE.TorusGeometry(r, w, 5, 40), STEEL, at(0, 1.42, z));
  [-1.35, -1.6, -1.85].forEach((z) => ring(z, 1.0, 0.013)); [0.25, 0.5, 0.75].forEach((r) => ring(-1.33, r, 0.006));
  for (let i = 0; i < 24; i += 1) { const a = (i / 24) * TAU; const [s, c] = [Math.sin(a), Math.cos(a)]; b.wire([s * 0.1, 1.42 + c * 0.1, -1.33], [s, 1.42 + c, -1.35], 0.004, STEEL); b.wire([s, 1.42 + c, -1.35], [s, 1.42 + c, -1.85], 0.006, STEEL); }
  b.stick([0, 1.42, -1.25], [0, 1.42, -1.66], 0.05, 0.035, STEEL, 10);
  b.add(new THREE.CylinderGeometry(0.92, 0.92, 0.012, 40, 1), (x, y) => mix([0.14, 0.15, 0.15], [0.20, 0.17, 0.12], smooth(0.75, 0.9, Math.hypot(x, y - 1.42))), at(0, 1.42, -1.62, Math.PI / 2).multiply(new THREE.Matrix4().makeScale(1, 1, 0.16))); // blades, seen for a moment
  [1, -1].forEach((s) => b.soft([s * 0.32, 1.38, -2.12], [0.035, 1.45, 0.42], 0.015, [0.30, 0.31, 0.31]));
  bar([[-0.75, 0.2, -2.1], [-0.6, 0.55, -2.05], [0.6, 0.55, -2.05], [0.75, 0.2, -2.1]]); bar([[-0.4, 2.12, -2.05], [0.4, 2.12, -2.05]]);
  return b;
}

function kayak() {
  const b = new Body(62);
  const red = (x, y, z) => mix([0.38, 0.06, 0.012], [0.38, 0.22, 0.02], smooth(1.0, 1.9, Math.abs(z)) * 0.9).map((v) => v * (0.85 + 0.2 * spots(x, y, z, 9)));
  const ribs = Array.from({ length: 29 }, (_, i) => { const t = i / 14 - 1; const w = 0.33 * (1 - Math.abs(t) ** 2.4) + 0.004; const up = 0.17 * t ** 4; return Array.from({ length: 15 }, (__, k) => { const a = (k / 14) * TAU; const [s, c] = [Math.sin(a), -Math.cos(a)]; return [s * w, up + 0.10 + (c < 0 ? c * 0.19 * (1 - 0.5 * t * t) : c * 0.13 * (1 - 0.35 * t * t)), t * 2.05]; }); });
  b.skin(ribs, red);
  b.add(new THREE.TorusGeometry(0.25, 0.022, 7, 28), BLACK, scaled(0, 0.235, -0.12, 0.92, 1.7, 1, Math.PI / 2));
  b.add(new THREE.CircleGeometry(0.25, 26), [0.02, 0.02, 0.022], scaled(0, 0.236, -0.12, 0.92, 1.7, 1, -Math.PI / 2));
  b.soft([0, 0.36, -0.42], [0.36, 0.3, 0.05], 0.02, BLACK, [-0.15, 0, 0]);
  guest(b, 0, 0.24, -0.2, 0, [0.36, 0.26, 0.02]);
  b.stick([-1.05, 0.55, 0.32], [1.05, 0.78, 0.26], 0.014, 0.014, BLACK, 8);
  [[-1.18, 0.535, 0.32, 0.12], [1.18, 0.795, 0.26, 0.12]].forEach(([x, y, z, r]) => b.add(new THREE.SphereGeometry(0.2, 12, 6), [0.36, 0.30, 0.02], scaled(x, y, z, 1.05, 0.42, 0.08, 0.5, 0, r)));
  b.pipe([[-0.1, 0.235, 0.6], [0, 0.245, 0.85], [0.1, 0.235, 1.1], [0, 0.24, 1.35]], 0.006, BLACK, 4, 14);
  return b;
}

function sailboat() {
  const b = new Body(63);
  b.hull([[-3.2, 0.85, -0.05, 0.12, 0.62], [-1.5, 1.12, -0.35, 0.05, 0.60], [0.4, 1.16, -0.42, 0.06, 0.64], [2.0, 0.78, -0.35, 0.16, 0.74], [3.1, 0.28, -0.05, 0.42, 0.86], [3.6, 0.015, 0.62, 0.78, 0.92]], (x, y, z) => (Math.abs(y - 0.5 - 0.06 * smooth(-1, 3.4, z)) < 0.035 ? [0.03, 0.07, 0.20] : y < 0.12 ? [0.09, 0.02, 0.018] : GEL(x, y, z)), [0.09, 0.02, 0.018], [0.33, 0.29, 0.20], 0.08); // eslint-disable-line no-nested-ternary
  b.soft([0, 0.84, 0.55], [1.25, 0.42, 2.3], 0.13, GEL);
  [1, -1].forEach((s) => [0.0, 0.62, 1.2].forEach((z) => b.soft([s * 0.622, 0.88, z], [0.012, 0.14, 0.38], 0.004, [0.02, 0.03, 0.04])));
  b.soft([0, 0.50, -1.9], [1.35, 0.06, 1.7], 0.02, [0.15, 0.10, 0.06]);
  [1, -1].forEach((s) => b.soft([s * 0.72, 0.66, -1.85], [0.36, 0.09, 1.7], 0.03, [0.05, 0.10, 0.22]));
  const MAST = 8.6;
  b.stick([0, 0.6, 0.95], [0, MAST, 0.85], 0.055, 0.04, [0.31, 0.32, 0.33], 10);
  b.stick([0, 1.62, 0.88], [0, 1.55, -2.35], 0.04, 0.035, [0.31, 0.32, 0.33], 9);
  const sail = (foot, tack, head, belly, colour) => [0.012, -0.012].forEach((off) => { // two sides; light shines through cloth, so both are as bright as if they looked up a little
    const rows = Array.from({ length: 13 }, (_, i) => { const u = i / 12; const row = Array.from({ length: 9 }, (__, k) => { const v = k / 8; const [a, e] = [tack.map((q, j) => lerp(q, head[j], u)), foot.map((q, j) => lerp(q, head[j], u ** 0.92))]; const out = belly * Math.sin(Math.PI * Math.min(1, v * 0.9 + 0.05)) * (1 - u) ** 0.5; return [lerp(a[0], e[0], v) + out + off, lerp(a[1], e[1], v), lerp(a[2], e[2], v)]; }); return off > 0 ? row.reverse() : row; });
    const from = b.n.length;
    b.skin(rows, colour);
    for (let i = from; i < b.n.length; i += 3) { const n = new THREE.Vector3(b.n[i] * 0.4, b.n[i + 1] * 0.4 + 0.9, b.n[i + 2] * 0.4).normalize(); [b.n[i], b.n[i + 1], b.n[i + 2]] = [n.x, n.y, n.z]; }
  });
  [[0, 0.92, 3.5], [1.08, 0.66, 0.6], [-1.08, 0.66, 0.6], [0, 0.66, -3.1]].forEach((p) => b.wire([0, MAST - 0.1, 0.86], p, 0.006, STEEL));
  [1, -1].forEach((s) => { const post = [[-3.0, 0.82], [-1.5, 1.08], [0.3, 1.1], [1.9, 0.77], [3.0, 0.3]]; post.forEach(([z, x], i) => { rail(b, [[s * x, 0.6, z], [s * x, 1.22, z]], 0.011); if (i) b.wire([s * post[i - 1][1], 1.2, post[i - 1][0]], [s * x, 1.2, z], 0.005, STEEL); }); });
  b.box(0, 0.0, -3.24, 0.05, 1.1, 0.3, GEL); b.stick([0, 0.75, -3.1], [0.1, 0.95, -2.1], 0.02, 0.018, [0.17, 0.10, 0.05]);
  guest(b, -0.7, 0.72, -2.1, 0.7, [0.30, 0.32, 0.34]);
  b.cast = b.p.length / 3; // sails let the light through
  const cloth = (x, y) => mix([0.36, 0.36, 0.34], [0.27, 0.27, 0.25], 0.7 * smooth(0.94, 1, Math.cos(y * 6.5)));
  sail([0.85, 1.62, -2.2], [0.03, 1.72, 0.82], [0.03, MAST - 0.25, 0.80], 0.42, cloth);
  sail([0.75, 1.35, 0.1], [0, 0.95, 3.45], [0.02, MAST - 1.5, 0.98], 0.45, cloth);
  return b;
}

function pontoon() {
  const b = new Body(64);
  const alu = (x, y, z) => mix([0.28, 0.29, 0.30], [0.12, 0.13, 0.10], smooth(0.12, -0.12, y) * (0.5 + 0.5 * spots(x, y, z, 7)));
  [1, -1].forEach((s) => { b.stick([s * 0.88, 0.05, -3.2], [s * 0.88, 0.05, 2.7], 0.29, 0.29, alu, 20); b.stick([s * 0.88, 0.05, 2.7], [s * 0.88, 0.22, 3.4], 0.29, 0.05, alu, 20); b.stick([s * 0.88, 0.05, -3.2], [s * 0.88, 0.05, -3.24], 0.29, 0.2, alu, 20); });
  b.soft([0, 0.42, -0.1], [2.5, 0.09, 6.3], 0.03, [0.27, 0.28, 0.28]); b.soft([0, 0.47, -0.1], [2.4, 0.02, 6.2], 0.008, [0.20, 0.17, 0.13]);
  // fence panels all round, with a gate in front
  const wall = (x, z, w, d) => { b.soft([x, 0.86, z], [w, 0.5, d], 0.012, (px, y) => (Math.abs(y - 0.93) < 0.04 ? [0.24, 0.03, 0.025] : [0.33, 0.32, 0.29])); b.soft([x, 1.14, z], [w + 0.03, 0.04, d + 0.03], 0.014, STEEL); b.soft([x, 0.55, z], [w + 0.02, 0.03, d + 0.02], 0.012, STEEL); };
  [1, -1].forEach((s) => { wall(s * 1.2, -0.45, 0.035, 5.3); wall(s * 0.78, 2.2, 0.85, 0.035); wall(s * 0.78, -3.05, 0.85, 0.035); });
  const sofa = (x, z, w, d) => { b.soft([x, 0.66, z], [w, 0.34, d], 0.05, [0.33, 0.32, 0.28]); b.soft([x, 0.86, z], [w, 0.1, d], 0.045, [0.35, 0.33, 0.28]); };
  [1, -1].forEach((s) => { sofa(s * 0.92, 1.1, 0.5, 1.9); b.soft([s * 1.12, 1.05, 1.1], [0.12, 0.38, 1.9], 0.05, [0.35, 0.33, 0.28]); }); sofa(0.35, -2.55, 1.5, 0.52);
  b.soft([-0.72, 0.86, -0.75], [0.62, 0.78, 0.5], 0.06, GEL); b.add(new THREE.TorusGeometry(0.16, 0.015, 6, 20), BLACK, at(-0.72, 1.2, -1.05, 0.4)); b.soft([-0.72, 0.85, -1.5], [0.5, 0.14, 0.46], 0.05, [0.35, 0.33, 0.28]);
  [1, -1].forEach((s) => [-2.6, 0.2].forEach((z) => rail(b, [[s * 1.18, 1.14, z * 0.35 - 0.8], [s * 1.12, 2.42, z]], 0.018)));
  b.soft([0, 2.46, -1.2], [2.35, 0.07, 3.0], 0.034, [0.05, 0.12, 0.24]); // sunshade
  outboard(b, -3.25, 0.55);
  guest(b, -0.72, 0.93, -1.5, 0, [0.32, 0.30, 0.10]); guest(b, 0.92, 0.92, 0.7, -1.3, [0.34, 0.12, 0.10]); guest(b, -0.92, 0.92, 1.4, 1.4, [0.12, 0.27, 0.22]); guest(b, 0.3, 0.92, -2.5, 0.2, [0.10, 0.18, 0.34]);
  return b;
}

function shrimper() {
  const b = new Body(65);
  const paint = (x, y, z) => { const base = y < 0.12 ? [0.10, 0.022, 0.018] : y > 1.45 + 0.16 * smooth(0, 6, z) ? [0.02, 0.11, 0.10] : WHITE; return mix(base, RUST, 0.55 * smooth(0.72, 0.98, spots(x * 0.5, y * 0.25, z, 8))); }; // eslint-disable-line no-nested-ternary
  b.hull([[-6.2, 1.75, -0.35, 0.25, 1.25], [-3.0, 2.05, -0.8, 0.12, 1.20], [0.5, 2.1, -0.95, 0.12, 1.35], [3.4, 1.7, -0.9, 0.35, 1.85], [5.4, 0.85, -0.5, 0.95, 2.45], [6.6, 0.03, 1.0, 1.9, 2.85]], paint, [0.10, 0.022, 0.018], (x, y, z) => mix([0.17, 0.15, 0.12], [0.10, 0.09, 0.07], spots(x, y, z, 9)), 0.42);
  // wheelhouse
  b.soft([0, 2.35, 1.75], [2.5, 2.25, 2.9], 0.12, GEL); b.soft([0, 3.55, 1.8], [2.85, 0.14, 3.4], 0.06, [0.02, 0.11, 0.10]);
  [-0.8, 0, 0.8].forEach((x) => b.soft([x, 2.95, 3.19], [0.62, 0.62, 0.05], 0.02, [0.025, 0.04, 0.05]));
  [1, -1].forEach((s) => { [2.4, 1.4].forEach((z) => b.soft([s * 1.245, 2.95, z], [0.05, 0.55, 0.7], 0.02, [0.025, 0.04, 0.05])); b.soft([s * 1.245, 2.05, 0.75], [0.05, 1.5, 0.62], 0.02, [0.15, 0.09, 0.05]); });
  const rust = rusty([0.30, 0.30, 0.29], 0.7);
  // mast and boom, and the two long arms with their nets
  b.stick([0, 1.2, 0.05], [0, 7.6, 0.05], 0.1, 0.07, rust, 10); b.stick([0, 2.6, -0.05], [0, 5.6, -4.8], 0.07, 0.05, rust, 9);
  [1, -1].forEach((s) => {
    const end = [s * 6.4, 4.6, -0.4];
    b.stick([s * 1.9, 1.3, 0.1], end, 0.075, 0.045, rust, 9);
    [0.35, 0.7, 1].forEach((t) => b.wire([0, 7.4, 0.05], [lerp(s * 1.9, end[0], t), lerp(1.3, end[1], t), lerp(0.1, end[2], t)], 0.01, STEEL));
    b.wire(end, [s * 6.5, 0.0, -5.5], 0.009, STEEL);
    b.box(s * 5.9, 3.2, -0.5, 0.9, 0.55, 0.07, [0.14, 0.10, 0.06]); b.wire([s * 5.9, 3.45, -0.5], [s * 6.0, 4.4, -0.4], 0.008, STEEL); // the boards that spread the net
    const net = Array.from({ length: 12 }, (_, i) => { const t = i / 11; return Array.from({ length: 9 }, (__, k) => { const a = (k / 8) * TAU; const r = 0.34 * Math.sin(Math.PI * clamp(t * 0.85 + 0.1)) + 0.04; return [s * (3.6 + 0.15 * Math.sin(t * 9)) + Math.sin(a) * r, 3.35 - t * 2.4, -0.55 + Math.cos(a) * r * 0.7]; }); });
    b.skin(net, (x, y, z) => (spots(x, y, z, 55) > 0.45 ? [0.035, 0.10, 0.065] : [0.018, 0.045, 0.032]));
    for (let i = 0; i < 6; i += 1) b.add(new THREE.TorusGeometry(0.24, 0.085, 7, 16), BLACK, at(s * 2.08, 0.95, -4.8 + i * 1.55, 0, Math.PI / 2, 0)); // old tires as bumpers
    rail(b, [[s * 1.95, 1.2, -5.4], [s * 1.95, 1.95, -5.4], [s * 2.0, 1.95, -0.6], [s * 2.0, 1.25, -0.6]], 0.022);
  });
  b.soft([0, 1.35, -1.35], [1.5, 0.75, 0.95], 0.08, rust); [1, -1].forEach((s) => b.add(new THREE.CylinderGeometry(0.42, 0.42, 0.5, 16), rust, at(s * 0.45, 1.75, -1.35, 0, 0, Math.PI / 2))); // winch
  b.soft([0, 1.05, -4.3], [1.9, 0.5, 1.5], 0.05, [0.15, 0.13, 0.10]); [0, 1, 2].forEach((i) => b.soft([-0.6 + i * 0.6, 1.42, -4.3], [0.5, 0.26, 0.75], 0.04, i % 2 ? [0.05, 0.14, 0.28] : [0.36, 0.20, 0.02]));
  b.wire([0, 7.5, 0.05], [0, 2.85, 6.4], 0.01, STEEL); b.wire([0, 7.5, 0.05], [0, 1.4, -6.0], 0.01, STEEL); b.stick([0.7, 3.6, 1.2], [0.7, 4.7, 1.2], 0.05, 0.05, rust); b.soft([0, 4.05, 2.2], [1.1, 0.1, 0.14], 0.04, WHITE);
  guest(b, -0.9, 0.85, -3.0, 2.4, [0.35, 0.22, 0.03], true); guest(b, 0.9, 0.85, -5.3, 3.3, [0.10, 0.16, 0.26], true);
  return b;
}

export const BODIES = {
  cone, barrel, beach_ball: ball, cooler, lawn_chair: chair, tire, shopping_cart: cart, gnome, flamingo, balloon, plastic_bag: bag, fishing_line: line, crab_trap: trap, white_light: worklight, mirror,
  acorns, berries, dead_fish: fish, bread, gator_food: chicken,
  nest_box: nestbox, bat_house: bathouse, osprey_platform: platform, turtle_nest: turtlenest, nest_cage: cage, amber_lamp: bollard, slow_sign: sign, oyster_reef: oysters, coral_tree: coraltree, reef_dome: dome, brush_pile: brush, camera, line_tube: linetube, burn: torch,
  brazilian_pepper: pepper, air_potato: vine,
  skiff, airboat, kayak, sailboat, pontoon, shrimp_boat: shrimper,
};
