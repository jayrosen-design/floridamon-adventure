// A loggerhead's night on the beach: the heavy crawl, a dark, dry and quiet place, the nest, and the way back to the sea. Only at the Cape.
import { around, clamp, damp, lerp, smooth, turnTo } from '../util.js';

const DARK = [20.55, 7];
const dark = (hour) => hour >= DARK[0] || hour < DARK[1];
const DRY = 1.0; // m above the sea: beyond the reach of a high tide
/** What the body does at each step of a nest, for how many seconds. */
const STEPS = {
  pit: { clip: 'sweep', long: 7.2, then: 'dig' },
  dig: { clip: 'dig', long: 14 },
  lay: { clip: 'lay', long: 23 },
  cover: { clip: 'sweep', long: 9.6 },
};
const NEXT = { dig: 'lay', lay: 'cover', cover: 'done' };

/** The floodlights of the launch site shine from the south, and go down at nine for the turtles. */
export const glow = (hour) => smooth(19, 20.3, hour < 12 ? hour + 24 : hour) * (hour >= 21 || hour < 6 ? 0.55 : 1);

/** Where the beam of a flashlight falls on the sand. */
export const beam = (l) => ({ x: l.x + Math.sin(l.yaw + l.sweep) * 5.5, z: l.z + Math.cos(l.yaw + l.sweep) * 5.5 });

/** What speaks against a nest here, or null. */
export function against(p) {
  const { land, life } = p;
  if (p.shy) return 'shy';
  if (p.h < DRY) return 'damp';
  if (land.vegAt(p.x, p.z) > 0.7 || p.h > 2.6) return 'roots';
  if (glow(life.hour) * smooth(20, 150, p.z) > 0.42 || (p.lamp && !p.lamp.off && Math.hypot(p.lamp.x - p.x, p.lamp.z - p.z) < 16)) return 'bright';
  return null;
}

/** On sand every metre is hard work: a few pulls, then a pause to breathe. */
export function crawl(p, dt, way, push) {
  const { life, land } = p;
  const wet = smooth(-0.04, -0.38, p.h); // how much of its weight the water carries
  const { clips } = life.herd.kinds[p.id].head;
  p.heave = Math.max(0, (p.heave ?? 0) - dt);
  p.sigh = Math.max(0, (p.sigh ?? 0) - dt);
  p.beat = 0;
  if (p.state === 'attack' || p.state === 'scrub') p.state = 'free';
  p.up = false;
  const busy = p.nest && p.nest.step !== 'done';
  let want = p.state === 'free' && !busy && !(p.sigh > 0) ? push * lerp(p.heave > 0 ? 0.85 : 0.42, 2, wet) : 0;
  if (busy && push > 0.3) p.on('busy');
  if (way !== null && want > 0) {
    p.yaw = turnTo(p.yaw, way, lerp(0.75, 1.25, wet) * dt);
    want *= clamp(1.35 - Math.abs(around(p.yaw, way)) * 0.5, 0.2, 1);
  }
  const pull = 0.5 + 0.8 * Math.sin(p.phase * Math.PI * 2) ** 2; // it moves in jerks
  p.v = damp(p.v, want * lerp(p.clip === 'crawl' ? pull : 1, 1, wet), 7, dt);
  p.x += Math.sin(p.yaw) * p.v * dt;
  p.z += Math.cos(p.yaw) * p.v * dt;
  p.h = land.height(p.x, p.z);
  if (!p.ready) { // by day it stays in the water
    const [sx, sz] = land.slope(p.x, p.z, 1.5);
    const steep = Math.hypot(sx, sz) || 1;
    p.x -= (sx / steep) * 0.6 * dt;
    p.z -= (sz / steep) * 0.6 * dt;
    p.on('shallow');
  }
  if (wet < 0.25 && p.v > 0.05) {
    p.wind -= dt * (p.heave > 0 ? 0.3 : 0.085);
    if (p.wind <= 0) { p.wind = 1; p.sigh = 2.4; p.on('pant'); }
    p.path = (p.path ?? 0) + p.v * dt;
    if (p.path > 0.3) { // left and right take turns, so its track is a row of commas
      p.path = 0;
      p.side = -(p.side ?? 1);
      if (p.h > 0.14) { p.trail.push({ x: p.x - Math.sin(p.yaw) * 0.1, z: p.z - Math.cos(p.yaw) * 0.1, yaw: p.yaw, side: p.side }); if (p.trail.length > 240) p.trail.shift(); }
      p.on('scrape');
    }
  } else if (p.v < 0.05) p.wind = Math.min(1, p.wind + dt * 0.25);
  if (p.shy && p.h < -0.3) p.shy = false; // back in the sea it can try again
  const sea = life.sea(p.x, p.z);
  p.y = damp(p.y, Math.max(p.h + 0.125, Math.min(sea - 0.05, p.h + 0.2)), 9, dt);
  p.vy = 0;
  p.under = false;
  life.lean(p, dt);
  const clip = p.sigh > 0 ? 'breath' : p.v < 0.05 ? 'rest' : wet > 0.6 ? 'move' : 'crawl'; // eslint-disable-line no-nested-ternary
  life.play(p, clip);
  life.advance(p, (dt / clips[clip].seconds) * (clip === 'crawl' ? clamp(p.v / 0.3, 0.7, 2) : 1));
}

/** The next step of the nest begins. */
function start(p, step) { p.nest.step = step; p.nest.t = 0; p.state = 'work'; p.v = 0; p.life.play(p, STEPS[step].clip, 0); p.on('step', step); }

/** Digging, laying and covering go on by themselves. */
export function work(p, dt) {
  const { nest: n, life } = p;
  const s = STEPS[n.step];
  const { seconds } = life.herd.kinds[p.id].head.clips[s.clip];
  const before = p.phase;
  life.advance(p, dt / seconds);
  n.t += dt;
  n.share = clamp(n.t / s.long);
  p.y = damp(p.y, p.h + 0.11, 5, dt);
  p.sigh = 0;
  if (n.step === 'lay') { const eggs = Math.floor(n.all * clamp((n.t - 1) / (s.long - 2.5))); if (eggs >= n.eggs + 2 || (eggs > n.eggs && eggs === n.all)) { p.on('egg', eggs - n.eggs); n.eggs = eggs; } } else if (Math.floor(before * 2) !== Math.floor(p.phase * 2)) p.on('scoop', n.step);
  if (n.t < s.long) return;
  if (s.then) { start(p, s.then); return; }
  p.state = 'free';
  n.next = NEXT[n.step];
  if (n.next === 'done') n.step = 'done';
  p.on('ended', n.next);
}

/** The buttons on land. */
export function ashore(p, input) {
  if (input.took('second') && p.wind > 0.2 && !(p.sigh > 0) && !p.nest?.next) { p.heave = 0.9; p.wind -= 0.12; p.on('heave'); }
  if (!input.took('main') || p.nest?.step === 'done') return;
  if (p.nest) { start(p, p.nest.next); return; }
  const no = p.ready && p.goes ? against(p) : 'shy';
  if (no) { p.on('no', no); return; }
  p.nest = { x: p.x, z: p.z, yaw: p.yaw, eggs: 0, all: 98 + Math.floor(p.life.rnd() * 33), share: 0 };
  start(p, 'pit');
}

export function buttons(p) {
  const { nest: n } = p;
  const main = !n ? ['dig', 'Dig', { off: !p.goes || Boolean(against(p)), want: p.goes && !against(p) }] : p.state === 'work' || n.step === 'done' ? [n.step === 'lay' ? 'egg' : 'dig', { pit: 'Digging', dig: 'Digging', lay: 'Laying', cover: 'Covering', done: 'Covered' }[n.step], { off: true }] : n.next === 'lay' ? ['egg', 'Lay', { want: true }] : ['dig', 'Cover', { want: true }]; // eslint-disable-line no-nested-ternary
  return { main, second: ['heave', 'Heave', { off: p.wind <= 0.2 || p.sigh > 0, hidden: Boolean(n && n.step !== 'done') }], extra: ['rise', 'Breathe', { hidden: true }] };
}

/** Somebody walks along the beach with a flashlight. White light on a turtle that has not laid yet makes it turn back. */
export function light(p, dt) {
  const { life, land } = p;
  const l = p.lamp;
  if (!l) {
    if (!(p.walks > 0) || !dark(life.hour) || p.h < 0.05) return;
    p.next = (p.next ?? 7) - dt;
    if (p.next > 0) return;
    const way = life.rnd() < 0.5 ? 1 : -1;
    const z = p.z - way * 38;
    let x = 100;
    while (land.height(x, z) < 0.55 && x > 40) x -= 0.5;
    p.lamp = { x, z, way, yaw: way > 0 ? 0 : Math.PI, sweep: 0, t: 0, step: 0 };
    p.walks -= 1;
    p.lit = 0;
    p.on('lamp');
    return;
  }
  l.t += dt;
  const h = land.height(l.x, l.z);
  const seen = !l.off && p.lit > 1 && Math.hypot(p.x - l.x, p.z - l.z) < 14;
  l.pause = l.off ? Math.max(0, l.pause - dt) : seen ? 1 : 0; // eslint-disable-line no-nested-ternary
  if (!(l.pause > 0)) { l.z += l.way * 1.35 * dt; l.x += (h - 0.55) * 1.4 * dt; l.step += dt * 5; }
  const face = seen ? Math.atan2(p.x - l.x, p.z - l.z) : l.way > 0 ? 0 : Math.PI; // eslint-disable-line no-nested-ternary
  l.yaw = turnTo(l.yaw, face, 1.6 * dt);
  l.sweep = seen ? damp(l.sweep, 0, 4, dt) : Math.sin(l.t * 0.8) * 0.55;
  const b = beam(l);
  const hit = !l.off && p.h > -0.35 && (Math.hypot(b.x - p.x, b.z - p.z) < 2.3 || Math.hypot(l.x - p.x, l.z - p.z) < 2.6);
  p.lit = Math.max(0, p.lit + dt * (hit ? (p.still > 0.6 && p.state === 'free' ? 0.4 : 1.2) : -0.5)); // eslint-disable-line no-nested-ternary
  if (p.lit > 1.5 && p.goes && !p.shy && (!p.nest || p.nest.step === 'pit' || (p.nest.step === 'dig' && !p.nest.next))) { // a false crawl
    p.shy = true;
    p.nest = null;
    p.state = 'free';
    l.off = true;
    l.pause = 5;
    p.on('shy');
  }
  if (Math.abs(l.z - p.z) > 46 || (l.off && l.t > 90)) { p.lamp = null; p.next = 30; }
}

/** The two goals of the night. */
export const goals = {
  nest: {
    step(story) {
      const { player: p, goal, life } = story;
      const now = dark(life.hour) || p.h > -0.4;
      if (now && !p.ready) p.on('dark');
      p.ready = now;
      p.goes = true;
      goal.first ??= goal.hint;
      goal.hint = !now ? goal.first : p.shy ? 'The light scared you. Crawl back into the water, then try another place.' : p.h > 0 ? 'Crawl up the beach to dry sand, away from the lights, until the Dig button glows.' : 'It is dark. Swim to the mark and crawl ashore.'; // eslint-disable-line no-nested-ternary
      p.walks ??= Math.min(3, story.day);
      const n = p.nest;
      goal.have = n ? { pit: 0.1 * n.share, dig: 0.1 + 0.25 * n.share, lay: 0.35 + 0.45 * n.share, cover: 0.8 + 0.2 * n.share, done: 1 }[n.step] : 0;
      if (n?.step === 'done') { p.goes = false; story.done(); }
    },
    // up on the sand it looks for a place by itself first; help comes when that takes long
    mark({ player: p, life, idle }) {
      if (!p.ready || p.nest || !dark(life.hour)) return null;
      if (p.shy) return { x: Math.max(p.x + 6, 92), y: 0.6, z: p.z };
      if (p.h < -0.1) return { x: 72, y: 0.8, z: Math.min(p.z, 40) };
      if (idle < 15 || !against(p)) return null;
      for (let r = 1; r < 40; r += 1) { // the nearest dry and dark spot
        for (let a = 0; a < 6.28; a += 0.5) { const [x, z] = [p.x + Math.sin(a) * r, p.z + Math.cos(a) * r]; const h = p.land.height(x, z); if (!against({ ...p, x, z, h })) return { x, y: h + 0.4, z }; }
      }
      return null;
    },
  },
  sea: {
    step(story, dt) {
      const { player: p, life } = story;
      p.ready = p.h > -1;
      p.away = (p.away ?? 0) + dt;
      if (life.hour > DARK[1] + 0.8 && life.hour < 19 && p.h > 0) { p.hot = (p.hot ?? 0) + dt; if (p.hot > 20) { p.hot = 0; p.lose('sun'); } }
      if (p.h < -1) story.done();
    },
    // the eye should find the way first; help comes when that takes long, or when it leads up into the dunes
    mark: ({ player: p }) => (p.away > 28 || p.x < p.nest.x - 5 ? { x: Math.max(p.x + 6, 92), y: 0.6, z: p.z } : null),
  },
};

const WHY = {
  damp: 'Still damp from the tide. Eggs need air, so crawl higher up.',
  roots: 'Too many roots to dig here. Go back down a little.',
  bright: 'Too much light here. Find a darker piece of beach, or lie still until the light has passed.',
  shy: 'Not now. Go back to the sea first and try again.',
};

/** Sounds, sand and words of the night. */
export function said(what, data, p, { sound, effects, ui, tell, g }, sigh) {
  const back = (d, side = 0) => [p.x - Math.sin(p.yaw) * d + Math.cos(p.yaw) * side, p.z - Math.cos(p.yaw) * d - Math.sin(p.yaw) * side];
  const sand = (x, z, n, k = 1) => { for (let i = 0; i < n; i += 1) { const a = p.yaw + Math.PI + (Math.random() - 0.5) * 1.5; effects.add('dust', x, p.h + 0.06, z, { size: 0.03 + Math.random() * 0.05, vx: Math.sin(a) * k * (0.5 + Math.random()), vy: 0.6 + Math.random() * k, vz: Math.cos(a) * k * (0.5 + Math.random()), fall: 4.5, grow: 0.12, life: 0.7 }); } };
  if (what === 'scrape') {
    sound.burst({ type: 'lowpass', from: 900, to: 260, long: 0.42, loud: p.h > 0 ? 0.24 : 0.12, attack: 0.08, pan: p.side * 0.3 });
    if (p.h > 0.3) sand(...back(0.1, -p.side * 0.4), 2, 0.5);
  } else if (what === 'heave') { sound.burst({ type: 'lowpass', from: 420, to: 120, long: 0.5, loud: 0.35, attack: 0.05 }); if (p.h > 0.1) sand(...back(0.3), 6, 0.9); } else if (what === 'pant') { sigh(); tell('pant', 'Out of the water you feel all of your 250 pounds. Stop, breathe, crawl on.'); } else if (what === 'scoop') {
    const side = p.phase < 0.5 ? 1 : -1;
    sound.burst({ type: 'highpass', from: 2300, to: 900, long: data === 'dig' ? 0.6 : 0.4, loud: 0.13, attack: 0.1, pan: side * 0.25 });
    if (data === 'dig') sand(...back(0.6, side * 0.25), 4, 0.6); else sand(...back(0, side * 0.5), 9, 1.4);
  } else if (what === 'egg') { sound.tone(390 + Math.random() * 50, 230, 0.09, 0.13); if (data > 2) sound.tone(350, 210, 0.09, 0.08, 0.12); } else if (what === 'step') {
    const line = { pit: 'First a bed for your whole body: the front flippers sweep the sand away.', dig: 'Now the back flippers scoop out a deep hole, one after the other.', lay: 'Soft white eggs, as big as ping-pong balls. The tears on your face carry salt out of your body.', cover: 'Fill the hole and throw sand all around, so that nobody sees where the eggs lie.' }[data];
    ui.hint(line, { long: 6500 });
  } else if (what === 'ended') { if (data === 'lay') ui.hint('The hole is ready. Tap Lay.'); else if (data === 'cover') ui.hint(`${p.nest.eggs} eggs. Now tap Cover to hide them from raccoons and crabs.`, { long: 6500 }); else { sound.chime(3); setTimeout(() => { if (g.player === p && g.mode === 'play') ui.hint('At dawn rangers and volunteers follow the tracks to find new nests and protect them. The young ones hatch in about two months.', { long: 8000 }); }, 9000); } } else if (what === 'busy') tell('busy', 'Finish the nest first. Follow the lit button.'); else if (what === 'no') ui.hint(WHY[data], { long: 4200 }); else if (what === 'dark') ui.hint('It is dark now. Swim to the mark and crawl ashore, away from the lights in the south.', { long: 7000 }); else if (what === 'lamp') { sound.burst({ from: 1500, to: 900, long: 0.04, loud: 0.12 }); ui.hint('Someone walks the beach with a flashlight. Wait in the water, or lie still until the light has passed.', { bad: true, long: 6500 }); } else if (what === 'shy') { sound.hurt(); ui.hint('White light in your eyes! You turn back to the sea. People who switch lights off and stay 50 feet away let turtles nest.', { bad: true, long: 8000 }); } else return false;
  return true;
}
