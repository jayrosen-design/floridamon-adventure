// A planned fire. Land managers light a line of grass on purpose; the flames creep with the wind, animals walk away from them or dig in, and the black ground turns green again.
import * as THREE from 'three';
import { COMMON, U } from '../light.js';
import { clamp, damp, smooth } from '../util.js';

const N = 80;
const CELL = 1.25; // metres; the fire stays inside a square of 100 m
const WIDE = N * CELL;
const NEVER = 3000;
const LAST = 80; // seconds until the last grass catches fire
const BURNS = 3.4; // seconds a tuft burns
const when = new Float32Array(N * N); // the second at which the fire reaches each cell
const half = new Uint16Array(N * N);
const spot = (x, z) => Math.floor(x / 4) * 1000 + Math.floor(z / 4);

const QUAD = [-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0];
/** Soft pictures that always face the eye: spot: place and size, look: seed, strength, height for its width. */
function cards(most, fragment, order) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(QUAD), 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const [spot, look] = [4, 3].map((n) => new THREE.InstancedBufferAttribute(new Float32Array(most * n), n).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('spot', spot);
  g.setAttribute('look', look);
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: U,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `${COMMON}
      attribute vec4 spot; attribute vec3 look;
      varying vec2 vUv; varying vec3 vL; varying float vFar;
      void main() {
        vUv = position.xy; vL = look;
        vec3 to = cameraPosition - spot.xyz; vFar = length(to);
        vec2 side = normalize(vec2(to.z, -to.x) + 0.0001);
        vec3 p = spot.xyz + vec3(side.x, 0.0, side.y) * position.x * spot.w + vec3(0.0, position.y * spot.w * look.z, 0.0);
        p.xz += uWind.xy * uWind.z * position.y * position.y * spot.w * look.z * 0.9; // leans with the wind
        if (p.y < uClip) p.y = uClip;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: `${COMMON} varying vec2 vUv; varying vec3 vL; varying float vFar; void main() { ${fragment} }`,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = order;
  mesh.visible = false;
  let n = 0;
  return {
    mesh,
    put(x, y, z, size, seed, strong, tall) { if (n >= most) return; spot.array.set([x, y, z, size], n * 4); look.array.set([seed, strong, tall], n * 3); n += 1; },
    done() { g.instanceCount = n; mesh.visible = n > 0; spot.needsUpdate = true; look.needsUpdate = true; n = 0; },
  };
}

const FLAME = `
  vec2 p = vUv;
  float up = texture(uNoise, vec2(p.x * 0.10 + vL.x, p.y * 0.16 - uTime * 0.55 + vL.x * 3.0)).g + 0.6 * texture(uNoise, vec2(p.x * 0.27 - vL.x * 2.0, p.y * 0.30 - uTime * 0.95)).g - 0.8;
  float shape = 1.0 - abs(p.x) * (0.8 + p.y * 1.5) - p.y * 0.95 + up * (0.9 + 1.5 * p.y);
  shape *= smoothstep(1.0, 0.86, max(abs(p.x), p.y));
  float a = smoothstep(0.10, 0.42, shape) * smoothstep(0.0, 0.16, p.y + abs(p.x) * 0.06 + up * 0.08) * vL.y;
  if (a < 0.01) discard;
  vec3 c = mix(vec3(1.15, 0.20, 0.018), vec3(1.9, 0.95, 0.20), smoothstep(0.25, 0.85, shape + (0.35 - p.y) * 0.5)) * mix(0.6, 1.0, smoothstep(3.0, 14.0, vFar));
  gl_FragColor = vec4(c * a, a * 0.55);`;
const SMOKE = `
  vec2 p = vec2(vUv.x, vUv.y * 2.0 - 1.0);
  float r = length(p);
  float n = texture(uNoise, p * 0.16 + vL.x * 7.0 + uTime * 0.012).r + 0.5 * texture(uNoise, p * 0.43 - vL.x * 3.0 - uTime * 0.02).g - 0.7;
  float a = smoothstep(1.0, 0.0, r - n * 1.1) * smoothstep(1.0, 0.45, r) * vL.y * smoothstep(1.0, 7.0, vFar);
  if (a < 0.004) discard;
  vec3 c = uUp * 0.9 + uSunCol * max(uSun.y, 0.15) * (0.24 + 0.14 * p.y + 0.4 * n);
  gl_FragColor = vec4(mix(c, uHorizon, 0.25) * a, a);`;

export default class Fire {
  constructor(people) {
    this.people = people;
    const low = people.view.quality?.name === 'low';
    this.most = low ? 90 : 220;
    this.puffs = low ? 26 : 54;
    this.flames = cards(this.most, FLAME, 14);
    this.smoke = cards(this.puffs, SMOKE, 15);
    people.group.add(this.flames.mesh, this.smoke.mesh);
    if (!U.uBurn.value) U.uBurn.value = Object.assign(new THREE.DataTexture(half, N, N, THREE.RedFormat, THREE.HalfFloatType), { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.drift = []; // puffs of smoke
    this.path = new Set(people.lines.flatMap((l) => l.list.flatMap((p) => [-4, 0, 4].flatMap((a) => [-4, 0, 4].map((b) => spot(p.x + a, p.z + b)))))); // the crew keeps the ground along the paths clear
    this.now = null; // seconds since the first flame, null when nothing burns
  }

  /** Dry ground with grass or brush. Wet ground, open sand, paths and water stop a fire. */
  burns(x, z) { const { land } = this.people; return land.height(x, z) > 0.05 && land.coverAt(x, z, 2) < 0.75 && land.coverAt(x, z, 0) + land.coverAt(x, z, 1) + land.vegAt(x, z) > 0.3 && !this.path.has(spot(x, z)); }

  start(player, life, hour) {
    if (this.now !== null || hour < 9 || hour > 17 || U.uWet.value > 0.35 || U.uRain.value > 0.05) return false;
    const { rnd } = this.people;
    const { x: wx, y: wz } = U.uWind.value;
    let best = player.smoke ? { x: player.smoke.x + wx * 14, z: player.smoke.z + wz * 14, far: 0 } : null; // the day of a tortoise asks for it right there
    for (let i = 0; i < 90 && !player.smoke; i += 1) { // the patch that burns best, not too near and rather not in front of our eyes
      const [a, far] = [rnd() * 6.283, i < 45 ? rnd.range(48, 80) : rnd.range(80, 260)];
      const at = { x: player.x + Math.sin(a) * far, z: player.z + Math.cos(a) * far };
      let share = 0;
      for (let k = 0; k < 49; k += 1) if (this.burns(at.x + ((k % 7) - 3) * 9, at.z + (Math.floor(k / 7) - 3) * 9)) share += 1 / 49;
      const [ox, oz] = [player.x - at.x + wx * 34, player.z - at.z + wz * 34]; // from the line of the first flames to the player
      const gap = Math.hypot(Math.max(0, Math.abs(ox * -wz + oz * wx) - 24), ox * wx + oz * wz);
      const score = share * 2 - far / 160 - 0.3 * Math.max(0, Math.cos(a - player.yaw));
      if (share > 0.35 && gap > 24 && score > (best?.score ?? -9)) best = { ...at, score, far };
    }
    if (!best) return false;
    this.light(best, wx, wz);
    if (this.cells.length < 250) { this.close(); this.now = null; return false; } // too wet to burn
    this.life = life;
    life.fire = (c) => this.flees(c); // eslint-disable-line no-param-reassign
    this.told = {};
    this.near = best.far < 85;
    this.people.on('fire', { say: this.near ? 'Smoke! Land managers burn this patch on purpose. Small fires keep the land open and full of flowers.' : 'Smoke rises far off. Land managers burn old brush there on purpose, before it can feed a big wildfire.', long: 7500 });
    return true;
  }

  /** Works out when the flames reach each spot: quick with the wind, slowly against it, never over wet or bare ground. */
  light({ x, z }, wx, wz) {
    const { rnd, land } = this.people;
    const [x0, z0] = [x - WIDE / 2, z - WIDE / 2];
    const at = (i) => [x0 + ((i % N) + 0.5) * CELL, z0 + (Math.floor(i / N) + 0.5) * CELL];
    const quick = Float32Array.from({ length: N * N }, (_, i) => { const [px, pz] = at(i); return this.burns(px, pz) ? 0.80 * (0.55 + 0.9 * (land.noise(px * 0.11, pz * 0.11, 2) * 0.5 + 0.5)) : 0; });
    when.fill(NEVER);
    this.line = [-24, 24].map((s) => ({ x: x - wx * 34 - wz * s, z: z - wz * 34 + wx * s }));
    for (let s = 0; s <= 48; s += 0.6) { // somebody walks along with a torch
      const [px, pz] = [this.line[0].x - wz * s, this.line[0].z + wx * s];
      const i = Math.floor((pz - z0) / CELL) * N + Math.floor((px - x0) / CELL);
      if (quick[i] > 0) when[i] = Math.min(when[i], s / 2);
    }
    const near = [-1, 0, 1].flatMap((b) => [-1, 0, 1].map((a) => [a, b])).filter(([a, b]) => a || b).map(([a, b]) => { const d = Math.hypot(a, b); const k = Math.max(0, (-a * wx - b * wz) / d); return [a, b, (d * CELL) / (0.2 + 0.8 * k * k)]; });
    for (let turn = 0; turn < 12; turn += 1) {
      const [fx, fz] = [turn & 1, turn & 2]; // eslint-disable-line no-bitwise
      for (let q = 0; q < N; q += 1) {
        for (let p = 0; p < N; p += 1) {
          const [i, j] = [fx ? N - 1 - p : p, fz ? N - 1 - q : q];
          const o = j * N + i;
          if (quick[o] > 0) near.forEach(([a, b, d]) => { if (i + a >= 0 && i + a < N && j + b >= 0 && j + b < N) { const t = when[o + b * N + a] + d / quick[o]; if (t < when[o] && t < LAST) when[o] = t; } });
        }
      }
    }
    this.cells = [];
    when.forEach((t, i) => { if (t < NEVER) { const [px, pz] = at(i); this.cells.push({ x: px + rnd.range(-0.5, 0.5), z: pz + rnd.range(-0.5, 0.5), y: land.height(px, pz), t, seed: rnd(), tall: 0.5 + land.coverAt(px, pz, 0) * 0.55 + rnd() * 0.25 }); } });
    this.cells.sort((a, b) => a.t - b.t);
    this.last = this.cells.at(-1)?.t ?? 0;
    Object.assign(this, { x0, z0, now: 0, from: 0, crackle: 0, puff: 0 });
    this.send();
    U.uBurnAt.value.set(x0, z0, 1 / WIDE, 0.001);
  }

  send() { when.forEach((t, i) => { half[i] = THREE.DataUtils.toHalfFloat(t); }); U.uBurn.value.needsUpdate = true; }

  /** Seconds since the flames came to a spot; below 0 while they are still on the way. */
  since(x, z) {
    const [i, j] = [Math.floor((x - this.x0) / CELL), Math.floor((z - this.z0) / CELL)];
    return this.now === null || i < 0 || j < 0 || i >= N || j >= N ? -NEVER : this.now - when[j * N + i];
  }

  /** What an animal runs from: the flames, which come from the side where it burnt before. */
  flees(c) {
    if (c.den) return null;
    const t = this.since(c.x, c.z);
    if (t < (c.s.sight > 4 ? -9 : -4) || t > BURNS) return null;
    const [gx, gz] = [this.since(c.x + 2, c.z) - this.since(c.x - 2, c.z), this.since(c.x, c.z + 2) - this.since(c.x, c.z - 2)].map((v) => clamp(v, -9, 9));
    const d = Math.hypot(gx, gz) || 1;
    return { x: c.x + (gx / d) * 3, z: c.z + (gz / d) * 3 };
  }

  update(dt, time, hour, player, life) {
    if (player.smoke?.lit === false) { if (this.start(player, life, 12)) player.smoke.lit = true; else player.smoke = null; } // eslint-disable-line no-param-reassign
    if (this.now === null) return;
    const { people } = this;
    this.now += dt;
    U.uBurnAt.value.w = this.now;
    const { now, cells, flames, smoke } = this;
    if (U.uRain.value > 0.25 && now < this.last) { when.forEach((t, i) => { if (t > now) when[i] = NEVER; }); this.cells = cells.filter((c) => c.t <= now); this.last = now; this.send(); } // rain puts it out
    // the flames
    while (this.from < this.cells.length && this.cells[this.from].t < now - BURNS) this.from += 1;
    let to = this.from;
    while (to < this.cells.length && this.cells[to].t < now) to += 1;
    const step = Math.max(1, (to - this.from) / this.most);
    let close = null;
    let far = 1e9;
    for (let k = this.from; k < to; k += step) {
      const c = this.cells[Math.floor(k)];
      const age = (now - c.t) / BURNS;
      flames.put(c.x, c.y - 0.08, c.z, 0.62 * Math.sqrt(step), c.seed, smooth(0, 0.12, age) * smooth(1, 0.55, age), c.tall * 1.9 * (0.45 + 0.55 * smooth(0, 0.25, age) * smooth(1, 0.4, age)));
      const d = Math.hypot(c.x - player.x, c.z - player.z);
      if (d < far) { far = d; close = c; }
    }
    flames.done();
    this.draw(dt, to);
    smoke.done();
    this.crew(dt, time);
    if (close) {
      this.crackle -= dt;
      if (this.crackle <= 0) { this.crackle = 0.07 + Math.random() * 0.1; people.on('hear', { x: close.x, z: close.z, reach: 70, type: 'bandpass', from: 1500 + Math.random() * 1800, to: 500, q: 1.5, long: 0.05 + Math.random() * 0.05, loud: 0.34 }); if (Math.random() < 0.18) people.on('hear', { x: close.x, z: close.z, reach: 60, type: 'lowpass', from: 480, to: 260, q: 0.6, long: 1.2, loud: 0.2, attack: 0.5 }); }
    }
    this.dig(dt, life);
    if (player.alive) this.meet(player, close, far);
    if (now > this.last + BURNS && !this.told.out) { this.told.out = true; life.fire = null; if (this.near) people.on('fire', { say: `The fire is out. In a week or two fresh green grows from the ash, and deer ${people.place.id === 'keys' ? '' : 'and tortoises '}come to eat it.`, good: true, long: 7500 }); } // eslint-disable-line no-param-reassign
  }

  /** Smoke rises where it burns and where it still smoulders. */
  draw(dt, to) {
    const { drift, smoke, now } = this;
    const wind = U.uWind.value;
    this.puff -= dt;
    if (this.puff <= 0 && to > 0 && now < this.last + 12) {
      this.puff = 13 / this.puffs;
      const c = this.cells[Math.floor(clamp(this.from - 30 + Math.random() * (to - this.from + 30), 0, to - 1))];
      if (drift.length < this.puffs) drift.push({ x: c.x, y: c.y + 0.4, z: c.z, age: 0, seed: Math.random(), up: 0.35 + Math.random() * 0.5 });
    }
    for (let i = drift.length - 1; i >= 0; i -= 1) {
      const s = drift[i];
      s.age += dt / 13;
      s.x += wind.x * (0.7 + wind.z * 2.6) * dt;
      s.z += wind.y * (0.7 + wind.z * 2.6) * dt;
      s.y += s.up * (1.3 - s.age * 0.6) * dt;
      if (s.age >= 1) drift.splice(i, 1); else smoke.put(s.x, s.y - 0.5 - s.age * 2, s.z, 1 + Math.sqrt(s.age) * 8, s.seed, 0.36 * smooth(0, 0.12, s.age) * smooth(1, 0.2, s.age), 1.3);
    }
  }

  /** One walks along the line with the torch, the other watches. */
  crew(dt, time) {
    const { people, line: [a, b], now } = this;
    if (now > this.last + 30) return;
    const { x: wx, y: wz } = U.uWind.value;
    const t = clamp((now * 2) / 48);
    const back = 1.4 + smooth(24, 30, now) * 1.4; // behind the flames, on the side the wind comes from
    [[t, t < 1 ? 1 : 0], [0.12, 0]].forEach(([k, walks], i) => {
      const [x, z] = [a.x + (b.x - a.x) * k - wx * (back + i), a.z + (b.z - a.z) * k - wz * (back + i)];
      if (people.land.height(x, z) > -0.4) people.stand(x, z, walks ? Math.atan2(b.x - a.x, b.z - a.z) : Math.atan2(wx, wz) + Math.sin(time * 0.2 + i * 2) * 0.5, { step: time * 7, swing: walks * 0.55, tone: 2 + i * 0.1 });
    });
  }

  /** Whoever is too slow to run digs in and lets the fire pass over it. */
  dig(dt, life) {
    life.all.forEach((c) => {
      if (c.s.kind !== 'walk' || c.s.run > 0.45 || c.den || c.air) return;
      const t = this.since(c.x, c.z);
      const down = t > -7 && t < 9;
      if (!down && !c.dug) return;
      c.dug = damp(c.dug ?? 0, down ? 1 : 0, 1.6, dt); // eslint-disable-line no-param-reassign
      if (c.dug < 0.01) c.dug = 0; // eslint-disable-line no-param-reassign
      const { head } = life.herd.kinds[c.s.id];
      c.y = c.h - (head.high - head.low) * c.size * 1.05 * c.dug; // eslint-disable-line no-param-reassign
      if (down) { c.goal = null; c.v = 0; c.t = 2; } // eslint-disable-line no-param-reassign
    });
  }

  /** The player: a warning in good time, and one burn at most. In water, in a burrow, in the air or on black ground it is safe. */
  meet(p, close, far) {
    const { people, told } = this;
    const t = this.since(p.x, p.z);
    if (far < 26 && t > -20 && t < 1 && !p.den) people.threat = { x: close.x, y: close.y + 0.3, z: close.z };
    if (!told.comes && !p.den && (t > -14 || far < 12) && t < 0) { told.comes = true; people.on('fire', { say: p.hero.flits || p.air ? 'The flames come closer. Fly up or to the side, out of the smoke.' : 'The flames come closer. Step aside, or go to water, a burrow or bare ground.', bad: true, long: 6500 }); }
    if (!told.burnt && t > 0.3 && t < BURNS * 0.8 && !p.under && p.h > 0.02 && p.y - p.h < 0.9 && p.grace <= 0) { told.burnt = true; people.on('harm', 'fire'); }
  }

  close() { if (this.life) this.life.fire = null; U.uBurnAt.value.w = 0; }
}
