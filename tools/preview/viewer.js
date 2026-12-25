// Runs inside headless Chromium. Exposes window.shoot(glbBase64, shots, opts) -> data URL.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
document.body.append(renderer.domElement);

const pmrem = new THREE.PMREMGenerator(renderer);
const environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

function makeScene(model, box, background) {
  const size = box.getSize(new THREE.Vector3());
  const reach = Math.max(size.x, size.y, size.z);
  const centre = box.getCenter(new THREE.Vector3());
  const scene = new THREE.Scene();
  scene.environment = environment;
  scene.environmentIntensity = 0.75;
  if (background) scene.background = new THREE.Color(background);
  const sun = new THREE.DirectionalLight(0xfff3e0, 2.6);
  sun.position.set(centre.x + reach * 1.1, box.min.y + reach * 2.4, centre.z + reach * 1.3);
  sun.target.position.copy(centre);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.radius = 4;
  sun.shadow.normalBias = reach * 0.002;
  sun.shadow.bias = -0.0004;
  Object.assign(sun.shadow.camera, {
    left: -reach, right: reach, top: reach, bottom: -reach, near: reach * 0.1, far: reach * 6,
  });
  scene.add(sun, sun.target);
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(reach * 8, reach * 8),
    new THREE.ShadowMaterial({ opacity: 0.32 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = box.min.y;
  ground.receiveShadow = true;
  scene.add(ground, model);
  return { scene, ground };
}

async function load(base64) {
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  const gltf = await new GLTFLoader().parseAsync(bytes.buffer, '');
  gltf.scene.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
      o.frustumCulled = false;
      o.material.alphaToCoverage = o.material.alphaTest > 0; // leaves with soft edges, as in the app
    }
  });
  return gltf;
}

// shot: { az, el, zoom, at:[x,y,z] in metres or null, t: animation phase 0..1, label }
window.shoot = async (base64, shots, { cell = 640, columns = 3, background = '#dfe5e2', aspect = 0.8, shadow = true } = {}) => {
  const gltf = await load(base64);
  const box = new THREE.Box3().setFromObject(gltf.scene, true);
  const { scene, ground } = makeScene(gltf.scene, box, background);
  ground.visible = shadow;
  const mixer = new THREE.AnimationMixer(gltf.scene);
  const wanted = shots[0].clip;
  const clip = gltf.animations.find((c) => c.name === (wanted ?? 'idle'));
  if (wanted && !clip) throw new Error(`no clip called ${wanted}; there are ${gltf.animations.map((c) => c.name)}`);
  if (clip) mixer.clipAction(clip).play();
  const ch = Math.round(cell * aspect);
  const rows = Math.ceil(shots.length / columns);
  const cols = Math.min(columns, shots.length);
  renderer.setPixelRatio(1);
  renderer.setSize(cell, ch);
  const out = document.createElement('canvas');
  out.width = cell * cols;
  out.height = ch * rows;
  const g = out.getContext('2d');
  let still;
  shots.forEach((s, i) => {
    if (clip) mixer.setTime((s.t ?? 0) * clip.duration);
    gltf.scene.updateMatrixWorld(true);
    const camera = new THREE.PerspectiveCamera(24, cell / ch, 0.0001, 1000);
    const az = THREE.MathUtils.degToRad(s.az ?? 35);
    const el = THREE.MathUtils.degToRad(s.el ?? 15);
    const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
    const at = s.at ? new THREE.Vector3(...s.at) : box.getCenter(new THREE.Vector3());
    camera.position.copy(at).add(dir);
    camera.lookAt(at);
    camera.updateMatrixWorld();
    const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
    const up = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
    // Frame the posed vertices tightly.
    const lo = [Infinity, Infinity];
    const hi = [-Infinity, -Infinity];
    let depth = -Infinity;
    const p = new THREE.Vector3();
    gltf.scene.traverse((o) => {
      if (!o.isMesh) return;
      const n = o.geometry.attributes.position.count;
      for (let k = 0; k < n; k += Math.max(1, Math.floor(n / 4000))) {
        o.getVertexPosition(k, p).applyMatrix4(o.matrixWorld).sub(at);
        const u = p.dot(right);
        const v = p.dot(up);
        lo[0] = Math.min(lo[0], u); hi[0] = Math.max(hi[0], u);
        lo[1] = Math.min(lo[1], v); hi[1] = Math.max(hi[1], v);
        depth = Math.max(depth, p.dot(dir));
      }
    });
    if (!s.at) at.addScaledVector(right, (lo[0] + hi[0]) / 2).addScaledVector(up, (lo[1] + hi[1]) / 2);
    const tan = Math.tan(THREE.MathUtils.degToRad(12));
    const half = Math.max((hi[1] - lo[1]) / 2 / tan, (hi[0] - lo[0]) / 2 / (tan * camera.aspect));
    const dist = (half * 1.12 + Math.max(depth, 0) * 0.8) / (s.zoom ?? 1);
    camera.position.copy(at).addScaledVector(dir, dist);
    if (s.clip) { // clips are filmed with a still camera, so the movement shows
      still ??= { at: at.clone(), dist: dist * 1.15 };
      at.copy(still.at);
      camera.position.copy(at).addScaledVector(dir, still.dist);
    }
    camera.near = dist * 0.01;
    camera.far = dist * 30;
    camera.lookAt(at);
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
    const x = (i % columns) * cell;
    const y = Math.floor(i / columns) * ch;
    g.drawImage(renderer.domElement, x, y, cell, ch);
    if (s.label) {
      g.fillStyle = '#0009';
      g.font = '600 15px sans-serif';
      g.fillText(s.label, x + 10, y + 22);
    }
  });
  return out.toDataURL(background ? 'image/jpeg' : 'image/png', 0.9);
};
window.ready = true;
