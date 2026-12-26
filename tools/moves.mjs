// Movements the Floridamon models do not have, posed on their own bones. t runs from 0 to 1.
import { Quaternion } from 'three';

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

/** Both front flippers of a sea turtle: up lifts them, back sweeps them along the shell, twist turns the blade. */
function flippers(rig, p, up, back, twist = 0, bend = 0, lean = 0) {
  [['L', 1], ['R', -1]].forEach(([s, q]) => {
    const [u, b] = [up + q * lean, back];
    rig.turn(p, `arm${s}`, twist, q * b, q * u);
    rig.turn(p, `hand${s}`, 0, q * bend, q * u * 0.35);
    rig.turn(p, `tip${s}`, 0, q * bend * 0.6, q * u * 0.25);
  });
}

const MOVES = {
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
};
export default MOVES;
