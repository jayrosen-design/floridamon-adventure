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
import { clamp } from './util.js';
import Water from './water.js';

export const QUALITY = {
  high: { name: 'high', pixels: 2.6e6, ratio: 2, samples: 4, shadow: 2048, shadowReach: 34, mirror: 0.5, mirrorGrass: true, grass: { dense: 56, reach: [17, 46, 110] }, flora: 1.15, far: 14, ripples: true, shafts: true },
  mid: { name: 'mid', pixels: 1.15e6, ratio: 2, samples: 4, shadow: 1024, shadowReach: 22, mirror: 0.36, mirrorGrass: false, grass: { dense: 32, reach: [12, 32, 82] }, flora: 0.85, far: 10, ripples: true, shafts: true },
  low: { name: 'low', pixels: 6e5, ratio: 1.25, samples: 0, shadow: 1024, shadowReach: 18, mirror: 0.25, mirrorGrass: false, grass: { dense: 16, reach: [9, 24, 58] }, flora: 0.65, far: 8, ripples: false, shafts: false },
};

export default class View {
  constructor(canvas, quality) {
    this.quality = quality;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, depth: false });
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
    this.herd = new Herd();
    this.scene.add(this.herd.group);
    this.dark.add(this.herd.casters);
    this.frustum = new THREE.Frustum();
    this.m = new THREE.Matrix4();
    this.scale = 1;
    this.frame = 0;
    this.focus = new THREE.Vector3();
    this.extras = []; // things that leave the mirror alone
  }

  async open(place, step) {
    this.close();
    this.pictures ??= Object.fromEntries(await Promise.all(['grass', 'soil', 'gravel'].map(async (n) => [n, await openPicture(`data/${n}.webp`, { repeat: true })])));
    const [survey, tint] = await Promise.all([openSurvey(`data/places/${place.id}.txt`), openPicture(`data/places/${place.id}.webp`, { colour: false })]);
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
    this.place = place;
    this.sky.settle(place);
    this.land = land;
    this.ground = new Ground(place, this.pictures);
    this.grass = new Grass(place, land, this.quality);
    this.water = new Water(place, land, this.quality);
    this.flora = await Flora.open(place, land, this.quality, step);
    this.flora.bake(this.renderer);
    this.scene.add(this.ground.mesh, this.grass.group, this.flora.group, this.water.mesh);
    this.dark.add(this.flora.casters);
  }

  close() {
    if (!this.land) return;
    [this.ground.mesh, this.grass.group, this.flora.group, this.water.mesh, this.flora.casters].forEach((o) => { o.removeFromParent(); o.traverse((m) => m.geometry?.dispose()); });
    this.flora.texture.dispose();
    this.water.target.dispose();
    this.land.map.dispose();
    this.land.coverMap.dispose();
    U.uAerial.value.dispose();
    this.land = null;
  }

  resize() {
    const [w, h] = [this.canvas.clientWidth, this.canvas.clientHeight];
    const ratio = Math.min(window.devicePixelRatio || 1, this.quality.ratio, Math.sqrt(this.quality.pixels / (w * h))) * this.scale;
    const [pw, ph] = [Math.max(2, Math.round(w * ratio)), Math.max(2, Math.round(h * ratio))];
    if (this.pw !== pw || this.ph !== ph) { Object.assign(this, { pw, ph }); this.renderer.setPixelRatio(1); this.renderer.setSize(pw, ph, false); }
    this.camera.aspect = w / h;
    this.post.resize(pw, ph);
  }

  /** Works out what is in view. Call before adding animals. */
  look(focus) {
    this.resize();
    const { camera, frustum } = this;
    this.focus.copy(focus);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(this.m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  }

  draw(dt) {
    const { renderer, camera, frustum, scene, quality, water, grass, flora, ground, shadow } = this;
    renderer.info.reset();
    this.frame += 1;
    const eye = camera.position;
    const under = this.under ? 1 : 0;
    U.uUnder.value = under;
    const lit = U.uDeepLit.value.copy(U.uUp.value).multiplyScalar(0.75).addScaledVector(U.uSunCol.value, Math.max(U.uSun.value.y, 0.05) * 0.55);
    lit.multiply(U.uDeep.value).multiplyScalar(under ? 1.7 : 1);
    this.sky.mesh.visible = true;
    // shadows reach further when the eye is high
    const reach = quality.shadowReach * clamp(0.75 + (eye.distanceTo(this.focus)) * 0.05, 0.8, 1.7);
    const ahead = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion).setY(0).normalize().multiplyScalar(reach * 0.55).add(this.focus);
    ground.fill(eye, frustum);
    water.fill(eye, frustum);
    grass.fill(eye, frustum);
    flora.fill(eye, frustum, ahead, reach);
    shadow.aim(ahead, U.uSun.value, reach);
    renderer.setRenderTarget(shadow.target);
    renderer.clear();
    renderer.render(this.dark, shadow.camera);
    water.step(renderer, dt, this.focus);
    if (!under && water.mesh.visible) {
      const hide = [water.mesh, ...this.extras, ...(quality.mirrorGrass ? [grass.levels[0].mesh] : [grass.group]), ...flora.kinds.filter((k) => k.top < 1.4 || quality.name === 'low').flatMap((k) => [k.near.mesh, k.mid.mesh])];
      const gap = U.uGap.value.w;
      U.uGap.value.w = 0;
      water.mirror(renderer, scene, camera, this.pw, this.ph, hide);
      U.uGap.value.w = gap;
    }
    renderer.setRenderTarget(this.post.main);
    renderer.clear();
    renderer.render(scene, camera);
    this.post.render(camera);
  }
}
