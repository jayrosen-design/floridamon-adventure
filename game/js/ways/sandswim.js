// The sand skink swims through loose sand just below the top. What a visitor finds of it is a wavy track, so every skink draws one behind it.
import * as THREE from 'three';
import { surface } from '../light.js';
import { TAU } from '../util.js';

const TRACKS = 26;
const STEPS = 140; // points in one track
const WAVE = 0.09; // metres from bend to bend
const SWING = 0.017; // how far the bends reach to each side

/** All tracks near the player are one body. The oldest one is wiped out by the next. */
class Tracks {
  constructor(life) {
    this.life = life;
    this.next = 0;
    this.lines = [];
    this.data = new Float32Array(TRACKS * STEPS * 2 * 4);
    const g = new THREE.BufferGeometry();
    const index = [];
    for (let t = 0; t < TRACKS; t += 1) for (let i = 0; i < STEPS - 1; i += 1) { const a = (t * STEPS + i) * 2; index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    this.spot = new THREE.BufferAttribute(this.data, 4).setUsage(THREE.DynamicDrawUsage); // x, z, side, how fresh
    g.setAttribute('spot', this.spot);
    g.setIndex(index);
    const material = surface({
      side: THREE.DoubleSide,
      extra: { transparent: true, depthWrite: false },
      vertex: /* glsl */`
        attribute vec4 spot;
        varying vec3 vP;
        varying vec2 vS;
        void main() {
          vP = vec3(spot.x, landAt(spot.xy) + 0.004, spot.y);
          vS = spot.zw;
          gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0);
          gl_Position.z -= 0.0006 * gl_Position.w; // the sand itself is drawn in larger steps
        }`,
      fragment: /* glsl */`
        varying vec3 vP;
        varying vec2 vS;
        void main() {
          // a soft ridge pushed up on both sides of a shallow groove
          vec2 out2 = normalize(vec2(dFdx(vS.x), dFdy(vS.x)) + 1e-5);
          vec3 side = normalize(dFdx(vP) * out2.x + dFdy(vP) * out2.y);
          float s = vS.x;
          vec3 n = normalize(vec3(0.0, 1.0, 0.0) + side * (s * 2.4 - s * abs(s) * 4.2));
          vec3 c = shade(vec3(0.40, 0.385, 0.35) * tintAt(vP.xz, 0.7) * (0.55 + 0.45 * smoothstep(0.0, 0.7, abs(s))), n, vP, 0.8, 0.0, 1.0, 0.0, shadowAt(vP, vec3(0.0, 1.0, 0.0)) * cloudShade(vP.xz));
          gl_FragColor = vec4(veil(c, vP), vS.y * (1.0 - smoothstep(0.62, 1.0, abs(s))) * (1.0 - smoothstep(3.0, 7.0, distance(cameraPosition, vP)))); // from afar the thin line would fall apart into dots
        }`,
    });
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.frustumCulled = false;
    life.view.flora.group.add(this.mesh);
  }

  begin() { const t = this.next; this.next = (t + 1) % TRACKS; this.data.fill(0, t * STEPS * 8, (t + 1) * STEPS * 8); this.lines[t] = { t, n: 0 }; return this.lines[t]; }

  /** One more point: where, which way the skink heads, how wide it is. */
  point(line, x, z, yaw, wide) {
    if (line.n >= STEPS) return;
    const o = (line.t * STEPS + line.n) * 8;
    const [ax, az] = [Math.cos(yaw) * wide, -Math.sin(yaw) * wide];
    const fresh = line.n && bare(this.life, x, z) ? 0.9 : 0;
    this.data.set([x + ax, z + az, 1, fresh, x - ax, z - az, -1, fresh], o);
    for (let i = line.n + 1; i < STEPS; i += 1) this.data.set([x, z, 0, 0, x, z, 0, 0], (line.t * STEPS + i) * 8); // the rest waits in one point
    line.n += 1; // eslint-disable-line no-param-reassign
    this.spot.needsUpdate = true;
  }
}

const tracks = (life) => { if (!life.view.flora.group) return null; life.tracks ??= new Tracks(life); return life.tracks; }; // eslint-disable-line no-param-reassign
/** It lives in open sand only, and only there can its track be read. */
const bare = (life, x, z) => life.land.vegAt(x, z) < 0.05 && life.land.height(x, z) > 0.5;
/** Where the middle of the wave lies, and the bend at a distance along it. */
const bend = (c, d) => ({ x: Math.cos(c.yaw) * Math.sin((d / WAVE) * TAU) * SWING, z: -Math.sin(c.yaw) * Math.sin((d / WAVE) * TAU) * SWING, turn: Math.cos((d / WAVE) * TAU) * (SWING / WAVE) * TAU });

function think(life, c, player) {
  if (!c.settled) { // it was here before we came
    c.settled = true;
    const at = life.land.find(life.rnd, c.x, c.z, 0, 14, (h, x, z) => bare(life, x, z), 60);
    if (at) Object.assign(c, { x: at.x, z: at.z, h: at.h, y: at.h });
    const list = tracks(life);
    if (list) {
      const line = list.begin();
      const old = { x: c.x, z: c.z, yaw: c.yaw };
      for (let i = 0; i < STEPS; i += 1) { const d = i * 0.011; const b = bend(old, d); list.point(line, old.x + Math.sin(old.yaw) * d + b.x, old.z + Math.cos(old.yaw) * d + b.z, old.yaw + b.turn, 0.009); old.yaw += Math.sin(i * 0.06 + c.seed) * 0.02; }
    }
  }
  if (c.goal && !bare(life, c.goal.x, c.goal.z)) c.goal = life.land.find(life.rnd, c.x, c.z, 0.3, 4, (h, x, z) => bare(life, x, z));
  const from = life.scared(c, player);
  if (from && c.state !== 'flee') { life.flee(c, from); c.sunk = 1; return true; }
  return false;
}

function step(life, c, dt) {
  life.walk(c, dt, (c.state === 'flee' ? c.s.run : c.s.walk) * c.size);
  c.gone = (c.gone ?? 0) + c.v * dt;
  const b = bend(c, c.gone);
  c.x += b.x - (c.side?.x ?? b.x); // the body itself swings with the wave
  c.z += b.z - (c.side?.z ?? b.z);
  c.side = b;
  const moving = c.v > 0.01;
  life.play(c, moving ? 'move' : 'idle');
  life.advance(c, (dt / life.length(c, c.clip)) * (moving ? c.v / c.s.walk : 1));
  // it rests on the sand, swims with only its back in the open, and dives when it is afraid
  c.sunk = Math.max(0, Math.min(1, (c.sunk ?? 0.5) + (moving ? 1.6 : -0.12) * dt));
  c.y = c.h + 0.005 - (c.state === 'flee' ? 0.03 : 0.003) * c.sunk;
  life.lean(c, dt);
  const list = moving && tracks(life);
  if (!list) return;
  if (!c.line || c.line.n >= STEPS || list.lines[c.line.t] !== c.line) c.line = list.begin();
  if (c.gone - (c.line.at ?? -1) > 0.011) { c.line.at = c.gone; list.point(c.line, c.x, c.z, c.yaw + b.turn, 0.009); }
}

export default { think, step };
