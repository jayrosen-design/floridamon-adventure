// The bottlenose dolphin is free in deep water, finds fish by echo, breathes air and leaps.
import { around, clamp, damp, turnTo } from '../util.js';
import { bed, eat, mate } from './goals.js';

/** Through the air in a curve and back into the sea. */
function arc(p, dt, way) {
  const { life } = p;
  if (way !== null) p.yaw = turnTo(p.yaw, way, 1.2 * dt);
  p.vy -= 9.8 * dt;
  p.x += Math.sin(p.yaw) * p.v * dt;
  p.z += Math.cos(p.yaw) * p.v * dt;
  p.y += p.vy * dt;
  p.h = p.land.height(p.x, p.z);
  p.under = false;
  p.pitch = damp(p.pitch, clamp(-Math.atan2(p.vy, p.v), -1.1, 1.1), 9, dt);
  life.play(p, 'move');
  life.advance(p, dt / life.length(p, 'move'));
  if (p.vy < 0 && p.y < life.sea(p.x, p.z) - 0.1) { Object.assign(p, { state: 'free', vy: Math.max(p.vy, -3.2) }); p.on('plunge', 'leap'); }
}

/** A dolphin swims at any depth, follows its prey up and down, rises to breathe and leaps. */
function cruise(p, dt, way, push) {
  const { hero, life, land } = p;
  if (p.state === 'leap') { arc(p, dt, way); return; }
  const sea = life.sea(p.x, p.z);
  p.h = land.height(p.x, p.z);
  p.rising = Math.max(0, (p.rising ?? 0) - dt);
  let want = push * hero.water * (p.sick > 0 ? 0.6 : 1);
  if (p.state === 'attack') {
    if (!p.done && p.prey?.alive) p.yaw = turnTo(p.yaw, Math.atan2(p.prey.x - p.x, p.prey.z - p.z), 7 * dt);
    want = p.t < hero.hit ? p.dash : 0;
    if (!p.done && p.t >= hero.hit) p.strike();
    if (p.t > hero.over) p.state = 'free';
  }
  if (p.rising > 0) want = Math.max(want, 5.6);
  if (way !== null) {
    const before = p.yaw;
    p.yaw = turnTo(p.yaw, way, hero.turn * dt * (0.45 + 0.55 * push));
    const spin = around(before, p.yaw) / Math.max(dt, 0.001);
    p.bend = damp(p.bend, clamp(spin * 0.07, -0.2, 0.2), 4, dt);
    p.roll = damp(p.roll, clamp(-spin * 0.16, -0.4, 0.4), 4, dt);
    if (p.state === 'free' && !(p.rising > 0)) want *= clamp(1.3 - Math.abs(around(p.yaw, way)) * 0.45, 0.35, 1);
  } else { p.bend = damp(p.bend, 0, 3, dt); p.roll = damp(p.roll, 0, 3, dt); }
  p.v = damp(p.v, want, p.state === 'attack' ? 14 : want > p.v ? 2.6 : 1.1, dt); // eslint-disable-line no-nested-ternary
  p.x += Math.sin(p.yaw) * p.v * dt;
  p.z += Math.cos(p.yaw) * p.v * dt;
  let h = land.height(p.x, p.z);
  if (h > hero.shallow) { // back to where there is water under the belly
    const [sx, sz] = land.slope(p.x, p.z, 1.5);
    const steep = Math.hypot(sx, sz) || 1;
    const k = clamp((h - hero.shallow) / steep, 0, 4 * dt + p.v * dt);
    p.x -= (sx / steep) * k;
    p.z -= (sz / steep) * k;
    h = land.height(p.x, p.z);
    p.on('shallow');
  }
  p.h = h;
  // how deep: up for air, level with the prey, or half way down
  const [top, floor] = [sea - 0.14, h + 0.42];
  const { dive } = life.place; // where life is at the bottom it swims down there, else just below the surface
  let y = sea - clamp((sea - h) * (dive ?? 0.55), 0.45, dive ? 9 : 1.3);
  const chased = p.state === 'attack' ? p.prey : p.target;
  if (chased?.alive) y = clamp(chased.y, floor, sea - 0.3);
  if (p.v < 0.3 && push < 0.05 && p.state !== 'attack') y = top; // left alone it floats up
  if (p.breath < 0.12) y = top;
  if (p.rising > 0) { p.vy = damp(p.vy, 4.6, 3.2, dt); } else p.vy = damp(p.vy, clamp((y - p.y) * 2.4, -1.8, 1.8), 4, dt);
  p.y = Math.max(floor, p.y + p.vy * dt);
  if (p.rising > 0 && p.y > sea - 0.12) { // through the surface
    Object.assign(p, { state: 'leap', t: 0, rising: 0, vy: 4.4 + 1.7 * clamp(p.v / 5.6), v: Math.max(p.v, 3.2), breath: 1 });
    p.on('breach');
    return;
  }
  if (p.rising <= 0) p.y = Math.min(p.y, sea - 0.05);
  p.under = p.y < sea - 0.42;
  p.pitch = damp(p.pitch, clamp(-Math.atan2(p.vy, Math.max(p.v, 1)), -0.95, 0.95), 6, dt);
  const { clips } = life.herd.kinds[p.id].head;
  if (p.state === 'attack') { life.advance(p, dt / clips[p.clip].seconds); return; }
  life.play(p, p.v > 0.25 ? 'move' : 'idle');
  life.advance(p, (dt / clips[p.clip].seconds) * (p.clip === 'move' ? clamp(p.v / 2.2, 0.4, 2.6) : 1));
}

/** A dolphin breathes air: one quick breath at the surface lasts for a while. */
function gasp(p, dt) {
  if (p.y > p.life.sea(p.x, p.z) - 0.3) { if (p.breath < 0.9) p.on('blow'); p.breath = 1; return; }
  p.breath -= dt / p.hero.breath;
  if (p.breath <= 0) { p.breath = 0.3; p.rising = 2; p.lose('air'); }
}

/** The click of a dolphin finds fish that it cannot see. */
function click(p) {
  if (p.t < (p.quiet ?? 0)) return;
  p.quiet = p.t + 1.6;
  p.on('click', p.life.ping(p, 46));
}

function heard(what, data, p, game) {
  const { g: { story }, sound, effects, follow, ui, ring, tell } = game;
  if (what === 'click') {
    for (let i = 0; i < 9; i += 1) sound.tone(5200 - i * 90, 3400, 0.018, 0.16, i * 0.05, 'square');
    if (p.under) effects.signs('glow', p.x + Math.sin(p.yaw) * 1.6, p.y, p.z + Math.cos(p.yaw) * 1.6, 0.12, 3);
    if (data) tell('click', 'Your clicks bounce back from fish. The nearest one is marked.'); else ui.hint('No echo. Swim on and click again.', { long: 2500 });
  } else if (what === 'breach') { ring(p.x, p.z, 1.1, -0.07); effects.splash(p.x, 0, p.z, 1.1, 16); sound.splash(0.9); heard('blow', data, p, game); story?.did('leap'); } else if (what === 'plunge') { ring(p.x, p.z, 1.4, -0.09); effects.splash(p.x, 0, p.z, 1.6, 26); sound.splash(1.3); follow.shake = 0.5; } else if (what === 'blow') { effects.puff(p.x + Math.sin(p.yaw) * 0.8, p.y + 0.35, p.z + Math.cos(p.yaw) * 0.8, 0.5, 6, 1); sound.burst({ type: 'highpass', from: 1700, to: 900, long: 0.42, loud: 0.3 }); } else if (what === 'shallow') tell('shallow', 'Too shallow here. A dolphin can strand.'); else return false;
  return true;
}

export default {
  name: 'Bottlenose dolphin', size: 0.92, main: ['bite', 'Snap'], back: 5.0, up: 1.15, look: 0.05, gap: 0.3, sea: true, shallow: -1.05,
  land: 3.6, water: 3.6, turn: 2.4, reach: 1.2, lunge: 2.2, cone: 0.9, width: 0.3, breath: 70,
  clip: 'bite', hit: 0.24, over: 0.6, meal: 0.55, hunger: 1 / 280, near: { all: 1, soar: 1 },
  front: 1.15, thick: 0.5, wide: 1.2, push: 0, wake: 0, mouth: () => [1.22, -0.02, 0.34],
  lives: 'Finds fish by echo, comes up to breathe and leaps.',
  changed: 'Fish that a dolphin finds by echo light up, and it needs air about once a minute.',
  fears: 'Sharks, motor boats and fishing line', flight: 'Leap and race away!',
  begin: 8, bed: [20, 6], mate: { far: [24, 40], gap: 2.6, size: 0.92 },
  plan: (n) => [
    eat(n + 2, `Catch ${n + 2} fish`, 'Click to find fish by their echo. Then chase one and snap.'),
    { kind: 'leap', need: 3, text: 'Leap out of the sea', hint: 'Leap to breathe, and to see far. Swim fast first to go higher.', nice: 'Splash!' },
    mate('Whistle to your pod', 'Every dolphin has its own whistle. It works like a name.', 'Together again'),
    bed('Rest at the surface', 'When it is dark, let yourself float. Half of your brain sleeps while the other half breathes.'),
  ],
  ends: { air: () => ['You ran out of air', 'A dolphin is a mammal. It has to come up to breathe, again and again, all its life.'] },
  born(p) { p.breath = 1; },
  press(p, input) { if (!p.target && input.took('main')) click(p); if (input.took('second')) p.rising = 1.6; },
  steer: cruise,
  needs: gasp,
  buttons: (p, { goal }) => ({ ...(!p.target && p.state === 'free' ? { main: ['click', 'Click', { want: goal?.kind === 'eat' && !p.life.all.some((c) => c.echo > 0) }] } : {}), second: ['leap', 'Leap', { want: goal?.kind === 'leap' }] }),
  heard,
};
