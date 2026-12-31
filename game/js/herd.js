// Draws every animal. All bones of all visible animals share one picture that the graphics card reads, so a whole marsh costs a few draw calls.
import * as THREE from 'three';
import { HEROES } from './heroes.js';
import { openPack, openPicture } from './load.js';
import { surface, U } from './light.js';
import { aside, join } from './util.js';

const ACROSS = 256; // bones in one row of the picture
const ROWS = 48;
const SPARE = 3 * 3500; // corners (three for a triangle) worth one call less
const BEATS = 16; // moments of one movement that the members of a crowd share
const where = new THREE.Vector3();
const turned = new THREE.Quaternion();

const VERTEX = /* glsl */`
  precision highp sampler2D;
  attribute vec4 pos4, nrm4, joint, weight;
  attribute vec2 uv2;
  attribute vec4 inst; // where, size
  attribute vec4 turn; // rotation
  attribute vec4 rig; // first bone, bend, tone, glow
  uniform sampler2D tBones;
  uniform float uReachA;
  varying vec3 vP, vN;
  varying vec2 vUv2;
  varying vec2 vR;
  varying float vSize;
  vec3 spin(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
  void main() {
    vec4 a = vec4(0.0), b = vec4(0.0), c = vec4(0.0);
    for (int i = 0; i < 4; i += 1) {
      float w = weight[i];
      if (w <= 0.0) continue;
      int k = int(rig.x + joint[i] + 0.5);
      ivec2 t = ivec2((k & ${ACROSS - 1}) * 3, k >> 8);
      a += texelFetch(tBones, t, 0) * w;
      b += texelFetch(tBones, t + ivec2(1, 0), 0) * w;
      c += texelFetch(tBones, t + ivec2(2, 0), 0) * w;
    }
    vec4 p = vec4(pos4.xyz * uReachA, 1.0);
    vec3 q = vec3(dot(a, p), dot(b, p), dot(c, p));
    vec3 n = vec3(dot(a.xyz, nrm4.xyz), dot(b.xyz, nrm4.xyz), dot(c.xyz, nrm4.xyz));
    #ifdef COAT
    coatShape(q, n, p.xyz);
    #endif
    // the body curves into its turns
    float z = q.z / uReachA;
    float g = rig.y * z;
    float cs = cos(g), sn = sin(g);
    q.x = cs * q.x + sn * q.z * 0.5;
    n.xz = vec2(cs * n.x + sn * n.z, cs * n.z - sn * n.x);
    vP = inst.xyz + spin(turn, q * inst.w);
    vN = spin(turn, normalize(n));
    vUv2 = uv2;
    vR = rig.zw;
    vSize = inst.w;
    gl_Position = seenAt(vP);
  }`;
const FRAGMENT = /* glsl */`
  uniform sampler2D tSkin;
  uniform float uReachB;
  uniform vec2 uGloss; // roughness, shine
  uniform float uNight; // light of its own (fireflies)
  uniform vec4 uFlesh; // how far red, green and blue go in its skin, and how much
  uniform vec3 uHide; // how high its scales, hairs or feathers stand (m), how many pores there are along the picture, and how thin its ears, fins or wings are (m)
  varying vec3 vP, vN;
  varying vec2 vUv2;
  varying vec2 vR;
  varying float vSize;
  #ifdef BUMPS
  uniform sampler2D tBumps;
  #endif
  float bright1(vec3 c) { return sqrt(dot(c, vec3(0.3, 0.6, 0.1))); }
  void main() {
    vec4 t = texture(tSkin, vUv2);
    #ifdef CUT
    if (t.a < 0.5) discard;
    #endif
    #ifdef CAST
    gl_FragColor = vec4(1.0 - gl_FragCoord.z);
    #else
    if (vP.y < uClip) discard;
    vec3 n = normalize(vN);
    #ifdef CUT
    if (!gl_FrontFacing) n = -n;
    #endif
    #ifdef BUMPS
    vec3 b = texture(tBumps, vUv2).xyz * 2.0 - 1.0;
    vec3 px = dFdx(vP), py = dFdy(vP);
    vec2 ux = dFdx(vUv2), uy = dFdy(vUv2);
    vec3 r1 = cross(py, n), r2 = cross(n, px);
    vec3 tx = r1 * ux.x + r2 * uy.x, ty = r1 * ux.y + r2 * uy.y;
    float k = inversesqrt(max(max(dot(tx, tx), dot(ty, ty)), 1e-12));
    n = normalize(tx * k * b.x + ty * k * b.y + n * b.z);
    #endif
    // scales, hairs and feathers: what is dark in the picture mostly lies deeper than what is pale
    float gloss = uGloss.x, hollow = 1.0;
    #ifndef GLASS
    float near1 = smoothstep(26.0, 6.0, distance(cameraPosition, vP) / max(vSize * uReachB, 0.02));
    if (near1 > 0.0) {
      vec2 d = max(vec2(1.0 / 1024.0), max(abs(dFdx(vUv2)), abs(dFdy(vUv2))));
      float l0 = bright1(t.rgb);
      vec2 slope = vec2(bright1(textureLod(tSkin, vUv2 + vec2(d.x, 0.0), 0.0).rgb), bright1(textureLod(tSkin, vUv2 + vec2(0.0, d.y), 0.0).rgb)) - l0;
      vec4 pores = texture(uFine, vUv2 * uHide.y);
      n = reliefAt(n, vP, vUv2, (slope / d * uHide.x + (pores.rg - 0.5) * uHide.x * uHide.y * 0.9) * near1 * vSize * uReachB);
      hollow = mix(1.0, clamp(0.86 + (l0 - bright1(texture(tSkin, vUv2, 3.5).rgb)) * 2.2, 0.45, 1.1) * (0.82 + 0.25 * pores.b), near1);
      gloss = clamp(gloss + (pores.a - 0.6) * 0.25 * near1 + (0.5 - l0) * 0.12, 0.18, 1.0);
    }
    #endif
    vec3 c = t.rgb * vR.x * mix(1.0, hollow, 0.35);
    c *= 0.62 / max(0.62, max(c.r, max(c.g, c.b))); // even the whitest feathers swallow a third of the light
    #ifdef GLASS
    // clear skin between dark veins, a little golden, brighter where the light grazes it; vR.y: a share of a beating wing
    float veins = 1.0 - smoothstep(0.10, 0.34, dot(t.rgb, vec3(0.3, 0.6, 0.1)));
    float clear = mix(mix(0.13, 0.34, smoothstep(0.15, 0.5, t.r - t.b)), 0.9, veins) + 0.4 * pow(1.0 - abs(dot(n, normalize(cameraPosition - vP))), 3.0);
    #endif
    #ifdef COAT
    coatSkin(c, n, vP);
    #endif
    float bright = shadowAt(vP, n) * cloudShade(vP.xz);
    float wet = max(uWet * 0.5, smoothstep(0.05, -0.02, vP.y));
    vec3 plain = c;
    #ifndef GLASS
    // sun from the other side comes through whatever is thinner than this
    gFlesh = vec4(uFlesh.rgb, uFlesh.a * cloudShade(vP.xz) * shadowTapAt(vP + uSun * uHide.z * vSize));
    #endif
    c = shade(c * (1.0 - 0.18 * wet), n, vP, mix(gloss, 0.30, wet), uGloss.y + wet * 0.8, clamp(hollow, 0.0, 1.0), 0.0, bright);
    if (!(dot(c, vec3(1.0)) < 90.0) || min(c.r, min(c.g, c.b)) < 0.0) c = plain * uUp; // a triangle seen edge on has no direction
    c += t.rgb * uNight;
    #ifdef GLASS
    gl_FragColor = vec4(veil(c, vP), min(1.0, clear) * vR.y);
    return;
    #endif
    // a soft rim marks what is within reach
    vec3 e = normalize(cameraPosition - vP);
    c += max(vR.y, 0.0) * (pow(1.0 - max(dot(n, e), 0.0), 2.0) * vec3(1.5, 1.1, 0.35) + 0.10 * vec3(1.0, 0.8, 0.3)) * (0.35 + uDay);
    c = mix(c, vec3(0.9, 0.12, 0.05) * (0.3 + uDay), max(-vR.y, 0.0) * 0.6);
    // at night the animal you play stands out a little from the dark
    float mine = (1.0 - uDay) * (1.0 - uUnder) * smoothstep(uGap.w * 14.0, uGap.w * 5.0, distance(vP, uGap.xyz));
    c += mine * (plain * 0.34 + vec3(0.10, 0.14, 0.22) * pow(1.0 - max(dot(n, e), 0.0), 2.0));
    #ifdef COAT
    c += coatGlow(n, e);
    #endif
    gl_FragColor = vec4(veil(c, vP), 1.0);
    #endif
  }`;

// How light goes into skin, and how rough it is: red reaches furthest. The first line that fits counts.
const HIDES = [
  [/jelly|octopus|squid|shrimp/, [0.75, 0.55, 0.50, 1.3], 0.004, 9, 0.30],
  [/frog|salamander|toad/, [0.55, 0.60, 0.25, 0.9], 0.006, 12, 0.10],
  [/manatee|dolphin/, [0.35, 0.20, 0.15, 0.6], 0.0035, 16, 0.05],
  [/alligator|crocodile|turtle|softshell|gopher|snake|cottonmouth|rattle|racer|anole|iguana|skink|lizard|diamondback|terrapin/, [0.22, 0.12, 0.08, 0.35], 0.006, 14, 0.02],
  [/rabbit|deer|otter|panther|bobcat|raccoon|bear|squirrel|armadillo|opossum|boar|hog|fox|mouse|kitten|bison/, [0.60, 0.30, 0.18, 0.9], 0.0028, 22, 0.035],
  [/gar|bass|gill|mullet|ray|trout|shark|sawfish|snook|tarpon|sheepshead|snapper|grunt|sergeant|chromis|wrasse|bluehead|silverside|pinfish|anchovy|tang|angelfish|parrotfish|butterflyfish|fish|minnow|mosquitofish|bonnethead|red_drum/, [0.50, 0.42, 0.32, 0.8], 0.004, 15, 0.06],
  [/darner|dasher|pennant|pondhawk|butterfly|swallowtail|moth|bee|beetle|cricket|grasshopper|fly|spider|crab|snail/, [0.45, 0.40, 0.20, 0.8], 0.005, 8, 0.08],
];
const PLUMAGE = [null, [0.42, 0.36, 0.28, 0.9], 0.006, 12, 0.10]; // all others are birds: light comes through their spread feathers
function hide(id) {
  const [, flesh, high, pores, thin] = HIDES.find(([names]) => names.test(id)) ?? PLUMAGE;
  return { uFlesh: { value: new THREE.Vector4(...flesh) }, uHide: { value: new THREE.Vector3(high, pores, thin) } };
}

export default class Herd {
  constructor(camera, frustum) {
    Object.assign(this, { camera, frustum, speck: 0 }); // speck: small animals below this size, for each metre of distance, are not worth a call
    this.group = new THREE.Group();
    this.casters = new THREE.Group();
    this.data = new Float32Array(ACROSS * 3 * ROWS * 4);
    this.bones = new THREE.DataTexture(this.data, ACROSS * 3, ROWS, THREE.RGBAFormat, THREE.FloatType);
    this.bones.needsUpdate = true;
    this.kinds = {};
    this.coming = {}; // on their way, so that nothing is loaded twice
    this.used = 0;
    this.shared = new Map(); // bones of this frame that many bodies use
  }

  /** many: { kind: how many of a crowd }, for which the lists must have room. */
  async open(ids, step = () => {}, many = {}) {
    await Promise.all(ids.map(async (id) => {
      if (this.kinds[id]) return;
      if (this.coming[id]) await this.coming[id].catch(() => {}); // it may have been cut off when somebody chose another place: then it is fetched anew
      if (!this.kinds[id]) this.coming[id] ??= this.kind(id).then((k) => { this.kinds[id] = k; }).finally(() => { delete this.coming[id]; });
      await this.coming[id];
      step();
    }));
    Object.entries(many).forEach(([id, n]) => this.room(this.kinds[id], n));
  }

  /** Makes room in the lists of a kind for n more. */
  room({ lods, glass, cast }, n) {
    [...lods, ...glass, cast].forEach((l) => {
      const most = n * (glass.includes(l) ? 4 : 1) + 60; // clear wings are drawn four times
      if (l.most >= most) return;
      l.mesh.geometry.dispose();
      l.most = most; // eslint-disable-line no-param-reassign
      l.lists = Herd.lists(l.mesh.geometry, most); // eslint-disable-line no-param-reassign
    });
  }

  static lists(g, most) { return ['inst', 'turn', 'rig'].map((name) => { const t = new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, t); return t; }); }

  /** Lets go of animals another place does not need. */
  keep(ids) {
    Object.keys(this.kinds).filter((id) => !ids.includes(id)).forEach((id) => {
      const k = this.kinds[id];
      [...k.lods, ...k.glass, k.cast].forEach((l) => { l.mesh.geometry.dispose(); l.mesh.removeFromParent(); });
      k.pictures.forEach((t) => t.dispose());
      delete this.kinds[id];
    });
  }

  async kind(id) {
    const { head, read } = await openPack(`data/animals/${id}.txt`);
    const skin = await openPicture(`data/animals/${id}.webp`);
    const [pos, nrm, uv, joint, weight, index, poses] = [read('pos', Int16Array), read('nrm', Int8Array), read('uv', Uint16Array), read('joint', Uint8Array), read('weight', Uint8Array), read('index', Uint32Array), read('poses', Int16Array)];
    const defines = head.cut ? { CUT: 1 } : {};
    const swims = /gar|bass|gill|mosquito|mullet|ray|dolphin|manatee|loggerhead|frog|alligator|softshell|cottonmouth|otter|trout|shark|crocodile|sawfish|snook|tarpon|sheepshead|blue_crab|jelly|snapper|grunt|sergeant|chromis|bluehead|silverside|pinfish|anchovy|tang|angelfish|parrotfish|butterflyfish|terrapin|bonnethead|red_drum/.test(id);
    const uniforms = { tBones: { value: this.bones }, uReachA: { value: head.reach }, tSkin: { value: skin }, uGloss: { value: new THREE.Vector2(Math.max(0.32, head.rough), swims ? 0.9 : 0.35) }, uNight: { value: 0 }, uReachB: { value: head.reach }, ...hide(id) };
    const side = head.cut ? THREE.DoubleSide : THREE.FrontSide;
    const material = surface({ vertex: VERTEX, fragment: FRAGMENT, uniforms, defines, side });
    const pictures = [skin];
    const lods = head.lods.map((l, i) => this.body(l, { pos, nrm, uv, joint, weight, index }, material, this.group, [60, 60, 90][i + (head.hero ? 0 : 1)]));
    const cast = this.body(head.lods.at(-1), { pos, nrm, uv, joint, weight, index }, material.cast(), this.casters, 90);
    // clear wings are drawn after the water
    const thin = head.glass && surface({ vertex: VERTEX, fragment: FRAGMENT, uniforms, defines: { ...defines, GLASS: 1 }, extra: { transparent: true, depthWrite: false } });
    const glass = (head.glass ?? []).map((l) => { const b = this.body(l, { pos, nrm, uv, joint, weight, index }, thin, this.group, 100); b.mesh.renderOrder = 11; return b; });
    const kind = { id, head, poses, lods, glass, cast, material, uniforms, pictures, hero: head.hero, side, defines };
    return kind;
  }

  /** Sharp pictures for the animal you play as. */
  async dress(id) {
    const k = this.kinds[id];
    if (!k?.hero || k.dressed) return;
    k.dressed = true;
    const [skin, bumps] = await Promise.all([openPicture(`data/animals/${id}_hero.webp`), openPicture(`data/animals/${id}_bumps.webp`, { colour: false })]).catch((e) => { k.dressed = false; throw e; }); // next time then
    if (this.kinds[id] !== k) { skin.dispose(); bumps.dispose(); return; }
    k.pictures.push(skin, bumps);
    if (k.glass[0]) k.glass[0].mesh.material = surface({ vertex: VERTEX, fragment: FRAGMENT, uniforms: { ...k.uniforms, tSkin: { value: skin } }, defines: { ...k.defines, GLASS: 1 }, extra: { transparent: true, depthWrite: false } });
    const coat = HEROES[id]?.coat; // a skin that can change; the body with open wings is no animal of its own
    const add = (text, own) => (own ? text.replace('void main() {', `${own}\n  void main() {`) : text);
    k.lods[0].mesh.material = surface({ vertex: add(VERTEX, coat?.vertex), fragment: add(FRAGMENT, coat?.fragment), uniforms: { ...k.uniforms, ...coat?.uniforms, tSkin: { value: skin }, tBumps: { value: bumps } }, defines: { ...k.defines, BUMPS: 1, ...(coat && { COAT: 1 }) }, side: k.side });
  }

  body({ v: [v0, vn], i: [i0, n] }, a, material, group, most) {
    const g = new THREE.InstancedBufferGeometry();
    const cut = (s, size) => s.slice(v0 * size, (v0 + vn) * size);
    g.setAttribute('pos4', new THREE.BufferAttribute(cut(a.pos, 4), 4, true));
    g.setAttribute('nrm4', new THREE.BufferAttribute(cut(a.nrm, 4), 4, true));
    g.setAttribute('uv2', new THREE.BufferAttribute(cut(a.uv, 2), 2, true));
    g.setAttribute('joint', new THREE.BufferAttribute(cut(a.joint, 4), 4));
    g.setAttribute('weight', new THREE.BufferAttribute(cut(a.weight, 4), 4, true));
    g.setIndex(new THREE.BufferAttribute(Uint16Array.from(a.index.subarray(i0, i0 + n)), 1));
    const lists = Herd.lists(g, most);
    const mesh = new THREE.Mesh(g, material);
    mesh.frustumCulled = false;
    mesh.visible = false;
    group.add(mesh);
    return { mesh, lists, most, n: 0, size: n };
  }

  begin() {
    this.used = 0;
    this.shared.clear();
    Object.values(this.kinds).forEach((k) => { [...k.lods, ...k.glass, k.cast].forEach((l) => { l.n = 0; l.dry = false; }); }); // eslint-disable-line no-param-reassign
  }

  /** Lists with nobody whom the water could mirror. */
  sunk() { return Object.values(this.kinds).flatMap((k) => [...k.lods, ...k.glass].filter((l) => l.n && !l.dry).map((l) => l.mesh)); }

  /** Where a bone stands in the picture. */
  spot(n) { return (Math.floor(n / ACROSS) * ACROSS * 3 + (n % ACROSS) * 3) * 4; }

  /** Writes one animal's bones: clip a at time ta, blended with clip b. Returns the number of its first bone. */
  pose(k, a, ta, b, tb, mix) {
    const { head, poses } = k;
    const n = head.bones.length;
    if (this.used + n > ACROSS * ROWS) return -1;
    const first = this.used;
    this.used += n;
    const { data } = this;
    const { frames } = head;
    const at = (clip, t) => { const f = Math.min(1, Math.max(0, t)) * clip.n; const i = Math.min(clip.n - 1, Math.floor(f)); return [clip.at + i, f - i]; };
    const [fa, ka] = at(a, ta);
    const [fb, kb] = mix > 0.001 ? at(b, tb) : [0, 0];
    const turn = (head.wide ?? 2) / 32767;
    const move = head.far / 32767;
    for (let j = 0; j < n; j += 1) {
      const o = this.spot(first + j);
      const pa = (j * frames + fa) * 12;
      const pb = (j * frames + fb) * 12;
      for (let c = 0; c < 12; c += 1) {
        let v = poses[pa + c] * (1 - ka) + poses[pa + 12 + c] * ka;
        if (mix > 0.001) v += (poses[pb + c] * (1 - kb) + poses[pb + 12 + c] * kb - v) * mix;
        data[o + c] = v * (c % 4 === 3 ? move : turn);
      }
    }
    return first;
  }

  /** Adds an animal to this frame. level: 0 full (played), 1 near, 2 far; cast: does it throw a shadow in view? blur: more moments of the same beat, for wings too quick to see. */
  add(k, first, { x, y, z, size, q, bend = 0, tone = 1, glow = 0, level, seen, cast, blur = [] }) {
    const long = Math.max(...k.head.size) * size;
    const top = y + long;
    const dry = top > 0 && (long > 0.25 || level === 0); // small ones are lost in the ripples
    const put = (l, from = first, last = glow) => {
      if (l.n >= l.most) return;
      if (dry) l.dry = true; // eslint-disable-line no-param-reassign
      const o = l.n * 4;
      const [i, t, r] = l.lists;
      i.array[o] = x; i.array[o + 1] = y; i.array[o + 2] = z; i.array[o + 3] = size;
      t.array[o] = q.x; t.array[o + 1] = q.y; t.array[o + 2] = q.z; t.array[o + 3] = q.w;
      r.array[o] = from; r.array[o + 1] = bend; r.array[o + 2] = tone; r.array[o + 3] = last;
      l.n += 1; // eslint-disable-line no-param-reassign
    };
    const at = k.hero ? level : Math.max(0, level - 1);
    if (long < 0.2 && long < this.speck * this.camera.position.distanceTo(where.set(x, y, z))) return;
    if (seen) put(k.lods[at]);
    if (seen && k.glass.length) [first, ...blur].forEach((f) => put(k.glass[at], f, blur.length ? 0.36 : 1));
    // no shadow under water, and none that falls beside the picture
    const sun = U.uSun.value;
    const falls = (top + 2) / Math.max(sun.y, 0.02);
    if (cast && top > 0 && !aside(this.frustum.planes, x, z, Math.abs(top), long, -sun.x * falls, -sun.z * falls)) put(k.cast);
  }

  /** Bones for one moment of a movement, worked out once in a frame for all that share it. Their beats run on with the clock, so nothing jerks. */
  beat(k, clip, m, on = 0) {
    const c = k.head.clips[clip];
    const own = m.phase !== undefined; // a stroke that begins when it wants
    const slot = Math.floor((own ? m.phase : m.beat) * BEATS);
    const key = `${k.id} ${clip} ${own} ${Boolean(m.quick)} ${slot} ${on}`;
    let first = this.shared.get(key);
    if (first === undefined) { first = this.pose(k, c, (slot / BEATS + on + (own ? 0 : (U.uTime.value * (m.quick ? 3 : 1)) / c.seconds)) % 1, null, 0, 0); this.shared.set(key, first); }
    return first;
  }

  /** One member of a crowd. look: how big it appears. mid: how far its middle lies above its feet, where it turns about its middle. seen: false for its shadow alone. */
  crowd(k, m, look, mid, seen = true, cast = false) {
    const clip = k.head.clips[m.clip] ? m.clip : 'idle';
    const first = this.beat(k, clip, m);
    if (first < 0) return;
    const [cx, sx, cy, sy, cz, sz] = [Math.cos(m.pitch / 2), Math.sin(m.pitch / 2), Math.cos(m.yaw / 2), Math.sin(m.yaw / 2), Math.cos(m.roll / 2), Math.sin(m.roll / 2)];
    turned.set(sx * cy * cz + cx * sy * sz, cx * sy * cz - sx * cy * sz, cx * cy * sz - sx * sy * cz, cx * cy * cz + sx * sy * sz);
    const { beats } = k.head.clips[clip];
    const blur = beats && look > 0.03 ? [0.25, 0.5, 0.75].map((t) => this.beat(k, clip, m, t / beats)).filter((f) => f >= 0) : [];
    this.add(k, first, { x: m.x, y: m.y - mid, z: m.z, size: m.size * m.show, q: turned, tone: m.tone, level: look > 0.07 ? 1 : 2, seen, cast, blur });
  }

  end() {
    // one call for both when only a few are further off
    Object.values(this.kinds).forEach(({ lods, glass }) => { const [near, far] = lods.slice(-2); if (near !== far && near.n && far.n * (near.size - far.size) < SPARE) [lods, glass].filter((l) => l.length).forEach((l) => { const [a, b] = l.slice(-2); b.dry ||= a.dry; a.dry ||= b.dry; join(b, a, b.lists.map((t, i) => [t, a.lists[i]])); }); });
    Object.values(this.kinds).forEach((k) => [...k.lods, ...k.glass, k.cast].forEach((l) => {
      l.mesh.visible = l.n > 0; // eslint-disable-line no-param-reassign
      l.mesh.geometry.instanceCount = l.n; // eslint-disable-line no-param-reassign
      if (l.n) l.lists.forEach((t) => { t.clearUpdateRanges(); t.addUpdateRange(0, l.n * 4); t.needsUpdate = true; }); // eslint-disable-line no-param-reassign
    }));
    this.bones.needsUpdate = true;
  }
}
