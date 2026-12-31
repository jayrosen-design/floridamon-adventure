// Draws one frame: shadows, the mirror in the water, the world, then the finish.
import * as THREE from 'three';
import Flora from './flora.js';
import Grass from './grass.js';
import Ground from './ground.js';
import Herd from './herd.js';
import Land from './land.js';
import { Shadow, U } from './light.js';
import { openPicture, openSurvey } from './load.js';
import Post from './post.js';
import Sky from './sky.js';
import { clamp, lerp, smooth } from './util.js';
import Water, { seaHeight } from './water.js';

// sharp: a second picture of the shadows close to the animal. taps: how often a soft shadow looks. layers: of clouds. air: looks round each point for the shade in corners, steps through lit air, how far they go (m), how strong. shot: pixels of the flat picture of a tree
export const QUALITY = {
  high: { name: 'high', crowd: 1, pixels: 2.6e6, ratio: 2, samples: 4, shadow: 2048, shadowReach: 34, sharp: true, taps: 16, layers: 6, air: [12, 12, 46, 0.5], shot: 384, mirror: 0.6, mirrorGrass: true, grass: { dense: 56, reach: [17, 46, 110], near: [2.2, 4, 9] }, flora: 1.15, far: 14, ripples: true, shafts: true },
  mid: { name: 'mid', crowd: 1, pixels: 1.15e6, ratio: 2, samples: 4, shadow: 1024, shadowReach: 22, sharp: true, taps: 8, layers: 4, air: [7, 7, 34, 0.5], shot: 256, mirror: 0.4, mirrorGrass: false, grass: { dense: 32, reach: [12, 32, 82], near: [1.5, 4, 9] }, flora: 0.85, far: 10, ripples: true, shafts: true },
  low: { name: 'low', crowd: 0.7, pixels: 6e5, ratio: 1.25, samples: 0, shadow: 1024, shadowReach: 18, sharp: false, taps: 0, layers: 2, air: null, shot: 256, mirror: 0.25, mirrorGrass: false, grass: { dense: 16, reach: [9, 24, 58], near: [1, 4, 9] }, flora: 0.65, far: 8, ripples: false, shafts: false },
};

// only with WebGPU: the card chooses the blades of grass itself, so there can be several times as many, see meadow.js
QUALITY.ultra = { ...QUALITY.high, pixels: 3.7e6, shadow: 4096, shadowReach: 44, taps: 24, layers: 9, air: [18, 20, 60, 0.5], shot: 512, mirror: 0.8, grass: { dense: 196, reach: [20, 56, 150], near: [2.5, 10, 16], cut: true } };

export default class View {
  /** renderer: the one with WebGPU, see gpu.js. Without it WebGL draws. */
  constructor(canvas, quality, renderer) {
    this.quality = quality;
    this.renderer = renderer ?? new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, depth: false });
    this.renderer.autoClear = true;
    this.renderer.info.autoReset = false;
    this.renderer.setClearColor(0x000000, 1);
    this.canvas = canvas;
    this.camera = new THREE.PerspectiveCamera(58, 1, 0.05, 2600);
    this.scene = new THREE.Scene();
    this.dark = new THREE.Scene(); // what throws shadows
    this.scene.matrixWorldAutoUpdate = true;
    this.sky = new Sky();
    this.scene.add(this.sky.mesh);
    this.shadow = new Shadow(quality.shadow);
    this.post = new Post(this.renderer, quality);
    U.uRays.value = quality.name === 'low' ? 2 : 4;
    U.uLayers.value = quality.layers;
    this.frustum = new THREE.Frustum();
    this.herd = new Herd(this.camera, this.frustum);
    this.scene.add(this.herd.group);
    this.dark.add(this.herd.casters);
    this.m = new THREE.Matrix4();
    this.scale = 1;
    this.frame = 0;
    this.focus = new THREE.Vector3();
    this.extras = []; // things that leave the mirror alone
    this.zoom = 1; // how much a long lens magnifies
    this.film = null; // a photo in the making (photo.js)
    this.xr = null; // set while the game is played in a room or in a headset, see xr.js
  }

  async open(place, step) {
    this.close();
    const { litter = 'leaves', soil = 'earth' } = place.ground;
    this.pictures ??= {};
    await Promise.all(['turf', soil, 'rubble', litter].map(async (n) => { this.pictures[n] ??= await openPicture(`data/ground/${n}.webp`, { repeat: true }); }));
    // first everything is fetched, then the place is built in one go: if a file fails, nothing stands half finished
    const [survey, tint, plants] = await Promise.all([openSurvey(`data/places/${place.id}.txt`), openPicture(`data/places/${place.id}.webp`, { colour: false }), Flora.parts(place, step)]);
    step?.();
    const land = new Land(place, survey);
    Object.assign(tint, { wrapS: THREE.MirroredRepeatWrapping, wrapT: THREE.MirroredRepeatWrapping, generateMipmaps: false, minFilter: THREE.LinearFilter });
    U.uAerial.value = tint;
    U.uLand.value = land.map;
    U.uCover.value = land.coverMap;
    U.uMap.value.z = place.shore ?? 1e9;
    U.uDeep.value.set(...place.water.deep);
    U.uAbsorb.value.set(...place.water.absorb);
    U.uSwell.value = place.water.waves;
    // the ground under water: mud, or sand
    const { bed, sand } = place.ground;
    U.uFloor.value.set(...(bed?.sand ?? [0.10, 0.09, 0.05].map((v, i) => lerp(v, [0.25, 0.22, 0.18][i], bed ? 1 : sand))));
    // sight under water: 4 of 100 parts are left at the distance "clear"; colours that the water swallows go sooner
    const { absorb, clear = 3 } = place.water;
    U.uSight.value.set(...absorb.map((k) => 3.2 / clear + k - Math.min(...absorb)));
    this.place = place;
    this.sky.settle(place);
    this.land = land;
    this.ground = new Ground(place, this.pictures);
    this.grass = new Grass(place, land, this.quality);
    this.water = new Water(place, land, this.quality);
    this.flora = new Flora(place, land, this.quality, plants);
    this.flora.bake(this.renderer);
    this.scene.add(this.ground.mesh, this.grass.group, this.flora.group, this.water.mesh);
    this.dark.add(this.flora.casters);
  }

  close() {
    if (!this.land) return;
    [this.ground.mesh, this.grass.group, this.flora.group, this.water.mesh, this.flora.casters].forEach((o) => { o.removeFromParent(); o.traverse((m) => m.geometry?.dispose()); });
    // the materials stay, because their programs serve the next place
    [this.flora.texture, this.flora.target, this.water.target, ...(this.water.ripples?.targets ?? []), this.land.map, this.land.coverMap, U.uAerial.value].forEach((t) => t?.dispose());
    this.land = null;
  }

  resize() {
    const [w, h] = [this.canvas.clientWidth, this.canvas.clientHeight];
    const ratio = Math.min(window.devicePixelRatio || 1, this.quality.ratio, Math.sqrt(this.quality.pixels / (w * h))) * this.scale;
    const { film } = this;
    const [pw, ph] = film ? [film.w, film.h] : [Math.max(2, Math.round(w * ratio)), Math.max(2, Math.round(h * ratio))];
    if (this.pw !== pw || this.ph !== ph) { Object.assign(this, { pw, ph }); this.renderer.setPixelRatio(1); this.renderer.setSize(pw, ph, false); }
    this.camera.aspect = film ? film.w / film.h : w / h;
    this.post.resize(pw, ph);
  }

  /** Works out what is in view. Call before adding animals. */
  look(focus) {
    if (this.xr) { this.xr.look(focus); return; }
    this.resize();
    const { camera, frustum } = this;
    this.focus.copy(focus);
    this.herd.zoom = this.zoom;
    this.herd.speck = (4 / this.ph) * 2 * Math.tan((camera.fov * Math.PI) / 360); // four pixels
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(this.m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  }

  /** The eye of somebody an inch high: it comes close to everything. */
  small(on) {
    if (this.tiny === on) return;
    this.tiny = on;
    U.uSmall.value = on ? 0.1 : 1;
    if (!on) this.camera.near = 0.05;
  }

  draw(dt) {
    const { renderer, camera, frustum, scene, quality, water, grass, flora, ground, shadow } = this;
    renderer.info.reset();
    this.frame += 1;
    const { film } = this;
    if (film) this.lens(film);
    const eye = this.xr?.eye ?? camera.position;
    // detail goes where a long lens looks: as far from its subject as the eye would have to stand to see it as large
    const close = U.uEye.value.set(0, 0, -1).applyQuaternion(camera.quaternion).multiplyScalar(eye.distanceTo(this.focus) * (1 - 1 / this.zoom)).add(eye);
    const under = this.under ? 1 : 0;
    U.uUnder.value = under;
    Object.assign(U.uMap.value, { y: this.land.tide, w: this.land.tide - this.land.rooted });
    const sun = U.uSun.value;
    const lit = U.uDeepLit.value.copy(U.uUp.value).multiplyScalar(0.75).addScaledVector(U.uSunCol.value, Math.max(sun.y, 0.05) * 0.55);
    lit.multiply(U.uDeep.value).multiplyScalar(under ? 1.9 : 1);
    U.uSkin.value = under && this.place.water.waves ? seaHeight(eye.x, eye.z, -this.land.height(eye.x, eye.z)) : 0;
    // light bends down as it enters the water. Nets and shafts need a sun that stands high enough, and no clouds before it
    U.uBeam.value.set(sun.x / 1.33, Math.sqrt(1 - (1 - sun.y ** 2) / 1.77), sun.z / 1.33);
    U.uNets.value = smooth(0.02, 0.3, U.uDisk.value.y) * (1 - smooth(0.3, 0.9, U.uCloud.value));
    // cloudy water would hide the animal you play from an eye that hangs behind it
    const near = under ? eye.distanceTo(this.focus) : 0;
    U.uNear.value.set(near, Math.min(1, 0.35 / Math.max(0.01, near * Math.min(U.uSight.value.y, U.uSight.value.z))));
    this.sky.mesh.visible = true;
    // shadows reach further when the eye is high
    const reach = this.xr?.reach || quality.shadowReach * clamp(0.75 + (eye.distanceTo(this.focus)) * 0.05, 0.8, 1.7);
    const ahead = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion).setY(0).normalize().multiplyScalar(this.xr?.reach ? 0 : reach * 0.55).add(this.focus);
    ground.fill(close, frustum);
    const shore = water.fill(close, frustum); // from below its surface is seen too, but nothing is mirrored
    const wet = under ? 1e9 : shore * 0.8; // a little less, because waves bend the mirror
    grass.fill(close, frustum, wet);
    if (grass.meadow) { grass.meadow.thin.value = this.scale ** 2; grass.meadow.sow(renderer, camera); } // a slow machine gets fewer blades
    flora.fill(close, frustum, ahead, reach, wet);
    const beside = [...(this.tiny ? [0.5, 1] : []), 2.5, 3.5, 5, 7, 10].find((r) => r > eye.distanceTo(this.focus) * 1.8) ?? 10;
    shadow.aim(ahead, U.uSun.value, reach, this.focus, quality.sharp && !this.xr && this.zoom < 2 ? beside : 0);
    shadow.draw(renderer, this.dark);
    this.sky.paint(renderer, U.uTime.value);
    U.uTaps.value = 0; // mirrors and headsets do with the quick shadows
    water.step(renderer, dt, this.focus);
    if (this.xr) { this.xr.render(dt); return; } // straight to the glass, with no mirror and no finish
    if (!under && water.mesh.visible) {
      const parts = [grass, flora];
      const gap = U.uGap.value.w;
      U.uGap.value.w = 0;
      parts.forEach((p) => p.reflect(true));
      U.uMirrorPic.value = null; // the ground shows it too, but not while it is being drawn
      water.mirror(renderer, scene, camera, this.pw, this.ph, [water.mesh, ...this.extras, ...this.herd.sunk()]);
      parts.forEach((p) => p.reflect(false));
      U.uGap.value.w = gap;
      U.uMirrorPic.value = water.target.texture;
    }
    U.uTaps.value = quality.taps;
    renderer.setRenderTarget(this.post.main);
    renderer.clear();
    renderer.render(scene, camera);
    if (film) { this.post.gather(film.i, camera); film.i += 1; if (film.i < film.n) return; this.post.develop(); }
    this.post.render(camera, dt, Boolean(film));
  }

  /** Moves the camera to one spot of the lens and turns the picture so that what lies in focus stays where it is. The middle of many such pictures is what a real lens draws. */
  lens({ i, n, radius, far }) {
    const { camera } = this;
    const { elements: e } = camera.projectionMatrix;
    const r = radius * Math.sqrt((i + 0.5) / n);
    const [a, b] = n > 1 ? [Math.cos(i * 2.39996) * r, Math.sin(i * 2.39996) * r] : [0, 0];
    const [jx, jy] = [((i * 0.754877) % 1) - 0.5, ((i * 0.569840) % 1) - 0.5]; // and by parts of a pixel, for smooth edges
    camera.position.addScaledVector(new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0), a).addScaledVector(new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1), b);
    e[8] += (jx * 2) / this.pw - (e[0] * a) / far;
    e[9] += (jy * 2) / this.ph - (e[5] * b) / far;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    camera.updateMatrixWorld();
  }
}
