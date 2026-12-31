// Movements the Floridamon models do not have, posed on their own bones. t runs from 0 to 1.
import { Euler, Quaternion, Vector3 } from 'three';

const { sin, cos, PI } = Math;
const TAU = PI * 2;
const has = (rig, name) => rig.index[name] !== undefined;
const ease = (x) => { const u = Math.min(1, Math.max(0, x)); return u * u * (3 - 2 * u); };
/** Eases through [time, value] points. */
const track = (t, ...keys) => {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i += 1) if (t < keys[i][0]) { const [a, b] = [keys[i - 1], keys[i]]; return a[1] + (b[1] - a[1]) * ease((t - a[0]) / (b[0] - a[0])); }
  return keys.at(-1)[1];
};

/** The tail drives an alligator through the water; the legs lie folded along its sides. */
function gatorBody(rig, p, t, power) {
  const tail = [5, 9, 13, 17, 20];
  tail.forEach((a, i) => rig.turn(p, `tail${i}`, 0, a * power * sin(TAU * t - i * 0.95), 0));
  rig.turn(p, 'spine1', 0, 3.2 * power * sin(TAU * t + 1.2), 0);
  rig.turn(p, 'spine2', 0, 3.2 * power * sin(TAU * t + 2.0), 0);
  rig.turn(p, 'neck', 0, -3.5 * power * sin(TAU * t + 1.7), 0);
  rig.turn(p, 'head', 0, -2.4 * power * sin(TAU * t + 1.7), 0);
  [['L', 1], ['R', -1]].forEach(([s, q]) => {
    rig.turn(p, `fleg${s}`, 62, 0, q * 24);
    rig.turn(p, `fshin${s}`, 20, 0, 0);
    rig.turn(p, `ffoot${s}`, 34, 0, 0);
    rig.turn(p, `hleg${s}`, 58 + 5 * sin(TAU * t), 0, q * 20);
    rig.turn(p, `hshin${s}`, 24, 0, 0);
    rig.turn(p, `hfoot${s}`, 40, 0, 0);
  });
}

/** An otter in the water: a soft wave through back and tail while the feet paddle in turn. */
function otterBody(rig, p, t, power, dive = 0) {
  const w = (k) => sin(TAU * t - k);
  rig.turn(p, 'spine1', 4 * power * w(0), 0, 0);
  rig.turn(p, 'spine2', 4 * power * w(-0.6), 0, 0);
  // at the surface the head is held high; under water the neck is stretched out ahead
  rig.turn(p, 'neck0', -8 + 34 * dive, 0, 0);
  rig.turn(p, 'neck1', 16 * dive, 0, 0);
  rig.turn(p, 'head', -6 - 26 * dive, 0, 0);
  [6, 9, 12, 14].forEach((a, i) => rig.turn(p, `tail${i}`, a * power * w(0.8 + i * 0.7), 0, 0));
  ['L', 'R'].forEach((s, i) => {
    rig.turn(p, `arm${s}`, 48 + 18 * dive + 10 * w(i * PI) * (1 - dive), 0, 0);
    rig.turn(p, `forearm${s}`, 30, 0, 0);
    rig.turn(p, `thigh${s}`, 52 + 10 * dive + 14 * w(i * PI * (1 - dive)), 0, 0); // under water both feet kick together
    rig.turn(p, `foot${s}`, 30 * cos(TAU * t - i * PI), 0, 0);
  });
}

/** A rabbit in the water: the back low, the chin up and the ears folded down, while the feet paddle in turn like a dog's. sunk: 0 swims, 1 hangs still with only nose and eyes above the surface. */
function rabbitBody(rig, p, t, power, sunk) {
  const w = (k) => sin(TAU * t - k);
  rig.turn(p, 'spine0', -6 - 20 * sunk + 1.5 * power * w(0.4), 0, 2.5 * power * w(0));
  rig.turn(p, 'neck', -4 + 6 * sunk, 0, -2 * power * w(0));
  rig.turn(p, 'head', 4 - 2 * sunk, 0, 0);
  ['L', 'R'].forEach((s, i) => {
    const q = i ? -1 : 1;
    rig.turn(p, `arm${s}`, -8 + 26 * power * w(i * PI), 0, q * 6 * sunk);
    rig.turn(p, `forearm${s}`, -20 * power * Math.max(0, cos(TAU * t - i * PI)), 0, 0);
    rig.turn(p, `thigh${s}`, 34 + 30 * power * w((1 - i) * PI), 0, q * 8 * sunk);
    rig.turn(p, `shin${s}`, 26 + 26 * power * Math.max(0, cos(TAU * t - (1 - i) * PI)), 0, 0);
    rig.turn(p, `foot${s}`, 24 - 30 * power * cos(TAU * t - (1 - i) * PI), 0, 0);
    rig.turn(p, `ear${s}`, -52 - 18 * sunk, 0, -q * 8);
  });
}

/** A hammerhead with its jaws shut and a wave that runs from head to tail. ways: how far each part of its back points to the side, in degrees. The middle of the body stays where it is. */
function hammerBody(rig, ways, gape = 0) {
  const p = rig.pose();
  const { jaw, root } = rig.index;
  p[jaw].r.slerpQuaternions(rig.sample('idle', 0)[jaw].r, rig.rest[jaw].r, gape); // the model rests with its jaws open
  ways.forEach((a, i) => rig.turn(p, `spine${i}`, 0, a - (ways[i - 1] ?? 0), 0));
  p[root].t.x -= rig.at(p, 'spine4').x;
  return p;
}
/** power: how wide the tail swings. beats: how often in one round. sweep: how far the head swings by itself, once in a round. */
const hammerWave = (t, power, beats = 1, sweep = 0) => [2.4, 1.5, 1.2, 2, 4, 7.5, 12, 17, 23].map((a, i) => a * power * sin(TAU * t * beats - i * 0.52) + (i ? 0 : sweep * sin(TAU * t)));

/** Where the feet of a climbing bird hold the bark, in metres. */
const grip = (rig) => { const p = rig.pose(); return rig.at(p, 'footL').add(rig.at(p, 'footR')).multiplyScalar(0.5); };
/** A clip of a bird that was modelled on a piece of trunk: head up, back towards +z, and its feet at the origin, so the game can hang it on any trunk. */
const clings = (clip, from = 0, to = null, fps = 8) => ({
  seconds: 8,
  fps,
  loop: true,
  at(rig, t) {
    const p = rig.sample(clip, from + ((to ?? rig.clips[clip].seconds) - from) * t);
    p[0].r.copy(rig.rest[0].r);
    p[0].t.sub(grip(rig));
    return p;
  },
});
/** Folded wings swung out and spread: out = degrees about the axis that points away from the back, span and chord = how much longer and wider they get. */
function spread(rig, p, axis, up, span, chord) {
  ['wingL', 'wingR'].forEach((name) => {
    const q = Math.sign(rig.at(rig.pose(), name).x);
    if (axis === 'cling') { rig.turn(p, name, 0, -q * up, 0); rig.turn(p, name, 0, 0, q * 82); } else { rig.turn(p, name, 0, 0, q * up); rig.turn(p, name, 0, -q * 82, 0); }
    p[rig.index[name]].s.set(chord, axis === 'cling' ? span : 0.7, axis === 'cling' ? 0.7 : span);
  });
}

/** A cat's legs: upper bone, lower bone, foot. */
const LEGS = [['armL', 'forearmL', 'pawL'], ['armR', 'forearmR', 'pawR'], ['thighL', 'shinL', 'footL'], ['thighR', 'shinR', 'footR']];
const turnOf = (m) => new Quaternion().setFromRotationMatrix(m.clone().extractRotation(m));
/** Where the four feet are in a pose: each foot's joint and how it is turned. */
const feet = (rig, p) => { const w = rig.world(p); return LEGS.map(([, , foot]) => { const m = w[rig.index[foot]]; return { at: new Vector3().setFromMatrixPosition(m), turn: turnOf(m) }; }); };
/** Bends one leg so that its foot stands where it is told to. */
function reach(rig, p, [upper, lower, foot], { at, turn }) {
  const about = (name, q) => { const up = rig.parents[rig.index[name]]; const w = turnOf(rig.world(p)[up]); p[rig.index[name]].r.premultiply(w.clone().invert().multiply(q).multiply(w)); };
  const [s, e, h] = [upper, lower, foot].map((n) => rig.at(p, n));
  const [a, b] = [s.distanceTo(e), e.distanceTo(h)];
  const d = Math.min(s.distanceTo(at), (a + b) * 0.995);
  const [u, v] = [s.clone().sub(e), h.clone().sub(e)];
  const want = Math.acos(Math.min(1, Math.max(-1, (a * a + b * b - d * d) / (2 * a * b))));
  about(lower, new Quaternion().setFromAxisAngle(u.clone().cross(v).normalize(), want - u.angleTo(v)));
  about(upper, new Quaternion().setFromUnitVectors(rig.at(p, foot).sub(s).normalize(), at.clone().sub(s).normalize()));
  const w = turnOf(rig.world(p)[rig.index[lower]]);
  p[rig.index[foot]].r.copy(w.invert().multiply(turn));
}
/** The joints of a bison's legs from shoulder and hip down to the hoof. */
const HOOFED = ['L', 'R'].flatMap((s) => [[`fore${s}0`, `fore${s}1`, `fore${s}2`], [`hind${s}0`, `hind${s}1`, `hind${s}2`, `hind${s}3`]]);
const about = (rig, p, name, q) => { const w = turnOf(rig.world(p)[rig.parents[rig.index[name]]]); p[rig.index[name]].r.premultiply(w.clone().invert().multiply(q).multiply(w)); };
/** Turns a bone until the joint below it lies towards a spot. */
const aim = (rig, p, name, below, to) => { const s = rig.at(p, name); about(rig, p, name, new Quaternion().setFromUnitVectors(rig.at(p, below).sub(s).normalize(), to.clone().sub(s).normalize())); };
/** Turns a hoof: its toe down by so many degrees, whatever the leg does. */
const toe = (rig, p, name, down) => { const w = turnOf(rig.world(p)[rig.parents[rig.index[name]]]); p[rig.index[name]].r.copy(w.invert().multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), (down * PI) / 180))); };
/** Where a standing bison has its hoofs. */
const hoofs = (rig, p = rig.pose()) => HOOFED.map((l) => rig.at(p, l.at(-1)));
/** Bends the legs of a bison until its hoofs are where they should be. down: how far each toe points down. */
function step(rig, p, spots, down = [0, 0, 0, 0]) {
  HOOFED.forEach((leg, i) => {
    const [hip, hoof] = [leg[0], leg.at(-1)];
    const want = rig.at(p, hip).distanceTo(spots[i]);
    const rest = leg.slice(1, -1).map((n) => p[rig.index[n]].r.clone());
    const fold = (k) => { leg.slice(1, -1).forEach((n, j) => p[rig.index[n]].r.copy(rest[j])); if (leg.length < 4) rig.turn(p, leg[1], 100 * k, 0, 0); else { rig.turn(p, leg[1], 62 * k, 0, 0); rig.turn(p, leg[2], -74 * k, 0, 0); } return rig.at(p, hip).distanceTo(rig.at(p, hoof)); };
    let [a, b] = [-0.3, 1.5]; // stretched and folded
    for (let n = 0; n < 16; n += 1) { const m = (a + b) / 2; if (fold(m) > want) a = m; else b = m; }
    aim(rig, p, hip, hoof, spots[i]);
    toe(rig, p, hoof, down[i]);
  });
}
/** How high the belly of a standing bison or calf is. */
const belly = (rig) => { rig.belly ??= rig.mesh().reduce((low, part) => { const [P, J, W] = ['POSITION', 'JOINTS_0', 'WEIGHTS_0'].map((k) => part.getAttribute(k)); for (let i = 0; i < P.getCount(); i += 1) { const w = W.getElement(i, []); if (rig.names[J.getElement(i, [])[w.indexOf(Math.max(...w))]] === 'body') low = Math.min(low, new Vector3().fromArray(P.getElement(i, [])).applyMatrix4(rig.metres).y); } return low; }, 9); return rig.belly; }; // eslint-disable-line no-param-reassign
/** A bison that lies on its chest with its legs folded under it. low: 0 stands, 1 lies. It goes down on its knees first and comes up with its hind legs first. */
function bedded(rig, p, low) {
  const [front, back] = [ease(low / 0.55), ease((low - 0.4) / 0.6)];
  const up = belly(rig);
  const k = up / 0.64; // a calf is smaller
  p[rig.index.body].t.y -= up * (0.47 * front + 0.575 * back);
  rig.turn(p, 'body', 17 * front - 26 * back, 0, 6 * back);
  rig.turn(p, 'neck0', -13 * front + 12 * back, 0, 0);
  rig.turn(p, 'head', 6 * back, 0, 0);
  [34, 20, 12, 8].forEach((a, i) => rig.turn(p, `tail${i}`, a * back, 0, 0));
  const stood = rig.pose();
  // from each joint down: how high the next one lies in the end, how far to the side, and whether it lies ahead or behind
  const [FORE, HIND] = [[[0.09, 0.04, 1], [0.07, -0.06, -1]], [[0.25, 0.17, 1], [0.07, 0.03, -1], [0.06, -0.04, 1]]];
  HOOFED.forEach((leg, i) => {
    const fore = leg.length < 4;
    const much = fore ? front : back;
    (fore ? FORE : HIND).forEach(([y, x, ahead], j) => {
      const at = rig.at(p, leg[j]);
      const [down, side] = [at.y - y * k, (i < 2 ? x : -x) * k];
      const lie = new Vector3(at.x + side, y * k, at.z + ahead * Math.sqrt(Math.max(1e-4, at.distanceTo(rig.at(p, leg[j + 1])) ** 2 - down * down - side * side)));
      aim(rig, p, leg[j], leg[j + 1], rig.at(stood, leg[j + 1]).lerp(lie, much).add(new Vector3(0, fore && j ? 0.16 * k * sin(PI * much) : 0, 0)));
    });
    toe(rig, p, leg.at(-1), (fore ? 150 : -48) * much);
  });
}
/** The joints of a deer's legs from shoulder and hip down to the foot. */
const DEER = ['L', 'R'].flatMap((s) => [[`arm${s}`, `forearm${s}`, `cannon${s}`, `hoof${s}`], [`thigh${s}`, `shin${s}`, `hind${s}`, `heel${s}`]]);
/** Where a deer stands, all four feet square under it. */
const square = (rig) => { const p = rig.pose(); const at = DEER.map((l) => rig.at(p, l[3])); return at.map((v, i) => new Vector3(v.x, (at[i % 2].y + at[(i % 2) + 2].y) / 2, (at[i % 2].z + at[(i % 2) + 2].z) / 2 + (i < 2 ? 0.022 : -0.022) * deerSize(rig))); };
/** 1 for a grown Key deer, about half of that for its fawn: by the length of the back. */
const deerSize = (rig) => rig.at(rig.pose(), 'spine0').distanceTo(rig.at(rig.pose(), 'neck0')) / 0.5209;
/** Bends the legs of a deer until its feet are where they should be. down: how far each toe points down. */
function trot(rig, p, spots, down = [0, 0, 0, 0]) {
  DEER.forEach((leg, i) => {
    const want = rig.at(p, leg[0]).distanceTo(spots[i]);
    const rest = [1, 2].map((j) => p[rig.index[leg[j]]].r.clone());
    const fold = (k) => { [1, 2].forEach((j) => { p[rig.index[leg[j]]].r.copy(rest[j - 1]); rig.turn(p, leg[j], (i % 2 ? [62, -78] : [-42, 104])[j - 1] * k, 0, 0); }); return rig.at(p, leg[0]).distanceTo(rig.at(p, leg[3])); };
    let [a, b] = [-0.35, 1.45]; // stretched and folded
    for (let n = 0; n < 16; n += 1) { const m = (a + b) / 2; if (fold(m) > want) a = m; else b = m; }
    aim(rig, p, leg[0], leg[3], spots[i]);
    toe(rig, p, leg[3], down[i]);
  });
}
/** A deer on its chest with its legs folded under it. low: 0 stands, 1 lies. It kneels first, and comes up with its hind legs first. */
function couched(rig, p, low) {
  const [front, back] = [ease(low / 0.6), ease((low - 0.35) / 0.65)];
  const k = deerSize(rig);
  const legs = rig.at(rig.pose(), 'spine0').y / 0.59; // a fawn has long legs
  p[rig.index.spine0].t.y -= 0.375 * legs * back + 0.05 * legs * front * (1 - back);
  rig.turn(p, 'spine0', 33 * front * (1 - back) - 3 * back, 0, 0);
  rig.turn(p, 'neck0', -26 * front * (1 - back) - 4 * back, 0, 0);
  rig.turn(p, 'tail', 12 * back, 0, 0);
  const lying = p.map(({ t, r, s }) => ({ t: t.clone(), r: r.clone(), s: s.clone() }));
  trot(rig, p, square(rig));
  // from each joint down: how high the next one lies in the end, how far to the side, and whether it lies ahead or behind
  const LIE = [[[0.075, 0.012, -1], [0.040, 0.010, 1], [0.030, -0.022, -1]], [[0.135, 0.075, 1], [0.042, 0.020, -1], [0.030, -0.010, 1]]];
  DEER.forEach((leg, i) => {
    const much = i % 2 ? back : front;
    if (!much) return;
    LIE[i % 2].forEach(([y, x, ahead], j) => {
      const at = rig.at(lying, leg[j]);
      const [down, side] = [at.y - y * k, (i < 2 ? x : -x) * k];
      aim(rig, lying, leg[j], leg[j + 1], new Vector3(at.x + side, y * k, at.z + ahead * Math.sqrt(Math.max(1e-5, at.distanceTo(rig.at(lying, leg[j + 1])) ** 2 - down * down - side * side))));
    });
    toe(rig, lying, leg[3], i % 2 ? -62 : 168);
    leg.forEach((n) => p[rig.index[n]].r.slerp(lying[rig.index[n]].r, much));
  });
}
/** Where the ears of a deer point: 1 ahead, 0 as they stand, -1 back. */
const ears = (rig, p, left, right = left) => [['L', left, 1], ['R', right, -1]].forEach(([s, a, q]) => rig.turn(p, `ear${s}`, a < 0 ? 46 * a : 10 * a, -q * (a > 0 ? 34 : 52) * a, 0));
/** Bends the legs so that the feet stand where they are told to, however low the body is. */
const stand = (rig, p, spots) => LEGS.forEach((leg, i) => reach(rig, p, leg, spots[i]));
/** A cat with its belly near the ground, made from another pose of the same cat, whose toes stay where they are. low: 0 to 1. */
function creep(rig, p, low) {
  const spots = feet(rig, p);
  const flat = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -0.5 * low);
  [2, 3].forEach((i) => { // the heels come down and back, so the knees do not rise above the back
    const toe = new Vector3(0, -0.17, 0.05).applyQuaternion(spots[i].turn);
    spots[i].at.add(toe).sub(toe.applyQuaternion(flat));
    spots[i].at.x *= 1 + 0.35 * low;
    spots[i].turn.premultiply(flat);
  });
  p[rig.index.spine0].t.y -= 0.155 * low;
  rig.turn(p, 'spine1', 4 * low, 0, 0); // the shoulders sink deepest
  rig.turn(p, 'neck', 27 * low, 0, 0);
  rig.turn(p, 'head', -31 * low, 0, 0);
  rig.turn(p, 'tail0', 27 * low, 0, 0);
  rig.turn(p, 'tail1', 3 * low, 0, 0);
  rig.turn(p, 'tail2', -10 * low, 0, 0);
  rig.turn(p, 'tail3', -8 * low, 0, 0);
  stand(rig, p, spots);
}
/** A turn about the axes of the whole animal, in degrees. */
const spun = (x, y, z) => new Quaternion().setFromEuler(new Euler((x * PI) / 180, (y * PI) / 180, (z * PI) / 180));
/** A bear on a trunk 0.64 m thick, which lies under its belly here: every paw is laid against the bark. steps: per leg how far ahead it reaches and how far it is lifted. */
function hug(rig, p, steps, sway = 0, breath = 0) {
  const [r, turn] = [0.32, feet(rig, p).map((f) => f.turn)];
  p[rig.index.spine0].t.y -= 0.30 - breath;
  p[rig.index.spine0].t.z -= 0.02;
  rig.turn(p, 'spine0', -3, sway, 0);
  const spots = steps.map(([ahead, up], i) => {
    const q = i % 2 ? -1 : 1;
    const a = i < 2 ? 0.80 : 0.72;
    const out = r + (i < 2 ? 0.10 : 0.09) + 0.07 * up;
    return { at: new Vector3(q * sin(a) * out, cos(a) * out - r, (i < 2 ? 0.60 : -0.42) + ahead), turn: turn[i].clone().premultiply(spun(i < 2 ? -30 : 24, 0, q * -46)) };
  });
  stand(rig, p, spots);
}
/** A bear on its hind legs, tilted back by some degrees; the forelegs hang. */
function upright(rig, p, tilt, up = 0, sway = 0) {
  const spots = feet(rig, rig.pose());
  const hip = p[rig.index.spine0];
  hip.t.y += up - 0.03;
  hip.t.z -= 0.06;
  rig.turn(p, 'spine0', -tilt, 0, sway);
  rig.turn(p, 'spine1', 6, 0, 0);
  ['L', 'R'].forEach((s, i) => { rig.turn(p, `arm${s}`, tilt - 30, 0, (i ? 1 : -1) * 4); rig.turn(p, `forearm${s}`, -14, 0, 0); rig.turn(p, `paw${s}`, 34, 0, 0); });
  const arms = feet(rig, p);
  [1, -1].forEach((q, i) => { spots[i + 2].at.set(q * 0.16, 0.11, -0.46 + i * 0.05); });
  stand(rig, p, [arms[0], arms[1], spots[2], spots[3]]);
}
/** A cub's body made from its mother's: a big head and ears on a short body with short, thick legs. name: her movement, or a clip of the model with its length. */
const cub = (name, more = {}) => ({
  get seconds() { return more.seconds ?? MOVES[name].seconds; },
  get fps() { return more.fps ?? MOVES[name].fps; },
  get speed() { return more.speed ?? MOVES[name]?.speed; },
  at(rig, t) {
    const p = MOVES[name]?.at(rig, t) ?? rig.sample(name, t * rig.clips[name].seconds);
    const low = () => feet(rig, p).reduce((sum, { at }) => sum + at.y / 4, 0);
    const was = low();
    p[rig.index.head].s.multiply(new Vector3(1.34, 1.34, 1.16));
    ['spine1', 'spine2'].forEach((n) => { p[rig.index[n]].t.z *= 0.8; });
    ['L', 'R'].forEach((s) => { p[rig.index[`ear${s}`]].s.multiplyScalar(1.25); p[rig.index[`arm${s}`]].s.multiply(new Vector3(1.12, 0.84, 1.12)); p[rig.index[`thigh${s}`]].s.multiply(new Vector3(1.05, 0.84, 1.05)); });
    p[rig.index.spine0].t.y -= low() - was;
    return p;
  },
});
/** Both front flippers of a sea turtle: up lifts them, back sweeps them along the shell, twist turns the blade. */
function flippers(rig, p, up, back, twist = 0, bend = 0, lean = 0) {
  [['L', 1], ['R', -1]].forEach(([s, q]) => {
    const [u, b] = [up + q * lean, back];
    rig.turn(p, `arm${s}`, twist, q * b, q * u);
    rig.turn(p, `hand${s}`, 0, q * bend, q * u * 0.35);
    rig.turn(p, `tip${s}`, 0, q * bend * 0.6, q * u * 0.25);
  });
}
/** A manatee: the chain of bones begins at the head, so whatever the head does is taken back behind it, and the trunk stays where it is.
 * nod, turn: the head down, and to the left; arch: head and tail sink below the back; tail: the paddle up; flips: per flipper [forward, inward, bend of the hand]. */
function cow(rig, p, { nod = 0, turn = 0, arch = 0, tail = 0, flips = [[0, 0, 0], [0, 0, 0]] }) {
  const mid = rig.at(p, 'spine4');
  rig.turn(p, 'spine0', nod + arch, turn, 0);
  rig.turn(p, 'spine1', -nod * 0.55 - arch * 0.4, -turn * 0.5, 0);
  rig.turn(p, 'spine2', -nod * 0.45 - arch * 0.3, -turn * 0.5, 0);
  rig.turn(p, 'spine3', -arch * 0.3, 0, 0);
  [5, 6, 7, 8].forEach((k, i) => rig.turn(p, `spine${k}`, tail * [0.15, 0.2, 0.3, 0.35][i] - arch * 0.3, 0, 0));
  ['L', 'R'].forEach((s, i) => {
    const [ahead, inward, hand] = flips[i];
    rig.turn(p, `flip${s}`, -ahead, 0, (i ? 1 : -1) * inward);
    rig.turn(p, `hand${s}`, -hand, 0, (i ? 1 : -1) * hand * 0.4);
  });
  p[0].t.add(mid.sub(rig.at(p, 'spine4')));
}
/** The two halves of the upper lip open, close and roll the food in. open: 0 to 1. */
function lips(rig, p, open, jaw = open * 12) {
  rig.turn(p, 'padL', -8 * open, 30 * open, 0);
  rig.turn(p, 'padR', -8 * open, -30 * open, 0);
  rig.turn(p, 'jaw', jaw, 0, 0);
}
/** One moment in the beat of a dragonfly's four wings. up: how far they swing. ahead: how much earlier the hind pair beats (half a beat ahead when it hovers). lift: where they stand between up and down. */
function four(rig, p, beat, { up = 32, ahead = 0.25, lift = 6, twist = 16 } = {}) {
  [['fore', 0], ['hind', ahead]].forEach(([pair, lag]) => [['L', 1], ['R', -1]].forEach(([s, q]) => {
    const a = TAU * (beat + lag);
    rig.turn(p, `${pair}${s}`, twist * cos(a), 0, q * (lift + up * sin(a)));
  }));
}
/** The legs of a dragonfly out of its own meal (second s of the model's clip): 1.0 held forward as a basket, later at the mouth. */
function basket(rig, p, s, k = 1) {
  const eat = rig.sample('eat', s);
  rig.names.forEach((n, i) => { if (/^(leg|shin)/.test(n)) p[i].r.slerp(eat[i].r, k); });
  return eat;
}
/** A dragonfly holds on below, it does not stand: head up, belly to the stem, and the stem at the origin between its feet. */
function hangs(rig, tilt = 66) {
  const p = rig.pose();
  ['L', 'R'].forEach((s) => { const q = s === 'L' ? 1 : -1; [[-48, 10], [-22, 4], [8, -4]].forEach(([x, z], i) => { rig.turn(p, `leg${s}${i}`, x, 0, q * z); rig.turn(p, `shin${s}${i}`, 14, 0, -q * 8); }); });
  rig.turn(p, 'root', -tilt, 0, 0);
  p[0].t.sub(rig.at(p, 'legL1').add(rig.at(p, 'legR1')).multiplyScalar(0.5)).add(new Vector3(0, 0, -0.007));
  return p;
}
const nods = (rig, p, t, much = 1) => { rig.turn(p, 'head', 0, much * track(t, [0.1, 0], [0.14, 24], [0.3, 24], [0.34, 0], [0.6, 0], [0.65, -28], [0.8, -28], [0.85, 0]), 0); [0, 1, 2].forEach((i) => rig.turn(p, `ab${i}`, much * 1.6 * sin(TAU * t * 3 - i * 0.6), 0, 0)); };
// ---- the crane ----
/** The model's own way down to the ground, 0 upright, 1 with the bill in the grass. Its feet stay where they are. */
const stoop = (rig, k) => rig.sample('eat', 0.25 + 0.8 * k);
/** The neck as tall as it goes. */
function tall(rig, p, k) { [[0, -7], [1, -5], [2, -2], [3, 3], [4, 5], [5, 4], [6, 3], [7, 0]].forEach(([i, x]) => rig.turn(p, `neck${i}`, x * k, 0, 0)); }
/** The neck drawn into an S, the bill level and pointed ahead. */
function draw(rig, p, k) { [[0, 34], [1, 16], [2, -10], [3, -30], [4, -26], [5, -6], [6, 14], [7, 14]].forEach(([i, x]) => rig.turn(p, `neck${i}`, x * k, 0, 0)); }
/** Open wings. open: 0 folded, 1 spread. lift: how high they are held, hand: the outer half against it, fold: how far elbow and wrist are bent, twist: front edge down (+) or up. */
function wings(rig, p, open, { lift = 0, hand = 0, fold = 0, twist = 0 }) {
  [['L', 1], ['R', -1]].forEach(([s, q]) => {
    p[rig.index[`wing${s}`]].s.setScalar(Math.max(0.01, 1 - 1.25 * open));
    p[rig.index[`open${s}0`]].s.setScalar(Math.max(0.01, open));
    rig.turn(p, `open${s}0`, twist, q * 46 * fold, q * lift);
    rig.turn(p, `open${s}1`, 0, -q * 104 * fold, q * hand * 0.4);
    rig.turn(p, `open${s}2`, 0, q * 116 * fold, q * hand);
  });
}
/** Bends the legs so that the feet stay on the ground under a body that has moved. tilt: how far the body leans forward. */
function plant(rig, p, tilt = 0) {
  const rest = rig.pose();
  const RAD = PI / 180;
  ['L', 'R'].forEach((s) => {
    const [h0, k0, a0] = ['leg', 'shin', 'foot'].map((n) => rig.at(rest, `${n}${s}`));
    const h = rig.at(p, `leg${s}`);
    const flat = (v) => Math.atan2(v.z, -v.y);
    const [up, down, whole] = [k0.clone().sub(h0), a0.clone().sub(k0), a0.clone().sub(h)];
    const [a, b, d] = [Math.hypot(up.y, up.z), Math.hypot(down.y, down.z), Math.min(Math.hypot(whole.y, whole.z), 0.9995 * (Math.hypot(up.y, up.z) + Math.hypot(down.y, down.z)))];
    const bend = Math.acos(Math.min(1, Math.max(-1, (a * a + d * d - b * b) / (2 * a * d)))); // the joint in the middle of a bird's leg points back
    const thigh = flat(whole) - bend;
    const knee = h.clone(); knee.y -= a * cos(thigh); knee.z += a * sin(thigh);
    const shank = Math.atan2(a0.z - knee.z, knee.y - a0.y);
    const one = -(thigh - flat(up)) / RAD;
    const two = -(shank - flat(down)) / RAD;
    rig.turn(p, `leg${s}`, one - tilt, 0, 0);
    rig.turn(p, `shin${s}`, two - one, 0, 0);
    rig.turn(p, `foot${s}`, -two, 0, 0);
  });
}
/** Legs that hang loose in the air. */
function dangle(rig, p, k, tilt) { ['L', 'R'].forEach((s, i) => { rig.turn(p, `leg${s}`, 14 * k - tilt * 0.6 + 8 * i * k, 0, 0); rig.turn(p, `shin${s}`, (-26 - 16 * i) * k, 0, 0); rig.turn(p, `foot${s}`, 46 * k, 0, 0); }); }
/** One call or two, with the head thrown up. back: how far. notes: from when to when the bill is open. */
function bugle(rig, t, back, notes) {
  const p = rig.sample('idle', 0);
  const up = track(t, [0, 0], [0.16, 1], [0.78, 1], [1, 0]);
  const note = notes.reduce((most, [a, b]) => Math.max(most, track(t, [a - 0.03, 0], [a, 1], [b, 0.8], [b + 0.05, 0])), 0);
  tall(rig, p, up);
  rig.turn(p, 'body', -5 * up, 0, 0);
  plant(rig, p, -5 * up);
  rig.turn(p, 'neck7', -12 * back * up, 0, 0);
  rig.turn(p, 'head', (-14 - 40 * back) * up - 7 * note + 1.6 * note * sin(TAU * t * 14), 0, 0);
  rig.turn(p, 'jaw', 17 * note, 0, 0);
  return p;
}
function threat(rig, p, t, sway) {
  const w = sin(TAU * t);
  draw(rig, p, 1);
  rig.turn(p, 'neck0', 3 * w * sway, 5 * w * sway, 0);
  rig.turn(p, 'head', 10, 0, 0);
  rig.turn(p, 'jaw', 13 + 5 * w, 0, 0);
  rig.turn(p, 'tail', -14, 0, 0);
  wings(rig, p, 1, { lift: -4 + 5 * w * sway, hand: -16 + 4 * sin(TAU * t - 0.7), fold: 0.05, twist: -46 });
  return p;
}

/** The osprey's legs from another moment of its hunt: both feet around a fish, one ahead of the other, or tucked away (null). */
function claws(rig, p, second) {
  const from = second === null ? rig.rest : rig.sample('eat', second);
  rig.names.forEach((n, i) => { if (/^(thigh|shin|foot|toes|hal)/.test(n)) p[i].r.copy(from[i].r); });
  return p;
}
/** A moment of the osprey's own film without the path of its body, because the game moves the bird. */
const osprey = (rig, clip, second) => { const p = rig.sample(clip, second); p[rig.index.body].t.copy(rig.rest[rig.index.body].t); return p; };
/** One wing beat out of the film, which closes into a loop. */
const beatOf = (clip, from, to, legs) => ({ seconds: to - from, fps: 40, loop: true, at(rig, t) { const p = osprey(rig, clip, from + (to - from) * t); return legs === undefined ? p : claws(rig, p, legs); } });

/** A gopher tortoise: where its feet stand (x to the side, y, z ahead) and how each is turned (nods down, points outward). front, hind: [left, right]. pull: how far the head is drawn in (0 to 1). fold: how far the elbows are turned in before the head (degrees). */
function tortoise(rig, p, { front, hind, low = 0, tilt = [0, 0, 0], pull = 0, nod = 0, look = 0, fold = 0 }) {
  const ground = rig.pose();
  p[rig.index.body].t.y -= low;
  rig.turn(p, 'body', ...tilt);
  [['neck0', 0.044], ['neck1', 0.026], ['head', 0.026]].forEach(([n, z]) => { p[rig.index[n]].t.z -= z * pull; });
  rig.turn(p, 'neck0', nod, look, 0);
  rig.turn(p, 'head', -nod * 0.8, look * 0.5, 0);
  [[front, 'f'], [hind, 'h']].forEach(([list, k]) => ['L', 'R'].forEach((s, i) => {
    const q = i ? -1 : 1;
    if (k === 'f') rig.turn(p, `fleg${s}`, 0, -q * fold, 0);
    const [x, y, z, toes = 0, out = 0] = list[i];
    const turn = new Quaternion().setFromEuler(new Euler((toes * PI) / 180, (q * out * PI) / 180, 0, 'YXZ')).multiply(turnOf(rig.world(ground)[rig.index[`${k}foot${s}`]]));
    reach(rig, p, [`${k}leg${s}`, `${k}shin${s}`, `${k}foot${s}`], { at: new Vector3(q * x, y, z), turn });
  }));
  return p;
}
const FORE = [0.103, 0.034, 0.128];
const REAR = [0.082, 0.024, -0.100];
/** Its walk: one leg after the other, the shell rolling over the feet that stand. long: how far a foot goes on the ground (m). high: how far it lifts itself. */
function plod(rig, t, { long, high, stretch }) {
  const step = (lag, [x, y, z]) => {
    const u = (t + lag) % 1;
    const [on, off] = [u / 0.68, (u - 0.68) / 0.32];
    return u < 0.68 ? [x, y, z + long * (0.5 - on), 10 * Math.max(0, on * 2 - 1), 0] : [x + 0.008 * sin(PI * off), y + 0.026 * sin(PI * off), z + long * (ease(off) - 0.5), 34 * sin(PI * off), 0];
  };
  const w = sin(TAU * t);
  return tortoise(rig, rig.pose(), {
    front: [step(0, [FORE[0], FORE[1], 0.092]), step(0.5, [FORE[0], FORE[1], 0.092])], hind: [step(0.58, [REAR[0], REAR[1], -0.092]), step(0.08, [REAR[0], REAR[1], -0.092])], low: -high - 0.003 * cos(2 * TAU * t), tilt: [-1.5, 2.6 * w, 3 * cos(TAU * t)], nod: 5 * stretch + 2 * sin(2 * TAU * t), look: -2.6 * w, pull: -0.35 * stretch,
  });
}

/** An owl's open wings: how high arm, elbow and hand stand, and how far they are drawn back. */
const owlWings = (rig, p, arm, elbow, hand, back = 0) => [['L', 1], ['R', -1]].forEach(([s, q]) => { rig.turn(p, `wing${s}0`, 0, q * back, q * arm); rig.turn(p, `wing${s}1`, 0, q * back * 0.6, q * elbow); rig.turn(p, `wing${s}2`, 0, q * back * 0.6, q * hand); });
/** One beat of its wings: a slow, deep stroke down, then the hand folds and the wing comes up. */
function owlBeat(rig, p, t, much = 1) {
  const beat = (v) => { const u = ((v % 1) + 1) % 1; return u < 0.55 ? [cos((PI * u) / 0.55), 0] : [-cos((PI * (u - 0.55)) / 0.45), sin((PI * (u - 0.55)) / 0.45) ** 2]; };
  const [a, b, c] = [beat(t), beat(t - 0.06), beat(t - 0.12)];
  const pull = sin(TAU * (t - 0.02)) * much;
  [['L', 1], ['R', -1]].forEach(([s, q]) => {
    rig.turn(p, `wing${s}0`, 7 * pull, 0, q * (7 + 34 * much * a[0]));
    rig.turn(p, `wing${s}1`, 4 * pull, -q * 9 * b[1], q * (-4 + 8 * much * b[0] - 10 * b[1]));
    rig.turn(p, `wing${s}2`, 3 * pull, q * 26 * c[1], q * (-9 + 13 * much * c[0] - 18 * c[1]));
  });
  const lift = sin(TAU * (t - 0.3)) * much;
  p[rig.index.body].t.y += 0.012 * lift;
  rig.turn(p, 'body', -1.6 * lift);
  rig.turn(p, 'head', 1.6 * lift);
  return p;
}
/** Its eyelids: 0 open, 1 shut. The young have none. */
const owlLids = (rig, p, k) => ['lidL', 'lidR'].forEach((n) => { if (has(rig, n)) p[rig.index[n]].s.setScalar(0.72 + 0.28 * k); });
/** Its legs from under the tail (0) to stretched out in front (1), claws open (0) or shut (1). */
function owlFeet(rig, p, k, shut) {
  ['L', 'R'].forEach((s, i) => { rig.turn(p, `thigh${s}`, -128 * k, 0, (i ? 1 : -1) * 6 * k); rig.turn(p, `shin${s}`, 22 * k); rig.turn(p, `foot${s}`, -52 * k + 30 * shut); rig.turn(p, `toes${s}`, -40 * k + 62 * shut); });
  return p;
}
const OWL_NOTES = [0.055, 0.16, 0.277, 0.335, 0.515, 0.605, 0.705, 0.785]; // when the notes begin in game/data/sounds/barred_owl.mp3, as shares of three seconds

const max0 = (x) => Math.max(0, x);
const batEars = (rig, p, l, r) => { rig.turn(p, 'earL', -l, 0, -l * 0.5); rig.turn(p, 'earR', -r, 0, r * 0.5); };
/** Opens both wings of a bat, or one, away from how they are held in flight. lift: up, sweep: back at the shoulder, elbow, hand: the same at the next joints, tip: how the hand bends up. */
function batWings(rig, p, { side = null, lift = 0, sweep = 0, elbow = 0, hand = 0, tip = 0 }) {
  [['L', 1], ['R', -1]].forEach(([s, q]) => {
    if (side && s !== side) return;
    rig.turn(p, `wing${s}0`, 0, q * sweep, q * lift);
    rig.turn(p, `wing${s}1`, 0, q * elbow, q * tip * 0.3);
    rig.turn(p, `wing${s}2`, 0, q * hand, q * tip);
    rig.turn(p, `wing${s}3`, 0, q * hand * 0.12, q * tip * 0.6);
  });
}
/** Folds a wing, k from 0 (open) to 1: the forearm along the body, the hand back along the forearm, and the skin in narrow pleats. swing, lift: of the shoulder, for a walk on the wrists. */
function batFold(rig, p, s, k, swing = 0, lift = 0) {
  const q = s === 'L' ? 1 : -1;
  rig.turn(p, `wing${s}0`, 0, q * (34 * k) + swing * q, q * (-30 * k + lift));
  rig.turn(p, `wing${s}1`, 0, q * -98 * k, 0);
  rig.turn(p, `wing${s}2`, 0, q * 158 * k, 0);
  rig.turn(p, `wing${s}3`, 0, q * 14 * k, 0);
  p[rig.index[`wing${s}1`]].s.z *= 1 - 0.55 * k;
}
/** Head down at a board, belly to the wood, the wings folded. */
function batBed(rig, l = 1, r = 1) { const p = rig.pose(); rig.turn(p, 'root', 90, 0, 0); rig.turn(p, 'head', -24, 0, 0); batFold(rig, p, 'L', l); batFold(rig, p, 'R', r); return p; }

/** A fiddler crab stands up on its legs or sits low: the body moves by up (metres) and leans to its left (degrees), the feet stay where they are. */
function crab(rig, p, up = 0, lean = 0) {
  const root = p[rig.index.root];
  root.t.y += up;
  if (lean) rig.turn(p, 'root', 0, 0, lean);
  [['L', 1], ['R', -1]].forEach(([s, q]) => [0, 1, 2, 3].forEach((i) => rig.turn(p, `leg${s}${i}_0`, 0, 0, -q * (Math.atan(up / 0.015) * 180) / PI - lean)));
  return p;
}
/** A female has two small claws. */
const she = (rig, p) => { p[rig.index.bigarm0].s.multiplyScalar(0.45); return p; };
/** At rest: the eyes on their stalks look about, the small claw plucks at the mouth now and then. */
function crabRest(rig, t) {
  const p = crab(rig, rig.pose(), 0.0003 * sin(TAU * t * 3));
  [['L', 1], ['R', -1]].forEach(([s, q]) => { rig.turn(p, `eye${s}`, 9 * track(t, [0, 0], [0.12, 1], [0.3, 1], [0.38, 0], [0.7, 0], [0.76, -0.7], [0.92, 0]), 0, q * 5 * sin(TAU * t * 2)); rig.turn(p, `feeler${s}`, 10 * sin(TAU * t * 9), 0, 0); });
  const pluck = track(t, [0.42, 0], [0.5, 1], [0.58, 0.2], [0.64, 1], [0.72, 0]);
  rig.turn(p, 'smallarm1', -10 * pluck, 14 * pluck, 0);
  return p;
}

const MOVES = {
  // ---- a dragonfly ----
  darnerFly: { seconds: 1 / 30, fps: 300, loop: true, beats: 1, at(rig, t) { const p = rig.pose(); four(rig, p, t, { up: 30 }); return p; } },
  darnerHover: { seconds: 1 / 30, fps: 300, loop: true, beats: 1, at(rig, t) { const p = rig.pose(); rig.turn(p, 'root', -9, 0, 0); four(rig, p, t, { up: 36, ahead: 0.5, twist: 24 }); return p; } },
  darnerDash: { seconds: 1 / 36, fps: 360, loop: true, beats: 1, at(rig, t) { const p = rig.pose(); rig.turn(p, 'root', 5, 0, 0); four(rig, p, t, { up: 40, ahead: 0.12, twist: 20 }); return p; } },
  darnerCatch: {
    seconds: 0.3,
    fps: 210,
    beats: 9,
    at(rig, t) { const p = rig.pose(); basket(rig, p, 1.0, track(t, [0, 0], [0.22, 1], [0.8, 1], [1, 0.7])); rig.turn(p, 'root', track(t, [0, 0], [0.3, -20], [0.7, -10], [1, 0]), 0, 0); four(rig, p, t * 9, { up: 36 }); return p; },
  },
  darnerEat: {
    seconds: 0.6,
    fps: 150,
    loop: true,
    beats: 18,
    at(rig, t) { const p = rig.pose(); basket(rig, p, 2.5); rig.turn(p, 'head', 10 + 7 * sin(TAU * t * 2), 5 * sin(TAU * t), 0); rig.turn(p, 'lip', 9 + 9 * sin(TAU * t * 3), 0, 0); four(rig, p, t * 18, { up: 30 }); return p; },
  },
  darnerHang: { seconds: 6, fps: 6, loop: true, at(rig, t) { const p = hangs(rig); nods(rig, p, t); return p; } },
  // ---- a bat: at the wood head down, belly to the board; in the air on long, narrow wings ----
  batHang: { seconds: 5, fps: 6, loop: true, at(rig, t) { const p = batBed(rig); rig.turn(p, 'head', 3 * sin(TAU * t), 5 * sin(TAU * t * 2), 0); batEars(rig, p, 14 * max0(sin(TAU * t * 3)) ** 6, 10 * max0(sin(TAU * t * 2 + 1)) ** 6); return p; } },
  /** Deep asleep: the ears lie down, and only the breath moves. */
  batSleep: { seconds: 4, fps: 6, loop: true, at(rig, t) { const p = batBed(rig); rig.turn(p, 'head', 16 + 1.5 * sin(TAU * t), 0, 0); rig.turn(p, 'root', 1.2 * sin(TAU * t), 0, 0); batEars(rig, p, 38, 38); return p; } },
  /** Awake: one long wing is stretched out along the board, then the other, and a yawn. */
  batWake: {
    seconds: 4.2,
    fps: 14,
    at(rig, t) {
      const p = batBed(rig, track(t, [0.05, 1], [0.22, 0.25], [0.34, 0.25], [0.46, 1]), track(t, [0.4, 1], [0.58, 0.25], [0.68, 0.25], [0.82, 1]));
      const yawn = track(t, [0.7, 0], [0.8, 1], [0.88, 1], [0.95, 0]);
      rig.turn(p, 'head', -18 * yawn, 16 * track(t, [0, 0], [0.22, -1], [0.4, 0], [0.6, 1], [0.72, 0]), 0);
      rig.turn(p, 'jaw', 34 * yawn, 0, 0);
      batEars(rig, p, 22 * yawn, 22 * yawn);
      return p;
    },
  },
  /** Wriggles up between two boards: hips and shoulders in turn, and the wrists push. */
  batSqueeze: { seconds: 0.7, fps: 20, loop: true, at(rig, t) { const p = batBed(rig, 1 - 0.1 * max0(sin(TAU * t)), 1 - 0.1 * max0(-sin(TAU * t))); const w = sin(TAU * t); rig.turn(p, 'body', 0, 9 * w, 0); rig.turn(p, 'head', -6, -14 * w, 0); rig.turn(p, 'tail0', 0, -10 * w, 0); return p; } },
  /** On the ground it walks on folded wings: wrist after wrist, the belly low. */
  batCrawl: {
    seconds: 0.6,
    fps: 24,
    loop: true,
    at(rig, t) {
      const p = rig.pose();
      const w = sin(TAU * t);
      p[rig.index.root].t.y += 0.014;
      rig.turn(p, 'root', -9, 4 * w, 0);
      rig.turn(p, 'head', -4, -6 * w, 0);
      rig.turn(p, 'tail0', 10, -8 * w, 0);
      batFold(rig, p, 'L', 0.92, 13 * w, -16 + 10 * max0(cos(TAU * t)));
      batFold(rig, p, 'R', 0.92, -13 * w, -16 + 10 * max0(-cos(TAU * t)));
      return p;
    },
  },
  /** Wings held still and a little raised, only the tips feel the air. */
  batGlide: { seconds: 1.2, fps: 12, loop: true, at(rig, t) { const p = rig.pose(); batWings(rig, p, { lift: 9 + 2 * sin(TAU * t), sweep: 6, tip: -10 + 3 * sin(TAU * t + 1) }); rig.turn(p, 'tail0', 3 * sin(TAU * t), 0, 0); return p; } },
  /** Straight down: the wings half closed, the hands swept back, the ears flat. */
  batDive: { seconds: 0.5, fps: 20, loop: true, at(rig, t) { const p = rig.pose(); batWings(rig, p, { lift: 6, sweep: 24, elbow: -46, hand: 88, tip: 2 * sin(TAU * t) }); rig.turn(p, 'head', -8, 0, 0); batEars(rig, p, 26, 26); return p; } },
  /** One wing sweeps the insect in, the tail skin catches it like a bag, and the head goes down to it. All of it between two wing beats. */
  batScoop: {
    seconds: 0.5,
    fps: 44,
    at(rig, t) {
      const p = rig.pose();
      const reach = track(t, [0, 0], [0.24, 1], [0.44, 0.55], [0.66, 0]);
      const bag = track(t, [0.08, 0], [0.34, 1], [0.68, 1], [0.94, 0]);
      const bite = track(t, [0.36, 0], [0.56, 1], [0.70, 1], [0.88, 0]);
      const beat = track(t, [0.62, 0], [0.80, 1], [1, 0]);
      rig.turn(p, 'root', -32 * bag, 0, 9 * reach);
      rig.turn(p, 'body', 18 * bite, 0, 0);
      rig.turn(p, 'head', 52 * bite, 0, 0);
      rig.turn(p, 'jaw', 30 * track(t, [0.30, 0], [0.48, 1], [0.58, 0], [0.66, 0.6], [0.74, 0], [0.82, 0.5], [0.9, 0]), 0, 0);
      ['tail0', 'tail1', 'tail2'].forEach((k, i) => rig.turn(p, k, -[66, 46, 26][i] * bag, 0, 0));
      batWings(rig, p, { side: 'R', lift: -46 * reach + 26 * bag * (1 - reach) - 34 * beat, sweep: -34 * reach, elbow: 26 * reach, hand: 30 * reach, tip: -18 * reach });
      batWings(rig, p, { side: 'L', lift: 34 * reach + 18 * bag * (1 - reach) - 34 * beat, sweep: 10 * reach, tip: 14 * reach });
      return p;
    },
  },
  /** Skims the water: wings high and beating short, head low, mouth open. */
  batDrink: {
    seconds: 0.4,
    fps: 40,
    loop: true,
    beats: 4,
    at(rig, t) { const p = rig.pose(); const w = sin(TAU * t * 4); batWings(rig, p, { lift: 30 + 14 * w, sweep: 4, tip: -8 - 12 * cos(TAU * t * 4) }); rig.turn(p, 'root', 4, 0, 0); rig.turn(p, 'head', 20, 0, 0); rig.turn(p, 'jaw', 26 + 6 * sin(TAU * t * 2), 0, 0); rig.turn(p, 'tail0', 10, 0, 0); return p; },
  },
  darnerShiver: { seconds: 0.2, fps: 120, loop: true, beats: 5, at(rig, t) { const p = hangs(rig); four(rig, p, t * 5, { up: 7, ahead: 0.5, twist: 4, lift: 9 }); return p; } },
  darnerLay: {
    seconds: 1.6,
    fps: 10,
    loop: true,
    at(rig, t) { const p = hangs(rig, 74); [16, 20, 18].forEach((a, i) => rig.turn(p, `ab${i}`, -a - 5 * sin(TAU * t - i * 0.5), 0, 0)); return p; },
  },

  gatorSwim: { seconds: 1.5, fps: 20, loop: true, at(rig, t) { const p = rig.pose(); gatorBody(rig, p, t, 1); return p; } },
  gatorFloat: { seconds: 5, fps: 6, loop: true, at(rig, t) { const p = rig.pose(); gatorBody(rig, p, t, 0.32); [['L', 1], ['R', -1]].forEach(([s, q]) => { rig.turn(p, `fleg${s}`, -36, 0, q * 22); rig.turn(p, `hleg${s}`, -30, 0, q * 18); }); return p; } },
  gatorBite: {
    seconds: 0.72,
    fps: 40,
    at(rig, t) {
      const p = rig.pose();
      const lift = track(t, [0, 0], [0.24, 1], [0.38, 0.1], [0.6, 0.5], [1, 0]);
      const gape = track(t, [0, 0], [0.26, 38], [0.40, 0], [0.62, 7], [0.72, 0], [1, 0]);
      const side = track(t, [0, 0], [0.42, 0], [0.56, 15], [0.72, -12], [0.86, 5], [1, 0]);
      rig.turn(p, 'spine2', -4 * lift, side * 0.35, 0);
      rig.turn(p, 'neck', -9 * lift, side * 0.6, 0);
      rig.turn(p, 'head', -13 * lift - gape * 0.18, side * 0.5, side * 0.4);
      rig.turn(p, 'jaw', gape, 0, 0);
      [6, 9, 11, 12, 12].forEach((a, i) => rig.turn(p, `tail${i}`, 0, a * sin(TAU * t * 1.2 - i * 0.7) * (1 - t), 0));
      return p;
    },
  },
  /** Head and tail raised, throat full: the bellow of a courting alligator. */
  gatorBellow: {
    seconds: 4,
    fps: 16,
    at(rig, t) {
      const p = rig.pose();
      const up = track(t, [0, 0], [0.22, 1], [0.8, 1], [1, 0]);
      const roar = track(t, [0, 0], [0.3, 0], [0.38, 1], [0.7, 1], [0.8, 0], [1, 0]);
      const shake = roar * sin(TAU * t * 26) * 0.7;
      rig.turn(p, 'neck', -17 * up + shake, 0, 0);
      rig.turn(p, 'head', -17 * up - shake * 0.6, 0, 0);
      rig.turn(p, 'jaw', 7 * roar + 2 * up, 0, 0);
      if (has(rig, 'throat')) rig.turn(p, 'throat', 9 * up + 4 * roar, 0, 0);
      [9, 8, 7, 6, 5].forEach((a, i) => rig.turn(p, `tail${i}`, a * up, 4 * up * sin(TAU * t * 2 - i), 0));
      return p;
    },
  },
  /** The model's own leap with the path through the air taken out, because the game moves the frog. */
  frogLeap: {
    seconds: 1.4,
    fps: 30,
    loop: true,
    at(rig, t) { const p = rig.sample('move', t * rig.clips.move.seconds); p[rig.index.body].t.copy(rig.rest[rig.index.body].t); return p; },
  },
  /** Both hind legs kick together: the same legs as in the leap, with the body held level. */
  frogSwim: {
    seconds: 1,
    fps: 24,
    loop: true,
    at(rig, t) {
      const u = track(t, [0, 0.30], [0.22, 0.47], [0.36, 0.60], [0.62, 0.66], [0.99, 1.70], [1, 1.70]);
      const p = rig.sample('move', (u > 1.4 ? u - 1.4 : u));
      const { body } = rig.index;
      p[body].t.copy(rig.rest[body].t);
      p[body].r.copy(rig.rest[body].r);
      rig.turn(p, 'body', 7, 0, 0);
      return p;
    },
  },
  otterSwim: { seconds: 1.1, fps: 18, loop: true, at(rig, t) { const p = rig.pose(); otterBody(rig, p, t, 1); return p; } },
  otterFloat: { seconds: 2.6, fps: 8, loop: true, at(rig, t) { const p = rig.pose(); otterBody(rig, p, t, 0.35); return p; } },
  otterDive: { seconds: 0.9, fps: 20, loop: true, at(rig, t) { const p = rig.pose(); otterBody(rig, p, t, 1.7, 1); return p; } },
  otterBite: {
    seconds: 0.5,
    fps: 36,
    at(rig, t) {
      const p = rig.pose();
      const reach = track(t, [0, 0], [0.34, 1], [0.6, 0.8], [1, 0]);
      const gape = track(t, [0, 0], [0.30, 34], [0.42, 0], [0.62, 8], [0.72, 0], [1, 0]);
      const side = track(t, [0, 0], [0.44, 0], [0.58, 16], [0.76, -13], [1, 0]);
      rig.turn(p, 'neck0', 20 * reach, side * 0.4, 0);
      rig.turn(p, 'neck1', 10 * reach, side * 0.4, 0);
      rig.turn(p, 'head', -24 * reach - gape * 0.25, side * 0.5, side * 0.3);
      rig.turn(p, 'jaw', gape, 0, 0);
      [8, 9, 10].forEach((a, i) => rig.turn(p, `tail${i}`, 0, a * sin(TAU * t - i * 0.8) * (1 - t), 0));
      return p;
    },
  },
  /** One stroke of the flukes drives the dolphin forward while its jaws open and shut. */
  dolphinSnap: {
    seconds: 0.6,
    fps: 34,
    at(rig, t) {
      const p = rig.pose();
      const gape = track(t, [0, 0], [0.34, 24], [0.46, 0], [0.62, 6], [0.72, 0], [1, 0]);
      rig.turn(p, 'jaw', gape, 0, 0);
      [0, 0, 2, 3, 4, 6, 8, 11, 14].forEach((a, i) => rig.turn(p, `spine${i}`, a * sin(TAU * t * 1.5 - i * 0.42) * (1 - t * 0.7), 0, 0));
      return p;
    },
  },
  /** One strong beat of the front flippers, like wings, and the glide after it. */
  turtleStroke: {
    seconds: 1.7,
    fps: 24,
    at(rig, t) {
      const p = rig.pose();
      const up = track(t, [0, 0], [0.20, 38], [0.50, -46], [0.72, -14], [1, 0]);
      const back = track(t, [0, 0], [0.20, -16], [0.50, 34], [0.72, 44], [1, 0]);
      flippers(rig, p, up, back, track(t, [0, 0], [0.2, -16], [0.34, 24], [0.6, 6], [1, 0]), track(t, [0, 0], [0.4, 12], [0.7, 22], [1, 0]));
      rig.turn(p, 'neck', track(t, [0, 0], [0.24, 6], [0.5, -6], [1, 0]), 0, 0);
      rig.turn(p, 'body', track(t, [0, 0], [0.22, 4], [0.48, -5], [1, 0]), 0, 0);
      ['footL', 'footR'].forEach((n, i) => rig.turn(p, n, 5 * sin(TAU * t), i ? 8 : -8, 0));
      return p;
    },
  },
  /** Flippers held out and a little back: the water carries it. */
  turtleGlide: { seconds: 5, fps: 6, loop: true, at(rig, t) { const p = rig.pose(); flippers(rig, p, 3 * sin(TAU * t), 20 + 2 * cos(TAU * t), 4, 8, 2 * sin(TAU * t + 1)); rig.turn(p, 'neck', 0, 4 * sin(TAU * t + 2), 0); return p; } },
  /** Asleep on the bottom with the front flippers folded along the shell. */
  turtleRest: { seconds: 8, fps: 4, loop: true, at(rig, t) { const p = rig.pose(); flippers(rig, p, -7, 50, 8, 26); rig.turn(p, 'neck', 7 + 1.5 * sin(TAU * t), 0, 0); rig.turn(p, 'throat', 3 * sin(TAU * t), 0, 0); ['footL', 'footR'].forEach((n, i) => rig.turn(p, n, -6, i ? -14 : 14, 0)); return p; } },
  /** The head shoots forward, the jaws close, and then they crush twice more. */
  turtleCrush: {
    seconds: 1.5,
    fps: 30,
    at(rig, t) {
      const p = rig.pose();
      const reach = track(t, [0, 0], [0.18, 1], [0.3, 0.9], [0.55, 0.35], [1, 0]);
      const gape = track(t, [0, 0], [0.15, 32], [0.23, 0], [0.36, 13], [0.45, 0], [0.58, 11], [0.67, 0], [1, 0]);
      const side = track(t, [0, 0], [0.24, 0], [0.42, 7], [0.62, -7], [0.85, 0]);
      const i = rig.index.neck;
      p[i].t.z += 0.07 * reach;
      p[i].t.y -= 0.02 * reach;
      rig.turn(p, 'neck', 14 * reach - gape * 0.1, side, 0);
      rig.turn(p, 'head', -10 * reach - gape * 0.28, side * 0.6, side * 0.5);
      rig.turn(p, 'jaw', gape, 0, 0);
      rig.turn(p, 'throat', gape * 0.3, 0, 0);
      flippers(rig, p, 8 * sin(TAU * t), -8 * reach + 12 * (1 - reach), 0, 4);
      return p;
    },
  },
  /** Head up, throat full: a breath, in the sea or on the sand. */
  turtleBreath: {
    seconds: 2.4,
    fps: 14,
    at(rig, t) {
      const p = rig.pose();
      const up = track(t, [0, 0], [0.24, 1], [0.74, 1], [1, 0]);
      const air = track(t, [0, 0], [0.26, 0], [0.36, 1], [0.6, 0.7], [0.74, 0]);
      rig.turn(p, 'neck', -24 * up, 0, 0);
      rig.turn(p, 'head', -8 * up - 5 * air, 0, 0);
      rig.turn(p, 'jaw', 11 * air, 0, 0);
      rig.turn(p, 'throat', 12 * air, 0, 0);
      flippers(rig, p, -10 * up, 10, 0, 6);
      return p;
    },
  },
  /** A loggerhead walks on sand with opposite flippers in turn; both front ones at once is how a green turtle does it. */
  turtleCrawl: {
    seconds: 2.2,
    fps: 20,
    loop: true,
    speed: 0.23, // body lengths a second
    at(rig, t) {
      const p = rig.pose();
      [['L', 1, 0], ['R', -1, 0.5]].forEach(([s, q, lag]) => {
        const u = (t + lag) % 1;
        const back = track(u, [0, -30], [0.58, 34], [0.8, 8], [1, -30]); // on the sand and pushing, then lifted forward again
        const up = track(u, [0, -13], [0.1, -20], [0.55, -17], [0.76, 14], [1, -13]);
        rig.turn(p, `arm${s}`, 0, q * back, q * up);
        rig.turn(p, `hand${s}`, 0, q * back * 0.25, q * (up < 0 ? 9 : -4));
        rig.turn(p, `tip${s}`, 0, q * 6, q * 6);
        const h = (t + lag + 0.5) % 1; // the hind flipper of the other side goes with it
        rig.turn(p, `foot${s}`, track(h, [0, -10], [0.56, -12], [0.78, 12], [1, -10]), q * track(h, [0, 26], [0.58, -16], [1, 26]), 0);
      });
      const heave = Math.max(0, sin(TAU * 2 * t + 0.4)); // the body is lifted twice in each round, and drops
      p[rig.index.body].t.y += 0.03 * heave;
      rig.turn(p, 'body', -3 * heave, 3.5 * sin(TAU * t + 0.6), 3 * sin(TAU * t));
      rig.turn(p, 'neck', -13 + 6 * sin(TAU * 2 * t + 1), -4 * sin(TAU * t + 0.6), 0);
      return p;
    },
  },
  /** The front flippers throw sand back: first to make a hollow for the body, at the end to hide the nest. */
  turtleSweep: {
    seconds: 2.4,
    fps: 20,
    loop: true,
    at(rig, t) {
      const p = rig.pose();
      const back = track(t, [0, -30], [0.12, -34], [0.34, 58], [0.5, 50], [0.86, -28], [1, -30]);
      const up = track(t, [0, 4], [0.12, -20], [0.30, -14], [0.44, 22], [0.7, 18], [1, 4]);
      flippers(rig, p, up, back, track(t, [0, 0], [0.2, 26], [0.4, 0], [1, 0]), 6);
      rig.turn(p, 'body', -2 + 3 * sin(TAU * t), 4 * sin(TAU * t), 0);
      rig.turn(p, 'neck', -10 + 6 * sin(TAU * t + 2), 0, 0);
      ['footL', 'footR'].forEach((n, i) => rig.turn(p, n, -8, (i ? -1 : 1) * 22 * sin(TAU * t), 0));
      return p;
    },
  },
  /** The hind flippers dig in turn. Each curls round a little sand, lifts it out and lays it aside, while the body rocks over to give it reach. */
  turtleDig: {
    seconds: 5.6,
    fps: 14,
    loop: true,
    at(rig, t) {
      const p = rig.pose();
      [['L', 1, 0], ['R', -1, 0.5]].forEach(([s, q, lag]) => {
        const u = (t + lag) % 1;
        rig.turn(p, `foot${s}`, track(u, [0, -8], [0.12, 10], [0.24, -62], [0.33, -52], [0.44, 24], [0.52, 14], [0.6, -8], [1, -8]), q * track(u, [0, -10], [0.12, 34], [0.3, 40], [0.44, -34], [0.6, -20], [1, -10]), q * track(u, [0, 0], [0.24, 0], [0.34, 34], [0.46, 20], [0.58, 0], [1, 0]));
      });
      const rock = sin(TAU * (t - 0.06));
      rig.turn(p, 'body', -8, 7 * rock, 4 * rock);
      flippers(rig, p, -16, -12, 0, 0, 4 * rock);
      rig.turn(p, 'neck', 5, -5 * rock, 0);
      return p;
    },
  },
  /** Laying: still, the hind flippers over the nest, and their edges curl up each time eggs drop. */
  turtleLay: {
    seconds: 4.6,
    fps: 10,
    loop: true,
    at(rig, t) {
      const p = rig.pose();
      const push = track(t, [0, 0], [0.18, 1], [0.38, 0.9], [0.55, 0], [1, 0]);
      rig.turn(p, 'body', -8, 0, 0);
      flippers(rig, p, -15 - 2 * push, 14, 0, 4);
      ['footL', 'footR'].forEach((n, i) => rig.turn(p, n, -20 + 24 * push, (i ? -1 : 1) * 16, 0));
      rig.turn(p, 'neck', 9 - 12 * push, 0, 0);
      rig.turn(p, 'head', -3 * push, 0, 0);
      rig.turn(p, 'throat', 9 * push, 0, 0);
      return p;
    },
  },
  /** The model rests with its jaws open, so opening them is a turn back to rest. */
  sharkBite: {
    seconds: 0.8,
    fps: 30,
    at(rig, t) {
      const p = rig.sample('idle', 0);
      const { jaw } = rig.index;
      const gape = track(t, [0, 0], [0.34, 1.25], [0.48, 0], [1, 0]);
      const shut = p[jaw].r.clone();
      p[jaw].r.copy(new Quaternion().slerpQuaternions(shut, rig.rest[jaw].r, gape));
      [0, 0, 3, 4, 6, 8, 10, 12, 14].forEach((a, i) => rig.turn(p, `spine${i}`, 0, a * sin(TAU * t * 1.4 - i * 0.5) * (1 - t * 0.6), 0));
      return p;
    },
  },
  /** Upright, with the head held steady while the long tail drives it. */
  hammerSwim: { seconds: 1.7, fps: 18, loop: true, speed: 0.3, at: (rig, t) => hammerBody(rig, hammerWave(t, 1)) },
  /** Low over the sand: the wide head swings from side to side like a metal detector. */
  hammerSearch: {
    seconds: 3.2,
    fps: 16,
    loop: true,
    speed: 0.26,
    at(rig, t) {
      const p = hammerBody(rig, hammerWave(t, 0.75, 2, 15));
      rig.turn(p, 'spine0', 5, 0, 5 * sin(TAU * t));
      rig.turn(p, 'spine1', -5, 0, -5 * sin(TAU * t));
      return p;
    },
  },
  /** A burst after quick prey: the tail swings wide, the front fins press down. */
  hammerRush: {
    seconds: 0.62,
    fps: 30,
    loop: true,
    speed: 1.5,
    at(rig, t) {
      const p = hammerBody(rig, hammerWave(t, 1.45));
      rig.turn(p, 'pecL', 0, 0, -14);
      rig.turn(p, 'pecR', 0, 0, 14);
      return p;
    },
  },
  /** The head lies flat on a ray and presses it into the sand; the tail stands higher and pushes. */
  hammerPin: {
    seconds: 0.9,
    fps: 24,
    loop: true,
    at(rig, t) {
      const p = hammerBody(rig, hammerWave(t, 0.8, 1, 5));
      rig.turn(p, 'spine0', -18, 0, 4 * sin(TAU * t));
      rig.turn(p, 'spine1', 18, 0, -4 * sin(TAU * t));
      [3, 4, 5].forEach((i) => rig.turn(p, `spine${i}`, -4, 0, 0));
      return p;
    },
  },
  /** The jaws open under the head, close, and a turn of the whole body tears the bite loose. */
  hammerBite: {
    seconds: 0.9,
    fps: 30,
    at(rig, t) {
      const twist = track(t, [0, 0], [0.42, 0], [0.62, 17], [0.82, -9], [1, 0]);
      const p = hammerBody(rig, hammerWave(t, 0.9 * (1 - t * 0.6), 1.4).map((a, i) => (i < 3 ? a * (1 - t) + twist * (1 - i * 0.3) : a * (t < 0.9 ? 1 : (1 - t) * 10))), track(t, [0, 0], [0.32, 1.35], [0.46, 0], [1, 0]));
      const lift = track(t, [0, 0], [0.3, -16], [0.46, 7], [1, 0]);
      rig.turn(p, 'spine0', lift, 0, twist * 0.5);
      rig.turn(p, 'spine1', -lift, 0, -twist * 0.5);
      return p;
    },
  },
  /** On a line: it throws its head from side to side. */
  hammerFight: {
    seconds: 0.8,
    fps: 26,
    loop: true,
    at(rig, t) {
      const p = hammerBody(rig, hammerWave(t, 1.3, 1, 21), 0.35);
      rig.turn(p, 'spine0', -8, 0, 9 * sin(TAU * t));
      rig.turn(p, 'spine1', 8, 0, -9 * sin(TAU * t));
      return p;
    },
  },
  /** A jay picks something up: the model's own nod, but as quick as a jay is. */
  jayPeck: { seconds: 0.46, fps: 40, at: (rig, t) => rig.sample('eat', track(t, [0, 2.8], [0.36, 3.22], [0.56, 3.28], [1, 4.02])) },
  /** Bill in the sand, sweeping it to both sides, with two deep probes. */
  jayDig: {
    seconds: 1.3,
    fps: 30,
    at(rig, t) {
      const down = track(t, [0, 0], [0.14, 1], [0.86, 1], [1, 0]);
      const p = rig.sample('eat', 2.8 + 0.44 * down);
      const probe = track(t, [0.14, 0], [0.2, 1], [0.26, 0], [0.56, 0], [0.62, 1], [0.7, 0]);
      const sweep = track(t, [0.26, 0], [0.32, 1], [0.4, -1], [0.48, 1], [0.56, 0], [0.7, 0], [0.76, -1], [0.84, 1], [0.92, 0]);
      rig.turn(p, 'neck0', 7 * probe, 16 * sweep, 0);
      rig.turn(p, 'head', 5 * probe, 24 * sweep, 10 * sweep);
      rig.turn(p, 'tail', -8 * probe, 0, 0);
      return p;
    },
  },
  /** The bird on watch stands tall and looks one way, then another, in quick turns with rests between them. */
  jayWatch: {
    seconds: 6,
    fps: 16,
    loop: true,
    at(rig, t) {
      const p = rig.sample('idle', 0);
      const side = track(t, [0, 0], [0.03, 48], [0.17, 48], [0.2, 12], [0.32, 12], [0.35, -52], [0.52, -52], [0.55, -18], [0.62, -18], [0.65, 30], [0.8, 30], [0.83, -34], [0.95, -34], [0.98, 0], [1, 0]);
      const up = track(t, [0, 0], [0.2, 0], [0.24, 1], [0.32, 1], [0.35, 0], [0.62, 0], [0.66, 1], [0.8, 1], [0.84, 0], [1, 0]);
      rig.turn(p, 'body', -13 + 1.2 * sin(TAU * t * 3), 0, 0);
      rig.turn(p, 'tail', 17, 0, 0);
      rig.turn(p, 'neck0', -4, side * 0.4, 0);
      rig.turn(p, 'head', 13 - 16 * up, side * 0.6, side * 0.12);
      return p;
    },
  },
  /** Bows forward and scolds: three harsh notes, the tail jerking with each. */
  jayCall: {
    seconds: 1.1,
    fps: 30,
    at(rig, t) {
      const p = rig.sample('idle', 0);
      const lean = track(t, [0, 0], [0.14, 1], [0.84, 1], [1, 0]);
      const note = [0.2, 0.44, 0.68].reduce((most, at) => Math.max(most, track(t, [at - 0.05, 0], [at, 1], [at + 0.12, 1], [at + 0.17, 0])), 0);
      rig.turn(p, 'body', 15 * lean + 3 * note, 0, 0);
      rig.turn(p, 'neck0', 6 * note, 0, 0);
      rig.turn(p, 'head', -17 * lean - 7 * note, 0, 0);
      rig.turn(p, 'jaw', 26 * note, 0, 0);
      rig.turn(p, 'tail', -10 * lean - 13 * note, 0, 0);
      return p;
    },
  },
  /** Leans over the rim of the nest and pushes food deep into an open mouth, twice. */
  jayGive: {
    seconds: 1.4,
    fps: 24,
    at(rig, t) {
      const down = track(t, [0, 0], [0.22, 1], [0.34, 0.8], [0.46, 1], [0.7, 0.9], [1, 0]);
      const p = rig.sample('eat', 2.8 + 0.3 * down);
      rig.turn(p, 'jaw', 12 * track(t, [0.18, 0], [0.24, 1], [0.6, 1], [0.7, 0]), 0, 0);
      return p;
    },
  },
  /** Just above the twig a jay stands its wings and its tail against the air. */
  jayBrake: {
    seconds: 0.15,
    fps: 60,
    loop: true,
    at(rig, t) {
      const p = rig.sample('move', t * rig.clips.move.seconds);
      [['L', 1], ['R', -1]].forEach(([s, q]) => rig.turn(p, `wing${s}0`, -14, -q * 12, q * 16));
      rig.turn(p, 'tail', 24, 0, 0);
      rig.turn(p, 'head', 26, 0, 0); // it looks at where it will land
      return p;
    },
  },
  /** One beat of the model's own flight, held in place because the game moves the bird. */
  kingbirdFly: {
    seconds: 0.1,
    fps: 90,
    loop: true,
    at(rig, t) { const p = rig.sample('eat', 1.37 + (t % 1) * 0.082); const { body } = rig.index; p[body].t.copy(rig.rest[body].t); rig.turn(p, 'body', 26, 0, 0); rig.turn(p, 'head', -20, 0, 0); return p; },
  },
  peckerIdle: { ...clings('idle', 0, null, 8) },
  peckerEat: { ...clings('eat', 0, null, 14) },
  /** A small climber in the air, belly down and head forward: a burst of beats. */
  peckerFly: {
    seconds: 0.11,
    fps: 90,
    loop: true,
    at(rig, t) {
      const p = rig.pose();
      const turned = new Quaternion(0, 0, 1, 0).multiply(new Quaternion(Math.SQRT1_2, 0, 0, Math.SQRT1_2)); // lies down on its belly
      p[0].r.premultiply(turned);
      p[0].t.sub(grip(rig).applyQuaternion(turned));
      spread(rig, p, 'cling', 14 + 44 * sin(TAU * t), 1.35, 2.5);
      ['legL', 'legR'].forEach((n) => p[rig.index[n]].s.setScalar(0.4));
      return p;
    },
  },
  /** A quail bursting out of the grass on short round wings. */
  quailFly: {
    seconds: 0.08,
    fps: 100,
    loop: true,
    at(rig, t) {
      const p = rig.pose();
      spread(rig, p, 'stand', 12 + 46 * sin(TAU * t), 1.25, 2.4);
      ['legL', 'legR'].forEach((n) => p[rig.index[n]].s.setScalar(0.5));
      return p;
    },
  },
  /** A bounding gallop: hind legs push together, the back flexes, the front legs reach and catch. */
  rabbitSwim: { seconds: 0.62, fps: 26, loop: true, speed: 1.6, at(rig, t) { const p = rig.pose(); rabbitBody(rig, p, t, 1, 0); return p; } },
  rabbitSunk: { seconds: 3.2, fps: 6, loop: true, at(rig, t) { const p = rig.pose(); rabbitBody(rig, p, t, 0.16, 1); return p; } },
  /** Its own hop with every stretch and bend made larger, the head low and the ears laid back: the leaps of a rabbit that runs for its life. */
  rabbitBound: {
    seconds: 0.4,
    fps: 40,
    loop: true,
    speed: 5.4,
    at(rig, t) {
      const p = rig.sample('move', t * rig.clips.move.seconds);
      p.forEach((b, i) => { const { r } = rig.rest[i]; const d = r.clone().invert().multiply(b.r); if (d.w < 0) d.set(-d.x, -d.y, -d.z, -d.w); const a = 2 * Math.acos(Math.min(1, d.w)); if (a > 1e-4) b.r.copy(r).multiply(new Quaternion().setFromAxisAngle(new Vector3(d.x, d.y, d.z).normalize(), a * 1.55)); });
      p[rig.index.spine0].t.y += 0.018 + 0.03 * sin(TAU * (t - 0.12));
      rig.turn(p, 'spine0', -9 * cos(TAU * (t - 0.2)), 0, 0);
      rig.turn(p, 'neck', 12, 0, 0);
      rig.turn(p, 'head', -4, 0, 0);
      ['L', 'R'].forEach((s) => rig.turn(p, `ear${s}`, -46 - 8 * sin(TAU * t), 0, 0));
      return p;
    },
  },
  /** Not a movement but a dial: the game sets t to where the sound comes from. 0 and 1: from behind, 0.25: from the left, 0.5: from ahead, 0.75: from the right. */
  rabbitListen: {
    seconds: 1,
    fps: 24,
    at(rig, t) {
      const p = rig.pose();
      const a = 180 - 360 * t;
      const side = Math.min(1, Math.abs(a) / 90) * Math.sign(a);
      rig.turn(p, 'spine1', -7, 0, 0);
      rig.turn(p, 'neck', -10, 10 * side, 0);
      rig.turn(p, 'head', 12, 14 * side, 0);
      ['L', 'R'].forEach((s, i) => { const q = i ? -1 : 1; rig.turn(p, `arm${s}`, 3, 0, 0); rig.turn(p, `ear${s}`, 8, Math.max(-105, Math.min(105, a * 0.8)) + q * 14, 0); });
      return p;
    },
  },
  /** Pressed to the ground with folded ears: how it freezes, and how it sleeps in its form. */
  rabbitFlat: {
    seconds: 2.4,
    fps: 6,
    loop: true,
    at(rig, t) {
      const p = rig.pose();
      p[rig.index.spine0].t.y -= 0.03;
      rig.turn(p, 'spine0', 3 + 0.6 * sin(TAU * t), 0, 0);
      rig.turn(p, 'spine1', 3 - 0.6 * sin(TAU * t), 0, 0);
      rig.turn(p, 'neck', 30, 0, 0);
      rig.turn(p, 'head', -27, 0, 0);
      ['L', 'R'].forEach((s, i) => {
        rig.turn(p, `arm${s}`, 40, 0, 0);
        rig.turn(p, `forearm${s}`, -62, 0, 0);
        rig.turn(p, `hand${s}`, 16, 0, 0);
        rig.turn(p, `thigh${s}`, -18, 0, 0);
        rig.turn(p, `shin${s}`, 27, 0, 0);
        rig.turn(p, `foot${s}`, -15, 0, 0);
        rig.turn(p, `ear${s}`, -64, 0, (i ? 1 : -1) * 6);
      });
      return p;
    },
  },
  /** The mother pulls soft fur from her breast to line the nest. */
  rabbitPluck: {
    seconds: 1.5,
    fps: 20,
    at(rig, t) {
      const p = rig.pose();
      const down = track(t, [0, 0], [0.22, 1], [0.84, 1], [1, 0]);
      const tug = down * Math.max(0, sin(TAU * 3 * t));
      rig.turn(p, 'spine2', -12 * down, 0, 0);
      rig.turn(p, 'neck', 24 * down - 9 * tug, 12 * down, 0);
      rig.turn(p, 'head', 64 * down - 10 * tug, 10 * down, 8 * tug);
      rig.turn(p, 'jaw', 7 * tug, 0, 0);
      ['L', 'R'].forEach((s) => rig.turn(p, `ear${s}`, -28 * down, 0, 0));
      return p;
    },
  },
  run: {
    seconds: 0.52,
    fps: 34,
    loop: true,
    speed: 4.4, // body lengths a second
    at(rig, t) {
      const p = rig.pose();
      const w = (lag) => sin(TAU * (t - lag));
      const deer = has(rig, 'cannonL');
      const flex = deer ? 0.6 : 1;
      rig.turn(p, 'spine0', 7 * flex * w(0.05), 0, 0);
      rig.turn(p, 'spine1', -8 * flex * w(0.05), 0, 0);
      rig.turn(p, 'spine2', -6 * flex * w(0.05), 0, 0);
      const neck = has(rig, 'neck0') ? 'neck0' : 'neck';
      rig.turn(p, neck, (deer ? 14 : 5) + 6 * w(0.15), 0, 0);
      rig.turn(p, 'head', (deer ? -8 : -3) + 3 * w(0.2), 0, 0);
      if (has(rig, 'tail0')) rig.turn(p, 'tail0', (deer ? 58 : 18) + 8 * w(0.3), 0, 0);
      if (has(rig, 'tail1')) rig.turn(p, 'tail1', 8 * w(0.42), 0, 0);
      if (has(rig, 'tail2')) rig.turn(p, 'tail2', 9 * w(0.5), 0, 0);
      [['L', 0], ['R', 0.09]].forEach(([s, lag]) => {
        const a = w(0.50 + lag);
        const lift = Math.max(0, cos(TAU * (t - 0.50 - lag)) * -1);
        rig.turn(p, `arm${s}`, 6 + 38 * a, 0, 0);
        rig.turn(p, `forearm${s}`, 52 * lift, 0, 0);
        if (deer) rig.turn(p, `cannon${s}`, 48 * lift, 0, 0);
        const h = w(lag * 0.8);
        const fold = Math.max(0, cos(TAU * (t - lag * 0.8)) * -1);
        rig.turn(p, `thigh${s}`, -4 + 40 * h, 0, 0);
        rig.turn(p, `shin${s}`, 34 * fold, 0, 0);
        rig.turn(p, deer ? `hind${s}` : `foot${s}`, -30 * fold + 10 * h, 0, 0);
      });
      const i = rig.index.spine0;
      p[i].t.y += rig.height * (0.05 * w(0.2) + 0.05);
      return p;
    },
  },
  // ---- the Key deer and its fawn ----
  /** In long, high bounds, the white flag of the tail up. */
  deerRun: {
    seconds: 0.5,
    fps: 36,
    loop: true,
    speed: 5.2,
    at(rig, t) {
      const p = rig.pose();
      const k = deerSize(rig);
      const legs = rig.at(p, 'spine0').y / 0.59;
      const w = (lag) => sin(TAU * (t - lag));
      p[rig.index.spine0].t.y += legs * (0.012 + 0.062 * w(0.08));
      rig.turn(p, 'spine0', -9 * w(0.92), 0, 0);
      rig.turn(p, 'spine1', 5 * w(0.95), 0, 0);
      rig.turn(p, 'spine2', 4 * w(0.95), 0, 0);
      rig.turn(p, 'neck0', 15 + 5 * w(0.95), 0, 0);
      rig.turn(p, 'neck1', -3, 0, 0);
      rig.turn(p, 'head', -9 + 3 * w(0.05), 0, 0);
      rig.turn(p, 'tail', 142 + 9 * w(0.3), 14 * w(0.15), 0);
      ears(rig, p, -0.35);
      const stood = square(rig);
      const lags = [0.50, 0.02, 0.62, 0.10];
      const down = [];
      const on = 0.22; // so much of the time a foot is on the ground
      const spots = stood.map((at, i) => {
        const u = (t - lags[i] + 2) % 1;
        const far = (i % 2 ? 0.30 : 0.27) * legs;
        const swing = (u - on) / (1 - on);
        const mid = at.z + (i % 2 ? 0.10 : 0.02) * k;
        down.push(u < on ? 0 : (i % 2 ? 62 : 96) * sin(PI * Math.min(1, swing * 1.2)) ** 1.2);
        return new Vector3(at.x * 0.85, at.y + (u < on ? 0 : (i % 2 ? 0.17 : 0.21) * legs * sin(PI * swing) ** 0.9), mid + (u < on ? far - (2 * far * u) / on : -far + 2 * far * ease(swing)));
      });
      trot(rig, p, spots, down);
      return p;
    },
  },
  /** Leaves above the shoulder: the neck stretches up, the lips pick, the jaw grinds. */
  deerReach: {
    seconds: 1.6,
    fps: 18,
    at(rig, t) {
      const p = rig.pose();
      const up = track(t, [0, 0], [0.2, 1], [0.74, 1], [1, 0]);
      const pick = track(t, [0.18, 0], [0.26, 1], [0.34, 0], [0.42, 1], [0.5, 0], [0.58, 1], [0.66, 0]);
      const tug = track(t, [0.24, 0], [0.32, 1], [0.38, 0], [0.56, 0], [0.64, 1], [0.7, 0]);
      rig.turn(p, 'spine0', -1 * up, 0, 0);
      rig.turn(p, 'neck0', -9 * up + 4 * tug, 0, 0);
      rig.turn(p, 'neck1', -6 * up + 3 * tug, 0, 0);
      rig.turn(p, 'head', -11 * up + 7 * tug, 0, 9 * up * sin(TAU * 1.5 * t));
      rig.turn(p, 'jaw', 13 * pick + 5 * track(t, [0.7, 0], [0.76, 1], [0.82, 0], [0.88, 1], [0.96, 0]), 0, 0);
      ears(rig, p, -0.45 * up);
      trot(rig, p, square(rig));
      return p;
    },
  },
  /** Muzzle at the water, sip after sip, the ears turned back to listen. */
  deerDrink: {
    seconds: 3,
    fps: 14,
    loop: true,
    at(rig, t) {
      const p = rig.sample('eat', 3);
      const sip = Math.max(0, sin(TAU * 4 * t));
      p[rig.index.jaw].r.copy(rig.rest[rig.index.jaw].r);
      rig.turn(p, 'neck0', 3, 0, 0);
      rig.turn(p, 'head', -20 + 2 * sip, 0, 0);
      rig.turn(p, 'jaw', 5 * sip, 0, 0);
      ears(rig, p, -0.5 + 0.3 * sin(TAU * t), -0.5 - 0.35 * sin(TAU * t));
      return p;
    },
  },
  /** Salt on the tongue: the head comes up, the lips smack, and she shakes it off. */
  deerSpit: {
    seconds: 1.5,
    fps: 24,
    at(rig, t) {
      const p = rig.pose();
      const out = track(t, [0, 0.8], [0.25, 1], [0.8, 1], [1, 0]);
      const wag = track(t, [0.25, 0], [0.35, 1], [0.65, 1], [0.8, 0]) * sin(TAU * 6 * t);
      const smack = track(t, [0, 0.4], [0.1, 1], [0.18, 0.1], [0.26, 1], [0.34, 0.1], [0.42, 0.8], [0.5, 0], [0.78, 0], [0.86, 0.7], [0.94, 0]);
      rig.turn(p, 'neck0', 20 * out, 0, 5 * wag);
      rig.turn(p, 'neck1', -4 * out, 6 * wag, 0);
      rig.turn(p, 'head', 14 * out, 12 * wag, 15 * wag);
      rig.turn(p, 'jaw', 17 * smack, 0, 0);
      ears(rig, p, -0.8 * out + 0.4 * wag, -0.8 * out - 0.4 * wag);
      trot(rig, p, square(rig));
      return p;
    },
  },
  /** Head high, one ear ahead and one behind: they turn by themselves, like two dishes. */
  deerListen: {
    seconds: 4,
    fps: 12,
    loop: true,
    at(rig, t) {
      const p = rig.pose();
      rig.turn(p, 'neck0', -9, 0, 0);
      rig.turn(p, 'neck1', -5, 7 * sin(TAU * t), 0);
      rig.turn(p, 'head', 11, 9 * sin(TAU * t - 0.5), 0);
      rig.turn(p, 'tail', 10, 0, 0);
      ears(rig, p, track(t, [0, 1], [0.12, 1], [0.24, -0.8], [0.46, -0.8], [0.56, 0.6], [0.8, 0.6], [1, 1]), track(t, [0, -0.7], [0.2, -0.7], [0.32, 1], [0.62, 1], [0.74, -0.9], [0.9, -0.9], [1, -0.7]));
      trot(rig, p, square(rig));
      return p;
    },
  },
  /** The alarm: the tail goes up like a white flag, a forefoot stamps, the breath snorts out through the nose. */
  deerFlag: {
    seconds: 1.5,
    fps: 28,
    at(rig, t) {
      const p = rig.pose();
      const k = deerSize(rig);
      const on = track(t, [0, 0], [0.14, 1], [0.86, 1], [1, 0.75]);
      const snort = track(t, [0.40, 0], [0.45, 1], [0.6, 0], [0.7, 0], [0.75, 0.8], [0.88, 0]);
      const lift = track(t, [0.1, 0], [0.26, 1], [0.34, 1], [0.39, 0], [0.56, 0], [0.66, 0.8], [0.7, 0]);
      rig.turn(p, 'neck0', -9 * on + 5 * snort, 0, 0);
      rig.turn(p, 'neck1', -4 * on, 0, 0);
      rig.turn(p, 'head', 10 * on - 11 * snort, 0, 0);
      rig.turn(p, 'jaw', 3 * snort, 0, 0);
      rig.turn(p, 'ribs', 1.5 * snort, 0, 0);
      rig.turn(p, 'tail', 146 * on, 17 * sin(TAU * 3 * t) * on, 0);
      ears(rig, p, 0.9 * on);
      const spots = square(rig);
      spots[0].y += 0.13 * k * lift;
      spots[0].z += 0.035 * k * lift;
      trot(rig, p, spots, [70 * lift, 0, 0, 0]);
      return p;
    },
  },
  deerDown: { seconds: 1.7, fps: 22, at(rig, t) { const p = rig.pose(); trot(rig, p, square(rig)); if (t > 0) { const q = rig.pose(); couched(rig, q, t); return q; } return p; } },
  /** On its chest in the grass: it breathes and chews its cud, and the ears keep watch. */
  deerRest: {
    seconds: 8,
    fps: 8,
    loop: true,
    at(rig, t) {
      const p = rig.pose();
      couched(rig, p, 1);
      const breath = 0.5 - 0.5 * cos(TAU * 3 * t);
      const chew = track(t, [0.1, 0], [0.16, 1], [0.6, 1], [0.66, 0]);
      rig.turn(p, 'ribs', -0.8 * breath, 0, 0);
      rig.turn(p, 'neck0', 6, 5 * sin(TAU * t), 0);
      rig.turn(p, 'head', 2, 6 * sin(TAU * t - 0.7), 0);
      rig.turn(p, 'jaw', chew * (4 + 4 * sin(TAU * 12 * t)), chew * 4 * cos(TAU * 12 * t), 0);
      ears(rig, p, track(t, [0, 0], [0.2, 0], [0.26, -0.9], [0.44, -0.9], [0.5, 0.5], [0.8, 0.5], [1, 0]), track(t, [0, -0.6], [0.34, -0.6], [0.4, 0.8], [0.7, 0.8], [0.8, -0.6], [1, -0.6]));
      return p;
    },
  },
  /** Curled up, nose laid back on the flank. */
  deerSleep: {
    seconds: 5,
    fps: 6,
    loop: true,
    at(rig, t) {
      const p = rig.pose();
      couched(rig, p, 1);
      const breath = 0.5 - 0.5 * cos(TAU * t);
      rig.turn(p, 'ribs', -1.1 * breath, 0, 0);
      rig.turn(p, 'spine2', 0, 12, 0);
      rig.turn(p, 'neck0', 62, 70, 0);
      rig.turn(p, 'neck1', 14, 58, 0);
      rig.turn(p, 'head', -14, 34, 0);
      ears(rig, p, -0.6 + 0.25 * track(t, [0.5, 0], [0.54, 1], [0.6, 0]), -0.6);
      return p;
    },
  },
  /** A fawn that hides: chin and neck flat on the ground, the ears folded back, and hardly a breath. */
  deerHide: {
    seconds: 4,
    fps: 5,
    loop: true,
    at(rig, t) {
      const p = rig.pose();
      couched(rig, p, 1);
      rig.turn(p, 'ribs', -0.5 * (0.5 - 0.5 * cos(TAU * t)), 0, 0);
      rig.turn(p, 'spine2', 5, 0, 0);
      rig.turn(p, 'neck0', 74, 0, 0);
      rig.turn(p, 'neck1', 8, 0, 0);
      rig.turn(p, 'head', -76, 0, 0);
      [['L', 1], ['R', -1]].forEach(([e, q]) => rig.turn(p, `ear${e}`, -84, q * 14, 0));
      return p;
    },
  },
  /** Milk: the nose goes up under the mother, a push now and then, and the white tail wags. */
  deerNurse: {
    seconds: 2.2,
    fps: 18,
    loop: true,
    at(rig, t) {
      const p = rig.pose();
      const k = deerSize(rig);
      const push = track(t, [0, 0], [0.05, 1], [0.13, 0], [0.5, 0], [0.55, 0.7], [0.64, 0], [1, 0]);
      const suck = sin(TAU * 5 * t);
      p[rig.index.spine0].t.z += 0.035 * k * push;
      p[rig.index.spine0].t.y -= 0.02 * k;
      rig.turn(p, 'spine0', 4, 0, 0);
      rig.turn(p, 'neck0', 30 - 8 * push, 0, 0);
      rig.turn(p, 'neck1', 6 - 6 * push, 0, 0);
      rig.turn(p, 'head', -54 - 5 * push + 1.5 * suck, 0, 8);
      rig.turn(p, 'jaw', 6 + 3 * suck, 0, 0);
      rig.turn(p, 'tail', 78, 34 * sin(TAU * 5 * t), 0);
      ears(rig, p, -0.6);
      const spots = square(rig);
      spots[0].x *= 1.5; spots[2].x *= 1.5;
      trot(rig, p, spots);
      return p;
    },
  },
  /** While it drinks she stands still, turns her head back and licks it clean. */
  deerTend: {
    seconds: 3.2,
    fps: 14,
    loop: true,
    at(rig, t) {
      const p = rig.pose();
      const lick = sin(TAU * 4 * t);
      rig.turn(p, 'spine2', 0, 10, 0);
      rig.turn(p, 'neck0', 26, 58, 0);
      rig.turn(p, 'neck1', 8, 48, 0);
      rig.turn(p, 'head', 12 + 4 * lick, 22, 0);
      rig.turn(p, 'jaw', 6 + 5 * lick, 0, 0);
      ears(rig, p, 0.3, -0.5);
      trot(rig, p, square(rig));
      return p;
    },
  },
  /** Head and back out of the water, the legs run below. */
  deerSwim: {
    seconds: 0.8,
    fps: 22,
    loop: true,
    speed: 0.9,
    at(rig, t) {
      const p = rig.pose();
      const w = (lag) => sin(TAU * (t - lag));
      const k = deerSize(rig);
      const legs = rig.at(p, 'spine0').y / 0.59;
      rig.turn(p, 'spine0', -7 + 1.5 * w(0), 0, 1.6 * w(0.25));
      rig.turn(p, 'neck0', 20 - 1.5 * w(0), 0, 0);
      rig.turn(p, 'head', -16, 0, 0);
      rig.turn(p, 'tail', 60, 8 * w(0.2), 0);
      ears(rig, p, -0.2);
      const spots = square(rig).map((at, i) => { const a = TAU * (t - [0, 0.5, 0.5, 0][i]); return new Vector3(at.x, at.y + (0.17 + 0.09 * sin(a + PI / 2)) * legs, at.z + ((i % 2 ? -0.05 : 0.06) + 0.16 * sin(a)) * k); });
      trot(rig, p, spots, [40 - 40 * w(0.25), 30, 40 + 40 * w(0.25), 30]);
      return p;
    },
  },
  /** The gallop of a bison: the hump rocks up and down, the head stays low, the tail is up. */
  bisonRun: {
    seconds: 0.56,
    fps: 34,
    loop: true,
    speed: 3.1,
    at(rig, t) {
      const p = rig.pose();
      const w = (lag) => sin(TAU * (t - lag));
      const stood = hoofs(rig);
      const size = stood[0].distanceTo(rig.at(p, 'foreL0')) / 1.052; // a calf has shorter legs
      const body = p[rig.index.body];
      body.t.y += size * (-0.07 + 0.05 * w(0.62));
      rig.turn(p, 'body', 6.5 * w(0.08), 0, 0);
      rig.turn(p, 'croup', -5 * w(0.1), 0, 0);
      rig.turn(p, 'neck0', 11 - 6 * w(0.1), 0, 0);
      rig.turn(p, 'neck1', 3 - 3 * w(0.12), 0, 0);
      rig.turn(p, 'head', -7 - 2 * w(0.16), 0, 0);
      ['beard', 'fringe0', 'fringe1', 'fringe2'].forEach((n, i) => { if (has(rig, n)) rig.turn(p, n, 9 + 14 * w(0.3 + i * 0.05), 0, 0); });
      [62, 14, 8, 6].forEach((a, i) => rig.turn(p, `tail${i}`, a + 9 * w(0.25 + i * 0.12), 0, 0));
      const lags = { foreL: 0.56, foreR: 0.70, hindL: 0.08, hindR: 0.20 };
      const down = [];
      const spots = stood.map((at, i) => {
        const leg = HOOFED[i][0].slice(0, 5);
        const u = (t - lags[leg] + 2) % 1;
        const on = 0.30; // so much of the time a hoof is on the ground
        const fore = leg.startsWith('fore');
        const far = (fore ? 0.52 : 0.56) * size;
        const swing = (u - on) / (1 - on);
        const z = u < on ? far - (2 * far * u) / on : -far + 2 * far * ease(swing);
        down.push(u < on ? 0 : (fore ? 95 : 70) * sin(PI * Math.min(1, swing * 1.25)) ** 1.3);
        return new Vector3(at.x * 0.85, at.y + (u < on ? 0 : (fore ? 0.34 : 0.30) * size * sin(PI * swing) ** 1.2), (stood[i].z + stood[(i + 2) % 4].z) / 2 + z);
      });
      step(rig, p, spots, down);
      return p;
    },
  },
  /** On its chest among the herd: it breathes, chews its cud, and now and then an ear or the tail flicks at a fly. */
  bisonRest: {
    seconds: 7,
    fps: 8,
    loop: true,
    at(rig, t) {
      const p = rig.pose();
      bedded(rig, p, 1);
      const breath = 0.5 - 0.5 * cos(TAU * 2 * t);
      const chew = TAU * 7 * t;
      rig.turn(p, 'ribs', -0.7 * breath, 0, 0);
      rig.turn(p, 'neck0', -4 - 1.2 * breath, 5 * sin(TAU * t), 0);
      rig.turn(p, 'head', 5, 4 * sin(TAU * t - 0.6), 0);
      rig.turn(p, 'jaw', 4.5 + 4.5 * sin(chew), 5 * cos(chew), 0);
      const flick = (at) => sin(PI * Math.min(1, Math.max(0, (t - at) / 0.05)));
      rig.turn(p, 'earL', 0, -22 * flick(0.22) - 18 * flick(0.29), 0);
      rig.turn(p, 'earR', 0, 22 * flick(0.7), 0);
      rig.turn(p, 'tail2', 0, 34 * flick(0.45) - 24 * flick(0.52), 0);
      return p;
    },
  },
  /** Knees first, then the hind end follows. Played backwards it gets up. */
  bisonDown: { seconds: 2.2, fps: 20, at(rig, t) { const p = rig.pose(); bedded(rig, p, t); return p; } },
  /** It wallows: from its chest it falls on its side, rubs its back in the dust three times with its legs in the air, and rolls up again. */
  bisonRoll: {
    seconds: 5.6,
    fps: 20,
    at(rig, t) {
      const p = rig.pose();
      bedded(rig, p, 1);
      const over = track(t, [0, 0], [0.16, 1], [0.84, 1], [1, 0]);
      const rock = over * sin(TAU * 3 * ((t - 0.16) / 0.68)) * track(t, [0.16, 0], [0.24, 1], [0.76, 1], [0.84, 0]);
      const q = rig.pose(); // on its side, legs half drawn in
      const kick = (lag) => rock * sin(TAU * 4.5 * t + lag);
      ['L', 'R'].forEach((s, i) => {
        rig.turn(q, `fore${s}0`, -22 + 16 * kick(i * 1.7), 0, i ? -5 : 8);
        rig.turn(q, `fore${s}1`, 78 - 24 * kick(i * 1.7 + 1), 0, 0);
        rig.turn(q, `fore${s}2`, 46, 0, 0);
        rig.turn(q, `hind${s}0`, -26 + 14 * kick(2 + i * 1.9), 0, i ? -8 : 10);
        rig.turn(q, `hind${s}1`, 34 + 16 * kick(3 + i * 1.9), 0, 0);
        rig.turn(q, `hind${s}2`, -36, 0, 0);
        rig.turn(q, `hind${s}3`, 40, 0, 0);
      });
      rig.turn(q, 'neck0', 6, 10 * rock, 0);
      rig.turn(q, 'neck1', 4, 8 * rock, -10 * rock);
      rig.turn(q, 'head', -6, 6 * rock, -14 * rock);
      rig.turn(q, 'tail0', 30, 40 * rock, 0);
      p.forEach((b, i) => { b.r.slerp(q[i].r, over); });
      const lean = over * 88 + 34 * rock;
      const body = p[rig.index.body];
      const rest = rig.rest[rig.index.body];
      body.r.copy(body.r.clone().slerp(rest.r, over)).premultiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), (lean * PI) / 180));
      const k = belly(rig) / 0.64;
      body.t.y = rest.t.y - 0.67 * k + k * track(lean, [0, 0], [45, 0.10], [88, 0.03], [125, 0.17]);
      return p;
    },
  },
  /** A forefoot tears the turf open while it sniffs the ground: the start of a wallow. */
  bisonPaw: {
    seconds: 1.25,
    fps: 20,
    loop: true,
    at(rig, t) {
      const p = rig.sample('eat', 4 + 0.4 * sin(TAU * t));
      const spots = hoofs(rig);
      const down = [0, 0, 0, 0];
      const reach = track(t, [0, 0], [0.24, 1], [0.34, 1], [0.6, -1], [0.72, -1], [1, 0]);
      spots[2].z += 0.34 * reach;
      spots[2].y += 0.26 * track(t, [0, 0], [0.18, 1], [0.34, 0.1], [0.38, 0], [0.62, 0.05], [0.8, 0.5], [1, 0]);
      down[2] = 40 * track(t, [0, 0], [0.2, 1], [0.36, 0.2], [0.6, 1.4], [0.82, 1], [1, 0]);
      p[rig.index.body].t.y -= 0.03;
      rig.turn(p, 'body', 1.5 + 1.2 * reach, 0, 0);
      step(rig, p, spots, down);
      return p;
    },
  },
  /** Up from the wallow it shakes the dust out of its coat, from the head to the tail. */
  bisonShake: {
    seconds: 1.5,
    fps: 36,
    at(rig, t) {
      const p = rig.pose();
      const spots = hoofs(rig);
      const wag = (lag, from, to) => sin(TAU * (7.5 * t - lag)) * track(t, [from, 0], [from + 0.14, 1], [to - 0.2, 0.9], [to, 0]);
      rig.turn(p, 'neck0', 9 * track(t, [0, 0], [0.12, 1], [0.8, 1], [1, 0]), 0, 7 * wag(0.1, 0, 0.8));
      rig.turn(p, 'neck1', 3, 0, 9 * wag(0.04, 0, 0.75));
      rig.turn(p, 'head', -4, 7 * wag(0.2, 0, 0.7), 15 * wag(0, 0, 0.7));
      rig.turn(p, 'ribs', 0, 0, 6 * wag(0.2, 0.08, 0.9));
      rig.turn(p, 'body', 0, 0, 3.4 * wag(0.3, 0.12, 0.95));
      rig.turn(p, 'croup', 0, 0, 5 * wag(0.4, 0.2, 1));
      ['beard', 'fringe0', 'fringe1', 'fringe2'].forEach((n, i) => { if (has(rig, n)) rig.turn(p, n, 0, 0, -22 * wag(0.25 + i * 0.05, 0, 0.85)); });
      rig.turn(p, 'earL', 0, 0, 30 * wag(0.1, 0, 0.8));
      rig.turn(p, 'earR', 0, 0, 30 * wag(0.1, 0, 0.8));
      [6, 12, 18, 20].forEach((a, i) => rig.turn(p, `tail${i}`, 5, a * wag(0.5 + i * 0.12, 0.3, 1), 0));
      step(rig, p, spots);
      return p;
    },
  },
  /** Two deep grunts: nose forward, mouth a little open, and the belly draws in each time. */
  bisonCall: {
    seconds: 1.4,
    fps: 20,
    at(rig, t) {
      const p = rig.pose();
      const spots = hoofs(rig);
      const out = track(t, [0, 0], [0.12, 1], [0.8, 1], [1, 0]);
      const puff = track(t, [0.08, 0], [0.16, 1], [0.34, 0.2], [0.44, 0], [0.5, 1], [0.72, 0.2], [0.8, 0]);
      rig.turn(p, 'neck0', 7 * out, 0, 0);
      rig.turn(p, 'neck1', -5 * out - 2 * puff, 0, 0);
      rig.turn(p, 'head', -17 * out - 3 * puff, 0, 0);
      rig.turn(p, 'jaw', 13 * puff, 0, 0);
      rig.turn(p, 'ribs', 1.4 * puff, 0, 0);
      rig.turn(p, 'tail0', 10 * out, 0, 0);
      step(rig, p, spots);
      return p;
    },
  },
  /** The horns go down, hook sideways and up. */
  bisonHook: {
    seconds: 0.8,
    fps: 30,
    at(rig, t) {
      const p = rig.pose();
      const spots = hoofs(rig);
      const low = track(t, [0, 0], [0.26, 1], [0.42, 0.8], [0.56, -0.9], [0.74, -0.5], [1, 0]);
      const side = track(t, [0, 0], [0.28, -1], [0.56, 1], [1, 0]);
      p[rig.index.body].t.y -= 0.05 * Math.max(0, low);
      p[rig.index.body].t.z += 0.09 * track(t, [0, 0], [0.26, -0.5], [0.52, 1], [1, 0]);
      rig.turn(p, 'body', 4 * low, 0, 0);
      rig.turn(p, 'neck0', 21 * low, 9 * side, 0);
      rig.turn(p, 'neck1', 11 * low, 8 * side, 8 * side);
      rig.turn(p, 'head', 14 * low, 6 * side, 16 * side);
      [44, 10, 6, 4].forEach((a, i) => rig.turn(p, `tail${i}`, a * track(t, [0, 0], [0.2, 1], [0.7, 1], [1, 0]), 0, 0));
      step(rig, p, spots);
      return p;
    },
  },
  /** Only head and hump above the water, the legs running below. */
  bisonSwim: {
    seconds: 1.15,
    fps: 18,
    loop: true,
    speed: 0.5,
    at(rig, t) {
      const p = rig.pose();
      const w = (lag) => sin(TAU * (t - lag));
      rig.turn(p, 'body', -7 + 1.5 * w(0), 0, 1.5 * w(0.25));
      rig.turn(p, 'neck0', -7 - 1.5 * w(0), 0, 0);
      rig.turn(p, 'head', -9, 0, 0);
      [30, 22, 10, 6].forEach((a, i) => rig.turn(p, `tail${i}`, a, 7 * w(0.2 * i), 0));
      [['foreL', 0], ['foreR', 0.5], ['hindL', 0.5], ['hindR', 0]].forEach(([leg, lag]) => {
        const [swing, fold] = [w(lag), Math.max(0, sin(TAU * (t - lag + 0.25)))];
        if (leg.startsWith('fore')) { rig.turn(p, `${leg}0`, -14 + 24 * swing, 0, 0); rig.turn(p, `${leg}1`, 20 + 62 * fold, 0, 0); rig.turn(p, `${leg}2`, 40 * fold, 0, 0); } else { rig.turn(p, `${leg}0`, -10 + 22 * swing, 0, 0); rig.turn(p, `${leg}1`, 28 * fold, 0, 0); rig.turn(p, `${leg}2`, -34 * fold, 0, 0); rig.turn(p, `${leg}3`, 40 * fold, 0, 0); }
      });
      return p;
    },
  },
  /** A calf drinks: nose up under its mother, a push now and then so that the milk keeps coming, and the tail wags. */
  bisonNurse: {
    seconds: 2.4,
    fps: 16,
    loop: true,
    at(rig, t) {
      const p = rig.pose();
      const spots = hoofs(rig);
      const push = track(t, [0, 0], [0.05, 1], [0.14, 0], [0.5, 0], [0.55, 0.7], [0.64, 0], [1, 0]);
      const suck = sin(TAU * 5 * t);
      p[rig.index.body].t.z += 0.045 * push;
      p[rig.index.body].t.y -= 0.02;
      rig.turn(p, 'body', 3, 0, 0);
      rig.turn(p, 'neck0', 12 - 10 * push, 0, 0);
      rig.turn(p, 'neck1', -14 - 8 * push, 0, 0);
      rig.turn(p, 'head', -30 - 8 * push + 1.4 * suck, 0, 6);
      rig.turn(p, 'jaw', 5 + 3 * suck, 0, 0);
      [14, 6, 4, 4].forEach((a, i) => rig.turn(p, `tail${i}`, a, (14 + 8 * i) * sin(TAU * (4 * t - i * 0.12)), 0));
      spots[0].z += 0.05; spots[2].z -= 0.04;
      step(rig, p, spots);
      return p;
    },
  },
  /** The model's own walk, belly low, slow, and with a still head. */
  pantherStalk: { seconds: 1.5, fps: 18, loop: true, speed: 0.37, at(rig, t) { const p = rig.sample('move', t * rig.clips.move.seconds); creep(rig, p, 1); return p; } },
  /** Frozen in the crouch: only the tip of the tail and the ears move. */
  pantherCrouch: {
    seconds: 3,
    fps: 8,
    loop: true,
    at(rig, t) {
      const p = rig.pose();
      creep(rig, p, 1);
      rig.turn(p, 'tail3', 0, 9 * sin(TAU * t), 0);
      rig.turn(p, 'tail4', 0, 16 * sin(TAU * t - 0.7), 0);
      rig.turn(p, 'tail5', 0, 20 * sin(TAU * t - 1.4), 0);
      rig.turn(p, 'spine0', 0, 1.6 * sin(TAU * 2 * t), 0); // the hips sway before a leap
      return p;
    },
  },
  /** From the push of the hind legs through the long stretch to the landing on the forepaws. The game moves the body through the air. */
  pantherLeap: {
    seconds: 0.8,
    fps: 30,
    at(rig, t) {
      const p = rig.pose();
      const reach = track(t, [0, 0.1], [0.22, 1], [0.62, 0.9], [1, 0.25]); // forelegs forward
      const push = track(t, [0, 0], [0.16, 1], [0.5, 0.8], [0.86, -0.55], [1, -0.7]); // hind legs back, then drawn in under the body
      const tuck = track(t, [0, 0.6], [0.18, 0], [0.5, 0.1], [0.84, 1], [1, 0.8]);
      rig.turn(p, 'spine1', -7 * push, 0, 0);
      rig.turn(p, 'spine2', -5 * push, 0, 0);
      rig.turn(p, 'neck', 14 * reach, 0, 0);
      rig.turn(p, 'head', -12 * reach, 0, 0);
      rig.turn(p, 'tail0', 44 * push + 14, 0, 0);
      rig.turn(p, 'tail1', 6 * push - 8, 0, 0);
      rig.turn(p, 'tail2', -14, 0, 0);
      ['L', 'R'].forEach((s, i) => {
        const [up, back] = [i ? 7 : 0, i ? -6 : 0]; // one side a little ahead of the other
        rig.turn(p, `arm${s}`, -66 * reach + up, 0, 0);
        rig.turn(p, `forearm${s}`, 14 * reach + 24 * (1 - reach), 0, 0);
        rig.turn(p, `paw${s}`, 26 * reach, 0, 0);
        rig.turn(p, `thigh${s}`, 58 * push + back, 0, 0);
        rig.turn(p, `shin${s}`, -26 * Math.max(0, push) + 34 * tuck, 0, 0);
        rig.turn(p, `foot${s}`, 40 * Math.max(0, push) - 30 * tuck, 0, 0);
      });
      return p;
    },
  },
  /** Both forepaws strike, then the jaws close on the neck. */
  pantherBite: {
    seconds: 0.62,
    fps: 32,
    at(rig, t) {
      const p = rig.pose();
      const spots = feet(rig, p);
      const low = track(t, [0, 0.5], [0.3, 0.25], [0.5, 0.75], [1, 0]);
      const strike = track(t, [0, 0], [0.26, 1], [0.5, 0.35], [0.8, 0]);
      const gape = track(t, [0, 0], [0.28, 36], [0.46, 0], [0.6, 6], [0.72, 0], [1, 0]);
      p[rig.index.spine0].t.y -= 0.13 * low;
      rig.turn(p, 'spine1', 8 * low + 3 * strike, 0, 0);
      rig.turn(p, 'neck', 24 * low + 20 * strike, 0, 0);
      rig.turn(p, 'head', -10 * low - gape * 0.3, 0, 10 * track(t, [0, 0], [0.45, 0], [0.62, 1], [0.8, -0.8], [1, 0]));
      rig.turn(p, 'jaw', gape, 0, 0);
      rig.turn(p, 'tail0', 26 * strike, 0, 0);
      [0, 1].forEach((i) => { spots[i].at.z += 0.28 * strike; spots[i].at.y += (i ? 0.1 : 0.17) * strike; spots[i].turn.premultiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -0.7 * strike)); });
      stand(rig, p, spots);
      return p;
    },
  },
  /** One forepaw after the other reaches out and rakes leaves back over the prey. */
  pantherRake: {
    seconds: 1.3,
    fps: 24,
    loop: true,
    at(rig, t) {
      const p = rig.pose();
      const spots = feet(rig, p);
      p[rig.index.spine0].t.y -= 0.05;
      p[rig.index.spine0].t.z -= 0.05;
      rig.turn(p, 'neck', 30, 5 * sin(TAU * t), 0);
      rig.turn(p, 'head', 4, 0, 0);
      rig.turn(p, 'tail1', 0, 8 * sin(TAU * t), 0);
      [0, 1].forEach((i) => {
        const u = (t + i * 0.5) % 1;
        const out = track(u, [0, 0], [0.2, 1], [0.5, -0.15], [0.62, 0], [1, 0]);
        spots[i].at.z += 0.30 * out + (i ? 0.085 : 0);
        spots[i].at.y += 0.15 * track(u, [0, 0], [0.11, 1], [0.22, 0.12], [0.5, 0], [0.56, 0.25], [0.64, 0], [1, 0]);
        spots[i].at.x += (i ? -1 : 1) * 0.05 * out;
      });
      stand(rig, p, spots);
      return p;
    },
  },
  /** Head forward and mouth open, once for each of the calls in the recording. */
  pantherCall: {
    seconds: 2.5,
    fps: 16,
    at(rig, t) {
      const p = rig.sample('idle', 0);
      const up = track(t, [0, 0], [0.14, 1], [0.86, 1], [1, 0]);
      const open = track(t, [0, 0], [0.16, 0], [0.21, 1], [0.29, 0.6], [0.35, 0], [0.6, 0], [0.66, 1], [0.76, 0.6], [0.83, 0], [1, 0]);
      rig.turn(p, 'neck', 12 * up, 0, 0);
      rig.turn(p, 'head', -16 * up - 8 * open, 0, 0);
      rig.turn(p, 'jaw', 26 * open, 0, 0);
      return p;
    },
  },
  /** Asleep on its side, a little curled, the tail along the hind legs. */
  pantherSleep: {
    seconds: 4,
    fps: 6,
    loop: true,
    at(rig, t) {
      const p = rig.pose();
      const breath = 0.5 - 0.5 * cos(TAU * t);
      p[rig.index.spine0].t.y *= 0.23 + 0.011 * breath;
      rig.turn(p, 'spine0', 0, 0, -84);
      rig.turn(p, 'spine1', 9, 0, 0);
      rig.turn(p, 'spine2', 11, 0, -4);
      rig.turn(p, 'neck', 26, -5, 3);
      rig.turn(p, 'head', 2, -7, 12);
      rig.turn(p, 'tail0', -34, -5, 0);
      rig.turn(p, 'tail1', -20, -3, 0);
      rig.turn(p, 'tail2', -16, 0, 0);
      rig.turn(p, 'tail3', -10, 0, 0);
      rig.turn(p, 'tail4', -12, 0, 0);
      [['L', 0], ['R', 1]].forEach(([side, upper]) => {
        rig.turn(p, `arm${side}`, -30 - 22 * upper, 0, upper ? 4 : -9);
        rig.turn(p, `forearm${side}`, 34 + 10 * upper, 0, 0);
        rig.turn(p, `paw${side}`, 38, 0, 0);
        rig.turn(p, `thigh${side}`, -34 - 14 * upper, 0, upper ? 4 : -13);
        rig.turn(p, `shin${side}`, 26, 0, 0);
        rig.turn(p, `foot${side}`, 14, 0, 0);
      });
      return p;
    },
  },
  /** One mouthful: a flipper after the other pulls the leaves in, the split lip takes them, and the jaw grinds. */
  manateeGraze: {
    seconds: 1.7,
    fps: 16,
    at(rig, t) {
      const p = rig.pose();
      const down = track(t, [0, 0], [0.18, 1], [0.72, 1], [1, 0]);
      const pull = (d) => track(t, [0, 0], [0.12 + d, 1], [0.34 + d, 0.35], [0.5 + d, 0.8], [0.7 + d, 0.2], [1, 0]);
      const chew = track(t, [0, 0], [0.22, 1], [0.32, 0.1], [0.42, 0.8], [0.52, 0.1], [0.62, 0.7], [0.72, 0], [0.8, 0.4], [0.9, 0], [1, 0]);
      cow(rig, p, { nod: 34 * down, turn: 5 * down * sin(TAU * t), tail: 5 * down, flips: [0, 0.09].map((d) => [66 * pull(d) + 8 * down, 34 * pull(d), 34 * pull(d)]) });
      lips(rig, p, chew);
      return p;
    },
  },
  /** Hanging in the water with a round back, head and paddle low, and the flippers loose. */
  manateeFloat: { seconds: 7, fps: 5, loop: true, at(rig, t) { const p = rig.pose(); const w = sin(TAU * t); cow(rig, p, { nod: 6 + 2 * w, arch: 15 + 1.5 * w, tail: -6 + 2 * w, flips: [[4 + 5 * w, 6, 6], [4 - 5 * w, 6, 6]] }); return p; } },
  /** Lying on the bottom, chin and paddle on the sand, the flippers tucked under the chest. */
  manateeRest: { seconds: 8, fps: 4, loop: true, at(rig, t) { const p = rig.pose(); const w = sin(TAU * t); cow(rig, p, { nod: 9 + 0.8 * w, arch: 5, tail: -4, flips: [[-34 + w, 26, -10], [-34 - w, 26, -10]] }); return p; } },
  /** Up or down without a stroke: long and still, the flippers along the sides. */
  manateeGlide: { seconds: 5, fps: 5, loop: true, at(rig, t) { const p = rig.pose(); const w = sin(TAU * t); cow(rig, p, { nod: -4 + w, tail: 3 * w, flips: [[-42 + 2 * w, 4, -14], [-42 - 2 * w, 4, -14]] }); return p; } },
  /** Only the nose comes out: the head tips up, stays for a breath, and sinks. */
  manateeBreathe: { seconds: 1.9, fps: 12, at(rig, t) { const p = rig.pose(); const up = track(t, [0, 0], [0.24, 1], [0.6, 1], [1, 0]); cow(rig, p, { nod: -27 * up, arch: 5 * up, tail: -7 * up, flips: [[14 * up, 0, 0], [14 * up, 0, 0]] }); lips(rig, p, 0.25 * track(t, [0.2, 0], [0.32, 1], [0.6, 0]), 0); return p; } },
  /** Nose to nose: the muzzle stretches forward, the bristles feel, and the flippers reach out. */
  manateeNuzzle: {
    seconds: 2.4,
    fps: 14,
    at(rig, t) {
      const p = rig.pose();
      const near = track(t, [0, 0], [0.2, 1], [0.8, 1], [1, 0]);
      cow(rig, p, { nod: -12 * near + 7 * near * sin(TAU * t * 2), turn: 13 * near * sin(TAU * t * 1.5), arch: 4 * near, flips: [[48 * near + 9 * sin(TAU * t * 2) * near, 12 * near, 20 * near], [42 * near - 9 * sin(TAU * t * 2) * near, 12 * near, 20 * near]] });
      lips(rig, p, near * (0.4 + 0.35 * sin(TAU * t * 4)), 0);
      return p;
    },
  },
  /** A calf at its mother's armpit: the head up and to one side, small sucks, and a paddle that hardly moves. */
  manateeNurse: { seconds: 2.4, fps: 10, loop: true, at(rig, t) { const p = rig.pose(); const suck = 0.5 + 0.5 * sin(TAU * t * 3); cow(rig, p, { nod: -14 + 2.5 * suck, turn: 24, tail: 7 * sin(TAU * t), flips: [[24, 0, 8], [10, 0, 8]] }); lips(rig, p, 0.18 * suck, 3 * suck); return p; } },
  fiddlerRest: { seconds: 6, fps: 6, loop: true, at: crabRest },
  sheRest: { seconds: 6, fps: 6, loop: true, at: (rig, t) => she(rig, crabRest(rig, t)) },
  sheEat: { seconds: 3.6, fps: 10, loop: true, at: (rig, t) => she(rig, rig.sample('eat', 1.2 + 3.6 * t)) },
  sheWalk: { seconds: 1.02, fps: 16, loop: true, speed: 0.15 / 0.0552, at: (rig, t) => she(rig, rig.sample('move', 1.02 * t)) },
  /** One beat of the wave: the great claw swings out, goes up like a flag while the crab stands on tiptoe, and comes back before the face. */
  fiddlerWave: {
    seconds: 1.4,
    fps: 20,
    at(rig, t) {
      const p = rig.sample('idle', track(t, [0, 0.1], [0.3, 0.62], [0.52, 1.2], [0.66, 1.25], [1, 2]));
      const up = track(t, [0, 0], [0.28, 0.35], [0.52, 1], [0.68, 1], [1, 0]);
      rig.turn(p, 'smallarm0', 0, 0, 16 * up);
      return crab(rig, p, 0.0042 * up, 3 * up);
    },
  },
  /** Claw against claw: braced on all legs, it shoves the rival's great claw away from the hole. */
  fiddlerPush: {
    seconds: 1.3,
    fps: 16,
    loop: true,
    at(rig, t) {
      const p = rig.pose();
      const shove = 0.5 - 0.5 * cos(TAU * t);
      p[rig.index.root].t.z += 0.004 * shove;
      rig.turn(p, 'bigarm1', 0, -16, 0);
      rig.turn(p, 'bigarm2', -6 - 7 * shove, -52 - 6 * sin(TAU * t * 2), 0);
      rig.turn(p, 'bigfinger', 0, 0, 10 * sin(TAU * t * 2) ** 2);
      crab(rig, p, 0.002 * shove);
      [['L', 1], ['R', -1]].forEach(([s, q]) => [0, 1, 2, 3].forEach((i) => rig.turn(p, `leg${s}${i}_0`, 0, q * 14 * shove, 0)));
      return p;
    },
  },
  /** Digging: it tips over to its left and rakes the sand out with the legs of that side. */
  fiddlerDig: {
    seconds: 1.1,
    fps: 20,
    loop: true,
    at(rig, t) {
      const p = crab(rig, rig.pose(), -0.002, -20);
      [0, 1, 2, 3].forEach((i) => { const w = sin(TAU * t - i * 0.7); rig.turn(p, `legL${i}_0`, 0, 10 * w, -26 + 12 * w); rig.turn(p, `legL${i}_1`, 0, 0, -16 - 16 * w); });
      return p;
    },
  },
  /** Shut in: the legs drawn up, the great claw laid before the face like a door. */
  fiddlerTuck: {
    seconds: 5,
    fps: 4,
    loop: true,
    at(rig, t) {
      const p = rig.pose();
      p[rig.index.root].t.y += -0.0022 + 0.0002 * sin(TAU * t);
      [['L', 1], ['R', -1]].forEach(([s, q]) => [0, 1, 2, 3].forEach((i) => { rig.turn(p, `leg${s}${i}_0`, 0, 0, q * 22); rig.turn(p, `leg${s}${i}_1`, 0, 0, -q * 38); }));
      ['L', 'R'].forEach((s) => rig.turn(p, `eye${s}`, 55, 0, s === 'L' ? -8 : 8));
      return p;
    },
  },
  /** Drumming at the door: the great claw raps on the sand. */
  fiddlerDrum: {
    seconds: 0.9,
    fps: 40,
    loop: true,
    at(rig, t) {
      const p = rig.pose();
      const rap = Math.abs(sin(TAU * t * 3)) * track(t, [0, 0], [0.08, 1], [0.7, 1], [0.8, 0]);
      rig.turn(p, 'bigarm0', -9 * rap, 0, 0);
      rig.turn(p, 'bigarm2', -12 * rap, 0, 0);
      return crab(rig, p, 0.0012 * rap);
    },
  },
  tortoiseWalk: { seconds: 1.2, fps: 20, loop: true, speed: 0.139, at: (rig, t) => plod(rig, t, { long: 0.105, high: 0.004, stretch: 0.3 }) },
  /** The dash for the hole: high on its legs, the neck stretched out. */
  tortoiseRun: { seconds: 0.62, fps: 34, loop: true, speed: 0.274, at: (rig, t) => plod(rig, t, { long: 0.108, high: 0.013, stretch: 1 }) },
  /** Shut: the head drawn in, the armored forelegs folded before it, the soles of the hind feet closing the back. */
  tortoiseShell: { seconds: 5, fps: 4, loop: true, at: (rig, t) => { const b = 0.0012 * sin(TAU * t); const p = tortoise(rig, rig.pose(), { front: [[0.036, 0.046 + b, 0.138, 22, -26], [0.031, 0.044 + b, 0.144, 22, -26]], hind: [[0.064, 0.034, -0.108, 66, 6], [0.064, 0.034, -0.108, 66, 6]], low: 0.0205, pull: 1.25, nod: 6, fold: 78 }); rig.turn(p, 'tail', 20, 74, 0); return p; } },
  /** Flat in the warm sand, legs and neck stretched out. */
  tortoiseBask: { seconds: 8, fps: 4, loop: true, at: (rig, t) => { const w = sin(TAU * t); return tortoise(rig, rig.pose(), { front: [[0.132, 0.039, 0.092, 14, 46], [0.128, 0.039, 0.104, 14, 38]], hind: [[0.094, 0.036, -0.140, 66, 30], [0.092, 0.036, -0.134, 66, 30]], low: 0.0205, pull: -0.5, nod: 15 + 1.5 * w, look: 7 }); } },
  /** The front legs are its spades: two scoops with one, two with the other, while the shell leans over to give it reach. */
  tortoiseDig: {
    seconds: 2.6,
    fps: 20,
    loop: true,
    at(rig, t) {
      const scoop = (lag) => {
        const u = ((t + lag) % 1) * 2;
        if (u >= 1) return [0.100, 0.034, 0.112, 0, 0];
        const v = (u * 2) % 1;
        return [track(v, [0, 0.100], [0.3, 0.052], [0.5, 0.060], [0.78, 0.128], [1, 0.100]), track(v, [0, 0.034], [0.2, 0.066], [0.42, 0.018], [0.62, 0.022], [0.8, 0.052], [1, 0.034]), track(v, [0, 0.112], [0.26, 0.158], [0.42, 0.150], [0.74, 0.030], [1, 0.112]), track(v, [0, 0], [0.24, -30], [0.44, 34], [0.76, 62], [1, 0]), track(v, [0, 0], [0.3, -30], [0.76, 40], [1, 0])];
      };
      const side = track(t, [0, 0], [0.08, 1], [0.44, 1], [0.56, -1], [0.92, -1], [1, 0]);
      return tortoise(rig, rig.pose(), { front: [scoop(0), scoop(0.5)], hind: [[...REAR.slice(0, 2), -0.112], [...REAR.slice(0, 2), -0.112]], low: 0.006, tilt: [5 + 1.6 * sin(TAU * 4 * t), -5 * side, -5 * side], pull: 0.55, nod: 12, look: 8 * side });
    },
  },
  /** How a male greets: quick nods that grow. */
  tortoiseBob: { seconds: 1.9, fps: 24, at: (rig, t) => { const much = track(t, [0, 0], [0.5, 1], [0.82, 1], [1, 0]); const w = sin(TAU * 4 * t); return tortoise(rig, rig.pose(), { front: [FORE, FORE], hind: [REAR, REAR], low: -0.008 * much, tilt: [-3 * much, 0, 0], pull: -0.3 * much, nod: -8 * much + 24 * much * w }); } },
  /** On its back: the legs row in the air, the neck pushes. The game turns the body over. */
  tortoiseBack: { seconds: 1.8, fps: 16, loop: true, at: (rig, t) => { const w = (lag) => sin(TAU * (t + lag)); const fore = (lag) => [0.112 + 0.012 * w(lag), 0.052 + 0.016 * w(lag + 0.25), 0.105 + 0.045 * w(lag), 20 * w(lag), 10]; const rear = (lag) => [0.088, 0.036 + 0.012 * w(lag + 0.25), -0.105 + 0.03 * w(lag), 24 * w(lag), 8]; return tortoise(rig, rig.pose(), { front: [fore(0), fore(0.45)], hind: [rear(0.6), rear(0.1)], tilt: [0, 0, 6 * w(0.2)], pull: -0.6, nod: -34 + 10 * w(0.1), look: 22 * w(0.05) }); } },
  /** The hind feet dig in turn. Each lowers itself into the hole behind the shell, turns, and lifts a little sand out to its side. */
  tortoiseScoop: {
    seconds: 4,
    fps: 14,
    loop: true,
    at(rig, t) {
      const scoop = (lag) => { const u = (t + lag) % 1; return [track(u, [0, 0.082], [0.14, 0.046], [0.34, 0.040], [0.5, 0.098], [0.62, 0.082], [1, 0.082]), track(u, [0, 0.024], [0.1, 0.030], [0.24, -0.004], [0.34, 0.002], [0.44, 0.040], [0.56, 0.024], [1, 0.024]), track(u, [0, -0.100], [0.14, -0.120], [0.34, -0.124], [0.5, -0.112], [0.62, -0.100], [1, -0.100]), track(u, [0, 0], [0.2, 52], [0.4, 70], [0.6, 0], [1, 0]), track(u, [0, 0], [0.2, -20], [0.46, 44], [0.62, 0], [1, 0])]; };
      const side = sin(TAU * (t - 0.02));
      return tortoise(rig, rig.pose(), { front: [FORE, FORE], hind: [scoop(0), scoop(0.5)], low: 0.004, tilt: [-5, 3 * side, 3 * side], pull: 0.25, nod: 4 });
    },
  },
  /** Laying: still, half in its shell, and a slow push for every egg. */
  tortoiseLay: { seconds: 4, fps: 8, loop: true, at: (rig, t) => { const push = track(t, [0, 0], [0.2, 1], [0.42, 0.9], [0.6, 0], [1, 0]); return tortoise(rig, rig.pose(), { front: [FORE, FORE], hind: [[0.088, 0.020, -0.112, 30, 20], [0.088, 0.020, -0.112, 30, 20]], low: 0.008 + 0.003 * push, tilt: [-6 - 2 * push, 0, 0], pull: 0.5 + 0.3 * push, nod: 6 }); } },
  ospreyHover: beatOf('eat', 2.992, 3.377),
  ospreyFlap: beatOf('move', 0.925, 1.258),
  ospreyHaul: beatOf('move', 0.925, 1.258, 7.5),
  /** Rowing up out of the water with the catch. */
  ospreyRow: beatOf('eat', 6.088, 6.473),
  /** Bowed wings, eyes on the water; the second half runs back to the start. */
  ospreyGlide: { seconds: 9, fps: 6, loop: true, at: (rig, t) => osprey(rig, 'idle', 4.9 * (1 - Math.abs(2 * t - 1))) },
  ospreyCarry: { seconds: 9, fps: 6, loop: true, at: (rig, t) => claws(rig, osprey(rig, 'idle', 4.9 * (1 - Math.abs(2 * t - 1))), 7.5) },
  /** Wings drawn back, feet still tucked away, the tips trembling in the wind. */
  ospreyStoop: {
    seconds: 0.4,
    fps: 20,
    loop: true,
    at(rig, t) {
      const p = claws(rig, osprey(rig, 'eat', 3.95), null);
      ['wingL2', 'wingR2'].forEach((n, i) => rig.turn(p, n, 1.6 * sin(TAU * (t * 2 + i * 0.3)), 0, 1.6 * cos(TAU * (t * 2 + i * 0.3))));
      return p;
    },
  },
  /** The feet are thrown forward and open, wings back out of the way, then they clench. */
  ospreyStrike: { seconds: 0.5, fps: 36, at: (rig, t) => osprey(rig, 'eat', 3.95 + 0.72 * t) },
  ospreyShake: { seconds: 0.95, fps: 40, at: (rig, t) => osprey(rig, 'eat', 6.65 + 0.95 * t) },
  /** A crane takes an insect off the grass: one quick stab. */
  cranePeck: { seconds: 0.62, fps: 32, at: (rig, t) => stoop(rig, track(t, [0, 0], [0.34, 1], [0.5, 1], [1, 0])) },
  /** The bill goes deep into the ground, again and again, until it feels something. */
  craneProbe: {
    seconds: 1.5,
    fps: 24,
    at(rig, t) {
      if (t > 0.18 && t < 0.78) return rig.sample('eat', 1.5 + (t - 0.18) * 3.4);
      const p = t < 0.5 ? rig.sample('eat', 0.25 + 1.25 * track(t, [0, 0], [0.18, 1])) : rig.sample('eat', 3.54 + 3.96 * track(t, [0.78, 0.5], [1, 1]));
      return p;
    },
  },
  /** Bends down to a colt and holds still while it takes the food out of the bill. */
  craneGive: {
    seconds: 1.5,
    fps: 24,
    at(rig, t) {
      const p = stoop(rig, 0.62 * track(t, [0, 0], [0.28, 1], [0.74, 1], [1, 0]) + 0.03 * sin(TAU * t * 3) * track(t, [0.28, 0], [0.36, 1], [0.6, 1], [0.7, 0]));
      rig.turn(p, 'jaw', 9 * track(t, [0.3, 0], [0.42, 1], [0.66, 1], [0.8, 0]), 0, 0);
      return p;
    },
  },
  /** The unison call. He throws his head far back and calls once, long; she holds hers lower and calls twice, short. */
  craneCall: { seconds: 1.5, fps: 24, at: (rig, t) => bugle(rig, t, 1, [[0.2, 0.74]]) },
  craneAnswer: { seconds: 1.5, fps: 24, at: (rig, t) => bugle(rig, t, 0.55, [[0.18, 0.4], [0.52, 0.74]]) },
  /** On its guard: the neck as tall as it goes, looking about. */
  craneWatch: {
    seconds: 5,
    fps: 12,
    loop: true,
    at(rig, t) {
      const p = rig.sample('idle', 0);
      const side = track(t, [0, 0], [0.06, 1], [0.3, 1], [0.36, -1], [0.62, -1], [0.7, 0.4], [0.9, 0.4], [1, 0]);
      tall(rig, p, 1);
      rig.turn(p, 'neck6', 0, 14 * side, 0);
      rig.turn(p, 'head', 0, 32 * side, 0);
      return p;
    },
  },
  /** Asleep in the water: on one leg, the head laid back over a wing. */
  craneSleep: {
    seconds: 6,
    fps: 6,
    loop: true,
    at(rig, t) {
      const p = rig.sample('idle', 0);
      const air = sin(TAU * t);
      p[rig.index.body].t.y += 0.004 * air;
      p[rig.index.body].t.x += 0.03;
      [[0, 26], [1, -14], [2, -34], [3, -40], [4, -34], [5, -22], [6, 0], [7, 34]].forEach(([i, x]) => rig.turn(p, `neck${i}`, x + 0.6 * air, i > 3 ? 26 : 8, 0));
      rig.turn(p, 'head', 40, 30, 0);
      rig.turn(p, 'legR', 34, 0, 4);
      rig.turn(p, 'shinR', -112, 0, 0);
      ['footR', 'toeR0', 'toeR1', 'toeR2'].forEach((n) => rig.turn(p, n, n === 'footR' ? 74 : 12, 0, 0));
      rig.turn(p, 'legL', 0, 0, 3);
      rig.turn(p, 'footL', 0, 0, -3);
      return p;
    },
  },
  /** The body with open wings, while they are folded away: the other body takes over from this one, and the wings grow out of it. */
  craneFolded: { seconds: 10, fps: 5, loop: true, at: (rig, t) => { const p = rig.sample('idle', 10 * t); wings(rig, p, 0, {}); return p; } },
  // With open wings (the body of sculpt/open.mjs). Each begins and ends with the wings folded away, so that the other body can take over.
  /** The dance: a deep bow with open wings, then the head comes up high. */
  craneBow: {
    seconds: 1.7,
    fps: 24,
    at(rig, t) {
      const p = stoop(rig, track(t, [0.08, 0], [0.36, 0.86], [0.5, 0.94], [0.76, 0], [1, 0]));
      const up = track(t, [0.64, 0], [0.8, 1], [0.9, 1], [1, 0]);
      tall(rig, p, up);
      wings(rig, p, track(t, [0, 0], [0.13, 1], [0.86, 1], [1, 0]), { lift: track(t, [0, -10], [0.36, 34], [0.52, 30], [0.72, -6], [0.84, 24], [1, 4]), hand: track(t, [0, -10], [0.36, 12], [0.7, -20], [0.84, 6], [1, -8]), fold: track(t, [0, 1], [0.2, 0.12], [0.8, 0.12], [1, 1]), twist: -18 });
      return p;
    },
  },
  /** The dance: up into the air with beating wings and dangling legs. The middle of the leap is at 0.5. */
  craneLeap: {
    seconds: 1.35,
    fps: 30,
    at(rig, t) {
      const p = rig.sample('idle', 0);
      const fly = Math.min(1, Math.max(0, (t - 0.24) / 0.52));
      const high = 0.86 * 4 * fly * (1 - fly);
      const low = track(t, [0, 0], [0.2, 0.17], [0.27, 0], [0.76, 0.02], [0.84, 0.13], [1, 0]);
      const tilt = track(t, [0, 0], [0.2, 16], [0.32, -20], [0.6, -14], [0.78, 6], [1, 0]);
      const body = p[rig.index.body];
      body.t.y += high - low;
      rig.turn(p, 'body', tilt, 0, 0);
      if (fly > 0 && fly < 1) dangle(rig, p, sin(PI * fly), tilt); else plant(rig, p, tilt);
      tall(rig, p, track(t, [0.1, 0], [0.34, 1], [0.7, 0.8], [0.9, 0]));
      rig.turn(p, 'neck2', -tilt * 0.6, 0, 0);
      const beat = track(t, [0, 0], [0.18, 60], [0.36, -28], [0.5, 50], [0.64, -18], [0.8, 42], [1, 6]);
      wings(rig, p, track(t, [0, 0], [0.12, 1], [0.88, 1], [1, 0]), { lift: beat, hand: track(t, [0, 0], [0.2, 10], [0.28, 26], [0.42, -24], [0.56, 24], [0.68, -20], [0.86, 10], [1, 0]), fold: track(t, [0, 1], [0.16, 0.05], [0.84, 0.1], [1, 1]), twist: track(t, [0, 0], [0.26, 14], [0.4, -16], [0.55, 12], [1, 0]) });
      return p;
    },
  },
  /** The dance: a tuft of grass, thrown over the head. It leaves the bill at 0.56. */
  craneToss: {
    seconds: 1.5,
    fps: 24,
    at(rig, t) {
      const p = stoop(rig, track(t, [0.04, 0], [0.26, 1], [0.38, 1], [0.56, 0], [1, 0]));
      const back = track(t, [0.42, 0], [0.58, 1], [0.72, 0.8], [0.9, 0]);
      tall(rig, p, back);
      rig.turn(p, 'neck6', -16 * back, 0, 0);
      rig.turn(p, 'head', -44 * back, 0, 0);
      rig.turn(p, 'jaw', 20 * track(t, [0.18, 0], [0.24, 1], [0.32, 0.2], [0.5, 0.2], [0.58, 1], [0.8, 0]), 0, 0);
      wings(rig, p, track(t, [0.24, 0], [0.4, 1], [0.86, 1], [1, 0]), { lift: track(t, [0.24, 0], [0.56, 46], [0.7, 8], [0.82, 30], [1, 0]), hand: track(t, [0.3, -14], [0.56, 14], [0.7, -14], [1, 0]), fold: track(t, [0.24, 1], [0.5, 0.2], [0.84, 0.3], [1, 1]), twist: -10 });
      return p;
    },
  },
  /** Face to face with a hunter: wings wide with the tips to the ground, the neck drawn in, the bill pointed at it, hissing. */
  craneStand: { seconds: 1.6, fps: 16, loop: true, at: (rig, t) => threat(rig, rig.sample('idle', 0), t, 1) },
  craneMarch: { seconds: 1.3, fps: 20, loop: true, speed: 0.5444 / 2.23, at: (rig, t) => threat(rig, rig.sample('move', 1.3 * t), t, 0.8) },
  /** A jump with both feet forward. They strike at 0.45. */
  craneKick: {
    seconds: 0.95,
    fps: 30,
    at(rig, t) {
      const p = rig.sample('idle', 0);
      const fly = Math.min(1, Math.max(0, (t - 0.16) / 0.62));
      const kick = track(t, [0.18, 0], [0.42, 1], [0.54, 1], [0.76, 0]);
      const tilt = track(t, [0, 0], [0.14, 14], [0.42, -34], [0.56, -30], [0.8, 8], [1, 0]);
      p[rig.index.body].t.y += 0.5 * 4 * fly * (1 - fly) - track(t, [0, 0], [0.14, 0.13], [0.2, 0], [0.8, 0], [0.88, 0.1], [1, 0]);
      rig.turn(p, 'body', tilt, 0, 0);
      if (fly > 0 && fly < 1) [['L', 1], ['R', -1]].forEach(([s, q]) => { rig.turn(p, `leg${s}`, 18 * (1 - kick) - 46 * kick, 0, q * 4); rig.turn(p, `shin${s}`, -46 * (1 - kick) - 6 * kick, 0, 0); rig.turn(p, `foot${s}`, 40 * (1 - kick) - 34 * kick, 0, 0); }); else plant(rig, p, tilt);
      draw(rig, p, 0.7);
      rig.turn(p, 'neck2', -tilt * 0.7, 0, 0);
      rig.turn(p, 'jaw', 16, 0, 0);
      wings(rig, p, 1, { lift: track(t, [0, -4], [0.14, 58], [0.42, -20], [0.62, 44], [0.86, 4], [1, -4]), hand: track(t, [0, -16], [0.22, 24], [0.5, -20], [0.7, 14], [1, -16]), fold: 0.05, twist: track(t, [0, -46], [0.2, 0], [0.8, -10], [1, -46]) });
      return p;
    },
  },
  // ---- the black bear ----
  /** Up a trunk, forepaws and hind paws in turn. The game tilts the body so that its belly is on the bark; backwards it is the way down. */
  bearClimb: { seconds: 1, fps: 20, loop: true, speed: 0.27, at(rig, t) { const p = rig.pose(); hug(rig, p, [0, 0.5, 0.55, 0.05].map((lag) => { const u = (t + lag) % 1; return [track(u, [0, 0.15], [0.62, -0.15], [1, 0.15]), track(u, [0.62, 0], [0.8, 1], [1, 0])]; }), 1.5 * sin(TAU * t)); rig.turn(p, 'neck', -8, 5 * sin(TAU * t), 0); return p; } },
  /** Holds on up there and looks around. */
  bearCling: { seconds: 5, fps: 8, loop: true, at(rig, t) { const p = rig.pose(); hug(rig, p, [[0.08, 0], [-0.06, 0], [0.02, 0], [-0.05, 0]], 0, 0.006 * sin(TAU * 2 * t)); const look = track(t, [0, 0], [0.18, 1], [0.4, 1], [0.6, -1], [0.85, -1], [1, 0]); rig.turn(p, 'neck', -24, 24 * look, 0); rig.turn(p, 'head', -4, 26 * look, 0); return p; } },
  /** One forepaw goes into the hole and brings the comb to the mouth. */
  bearScoop: {
    seconds: 1.5,
    fps: 20,
    at(rig, t) {
      const p = rig.pose();
      const [into, eats] = [track(t, [0, 0], [0.22, 1], [0.38, 1], [0.6, 0]), track(t, [0.4, 0], [0.6, 1], [0.86, 1], [1, 0])];
      hug(rig, p, [[0.1, 0], [-0.06, 0], [0.02, 0], [-0.05, 0]], 0);
      rig.turn(p, 'neck', -10 - 6 * eats, -8 * into, 0);
      rig.turn(p, 'head', 14 * eats, 0, 5 * eats * sin(TAU * 3 * t));
      rig.turn(p, 'jaw', 14 * eats * (0.5 + 0.5 * sin(TAU * 4 * t)), 0, 0);
      const spots = feet(rig, p);
      spots[1].at.lerp(new Vector3(-0.02, 0.06, 0.78), into).lerp(rig.at(p, 'jaw').add(new Vector3(-0.03, -0.07, 0.06)), eats);
      stand(rig, p, spots);
      return p;
    },
  },
  /** Upright on the hind legs, the nose in the wind. */
  bearStand: { seconds: 3, fps: 12, loop: true, at(rig, t) { const p = rig.pose(); upright(rig, p, 74, 0.02 * sin(TAU * t)); const sniff = 0.5 + 0.5 * sin(TAU * 4 * t); rig.turn(p, 'neck', 26, 16 * sin(TAU * t), 0); rig.turn(p, 'head', 18 - 7 * sniff, 10 * sin(TAU * t - 0.5), 0); return p; } },
  /** Its back against a trunk: up and down, and from side to side. */
  bearRub: { seconds: 1.4, fps: 18, loop: true, at(rig, t) { const p = rig.pose(); upright(rig, p, 86, 0.05 * sin(TAU * t) - 0.05, 6 * sin(TAU * t + 0.8)); rig.turn(p, 'neck', 10, 0, 9 * sin(TAU * t)); rig.turn(p, 'head', -6, 0, 9 * sin(TAU * t - 0.4)); return p; } },
  /** Sits like a child, holds the food in its forepaws and eats. */
  bearSit: {
    seconds: 2.4,
    fps: 14,
    loop: true,
    at(rig, t) {
      const p = rig.pose();
      const chew = 0.5 - 0.5 * cos(TAU * 4 * t);
      const up = 0.5 - 0.5 * cos(TAU * t);
      const hip = p[rig.index.spine0];
      hip.t.y -= 0.40;
      rig.turn(p, 'spine0', -58, 0, 0);
      rig.turn(p, 'spine1', 14, 0, 0);
      rig.turn(p, 'spine2', 10, 0, 0);
      rig.turn(p, 'neck', 26 + 5 * up, 0, 0);
      rig.turn(p, 'head', 16, 0, 4 * sin(TAU * t));
      rig.turn(p, 'jaw', 13 * chew, 0, 0);
      const spots = feet(rig, rig.pose());
      const mouth = rig.at(p, 'jaw');
      [1, -1].forEach((q, i) => {
        spots[i].at.set(q * 0.07, mouth.y - 0.13 - 0.08 * (1 - up), mouth.z + 0.09);
        spots[i].turn.premultiply(spun(0, 0, q * -60)).premultiply(spun(-40, 0, 0));
        spots[i + 2].at.set(q * 0.21, 0.1, -0.12);
        spots[i + 2].turn.premultiply(spun(-62, q * 18, 0));
      });
      stand(rig, p, spots);
      return p;
    },
  },
  /** Sits upright with her arms round her cubs, looks down at them and breathes. */
  bearNurse: {
    seconds: 4.8,
    fps: 8,
    loop: true,
    at(rig, t) {
      const p = rig.pose();
      const up = 0.5 - 0.5 * cos(TAU * t);
      const hip = p[rig.index.spine0];
      hip.t.y -= 0.40;
      rig.turn(p, 'spine0', -58, 0, 0);
      rig.turn(p, 'spine1', 14, 0, 0);
      rig.turn(p, 'spine2', 10, 0, 0);
      rig.turn(p, 'neck', 34 + 4 * up, 0, 0);
      rig.turn(p, 'head', 26, 0, 7 * sin(TAU * t));
      const spots = feet(rig, rig.pose());
      const mouth = rig.at(p, 'jaw');
      [1, -1].forEach((q, i) => {
        spots[i].at.set(q * 0.20, 0.40 + 0.02 * up, mouth.z + 0.02);
        spots[i].turn.premultiply(spun(0, 0, q * -35)).premultiply(spun(-20, 0, 0));
        spots[i + 2].at.set(q * 0.21, 0.1, -0.12);
        spots[i + 2].turn.premultiply(spun(-62, q * 18, 0));
      });
      stand(rig, p, spots);
      return p;
    },
  },
  /** Both forepaws pull at a log or tear the ground open, the nose close by. */
  bearDig: {
    seconds: 1.1,
    fps: 22,
    loop: true,
    at(rig, t) {
      const p = rig.pose();
      const spots = feet(rig, p);
      const pull = track(t, [0, 0], [0.25, -0.4], [0.6, 1], [1, 0]);
      p[rig.index.spine0].t.z -= 0.06 + 0.05 * pull;
      p[rig.index.spine0].t.y -= 0.05;
      rig.turn(p, 'spine1', 9, 0, 0);
      rig.turn(p, 'neck', 32 + 4 * pull, 6 * sin(TAU * t), 0);
      rig.turn(p, 'head', 2, 0, 0);
      [0, 1].forEach((i) => {
        const u = (t + i * 0.5) % 1;
        spots[i].at.z += 0.2 * track(u, [0, 0], [0.22, 1], [0.55, -0.4], [0.7, 0], [1, 0]) + 0.06;
        spots[i].at.y += 0.14 * track(u, [0, 0], [0.12, 1], [0.24, 0.1], [0.55, 0], [0.64, 0.3], [0.74, 0], [1, 0]);
      });
      stand(rig, p, spots);
      return p;
    },
  },
  /** On its belly, the chin on the forepaws. */
  bearSleep: {
    seconds: 5,
    fps: 6,
    loop: true,
    at(rig, t) {
      const p = rig.pose();
      const breath = 0.5 - 0.5 * cos(TAU * t);
      p[rig.index.spine0].t.y -= 0.36 - 0.012 * breath;
      rig.turn(p, 'spine0', -4, 0, 0);
      rig.turn(p, 'spine1', 4, 0, 0);
      rig.turn(p, 'neck', 14, 10, 0);
      rig.turn(p, 'head', -14, 8, 6);
      const spots = feet(rig, rig.pose());
      [1, -1].forEach((q, i) => {
        spots[i].at.set(q * 0.13, 0.07, 0.66);
        spots[i].turn.premultiply(spun(-8, q * -14, 0));
        spots[i + 2].at.set(q * 0.27, 0.08, -0.2);
        spots[i + 2].turn.premultiply(spun(0, q * 22, 0));
      });
      stand(rig, p, spots);
      return p;
    },
  },
  /** Only the head and the top of the back are out of the water, and all four legs paddle. */
  bearSwim: {
    seconds: 1.1,
    fps: 16,
    loop: true,
    speed: 0.75,
    at(rig, t) {
      const p = rig.pose();
      rig.turn(p, 'spine0', -6, 0, 2 * sin(TAU * t));
      rig.turn(p, 'neck', -20, 0, 0);
      rig.turn(p, 'head', 18, 0, 0);
      [['L', 0], ['R', 0.5]].forEach(([s, lag]) => {
        const [a, b] = [sin(TAU * (t + lag)), sin(TAU * (t + lag + 0.45))];
        rig.turn(p, `arm${s}`, -22 + 34 * a, 0, 0);
        rig.turn(p, `forearm${s}`, 26 + 26 * cos(TAU * (t + lag)), 0, 0);
        rig.turn(p, `thigh${s}`, 6 + 26 * b, 0, 0);
        rig.turn(p, `shin${s}`, 20 + 18 * cos(TAU * (t + lag + 0.45)), 0, 0);
      });
      return p;
    },
  },
  /** A low moan: the head forward, the mouth a little open. */
  bearCall: { seconds: 2, fps: 14, at(rig, t) { const p = rig.sample('idle', 0); const up = track(t, [0, 0], [0.2, 1], [0.8, 1], [1, 0]); rig.turn(p, 'neck', 7 * up, 0, 0); rig.turn(p, 'head', -14 * up, 0, 0); rig.turn(p, 'jaw', 13 * track(t, [0.1, 0], [0.25, 1], [0.42, 0.5], [0.55, 1], [0.8, 0]), 0, 0); return p; } },
  /** Ears back, a blow of air, a paw that slaps the ground, and the teeth clap together. */
  bearHuff: {
    seconds: 1.3,
    fps: 24,
    at(rig, t) {
      const p = rig.pose();
      const spots = feet(rig, p);
      const low = track(t, [0, 0], [0.15, 1], [0.8, 1], [1, 0]);
      const slap = track(t, [0.05, 0], [0.2, 1], [0.3, 0], [1, 0]);
      const lunge = track(t, [0.12, 0], [0.3, 1], [0.6, 0.6], [1, 0]);
      p[rig.index.spine0].t.y -= 0.04 * low;
      p[rig.index.spine0].t.z += 0.1 * lunge;
      rig.turn(p, 'spine1', 5 * low, 0, 0);
      rig.turn(p, 'neck', 20 * low, 0, 0);
      rig.turn(p, 'head', -20 * low, 0, 0);
      rig.turn(p, 'jaw', 20 * low * Math.max(0, sin(TAU * 4 * t)) ** 0.5, 0, 0);
      ['L', 'R'].forEach((s) => rig.turn(p, `ear${s}`, -45 * low, 0, 0));
      spots[0].at.y += 0.22 * slap; spots[0].at.z += 0.14 * lunge;
      stand(rig, p, spots);
      return p;
    },
  },
  // ---- her cubs: the same body with a big head, big ears and short legs ----
  cubIdle: cub('idle', { seconds: 10, fps: 6 }),
  cubEat: cub('eat', { seconds: 11, fps: 8 }),
  cubMove: cub('move', { seconds: 1.18, fps: 20, speed: 0.36 }),
  cubRun: cub('run'),
  cubClimb: cub('bearClimb'),
  cubCling: cub('bearCling'),
  cubSit: cub('bearSit'),
  cubSleep: cub('bearSleep'),
  cubSwim: cub('bearSwim'),
  // ---- the barred owl: in the air on the bones of sculpt/owl.mjs, on its feet on those of Floridamon ----
  owlGlide: { seconds: 3, fps: 10, loop: true, at(rig, t) { const p = rig.pose(); owlWings(rig, p, 10 + 1.2 * sin(TAU * t), -7, -11 + 1.6 * sin(TAU * t - 0.8)); return p; } },
  owlFlap: { seconds: 0.36, fps: 60, loop: true, at: (rig, t) => owlBeat(rig, rig.pose(), t) },
  /** The same with something in its claws: the feet hang down below the belly and hold together. */
  owlCarry: { seconds: 3, fps: 10, loop: true, at(rig, t) { const p = rig.pose(); owlWings(rig, p, 10 + 1.2 * sin(TAU * t), -7, -11 + 1.6 * sin(TAU * t - 0.8)); return owlFeet(rig, p, 0.42, 1); } },
  owlHaul: { seconds: 0.33, fps: 60, loop: true, at: (rig, t) => owlFeet(rig, owlBeat(rig, rig.pose(), t), 0.42, 1) },
  /** Upright before the branch, wings and tail against the air, feet out. */
  owlBrake: { seconds: 0.34, fps: 50, loop: true, at(rig, t) { const p = owlBeat(rig, rig.pose(), t, 0.62); rig.turn(p, 'body', -38); rig.turn(p, 'neck', 16); rig.turn(p, 'head', 22); rig.turn(p, 'tail', 30); return owlFeet(rig, p, 0.55, 0); } },
  /** Feet first at the end of a drop: the claws swing up in front of the face and open, the wings go back and up. */
  owlStrike: {
    seconds: 0.4,
    fps: 40,
    at(rig, t) {
      const p = rig.pose();
      const k = track(t, [0, 0], [0.55, 1], [1, 1]);
      owlWings(rig, p, 10 + 40 * k, -7 - 8 * k, -11 - 14 * k, 16 * k);
      rig.turn(p, 'body', -30 * k);
      rig.turn(p, 'neck', 14 * k);
      rig.turn(p, 'head', 18 * k);
      rig.turn(p, 'tail', 24 * k);
      return owlFeet(rig, p, k, track(t, [0.75, 0], [1, 1]));
    },
  },
  /** The model's own calm looking about, with a slow blink now and then. */
  owlIdle: { seconds: 11, fps: 10, loop: true, at(rig, t) { const p = rig.sample('idle', 11 * t); owlLids(rig, p, Math.max(...[0.12, 0.47, 0.86].map((at) => track(t, [at, 0], [at + 0.01, 1], [at + 0.025, 1], [at + 0.036, 0])))); return p; } },
  /** Bows, swells and hoots its notes in time with the recording: who cooks for you, who cooks for you all. */
  owlCall: {
    seconds: 3,
    fps: 24,
    at(rig, t) {
      const p = rig.sample('idle', 0);
      const lean = track(t, [0, 0], [0.05, 1], [0.93, 1], [1, 0]);
      const hoot = OWL_NOTES.reduce((most, at, i) => Math.max(most, track(t, [at - 0.03, 0], [at + 0.01, 1], [at + (i === 7 ? 0.09 : 0.03), 0.9], [at + (i === 7 ? 0.14 : 0.06), 0])), 0);
      rig.turn(p, 'body', 24 * lean + 3 * hoot);
      rig.turn(p, 'chest', 3 * hoot);
      rig.turn(p, 'neck', -8 * lean + 7 * hoot);
      rig.turn(p, 'head', -14 * lean - 7 * hoot);
      rig.turn(p, 'tail', -10 * lean - 5 * hoot);
      p[rig.index.chest].s.multiplyScalar(1 + 0.05 * lean + 0.045 * hoot);
      return p;
    },
  },
  /** By day it sits upright and fluffed, its chin on its chest, and breathes slowly. */
  owlSleep: {
    seconds: 5,
    fps: 5,
    loop: true,
    at(rig, t) {
      const p = rig.sample('idle', 0);
      const air = sin(TAU * t);
      p[rig.index.chest].s.multiplyScalar(1.04 + 0.012 * air);
      rig.turn(p, 'body', -3);
      rig.turn(p, 'neck', 9 + air);
      rig.turn(p, 'head', 15);
      owlLids(rig, p, 1);
      return p;
    },
  },
  /** A young one that cannot fly walks up a trunk: bill and one foot hold, the other foot reaches, the wings row. */
  owlClimb: {
    seconds: 1,
    fps: 20,
    loop: true,
    at(rig, t) {
      const p = rig.sample('idle', 0);
      const w = sin(TAU * t);
      rig.turn(p, 'body', 8 + 6 * cos(TAU * t * 2), 6 * w, 5 * w);
      rig.turn(p, 'neck', -10 + 16 * cos(TAU * t * 2), 0, 0);
      rig.turn(p, 'head', -14 - 10 * cos(TAU * t * 2), -5 * w, 0);
      [['L', 1], ['R', -1]].forEach(([s, q]) => {
        rig.turn(p, `thigh${s}`, -34 - 26 * q * w, 0, q * 12);
        rig.turn(p, `foot${s}`, -30, 0, 0);
        rig.turn(p, `wing${s}`, 0, -q * 14, q * (30 + 16 * sin(TAU * t + q)));
      });
      return p;
    },
  },
  /** A hungry young one leans forward, sways its head and hisses. */
  owlBeg: {
    seconds: 2,
    fps: 16,
    loop: true,
    at(rig, t) {
      const p = rig.sample('idle', 0);
      const cry = track(t, [0, 0], [0.12, 1], [0.55, 1], [0.7, 0]);
      rig.turn(p, 'body', 16 * cry);
      rig.turn(p, 'neck', -4 * cry, 7 * sin(TAU * t * 2) * (1 - cry), 0);
      rig.turn(p, 'head', -20 * cry, 0, 11 * sin(TAU * t));
      [['L', 1], ['R', -1]].forEach(([s, q]) => rig.turn(p, `wing${s}`, 0, 0, q * 9 * cry * (1 + 0.4 * sin(TAU * t * 9))));
      return p;
    },
  },
};
export default MOVES;
