// Trees and plants: full bodies close by, light ones further off, and flat pictures of trees (taken as the level loads) far away.
import * as THREE from 'three';
import { CHUNK, SIZE } from './land.js';
import { openPack, openPixels } from './load.js';
import { PUSH, surface, U } from './light.js';
import { aside, join } from './util.js';

const TILE = 512;
const VIEWS = 8;
const HALF = SIZE / 2;
const MIRROR = 0.5; // in the mirror trees change to flat pictures this much closer
const SPARE = 3 * 5000; // corners (three for a triangle) worth one call less
const FADE = 4; // metres in which a tree changes to its flat picture: first the picture comes, then the body goes, so that nobody looks through the tree

const DITHER = 'float dither(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }';
const PLANT_VERTEX = /* glsl */`
  ${PUSH}
  attribute vec4 pos4, nrm4;
  attribute vec2 uv2;
  attribute vec4 inst; // where, size
  attribute vec4 more; // turn, tone, share drawn, 1 when it floats
  uniform float uReachP, uUvs, uLayer, uTop, uBare, uSoft;
  varying vec3 vP, vN, vUv3;
  varying vec4 vX; // shade, leaf, tone, share
  varying vec2 vAsh; // burnt, and fresh again
  varying float vCrown; // how much sun comes through the crown to here
  void main() {
    vAsh = vec2(0.0);
    float leaf = step(0.5, nrm4.w);
    vec3 p = pos4.xyz * uReachP * inst.w;
    float c = cos(more.x), s = sin(more.x);
    mat3 turn = mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c);
    p = turn * p;
    vec3 n = turn * nrm4.xyz;
    float t = clamp(pos4.y * uReachP / uTop, 0.0, 1.0);
    vec3 root = inst.xyz;
    #ifndef BAKE
    root.y -= uMap.w * (1.0 - more.w);
    float tall = uTop * inst.w;
    // a low fire takes the leaves of herbs and bushes and blackens the foot of a tree
    if (uBurnAt.w > 0.0 && uSoft > 0.0 && root.y > 0.0) {
      float ash = burntAt(root.xz);
      vAsh = vec2(smoothstep(0.0, 2.0, ash), smoothstep(45.0, 120.0, ash));
      if (tall < 2.6) p *= 1.0 - vAsh.x * (leaf > 0.5 ? 0.97 - 0.42 * vAsh.y : 0.25);
    }
    // whole plant sways, leaves tremble
    float bend = uSoft * t * t * tall * 0.30;
    p += windAt(root + vec3(0.0, p.y, 0.0), bend) + leaf * step(0.01, uSoft) * windAt(root + vec3(p.x * 2.0, p.y, p.z * 2.0), 0.045 * min(tall, 2.5)) * (0.3 + t);
    if (tall < 3.0 && uSoft > 0.0) p += pushAt(root, tall) * t * (1.0 - more.w);
    if (more.w > 0.5) root.y += seaAt(root.xz, 1.0) + sin(uTime * 0.9 + root.x) * 0.006;
    #endif
    vP = root + p;
    vN = n;
    vUv3 = vec3(uv2 * uUvs, uLayer + (1.0 - leaf) * uBare);
    vX = vec4(pos4.w, leaf, more.y, more.z);
    vCrown = uTop * inst.w > 1.5 ? mix(0.12, 1.0, smoothstep(-0.65, 0.55, dot(vec3(p.x, (p.y - uTop * inst.w * 0.6) * 0.6, p.z) / (uTop * inst.w * 0.30), uSun))) : 1.0;
    gl_Position = uTop * inst.w > 3.0 ? seenAt(vP) : projectionMatrix * viewMatrix * vec4(vP, 1.0);
  }`;
const PLANT_FRAGMENT = /* glsl */`
  precision highp sampler2DArray;
  uniform sampler2DArray tPlants;
  uniform float uThin, uBare, uMark; // uMark: where the highest water of the day leaves its line
  uniform vec3 uTint;
  varying vec3 vP, vN, vUv3;
  varying vec4 vX;
  varying vec2 vAsh;
  varying float vCrown;
  ${DITHER}
  #ifdef BAKE
  layout(location = 1) out vec4 outNormal;
  #endif
  void main() {
    vec4 t = texture(tPlants, vUv3);
    if (vX.y > 0.5) {
      // far leaves would thin out to nothing: strengthen their edges with distance
      vec2 dx = dFdx(vUv3.xy) * ${TILE}.0, dy = dFdy(vUv3.xy) * ${TILE}.0;
      float mip = max(0.0, 0.5 * log2(max(dot(dx, dx), dot(dy, dy))));
      if (t.a < mix(0.40, 0.22 + 0.55 * dither(gl_FragCoord.xy + floor(vUv3.xy * 40.0)), clamp(mip * 0.45 - 0.3, 0.0, 1.0))) discard;
    }
    #if !defined(CAST) && !defined(BAKE)
    if (vP.y < uClip || inWay(vP) > dither(gl_FragCoord.xy + 3.0)) discard;
    #endif
    #ifndef BAKE
    if (vX.w < 0.995 && dither(gl_FragCoord.xy) > vX.w) discard;
    #endif
    #ifdef CAST
    gl_FragColor = vec4(1.0 - gl_FragCoord.z);
    #else
    vec3 c = t.rgb * mix(vec3(1.0), uTint, vX.y);
    c *= mix(vec3(0.86, 0.90, 0.84), vec3(1.12, 1.08, 1.0), min(vX.z, 1.0));
    if (vX.z > 1.5) { // a dead coral under a rough coat of algae: small pieces of the same picture, laid over it by place
      float coat = dot(texture(tPlants, vec3(0.32 + 0.36 * abs(fract(vP.xz * 0.9 + vP.y * 0.7) * 2.0 - 1.0), vUv3.z)).rgb, vec3(1.0)) + dot(t.rgb, vec3(0.5));
      c = mix(vec3(0.20, 0.155, 0.10), vec3(0.165, 0.165, 0.075), fract(vX.z * 7.0)) * (0.25 + coat * 0.95);
    }
    // petals are photographed bright: held back, or the sun burns them out
    float most = max(c.r, max(c.g, c.b));
    c *= min(1.0, (0.36 + (most - 0.36) * 0.4) / max(most, 0.01));
    #ifdef BAKE
    gl_FragColor = vec4(c, 1.0);
    outNormal = vec4(normalize(vN) * 0.5 + 0.5, vX.x);
    #else
    vec3 n = normalize(vN);
    if (!gl_FrontFacing && vX.y < 0.5) n = -n;
    // furrows in the bark, veins and folds in the leaves: the relief is read from light and dark in the picture
    float rough = 0.55, hollow = 1.0;
    float near1 = smoothstep(22.0, 5.0, distance(cameraPosition, vP));
    if (near1 > 0.0) {
      vec2 d = max(vec2(${(1 / 1024).toFixed(6)}), max(abs(dFdx(vUv3.xy)), abs(dFdy(vUv3.xy))));
      #define BRIGHT(c) sqrt(dot(c, vec3(0.3, 0.6, 0.1)))
      float l0 = BRIGHT(t.rgb);
      vec2 slope = vec2(BRIGHT(textureLod(tPlants, vUv3 + vec3(d.x, 0.0, 0.0), 0.0).rgb), BRIGHT(textureLod(tPlants, vUv3 + vec3(0.0, d.y, 0.0), 0.0).rgb)) - l0;
      vec4 fine = texture(uFine, vUv3.xy * 5.0);
      // the height goes with the size of the picture on the plant, so that small herbs are not as furrowed as trees
      float wide = length(dFdx(vP)) / max(length(dFdx(vUv3.xy)), 0.00001);
      n = reliefAt(n, vP, vUv3.xy, (slope / d * (vX.y > 0.5 ? 0.010 : 0.045) + (fine.rg - 0.5) * (vX.y > 0.5 ? 0.02 : 0.10)) * wide * near1);
      rough = vX.y > 0.5 ? 0.42 + 0.3 * (1.0 - l0) + 0.12 * fine.a : 0.75 + 0.2 * fine.a;
      if (vX.y < 0.5) hollow = mix(1.0, clamp(0.30 + 1.5 * l0, 0.35, 1.0) * (0.75 + 0.3 * fine.b), near1);
    }
    // bark is darker and greener where the water has stood
    if (vX.y < 0.5 && uBare > 0.5) c *= mix(vec3(0.42, 0.44, 0.32), vec3(1.0), smoothstep(uMark - 0.40, uMark, vP.y + uMap.y));
    if (vAsh.x > 0.0) c = vX.y < 0.5 ? c * mix(1.0, 0.16, vAsh.x * smoothstep(1.8, 0.5, vP.y - landAt(vP.xz))) : mix(c, c * vec3(0.9, 1.35, 0.6), vAsh.y);
    // where the picture of the shadows ends, a crown still shades itself
    vec2 out1 = abs((uShadowMat * vec4(vP, 1.0)).xy - 0.5);
    float bright = shadowAt(vP, n) * cloudShade(vP.xz) * mix(1.0, vCrown, smoothstep(0.34, 0.46, max(out1.x, out1.y)));
    c = shade(c * mix(1.0, hollow, 0.3), n, vP, rough * (1.0 - 0.45 * uWet), vX.y * 0.40 + 0.12 + uWet * 0.6, vX.x * hollow, vX.y * uThin, bright);
    gl_FragColor = vec4(veil(c, vP), 1.0);
    #endif
    #endif
  }`;

export default class Flora {
  /** Fetches the plants of a place. */
  static async parts(place, step = () => {}) {
    return Promise.all(place.plants.map(async ({ id }) => {
      const [pack, picture] = await Promise.all([openPack(`data/plants/${id}.txt`), openPixels(`data/plants/${id}.webp`)]);
      step();
      return { id, ...pack, picture };
    }));
  }

  constructor(place, land, quality, parts) {
    Object.assign(this, { place, land, quality });
    this.group = new THREE.Group();
    this.casters = new THREE.Group();
    this.texture = Flora.pictures(parts);
    this.kinds = parts.map((part, i) => this.kind(part, i, place.plants[i]));
    this.box = new THREE.Box3();
    this.at = { x: 1e9, z: 1e9, rooted: 0 };
  }

  /** All leaves and barks in one stack of pictures. */
  static pictures(parts) {
    const data = new Uint8Array(TILE * TILE * 4 * parts.length * 2);
    parts.forEach(({ picture }, i) => {
      const { data: d, width } = picture;
      const bark = width > TILE * 2;
      let o = i * 2 * TILE * TILE * 4;
      const second = o + TILE * TILE * 4;
      for (let y = 0; y < TILE; y += 1) {
        for (let x = 0; x < TILE; x += 1, o += 4) {
          const k = (y * width + x) * 4;
          data[o] = d[k]; data[o + 1] = d[k + 1]; data[o + 2] = d[k + 2]; data[o + 3] = d[k + TILE * 4];
          if (bark) { const b = k + TILE * 8; const q = second + (y * TILE + x) * 4; data[q] = d[b]; data[q + 1] = d[b + 1]; data[q + 2] = d[b + 2]; data[q + 3] = 255; }
        }
      }
    });
    const t = new THREE.DataArrayTexture(data, TILE, TILE, parts.length * 2);
    Object.assign(t, { colorSpace: THREE.SRGBColorSpace, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: 2, needsUpdate: true });
    return t;
  }

  kind({ id, head, read }, i, rule) {
    const [pos, nrm, uv, index] = [read('pos', Int16Array), read('nrm', Int8Array), read('uv', Int16Array), read('index', Uint32Array)];
    const { top, tall } = head;
    const soft = rule?.stiff ? 0 : tall || rule?.far ? 0.10 : 0.55; // eslint-disable-line no-nested-ternary
    let high = 0; // the highest point of the full body, where a butterfly lands
    for (let v = 0; v < head.lods[0].v[1]; v += 1) if (pos[v * 4 + 1] > pos[high * 4 + 1]) high = v;
    const tip = [0, 1, 2].map((n) => (pos[high * 4 + n] / 32767) * head.reach);
    const uniforms = {
      tPlants: { value: this.texture }, uReachP: { value: head.reach }, uUvs: { value: head.uvs }, uLayer: { value: i * 2 }, uTop: { value: top }, uBare: { value: head.solid ? 0 : 1 }, uSoft: { value: soft }, uThin: { value: rule?.stiff ? 0 : tall ? 0.45 : 0.6 }, uTint: { value: new THREE.Vector3(...(rule?.tint ?? [1, 1, 1])) }, uMark: { value: this.place.water.mark ?? 0.42 },
    };
    const material = surface({ vertex: PLANT_VERTEX, fragment: PLANT_FRAGMENT, uniforms, side: THREE.DoubleSide });
    const bodies = head.lods.map(({ v: [v0, vn], i: [i0, n] }) => ({
      index: new THREE.BufferAttribute(vn < 65536 ? Uint16Array.from(index.subarray(i0, i0 + n)) : index.slice(i0, i0 + n), 1),
      pos4: new THREE.BufferAttribute(pos.slice(v0 * 4, (v0 + vn) * 4), 4, true),
      nrm4: new THREE.BufferAttribute(nrm.slice(v0 * 4, (v0 + vn) * 4), 4, true),
      uv2: new THREE.BufferAttribute(uv.slice(v0 * 2, (v0 + vn) * 2), 2, true),
    }));
    const list = (body, most, mat, group) => {
      const g = new THREE.InstancedBufferGeometry();
      g.setIndex(body.index);
      ['pos4', 'nrm4', 'uv2'].forEach((k) => g.setAttribute(k, body[k]));
      const inst = new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4).setUsage(THREE.DynamicDrawUsage);
      const more = new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4).setUsage(THREE.DynamicDrawUsage);
      g.setAttribute('inst', inst);
      g.setAttribute('more', more);
      const mesh = new THREE.Mesh(g, mat);
      mesh.frustumCulled = false;
      group.add(mesh);
      return { mesh, inst, more, most, n: 0 };
    };
    const q = this.quality.flora * (rule?.reach ?? 1); // reach: how much further a low plant is drawn than its height would allow
    const far = tall || Boolean(rule?.far); // drawn as a flat picture in the distance
    const real = rule?.far && rule.size ? top * (rule.size[0] + rule.size[1]) * 0.5 : top; // shrubs that stand in thousands are kept to their real height
    const nearTo = (tall ? 12 : 3.2 + real * (far ? 1.2 : 2.6)) * q;
    const midTo = (tall ? 36 : far ? 8 + real * 8 : 11 + real * 17) * q; // eslint-disable-line no-nested-ternary
    const small = (rule?.gap ?? 3) < 3;
    return {
      id, head, uniforms, bodies, tall, far, top, tip, nearTo, midTo, wide: head.wide, float: rule?.float ?? false,
      near: list(bodies[0], tall ? 60 : small ? 420 : 160, material, this.group), // eslint-disable-line no-nested-ternary
      mid: list(bodies[1], tall ? 260 : 1100, material, this.group),
      mirror: top > 1.4 && this.quality.name !== 'low' ? list(bodies[1], tall ? 160 : 260, material, this.group) : null, // in the water light bodies will do
      cast: list(bodies[1], tall ? 160 : 260, material.cast(), this.casters),
    };
  }

  /** Takes the flat pictures of every tree from eight sides. */
  bake(renderer) {
    const trees = this.kinds.filter((k) => k.far);
    this.trees = trees;
    if (!trees.length) return; // a place under water
    const { shot } = this.quality; // pixels of one flat picture
    const target = new THREE.WebGLRenderTarget(shot * VIEWS, shot * trees.length, { count: 2, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, colorSpace: THREE.NoColorSpace });
    target.textures.forEach((t) => { t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 2; }); // eslint-disable-line no-param-reassign
    const camera = new THREE.OrthographicCamera(-1, 1, 1, 0, 0.1, 200);
    const scene = new THREE.Scene();
    const old = [renderer.getRenderTarget(), renderer.autoClear];
    const colour = new THREE.Color();
    renderer.getClearColor(colour);
    const alpha = renderer.getClearAlpha();
    renderer.autoClear = false;
    renderer.setRenderTarget(target);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    this.frames = trees.map((k, row) => {
      const side = Math.max(k.top, k.wide * 2) * (k.tall ? 1.03 : 1.3); // low, wide plants need a margin, or their leaves smear at the edge of the picture
      const mat = new THREE.ShaderMaterial({ uniforms: { ...U, ...k.uniforms }, defines: { BAKE: 1 }, side: THREE.DoubleSide, vertexShader: k.near.mesh.material.vertexShader, fragmentShader: k.near.mesh.material.fragmentShader.replace('void main() {\n    vec4 t =', 'void main() {\n    vec4 t =') });
      const g = new THREE.InstancedBufferGeometry();
      g.setIndex(k.bodies[0].index);
      ['pos4', 'nrm4', 'uv2'].forEach((n) => g.setAttribute(n, k.bodies[0][n]));
      g.setAttribute('inst', new THREE.InstancedBufferAttribute(new Float32Array([0, 0, 0, 1]), 4));
      g.setAttribute('more', new THREE.InstancedBufferAttribute(new Float32Array([0, 0.5, 1, 0]), 4));
      g.instanceCount = 1;
      const mesh = new THREE.Mesh(g, mat);
      mesh.frustumCulled = false;
      scene.add(mesh);
      Object.assign(camera, { left: -side / 2, right: side / 2, top: side, bottom: 0 });
      camera.updateProjectionMatrix();
      for (let v = 0; v < VIEWS; v += 1) {
        const a = (v / VIEWS) * Math.PI * 2;
        camera.position.set(Math.sin(a) * 90, 0, Math.cos(a) * 90);
        camera.lookAt(0, 0, 0);
        target.viewport.set(v * shot, row * shot, shot, shot);
        renderer.setRenderTarget(target);
        renderer.render(scene, camera);
      }
      scene.remove(mesh);
      mat.dispose();
      g.dispose();
      return side;
    });
    renderer.setRenderTarget(old[0]);
    renderer.autoClear = old[1]; // eslint-disable-line prefer-destructuring
    renderer.setClearColor(colour, alpha);
    this.flat(target);
  }

  flat(target) {
    this.target = target;
    const rows = this.trees.length;
    const material = surface({
      side: THREE.DoubleSide,
      uniforms: { tShot: { value: target.textures[0] }, tBend: { value: target.textures[1] }, uTide: { value: this.place.water.mark ?? -1 }, uNearer: { value: 1 }, uSunk: { value: 0 } },
      vertex: /* glsl */`
        attribute vec4 inst; // where, size of the square
        attribute vec4 more; // turn, tone, row, from which distance on
        uniform float uNearer, uSunk; // uSunk: how far the tide has come up since the list was made
        varying vec3 vP;
        varying vec4 vS; // picture place, two views
        varying vec4 vM; // tone, blend, share, turn
        void main() {
          vec3 root = inst.xyz - vec3(0.0, uSunk, 0.0);
          vec2 to = cameraPosition.xz - root.xz;
          float d = length(to);
          to /= max(d, 0.01);
          vec3 side = vec3(to.y, 0.0, -to.x);
          vP = root + side * (position.x - 0.5) * inst.w + vec3(0.0, position.y * inst.w, 0.0);
          vP += windAt(root, position.y * position.y * inst.w * 0.02);
          float a = (atan(to.x, to.y) - more.x) / 6.2831853 * ${VIEWS}.0;
          float v0 = floor(a);
          vS = vec4(position.x, position.y, mod(v0, ${VIEWS}.0), mod(v0 + 1.0, ${VIEWS}.0));
          float from = more.w * uNearer - ${FADE * 2}.0;
          vM = vec4(more.y, a - v0, clamp((d - from) / ${FADE}.0, 0.0, 1.0), more.x);
          vRow = more.z;
          gl_Position = seenAt(vP);
          if (d < from) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        }`.replace('void main', 'varying float vRow;\n        void main'),
      fragment: /* glsl */`
        uniform sampler2D tShot, tBend;
        uniform float uTide;
        varying vec3 vP;
        varying vec4 vS, vM;
        varying float vRow;
        ${DITHER}
        void main() {
          #ifdef CAST
          gl_FragColor = vec4(1.0 - gl_FragCoord.z);
          #else
          if (vP.y < uClip || inWay(vP) > dither(gl_FragCoord.xy + 3.0)) discard;
          if (vM.z < 0.995 && dither(gl_FragCoord.xy) > vM.z) discard;
          // both nearest pictures, mixed
          vec2 cell = vec2(${VIEWS}.0, ${rows}.0);
          vec2 dx = dFdx(vS.xy), dy = dFdy(vS.xy);
          float shot = float(textureSize(tShot, 0).x) / ${VIEWS}.0;
          float mip = max(0.0, 0.5 * log2(max(dot(dx, dx), dot(dy, dy)) * shot * shot));
          float edge = min(0.2, exp2(mip) / shot); // the small versions of the pictures mix with the ones beside them
          vec2 in1 = clamp(vS.xy, edge, 1.0 - edge);
          vec2 u0 = (vec2(vS.z, vRow) + in1) / cell, u1 = (vec2(vS.w, vRow) + in1) / cell;
          vec4 t = mix(textureGrad(tShot, u0, dx / cell, dy / cell), textureGrad(tShot, u1, dx / cell, dy / cell), vM.y);
          if (t.a * (1.0 + mip * 0.35) < 0.36) discard;
          vec4 b = mix(textureGrad(tBend, u0, dx / cell, dy / cell), textureGrad(tBend, u1, dx / cell, dy / cell), vM.y);
          t.rgb /= max(t.a, 0.3);
          b = b / max(t.a, 0.3);
          vec3 n = normalize(b.xyz * 2.0 - 1.0);
          float c0 = cos(vM.w), s0 = sin(vM.w);
          n = vec3(c0 * n.x + s0 * n.z, n.y, -s0 * n.x + c0 * n.z);
          vec3 c = t.rgb * mix(vec3(0.86, 0.90, 0.84), vec3(1.12, 1.08, 1.0), vM.x);
          c *= mix(vec3(0.42, 0.44, 0.32), vec3(1.0), smoothstep(uTide - 0.40, uTide, vP.y + uMap.y));
          // light and shade within the crown: gaps between the tufts are darker than what lies round them, and the side away from the sun gets only what comes through
          vec4 wide = mix(textureGrad(tShot, u0, dx / cell * 9.0 + vec2(0.02, 0.0) / cell, dy / cell * 9.0), textureGrad(tShot, u1, dx / cell * 9.0 + vec2(0.02, 0.0) / cell, dy / cell * 9.0), vM.y);
          float gap = clamp(dot(t.rgb, vec3(1.0)) * max(wide.a, 0.3) / max(dot(wide.rgb, vec3(1.0)), 0.01), 0.4, 1.5);
          vec2 to = normalize(cameraPosition.xz - vP.xz);
          float x = clamp((vS.x - 0.5) * 2.6, -1.0, 1.0);
          vec3 round1 = normalize(vec3(to.y * x, vS.y * 1.3 - 0.75, -to.x * x) + vec3(to.x, 0.0, to.y) * sqrt(1.0 - x * x));
          float crown = mix(0.10, 1.0, smoothstep(-0.65, 0.55, dot(round1, uSun))) * smoothstep(0.35, 1.0, gap);
          n = normalize(n + round1 * 0.8);
          c = shade(c * mix(1.0, gap, 0.45), n, vP, 0.8, 0.1, b.a * (0.45 + 0.55 * gap) * (0.7 + 0.3 * vS.y), 0.30, cloudShade(vP.xz) * crown);
          gl_FragColor = vec4(veil(c, vP), 1.0);
          #endif
        }`,
    });
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.most = 14000;
    this.flatInst = new THREE.InstancedBufferAttribute(new Float32Array(this.most * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.flatMore = new THREE.InstancedBufferAttribute(new Float32Array(this.most * 4), 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('inst', this.flatInst);
    g.setAttribute('more', this.flatMore);
    this.flats = new THREE.Mesh(g, material);
    this.flats.frustumCulled = false;
    this.group.add(this.flats);
  }

  /** Refills the far trees when the eye enters another chunk. */
  far(eye) {
    if (!this.trees.length) return;
    const [cx, cz] = [Math.floor((eye.x + HALF) / CHUNK), Math.floor((eye.z + HALF) / CHUNK)];
    this.flats.material.uniforms.uSunk.value = this.land.tide - this.at.rooted;
    if (cx === this.at.x && cz === this.at.z) return;
    this.at = { x: cx, z: cz, rooted: this.land.rooted };
    this.flats.material.uniforms.uSunk.value = this.land.tide - this.land.rooted;
    const r = this.quality.far;
    let n = 0;
    const [a, b] = [this.flatInst.array, this.flatMore.array];
    const row = this.kinds.map((k) => this.trees.indexOf(k));
    for (let j = -r; j <= r; j += 1) {
      for (let i = -r; i <= r; i += 1) {
        const c = i * i + j * j <= r * r ? this.land.chunkAt(cx + i, cz + j) : null;
        if (c) {
          const close = Math.max(Math.abs(i), Math.abs(j)) <= r * 0.36; // shrubs are lost to the eye sooner than trees
          this.land.chunks[c.index].forEach((p) => {
            const t = row[p.kind];
            if (t < 0 || n >= this.most || !(close || this.kinds[p.kind].tall)) return;
            a.set([p.x * c.fx + c.ox, p.y, p.z * c.fz + c.oz, this.frames[t] * p.s], n * 4);
            b.set([p.turn, p.tone, t, this.kinds[p.kind].midTo], n * 4);
            n += 1;
          });
        }
      }
    }
    this.flats.geometry.instanceCount = n;
    [this.flatInst, this.flatMore].forEach((t) => { t.clearUpdateRanges(); t.addUpdateRange(0, n * 4); t.needsUpdate = true; }); // eslint-disable-line no-param-reassign
  }

  /** Lists the plants near the eye, those that the water mirrors (from the distance wet on, or none), and those whose shadows can fall into view. */
  fill(eye, frustum, focus, shadowReach, wet) {
    this.far(eye);
    const { kinds, box } = this;
    kinds.forEach((k) => { k.near.n = 0; k.mid.n = 0; k.cast.n = 0; if (k.mirror) k.mirror.n = 0; }); // eslint-disable-line no-param-reassign
    const r = 3;
    const [cx, cz] = [Math.floor((eye.x + HALF) / CHUNK), Math.floor((eye.z + HALF) / CHUNK)];
    const { planes } = frustum;
    const sun = U.uSun.value;
    const [sx, sz] = [-sun.x / Math.max(sun.y, 0.02), -sun.z / Math.max(sun.y, 0.02)]; // where the shadow of something one metre high ends
    const under = U.uUnder.value > 0.5;
    const put = (list, x, p, z, s, turn, share) => {
      if (list.n >= list.most) return;
      const o = list.n * 4;
      const [a, b] = [list.inst.array, list.more.array];
      a[o] = x; a[o + 1] = p.y; a[o + 2] = z; a[o + 3] = s;
      b[o] = turn; b[o + 1] = p.tone; b[o + 2] = share; b[o + 3] = p.float ? 1 : 0;
      list.n += 1; // eslint-disable-line no-param-reassign
    };
    for (let j = -r; j <= r; j += 1) {
      for (let i = -r; i <= r; i += 1) {
        const c = this.land.chunkAt(cx + i, cz + j);
        if (c) {
          const [x0, z0] = [(cx + i) * CHUNK - HALF, (cz + j) * CHUNK - HALF];
          box.min.set(x0 - 6, -2, z0 - 6);
          box.max.set(x0 + CHUNK + 6, 28, z0 + CHUNK + 6);
          const seen = frustum.intersectsBox(box);
          const shady = Math.hypot(Math.max(x0 - focus.x, 0, focus.x - x0 - CHUNK), Math.max(z0 - focus.z, 0, focus.z - z0 - CHUNK)) < shadowReach;
          if (seen || shady) {
            const list = this.land.chunks[c.index];
            for (let q = 0; q < list.length; q += 1) {
              const p = list[q];
              const k = kinds[p.kind];
              const [x, z] = [p.x * c.fx + c.ox, p.z * c.fz + c.oz];
              if (this.round && Math.hypot(x - this.round.x, z - this.round.y) > this.round.z) continue; // a model of the land shows only what is rooted in it, see xr.js
              const d = Math.hypot(x - eye.x, z - eye.z, k.far ? 0 : eye.y - p.y);
              const turn = p.faces ? Math.atan2(Math.sin(p.turn) * c.fx, Math.cos(p.turn) * c.fz) : p.turn; // what sits on a trunk looks away from it, also in the mirrored land
              const [high, wide] = [Math.max(Math.abs(p.y), Math.abs(p.y + k.top * p.s)), k.wide * p.s + (k.tall ? 1 : 0.3)];
              // from under water, what stands in the air is seen in another direction than it stands
              if (seen && d < k.midTo && ((under && p.y + k.top * p.s > 0) || !aside(planes, x, z, high, wide))) {
                let { s } = p;
                if (!k.far && d > k.midTo * 0.75) s *= (k.midTo - d) / (k.midTo * 0.25); // small plants shrink away
                put(d < k.nearTo ? k.near : k.mid, x, p, z, s, turn, k.far ? Math.min(1, (k.midTo - d) / FADE) : 1);
                const last = k.far ? k.midTo * MIRROR : k.midTo;
                if (k.mirror && d < last && d + wide > wet && p.y + k.top * p.s > 0) put(k.mirror, x, p, z, s, turn, k.far ? Math.min(1, (last - d) / FADE) : 1);
              }
              if (shady && (k.tall || k.top > 0.7) && !k.float && (k.tall || !k.far || d < (seen ? k.midTo * 0.8 : 7)) && Math.hypot(x - focus.x, z - focus.z) < shadowReach + k.top) {
                const falls = Math.max(0, p.y + k.top * p.s) + 2; // the ground may lie lower there
                if (!aside(planes, x, z, high, wide, sx * falls, sz * falls)) put(k.cast, x, p, z, p.s, turn, 1);
              }
            }
          }
        }
      }
    }
    // one call for both when only a few light bodies are left over
    kinds.forEach((k) => { if (k.near.n && k.mid.n * (k.head.lods[0].i[1] - k.head.lods[1].i[1]) < SPARE) join(k.mid, k.near, ['inst', 'more'].map((n) => [k.mid[n], k.near[n]])); });
    kinds.forEach((k) => [k.near, k.mid, k.mirror, k.cast].forEach((l) => {
      if (!l) return;
      l.mesh.geometry.instanceCount = l.n; // eslint-disable-line no-param-reassign
      l.mesh.visible = l.n > 0; // eslint-disable-line no-param-reassign
      if (l.n) [l.inst, l.more].forEach((t) => { t.clearUpdateRanges(); t.addUpdateRange(0, l.n * 4); t.needsUpdate = true; }); // eslint-disable-line no-param-reassign
    }));
  }

  /** Shows what belongs into the mirror of the water (on), or what stands in the world. */
  reflect(on) {
    this.kinds.forEach(({ near, mid, mirror }) => { near.mesh.visible = !on && near.n > 0; mid.mesh.visible = !on && mid.n > 0; if (mirror) mirror.mesh.visible = on && mirror.n > 0; }); // eslint-disable-line no-param-reassign
    if (this.flats) this.flats.material.uniforms.uNearer.value = on ? MIRROR : 1;
  }

  /** Trees near a spot, for birds to perch and roost in: [x, y, z]. */
  perch(rnd, x, z, reach) {
    const [cx, cz] = [Math.floor((x + HALF) / CHUNK), Math.floor((z + HALF) / CHUNK)];
    const r = Math.ceil(reach / CHUNK);
    let best = null;
    let far = reach;
    for (let j = -r; j <= r; j += 1) {
      for (let i = -r; i <= r; i += 1) {
        const c = this.land.chunkAt(cx + i, cz + j);
        if (c) {
          this.land.chunks[c.index].forEach((p) => {
            const k = this.kinds[p.kind];
            if (!k.tall) return;
            const [px, pz] = [p.x * c.fx + c.ox, p.z * c.fz + c.oz];
            const d = Math.hypot(px - x, pz - z) * (0.7 + rnd() * 0.6);
            if (d < far) { far = d; best = { x: px, y: p.y + k.top * p.s * 0.93, z: pz }; }
          });
        }
      }
    }
    return best;
  }
}
