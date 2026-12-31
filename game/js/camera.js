// The eye that follows the animal: behind it, above the ground, above or below the water, never inside a trunk.
import * as THREE from 'three';
import { U } from './light.js';
import { around, clamp, damp, lerp } from './util.js';
import { seaHeight } from './water.js';

export default class Follow {
  constructor(camera) {
    this.camera = camera;
    this.at = new THREE.Vector3();
    this.eye = new THREE.Vector3();
    this.view = 0;
    this.tilt = 0;
    this.shake = 0;
    this.free = 0; // seconds since the view was last turned by hand
  }

  reset(p) { this.view = p.yaw; this.tilt = 0; this.new = true; this.free = 9; this.heed = 0; }

  update(dt, p, look, life) {
    const { hero } = p;
    const { skin = 0.12 } = hero; // how close it comes to water and stems
    const { camera, at, eye } = this;
    const { land } = life;
    const wide = camera.aspect < 0.8 ? 1.22 : 1;
    this.view += look.turn;
    this.tilt = clamp(this.tilt + look.tilt, -0.5, 0.9);
    this.free = look.manual || look.turn ? 0 : this.free + dt;
    // the view swings round behind a moving animal, slowly, and hardly at all when it comes towards us
    if (!hero.loose && this.free > 1.1 && p.v > 0.08) { const d = around(this.view, p.yaw); this.view += d * (1 - Math.exp(-dt * (p.air ? 1.5 : 0.95) * clamp(1.6 - Math.abs(d) * 0.55, 0, 1))); }
    if (!hero.loose && this.free > 4) this.tilt = damp(this.tilt, 0, 0.5, dt);
    const air = p.air ? 1 : 0;
    this.air = damp(this.air ?? air, air || p.perch ? 1 : 0, 1.6, dt);
    this.sunk = damp(this.sunk ?? 0, p.under ? 1 : 0, 3, dt);
    const far = lerp(hero.back, hero.far ?? hero.back, this.air) * wide * lerp(1, 0.86, this.sunk);
    const high = lerp(hero.up, hero.high ?? hero.up, this.air) + far * Math.sin(this.tilt);
    const { hold = 1 } = hero; // how closely it keeps up
    const rate = this.new ? 1e4 : 14 * hold;
    at.set(damp(at.x, p.x, rate, dt), damp(at.y, p.y + hero.look * lerp(1, 0.6, this.air), this.new ? 1e4 : p.state === 'leap' ? 5 : 9 * hold, dt), damp(at.z, p.z, rate, dt)); // eslint-disable-line no-nested-ternary
    const level = far * Math.cos(this.tilt);
    let k = 1;
    // closer when a trunk is in the way
    const probe = { x: 0, z: 0 };
    for (let s = 1; s > 0.35; s -= 0.13) {
      probe.x = at.x - Math.sin(this.view) * level * s;
      probe.z = at.z - Math.cos(this.view) * level * s;
      if (land.clearOf(probe, skin)) k = s - 0.13;
    }
    this.near = this.new ? k : damp(this.near ?? 1, k, k < (this.near ?? 1) ? 9 : 2, dt);
    eye.set(at.x - Math.sin(this.view) * level * this.near, at.y + high * lerp(0.75, 1, this.near), at.z - Math.cos(this.view) * level * this.near);
    const { gap } = hero;
    const floor = (x, z) => hero.floor?.(p, x, z) ?? land.height(x, z);
    const ground = floor(eye.x, eye.z);
    const sea = life.view.place.water.waves ? seaHeight(eye.x, eye.z, -ground) : 0;
    // above or below the surface: it changes once and for good, not to and fro with every wave
    this.stay = Math.max(0, (this.stay ?? 0) - dt);
    const down = this.sunk > 0.45 && p.under && ground < -0.16;
    if (this.new || (down !== this.below && (this.stay <= 0 || ground >= -0.16))) { this.below = down; this.stay = 0.7; }
    if (this.below) eye.y = clamp(eye.y - 0.35 * this.sunk, ground + Math.min(skin, (sea - ground) * 0.4), sea - skin);
    else eye.y = Math.max(eye.y, ground + gap, sea + Math.max(gap * 0.75, skin));
    if (this.new) { camera.position.copy(eye); this.new = false; } else {
      camera.position.x = damp(camera.position.x, eye.x, 11 * hold, dt);
      camera.position.z = damp(camera.position.z, eye.z, 11 * hold, dt);
      const crosses = this.below === camera.position.y > sea;
      camera.position.y = damp(camera.position.y, eye.y, (crosses ? 15 : 6) * hold, dt);
      const g = floor(camera.position.x, camera.position.z) + gap * 0.6;
      if (camera.position.y < g) camera.position.y = g;
      // the eye steps through the skin of the water, where half the picture would be cut
      if (this.below ? camera.position.y > sea - skin * 0.75 && camera.position.y < sea + skin : camera.position.y < sea + skin * 0.75 && camera.position.y > sea - skin) camera.position.y = sea + (this.below ? -0.75 : 0.75) * skin;
    }
    if (this.shake > 0) { this.shake = Math.max(0, this.shake - dt * 2.5); const s = this.shake ** 2 * 0.05 * hero.back; camera.position.x += Math.sin(life.time * 71) * s; camera.position.y += Math.sin(life.time * 57) * s * 0.6; }
    const ahead = hero.back * (p.air ? 0.65 : 0.24);
    camera.lookAt(at.x + Math.sin(this.view) * ahead, at.y + hero.back * (p.air ? 0.065 : 0.05), at.z + Math.cos(this.view) * ahead);
    if (this.heed) camera.rotateX(this.heed); // a small animal looks up at a tall one
    const fov = (camera.aspect < 0.8 ? 66 : 56) + clamp(p.v / 9) * 9;
    camera.fov = damp(camera.fov, fov, 3, dt);
    U.uGap.value.set(p.x, p.y + hero.look * 0.6, p.z, hero.back * (p.perch ? 0.05 : 0.115));
    return camera.position.y < sea;
  }
}
