// The ground: squares that get larger with distance, shaped by the height map, coloured by what covers them.
import * as THREE from 'three';
import { surface, U } from './light.js';

const CELLS = 16;
/** The burrow of a crab next to a spot. For the fine ground of heroes/crab_flat.js. */
const HOLE = /* glsl */`
        uniform vec4 uHoles[HOLES]; // where, how wide, and how far a plug closes it
        vec4 holeAt(vec2 q) {
          vec4 best = vec4(0.0);
          float near = 9.0;
          for (int i = 0; i < HOLES; i += 1) { float d = distance(uHoles[i].xy, q); if (uHoles[i].z > 0.0 && d < near) { near = d; best = uHoles[i]; } }
          return best;
        }`;

/** Splits the world into squares, small ones near the eye. Used for the land and for the water. */
export class Tiles {
  constructor(geometry, material, most = 420) {
    this.most = most;
    this.data = new Float32Array(most * 3);
    const g = new THREE.InstancedBufferGeometry();
    g.index = geometry.index;
    g.setAttribute('position', geometry.attributes.position);
    this.attr = new THREE.InstancedBufferAttribute(this.data, 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('tile', this.attr);
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.frustumCulled = false;
    this.box = new THREE.Box3();
    this.min = 16;
    this.fine = 1.5;
  }

  /** wanted(x, z, size): false leaves a square out. */
  fill(eye, frustum, { root = 2048, low = -6, high = 9, wanted = null } = {}) {
    let n = 0;
    this.nearest = 1e9;
    const { data, box, most, min, fine } = this;
    const add = (x, z, size) => {
      box.min.set(x, low, z);
      box.max.set(x + size, high, z + size);
      if (!frustum.intersectsBox(box)) return;
      const dx = Math.max(x - eye.x, 0, eye.x - x - size);
      const dz = Math.max(z - eye.z, 0, eye.z - z - size);
      const d = Math.hypot(dx, dz, Math.max(0, eye.y - high));
      if (size > min && d < size * fine) { const h = size / 2; add(x, z, h); add(x + h, z, h); add(x, z + h, h); add(x + h, z + h, h); return; }
      if ((wanted && !wanted(x, z, size)) || n >= most) return;
      data[n * 3] = x; data[n * 3 + 1] = z; data[n * 3 + 2] = size;
      this.nearest = Math.min(this.nearest, Math.hypot(dx, dz));
      n += 1;
    };
    const s = root / 2;
    const [cx, cz] = [Math.round(eye.x / 512) * 512, Math.round(eye.z / 512) * 512];
    add(cx - s, cz - s, s); add(cx, cz - s, s); add(cx - s, cz, s); add(cx, cz, s);
    this.mesh.geometry.instanceCount = n;
    this.attr.clearUpdateRanges();
    this.attr.addUpdateRange(0, n * 3);
    this.attr.needsUpdate = true;
    this.mesh.visible = n > 0;
    return n;
  }
}

/** A flat square of cells; y is 1 on the skirt that hides the gaps between large and small squares. */
export function patch(cells, skirt) {
  const p = [];
  const index = [];
  const pad = skirt ? 1 : 0;
  const n = cells + 1 + pad * 2;
  for (let j = 0; j < n; j += 1) for (let i = 0; i < n; i += 1) { const [a, b] = [Math.min(cells, Math.max(0, i - pad)), Math.min(cells, Math.max(0, j - pad))]; p.push(a / cells, a !== i - pad || b !== j - pad ? 1 : 0, b / cells); }
  for (let j = 0; j < n - 1; j += 1) for (let i = 0; i < n - 1; i += 1) { const a = j * n + i; index.push(a, a + n, a + 1, a + 1, a + n, a + n + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setIndex(index);
  return g;
}

export default class Ground {
  constructor(place, pictures) {
    const { ground, grass } = place;
    const { bed } = ground; // the floor of a clear sea: sand, reef rock and the ground under seagrass, each as a colour
    this.look = {
      defines: { ...(bed && { BED: 1 }), ...(ground.spring && { SPRING: 1 }) },
      uniforms: {
        ...(bed && { uSandy: { value: new THREE.Vector3(...bed.sand) }, uRock: { value: new THREE.Vector3(...bed.rock) }, uWeed: { value: new THREE.Vector3(...bed.weed) } }),
        tTurf: { value: pictures.turf }, tSoil: { value: pictures[ground.soil ?? 'earth'] }, tGravel: { value: pictures.rubble }, tLitter: { value: pictures[ground.litter ?? 'leaves'] },
        uDry: { value: new THREE.Vector3(...ground.dry) }, uSand: { value: ground.sand }, uFlats: { value: ground.flats ?? 0 }, uSandCol: { value: new THREE.Vector3(...(ground.white ?? [0.40, 0.355, 0.285])) }, uMossy: { value: new THREE.Vector3(...ground.moss) },
        uTurf: { value: new THREE.Vector3(...grass.turf) }, uLowG: { value: new THREE.Vector3(...grass.low) }, uHighG: { value: new THREE.Vector3(...grass.high) }, uFlat: { value: new THREE.Vector4(1e4, 1e4, 0.001, 0) }, uTide: { value: (place.water.mark ?? 0.4) - 0.3 }, uShell: { value: ground.shell ?? 0 }, uStrewn: { value: ground.strewn ?? 0 }, uMud: { value: new THREE.Vector3(...(ground.mud ?? [1, 1, 1])) }, uTallG: { value: grass.tall }, uGrassFar: U.uGrassFar ??= { value: 100 },
      },
      vertex: /* glsl */`
        uniform float uTallG, uGrassFar;
        uniform vec4 uFlat;
        varying vec3 vP;
        varying float vTop;
        #ifdef FLAT
        // the fine ground round a fiddler crab, see heroes/crab_flat.js. position: from its middle, and between them how wide a cell is
        uniform sampler2D tRelief;
        ${HOLE}
        void main() {
          float cell = position.y;
          vec2 q = uFlat.xy + position.xz;
          float turn = cell > 0.05 ? 0.0 : smoothstep(0.72, 0.96, max(abs(position.x), abs(position.z)) / (cell * 32.0));
          q -= mod(floor(q / cell + 0.5), 2.0) * cell * turn; // towards its edge a fine square takes on the shape of the coarser one round it
          float blur = log2(cell / 0.0031) + turn;
          float rise = (textureLod(tRelief, q / 1.6, blur).b + 0.55 * textureLod(tRelief, mat2(0.6, -0.8, 0.8, 0.6) * q * 0.13125, max(blur - 2.2, 0.0)).b) * 0.022;
          vec4 hole = holeAt(q);
          if (hole.z > 0.0) {
            float d = distance(hole.xy, q) / hole.z;
            float ring = (d - 1.7) / 0.6;
            rise = rise * (0.35 + 0.65 * smoothstep(1.6, 6.0, d)) + 0.16 * hole.z * exp(-ring * ring);
            rise += mix(-3.0 * hole.z * smoothstep(1.15, 0.7, d), 0.35 * hole.z * exp(-d * d), hole.w);
          }
          float edge = smoothstep(1.0, 0.75, length(position.xz) / uFlat.z);
          vTop = 0.0;
          vP = vec3(q.x, landAt(q) + rise * edge - 0.03 * (1.0 - smoothstep(0.0, 0.3, edge)), q.y);
          gl_Position = seenAt(vP);
        }
        #else
        attribute vec3 tile;
        void main() {
          vec2 q = tile.xy + position.xz * tile.z;
          float h = landAt(q);
          // beyond the last blades the land itself rises to the height of the grass
          float tall = textureLod(uCover, mapAt(q), 0.0).r;
          float far = smoothstep(uGrassFar * 0.75, uGrassFar * 1.15, distance(q, uEye.xz));
          vTop = tall * far;
          h += tall * far * uTallG * 0.62;
          h -= 0.07 * (1.0 - smoothstep(uFlat.z * 0.4, uFlat.z * 0.8, distance(q, uFlat.xy))); // it makes room for the finer ground
          vP = vec3(q.x, h, q.y);
          gl_Position = seenAt(vec3(vP.x, h - position.y * tile.z * 0.07, vP.z));
        }
        #endif`,
      fragment: /* glsl */`
        varying vec3 vP;
        varying float vTop;
        uniform sampler2D tTurf, tSoil, tGravel, tLitter; // their fourth channel is the height
        uniform sampler2D uMirrorPic;
        uniform mat4 uMirror;
        uniform vec3 uDry, uSandCol, uMossy, uTurf, uLowG, uHighG;
        uniform float uSand, uFlats;
        uniform float uTide, uShell, uStrewn;
        uniform vec3 uMud;
        #ifdef BED
        uniform vec3 uSandy, uRock, uWeed;
        #endif
        #ifdef FLAT
        uniform sampler2D tRelief;
        uniform vec4 uFlat;
        ${HOLE}
        #endif
        float lum0(vec3 c) { return dot(c, vec3(0.3, 0.6, 0.1)); }
        void main() {
          #ifdef CAST
          gl_FragColor = vec4(1.0 - gl_FragCoord.z);
          #else
          if (vP.y < uClip) discard;
          vec2 q = vP.xz;
          float deep = topAt(q) - vP.y;
          // from above, the waves bend the picture of the floor to and fro
          if (deep > 0.0 && uUnder < 0.5) q += (texture(uNoise, q * 0.12 + uTime * vec2(0.021, 0.013)).rg - 0.5) * min(deep, 3.0) * (0.16 + 0.10 * uWind.z);
          float e = 0.5;
          vec3 n = normalize(vec3(landAt(q - vec2(e, 0.0)) - landAt(q + vec2(e, 0.0)), 2.0 * e, landAt(q - vec2(0.0, e)) - landAt(q + vec2(0.0, e))));
          vec4 cover = texture(uCover, mapAt(q));
          float sandy = uSand * mix(1.0, smoothstep(0.04, 0.34, cover.b), uFlats); // a salt marsh: sand only where the ground is bare, mud everywhere else
          vec4 big = texture(uNoise, q * 0.013);
          vec4 mid = texture(uNoise, q * 0.071);
          float far = distance(uEye, vP);
          // from near one looks between the crumbs and the leaves: the look goes on down until it meets the relief
          float close = smoothstep(7.0, 2.5, far) * step(deep, 0.02);
          if (close > 0.0) {
            vec3 e = normalize(cameraPosition - vP);
            vec2 slant = e.xz / max(e.y, 0.30) * 0.022 * close * smoothstep(0.15, 0.4, cameraPosition.y - vP.y); // an eye as low as a crab's looks along the ground, and there the relief would tear into blocks
            float leafy = step(0.45, cover.a * 0.9 + uStrewn);
            for (int i = 0; i < 4; i += 1) { float high = leafy > 0.5 ? textureLod(tLitter, q * 0.62, 0.0).a : textureLod(tSoil, q * 0.62, 0.0).a; q -= slant * (0.62 - high) * 0.4; }
          }
          // the same picture at two sizes and angles never looks tiled
          vec2 turned = mat2(0.8, 0.6, -0.6, 0.8) * q;
          vec4 turf1 = texture(tTurf, q * 0.62), soil1 = texture(tSoil, q * 0.62), fallen = texture(tLitter, q * 0.62);
          float away = smoothstep(3.0, 14.0, far);
          vec3 turf = mix(turf1.rgb, texture(tTurf, turned * 0.17).rgb, 0.15 + 0.35 * away);
          vec3 soil = mix(soil1.rgb, texture(tSoil, turned * 0.17).rgb, 0.15 + 0.35 * away);
          soil *= 0.85;
          vec4 grain = texture(uNoise, q * 1.7);
          vec3 sand = uSandCol * (0.86 + 0.20 * mid.g + 0.10 * grain.a) * (1.0 - 0.10 * smoothstep(0.45, 0.7, texture(uNoise, q * vec2(0.11, 0.42)).r));
          vec3 bare = mix(soil * uDry * 1.15, sand, clamp(sandy * 0.9 + (big.g - 0.5) * 0.4 * step(0.01, sandy), 0.0, 1.0));
          float lum = dot(turf, vec3(0.3, 0.6, 0.1));
          vec3 lawn = mix(uTurf, uLowG * 1.6, 0.35) * (0.35 + lum * 2.3) * mix(vec3(1.0), vec3(1.22, 1.06, 0.75), smoothstep(0.4, 0.7, big.r));
          float green = clamp(max(cover.g, cover.r * 0.8) + (mid.r - 0.5) * 0.7, 0.0, 1.0) * (1.0 - cover.a * 0.4);
          vec3 seen = tintAt(q, 0.7);
          vec3 c = mix(bare, lawn, smoothstep(0.25, 0.65, green)) * seen;
          // what falls from the trees: it lies thickest under them, and its highest pieces reach furthest
          float strewn = smoothstep(0.42, 0.58, cover.a * 0.9 + uStrewn + (mid.g - 0.5) * 0.7 + (fallen.a - 0.5) * 0.35) * (1.0 - sandy * 0.5) * (1.0 - 0.7 * smoothstep(0.35, 0.8, green));
          c = mix(c, mix(fallen.rgb, texture(tLitter, turned * 0.17).rgb, 0.45 * away) * (0.55 + mid.g * 0.4) * uMud, strewn);
          c = mix(c, uMossy * (0.4 + lum), smoothstep(0.5, 0.8, mid.r) * smoothstep(0.3, 0.9, cover.a) * 0.35);
          vec3 mud = mix(vec3(0.075, 0.062, 0.036), vec3(0.115, 0.112, 0.055), mid.r) * (0.55 + dot(soil, vec3(1.2)) ) * uMud;
          float sea = uSwell * smoothstep(uOpen, uOpen + 30.0, vP.x);
          float line = uTide - uMap.y + (mid.r - 0.5) * 0.16;
          float wet = 1.0 - smoothstep(line - 0.10, line + 0.16, vP.y);
          #ifdef BED
          vec3 stone = mix(texture(tGravel, q * 0.83).rgb, texture(tGravel, mat2(0.8, 0.6, -0.6, 0.8) * q * 0.31).rgb, 0.45);
          float rough = clamp(lum0(stone) * 1.4 + (texture(uNoise, q * 0.47).g - 0.5) * 1.3, 0.0, 1.2);
          float pale = smoothstep(0.38, 0.62, cover.b + (rough - 0.5) * 0.7);
          float weed = smoothstep(0.15, 0.6, cover.r + (rough - 0.5) * 0.5);
          // ripple marks lie across the swell
          float mark = sin(q.x * 9.0 + q.y * 1.4 + big.g * 26.0 + mid.r * 9.0);
          vec3 rock = uRock * (0.25 + rough * 1.6) * mix(vec3(1.0), vec3(1.25, 0.86, 0.98), smoothstep(0.50, 0.66, mid.g)) * mix(vec3(1.0), vec3(0.62, 0.72, 0.42), smoothstep(0.44, 0.62, texture(uNoise, q * 0.19).r));
          vec3 floor1 = mix(rock, uSandy * (0.86 + 0.14 * grain.a + 0.07 * mark + 0.16 * (mid.g - 0.5)), pale);
          c = mix(c, mix(floor1, uWeed * (0.6 + rough * 0.8), weed) * seen, wet);
          #elif defined(SPRING)
          // a spring: brown silt and green leaves far off, white sand and pale limestone where the current sweeps
          float swept = clamp(cover.b * 1.5 - 0.25 + (mid.g - 0.5) * 0.9 + (big.g - 0.5) * 0.5, 0.0, 1.0);
          vec3 leaves = mix(vec3(0.050, 0.070, 0.022), vec3(0.120, 0.150, 0.050), mid.g) * (0.7 + grain.g * 0.6);
          vec3 wall = texture(uNoise, vec2((q.x - q.y) * 0.09, vP.y * 0.31)).rgb;
          vec3 rock = vec3(0.36, 0.34, 0.27) * (0.25 + 1.1 * wall.r) * (0.7 + 0.5 * wall.g) * (0.8 + 0.3 * grain.g);
          swept = max(swept, smoothstep(0.86, 0.70, n.y) * smoothstep(-2.0, -3.2, vP.y));
          vec3 bottom = mix(mix(mud * 1.2, leaves, smoothstep(6.0, 24.0, far) * smoothstep(-0.3, -0.8, vP.y) * smoothstep(-5.6, -4.2, vP.y)), mix(sand * 1.05, rock, smoothstep(0.90, 0.72, n.y)), swept) * mix(1.0, 0.22, smoothstep(-8.0, -9.4, vP.y));
          c = mix(c, bottom, wet);
          #else
          c = mix(c, mix(mud, sand * 0.62, max(sea, sandy * 0.75)), wet);
          #endif
          if (uShell > 0.0) { // broken oyster shell, closer and closer together towards the middle of a bar
            float bits = lum0(texture(tGravel, q * 1.3).rgb) * 0.6 + lum0(texture(tGravel, mat2(0.6, 0.8, -0.8, 0.6) * q * 0.41).rgb) * 0.4;
            c = mix(c, vec3(0.44, 0.42, 0.37) * (0.10 + bits * 1.5) * mix(0.6, 1.0, smoothstep(0.0, 0.25, vP.y)), smoothstep(0.1, 0.75, cover.b * uShell + (mid.g - 0.5) * 0.5 + (bits - 0.4) * 0.5));
          }
          // after a fire: black ground with flecks of pale ash, then new green
          float ash = burntAt(q);
          float soot = smoothstep(0.0, 1.5, ash) * (1.0 - wet);
          float fresh = smoothstep(40.0, 120.0, ash + (mid.g - 0.5) * 60.0);
          c = mix(c, mix(mix(vec3(0.020, 0.018, 0.016), vec3(0.150, 0.145, 0.135), smoothstep(0.55, 0.80, grain.g + (mid.r - 0.5) * 0.7) * 0.4) * (0.6 + lum), vec3(0.085, 0.150, 0.030) * (0.4 + lum * 1.6), fresh * 0.6), soot * 0.94);
          float puddle = uWet * smoothstep(0.52, 0.66, mid.r + 0.1) * (1.0 - sandy);
          c *= 1.0 - 0.35 * uWet * (1.0 - wet);
          #ifndef BED
          // sand on the sea floor lies in ripples across the swell
          float crest = q.x * 17.0 + (mid.r - 0.5) * 26.0 + (big.g - 0.5) * 40.0 + q.y * 1.6;
          float combed = min(sea, 1.0) * smoothstep(0.3, 0.9, deep) * smoothstep(16.0, 3.0, far) * smoothstep(0.35, 0.6, mid.g + 0.12);
          c *= 1.0 + 0.10 * sin(crest) * combed;
          #endif
          // small lumps from the light and dark of the pictures
          float bump = (grain.g - 0.5) * 0.3 + (mid.g - 0.5) * 0.9;
          #ifdef BED
          bump += mark * 0.10 * pale + rough * 3.0 * (1.0 - pale) * (1.0 - weed);
          #endif
          n = normalize(n + vec3(dFdx(bump), 0.0, dFdy(bump)) * 0.8 / (1.0 + far * 0.2));
          // every needle, crumb and shell has a bright and a dark side
          float step1 = max(0.0025, far * 0.0016);
          #define RISE(t, scale) (vec2(texture(t, (q + vec2(step1, 0.0)) * scale).a, texture(t, (q + vec2(0.0, step1)) * scale).a) - texture(t, q * scale).a)
          #ifdef BED
          vec2 rise = RISE(tGravel, 0.83) * 0.060 * (1.0 - pale * 0.8) * (1.0 - weed);
          float high = mix(stone.r + 0.35, 0.8, max(pale, weed));
          #else
          float lush = smoothstep(0.35, 0.75, green);
          vec2 rise = mix(mix(RISE(tSoil, 0.62) * 0.018, RISE(tTurf, 0.62) * 0.022, lush), RISE(tLitter, 0.62) * 0.021, strewn) * (1.0 - 0.7 * wet) * (1.0 - 0.6 * sandy);
          float high = mix(mix(soil1.a, turf1.a, lush), fallen.a, strewn);
          #endif
          n = normalize(n - vec3(rise.x, 0.0, rise.y) / step1 * 1.2 * smoothstep(38.0, 5.0, far));
          // grains of sand and crumbs of soil, too small for the pictures
          vec4 fine = texture(uFine, q * 1.9), finer = texture(uFine, turned * 6.3);
          vec2 crumb = ((fine.rg - 0.5) * 0.55 + (finer.rg - 0.5) * 0.45) * smoothstep(16.0, 1.5, far) * mix(1.0, 0.35, wet);
          #ifdef BED
          crumb *= 1.0 - 0.6 * weed;
          #else
          crumb *= mix(0.55 + 0.45 * sandy, 0.25, max(strewn, lush));
          // wind leaves low waves in dry sand
          float wave = sin(dot(q, uWind.xy) * 31.0 + (mid.g - 0.5) * 22.0 + (big.r - 0.5) * 30.0) * sandy * smoothstep(0.42, 0.62, big.g + (mid.r - 0.5) * 0.6) * (1.0 - wet) * (1.0 - strewn) * (1.0 - lush) * smoothstep(24.0, 4.0, far);
          crumb += uWind.xy * wave * 0.055;
          c *= 1.0 + 0.03 * wave;
          #endif
          #ifdef FLAT
          float part = smoothstep(1.0, 0.75, distance(q, uFlat.xy) / uFlat.z);
          vec4 hole = holeAt(vP.xz);
          float door = distance(hole.xy, vP.xz) / max(hole.z, 0.001);
          vec3 soft = texture(tRelief, q / 1.6).rgb, softer = texture(tRelief, mat2(0.6, -0.8, 0.8, 0.6) * q * 0.13125).rgb;
          vec2 tilt = ((soft.rg - 0.5) + 0.1155 * (mat2(0.6, 0.8, -0.8, 0.6) * (softer.rg - 0.5))) * 3.2 * (0.35 + 0.65 * smoothstep(1.6, 6.0, door));
          n = normalize(n - vec3(tilt.x, 0.0, tilt.y) * part);
          // grains of sand, each one as large as a crumb of bread for a crab
          vec4 sandy1 = texture(uFine, q * 7.0), sandy2 = texture(uFine, turned * 19.0);
          float grains = smoothstep(2.6, 0.5, far) * part;
          crumb = crumb * (1.0 - 0.7 * grains) + ((sandy1.rg - 0.5) * 0.8 + (sandy2.rg - 0.5) * 0.9) * grains;
          float low = 1.0 - smoothstep(0.004, 0.013, soft.b * 0.022); // between the ripples dark silt settles
          vec3 sifted = mix(vec3(0.245, 0.205, 0.145), vec3(0.130, 0.108, 0.076), clamp(low * 0.9 + (mid.g - 0.5) * 1.2 + (sandy1.b - 0.5) * 0.3, 0.0, 1.0));
          c = mix(c, sifted, part * 0.72);
          c *= mix(1.0, 0.45 + 0.55 * sandy1.b + 0.5 * sandy2.b * sandy2.a, grains);
          c += vec3(0.20, 0.18, 0.15) * smoothstep(0.80, 0.95, sandy2.a) * grains * (1.0 - 0.6 * low); // single grains of quartz
          if (hole.z > 0.0) {
            float dug = exp(-pow((door - 1.8) / 0.9, 2.0)) * 0.6;
            c = mix(c, vec3(0.30, 0.27, 0.21) * (0.5 + 0.6 * sandy1.b), dug); // sand from below lies round the door
          }
          #endif
          n = normalize(n - vec3(crumb.x, 0.0, crumb.y));
          #ifndef BED
          n = normalize(n + vec3(0.22 * combed * cos(crest), 0.0, 0.0));
          #endif
          float under = clamp(1.0 - cover.r * 0.55 * (1.0 - vTop), 0.3, 1.0) * (1.0 - cover.a * 0.35);
          // little light reaches the gaps
          float gaps = mix(1.0, 0.52 + 0.48 * smoothstep(0.10, 0.62, high), smoothstep(30.0, 5.0, far) * (1.0 - 0.8 * wet));
          under *= gaps * mix(1.0, 0.75 + 0.35 * fine.b, smoothstep(12.0, 2.0, far));
          c *= 0.55 + 0.45 * gaps;
          vec3 tops = mix(uLowG, uHighG, clamp(0.35 + (mid.r - 0.5) * 1.4 + (big.r - 0.5), 0.0, 1.0)) * (0.8 + grain.g * 0.4) * seen;
          // from above, a field of blades hides the ground
          float over = cover.r * smoothstep(9.0, 46.0, far) * 0.85;
          c = mix(c, tops * mix(0.75, 1.0, vTop), clamp(max(vTop * 1.4, over), 0.0, 1.0) * (1.0 - soot));
          float bright = shadowAt(vP, n) * cloudShade(q);
          float dull1 = 1.0;
          float shiny = max(wet * 0.8 * step(-0.02, vP.y), max(puddle, uWet * 0.3)) * (1.0 - cover.a * 0.8); // under trees mud mirrors leaves, not the bright sky
          vec3 dull = c;
          // water stands level in the puddles, and is smooth between the crumbs that look out of it
          float pool = max(puddle, wet * step(-0.02, vP.y) * 0.75) * smoothstep(0.75, 0.35, high) * (1.0 - vTop);
          n = normalize(mix(n, vec3(0.0, 1.0, 0.0), pool * 0.9));
          float matt = mix(mix(0.92, 0.62, strewn) + (fine.a - 0.6) * 0.3, 0.12 + 0.25 * fine.a, max(shiny * 0.8, pool));
          #ifdef FLAT
          matt = mix(matt, mix(0.75, 0.34, wet) + (sandy2.a - 0.5) * 0.3, grains);
          shiny *= mix(1.0, 0.35, grains);
          dull1 = 1.0 - 0.75 * part;
          pool *= mix(1.0, low, part); // water stays only between the ripples
          #endif
          c = shade(c, n, vP, clamp(matt, 0.08, 1.0), 0.45 + shiny, under, 0.0, bright);
          #ifndef XR
          // at the edge of the water wet ground mirrors the same things as the water itself
          float glass = max(pool, wet * 0.35 * dull1) * smoothstep(0.30, 0.06, abs(vP.y)) * step(-0.03, vP.y) * step(uUnder, 0.5);
          if (glass > 0.01) {
            vec4 m = uMirror * vec4(vP.x, 0.0, vP.z, 1.0);
            vec3 e = normalize(cameraPosition - vP);
            vec3 seenIn = min(textureLod(uMirrorPic, clamp(m.xy / m.w + n.xz * vec2(0.4, 0.7), 0.002, 0.998), 1.2 + matt * 2.0).rgb, vec3(6.0));
            c = mix(c, seenIn, glass * (0.03 + 0.75 * pow(1.0 - max(dot(n, e), 0.0), 4.0)));
          }
          #endif
          #ifdef FLAT
          if (hole.z > 0.0) c *= mix(1.0, 0.03, smoothstep(1.32, 1.06, door + (sandy1.b - 0.5) * 0.2) * (1.0 - hole.w)); // no light comes back out of a hole
          #endif
          // flames light the ground in front of them, embers glow behind
          if (ash > -4.0 && ash < 14.0) c += (min(dull, vec3(0.2)) * vec3(5.0, 1.7, 0.35) * smoothstep(-3.0, 0.0, ash) * smoothstep(4.0, 1.0, ash) + vec3(0.75, 0.15, 0.02) * smoothstep(0.62, 0.76, texture(uNoise, q * 1.7).g + 0.05 * sin(uTime * 3.0 + q.x * 5.0)) * smoothstep(9.0, 2.0, ash) * step(0.0, ash)) * (1.0 - wet);
          gl_FragColor = vec4(veil(c, vP), 1.0);
          #endif
        }`,
    };
    const material = surface(this.look);
    this.tiles = new Tiles(patch(CELLS, true), material);
    this.mesh = this.tiles.mesh;
  }

  fill(eye, frustum) { return this.tiles.fill(eye, frustum, { low: -10 }); }
}
