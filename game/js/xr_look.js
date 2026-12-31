// How the world is drawn in a room and in a headset. Nothing comes after the drawing there, so every material finishes its own colours. In a room everything is cut off round a piece of land that stands on the floor like a model.
import * as THREE from 'three';
import { surface, U } from './light.js';
import { GRADE } from './post.js';

export const X = {
  uDisc: { value: new THREE.Vector4(0, 0, 1, 0) }, // the piece of land: its middle, how wide it is, and the height of its foot
  uGotUsed: { value: new THREE.Vector3(1, 1, 1) }, // what the eye gets used to under water, see post.js
  uAlarm: { value: 0 }, // danger: the edge of the piece glows red
};

/** The way something looks, as an angle on the floor. Who looks straight down looks where the top of the head points. */
const ahead = new THREE.Vector3();
const above = new THREE.Vector3();
export function heading(q) {
  ahead.set(0, 0, -1).applyQuaternion(q);
  above.set(0, 1, 0).applyQuaternion(q).multiplyScalar(-ahead.y);
  return Math.atan2(ahead.x + above.x, ahead.z + above.z);
}

/** How far something looks down, as an angle. */
export const pitch = (q) => -Math.asin(ahead.set(0, 0, -1).applyQuaternion(q).y);

const EDGE = /* glsl */`
uniform vec4 uDisc;
float edgeAt(vec2 d) { float a = atan(d.y, d.x); return uDisc.z * (1.0 + 0.016 * sin(a * 3.0 + 1.0) + 0.009 * sin(a * 7.0 + 2.0) + 0.005 * sin(a * 17.0)); }
`;

// The place in the world is worked out from where a point lands on the glass, so that no material has to tell it.
const vertex = (code) => `#define main drawn
${code}
#undef main
varying vec3 vRoom;
void main() {
  drawn();
  float w = gl_Position.w;
  vRoom = cameraPosition + vec3((gl_Position.x + projectionMatrix[2][0] * w) / projectionMatrix[0][0], (gl_Position.y + projectionMatrix[2][1] * w) / projectionMatrix[1][1], -w) * mat3(viewMatrix);
}`;

const fragment = (code) => `#define main drawn
${code}
#undef main
varying vec3 vRoom;
uniform vec3 uGotUsed;
${GRADE}
#ifdef XR_CUT
${EDGE}
#endif
void main() {
  #ifdef XR_CUT
  vec2 d = vRoom.xz - uDisc.xy;
  if (vRoom.y < uDisc.w || length(d) > edgeAt(d)) discard;
  #endif
  drawn();
  #ifdef XR_LAYER // colour that already counts how much of it covers what is behind
  float a = gl_FragColor.a;
  vec3 c = gl_FragColor.rgb * uGotUsed;
  gl_FragColor.rgb = max(grade(c / max(a, 0.02)) * a, film(c));
  #else
  gl_FragColor.rgb = grade(gl_FragColor.rgb * uGotUsed);
  #endif
  #ifdef XR_SOLID
  gl_FragColor.a = 1.0;
  #endif
}`;

/** A model is looked at from above and from far off in the measures of its world, where grass has long grown thin: here it stays. */
const thicker = ({ uReach, uGrassFar }) => ({ ...(uReach && { uReach: { value: uReach.value.clone().multiplyScalar(2.5) } }), ...(uGrassFar && { uGrassFar: { value: uGrassFar.value * 2.5 } }) });

const twins = { cut: new WeakMap(), whole: new WeakMap() };

/** The same material with finished colours, and in a room with the cut. */
function twin(m, cut) {
  const known = twins[cut ? 'cut' : 'whole'];
  if (!known.has(m)) {
    const t = new THREE.ShaderMaterial({ uniforms: { ...m.uniforms, ...X }, vertexShader: vertex(m.vertexShader), fragmentShader: fragment(m.fragmentShader) });
    THREE.Material.prototype.copy.call(t, m);
    t.defines = { ...m.defines, XR: 1, ...(cut && { XR_CUT: 1 }), ...(m.blending === THREE.CustomBlending && { XR_LAYER: 1 }), ...(!m.transparent && { XR_SOLID: 1 }) };
    if (cut) Object.assign(t.uniforms, thicker(m.uniforms));
    known.set(m, t);
  }
  return known.get(m);
}

/** Puts the twins on everything in sight, or on all there is. Returns what takes them off again. */
export function dress(scene, cut, all = false) {
  const was = [];
  scene[all ? 'traverse' : 'traverseVisible']((o) => { if (o.material?.isShaderMaterial && !o.userData.own) { was.push([o, o.material]); o.material = twin(o.material, cut && !o.userData.whole); } }); // eslint-disable-line no-param-reassign
  return () => was.forEach(([o, m]) => { o.material = m; }); // eslint-disable-line no-param-reassign
}

const STEPS = 220;

/** A band round the piece of land. x: the angle, y: 0 at its lower edge to 1 at the upper one. */
function band(rows) {
  const p = [];
  const index = [];
  for (let i = 0; i <= STEPS; i += 1) for (let j = 0; j <= rows; j += 1) p.push((i / STEPS) * Math.PI * 2, j / rows, 0);
  const n = rows + 1;
  for (let i = 0; i < STEPS; i += 1) for (let j = 0; j < rows; j += 1) { const a = i * n + j; index.push(a, a + 1, a + n, a + n, a + 1, a + n + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setIndex(index);
  return g;
}

const ROUND = /* glsl */`
${EDGE}
varying vec3 vP;
varying vec4 vEnd; // way out, height of the land, height of the water
`;

/** The cut itself: earth and rock, water like glass above it, and a soft shadow on the floor. */
export default class Rim {
  constructor() {
    this.group = new THREE.Group();
    this.uniforms = { ...X, uTallG: { value: 0 }, uGrassFar: { value: 0 } };
    const add = (rows, order, options) => {
      const mesh = new THREE.Mesh(band(rows), surface({ uniforms: this.uniforms, ...options }));
      Object.assign(mesh, { frustumCulled: false, renderOrder: order });
      mesh.userData.whole = true;
      this.group.add(mesh);
    };
    add(14, 0, {
      side: THREE.DoubleSide,
      vertex: /* glsl */`
        ${ROUND}
        uniform float uTallG, uGrassFar;
        void main() {
          vec2 d = vec2(cos(position.x), sin(position.x));
          vec2 p = uDisc.xy + d * edgeAt(d);
          // far from the eye the land is drawn as high as its grass, see ground.js
          float land = landAt(p) + textureLod(uCover, mapAt(p), 0.0).r * smoothstep(uGrassFar * 0.75, uGrassFar * 1.15, distance(p, cameraPosition.xz)) * uTallG * 0.62;
          vEnd = vec4(d, max(land, uDisc.w), 0.0);
          vP = vec3(p.x, mix(uDisc.w, vEnd.z, position.y), p.y);
          gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0);
        }`,
      fragment: /* glsl */`
        ${ROUND}
        uniform float uAlarm;
        void main() {
          vec2 q = vec2(atan(vEnd.y, vEnd.x) * uDisc.z, vP.y);
          float size = uDisc.z;
          float down = (vEnd.z - vP.y) / size;
          float wave = texture(uNoise, vec2(q.x / size * 0.35, 0.2)).r - 0.5;
          vec4 grain = texture(uNoise, q / size * vec2(1.3, 2.6));
          // dark soil, then sand, then the pale limestone that all of Florida stands on
          vec3 c = mix(vec3(0.085, 0.062, 0.040), mix(vec3(0.33, 0.27, 0.185), uFloor * 1.3, 0.35), smoothstep(0.025, 0.045, down + wave * 0.05));
          c = mix(c, vec3(0.50, 0.47, 0.40), smoothstep(0.13, 0.16, down + wave * 0.16));
          c *= 0.66 + 0.68 * grain.g;
          c *= 1.0 - 0.35 * smoothstep(0.55, 0.75, texture(uNoise, q / size * vec2(0.4, 5.0)).r);
          vec3 n = normalize(vec3(vEnd.x, (grain.r - 0.5) * 0.7, vEnd.y));
          vec3 light = mix(uDown, uUp, 0.62) * 1.15 + uSunCol * max(dot(n, uSun), 0.0) * 0.8;
          c = c * light * (0.55 + 0.45 * smoothstep(0.0, 0.09, (vP.y - uDisc.w) / size));
          gl_FragColor = vec4(c + vec3(1.5, 0.08, 0.03) * uAlarm * smoothstep(0.06, 0.0, down), 1.0);
        }`,
    });
    // the water stands in the round like in a glass: first its far side, then the surface, then the near side
    [[9, THREE.BackSide, 0.8], [11, THREE.FrontSide, 0.14]].forEach(([order, side, full]) => add(1, order, {
      side,
      defines: { FULL: full },
      extra: { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor },
      vertex: /* glsl */`
        ${ROUND}
        void main() {
          vec2 d = vec2(cos(position.x), sin(position.x));
          vec2 p = uDisc.xy + d * edgeAt(d);
          vEnd = vec4(d, max(landAt(p), uDisc.w), topAt(p));
          vP = vec3(p.x, mix(min(vEnd.z, vEnd.w), vEnd.w, position.y), p.y);
          gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0);
        }`,
      fragment: /* glsl */`
        ${ROUND}
        uniform float uAlarm;
        void main() {
          if (vEnd.w - vEnd.z < 0.004) discard;
          float down = (vEnd.w - vP.y) / uDisc.z;
          vec3 e = normalize(cameraPosition - vP);
          vec3 n = vec3(vEnd.x, 0.0, vEnd.y);
          float face = abs(dot(e, n));
          float f = 0.03 + 0.6 * pow(1.0 - face, 4.0);
          float skin = smoothstep(0.010, 0.0, down); // the bright line where the surface meets the glass
          vec3 water = uDeepLit * 1.25 * exp(-(vEnd.w - vP.y) * uAbsorb * 0.5) + (uUp + uSunCol * 0.2) * uDeep * 0.25;
          float a = FULL;
          vec3 c = mix(water, skyBase(reflect(-e, n * sign(dot(e, n)))), f);
          c = mix(c, uUp + uSunCol * 0.25, skin * 0.6);
          c += vec3(1.5, 0.08, 0.03) * uAlarm * smoothstep(0.06, 0.0, down);
          a = max(a, max(f, skin * 0.6));
          gl_FragColor = vec4(c * a, a);
        }`,
    }));
    add(1, -1, {
      side: THREE.DoubleSide,
      extra: { transparent: true, depthWrite: false },
      vertex: /* glsl */`
        ${ROUND}
        void main() {
          vec2 d = vec2(cos(position.x), sin(position.x));
          vEnd = vec4(position.y);
          vP = vec3(0.0);
          vec2 p = uDisc.xy + d * edgeAt(d) * (0.97 + position.y * 0.17);
          gl_Position = projectionMatrix * viewMatrix * vec4(p.x, uDisc.w + uDisc.z * 0.002, p.y, 1.0);
        }`,
      fragment: `${ROUND} void main() { gl_FragColor = vec4(vec3(0.0), 0.5 * pow(1.0 - vEnd.x, 2.0)); }`,
    });
  }

  /** What only this place knows. */
  settle(ground) { this.uniforms.uTallG.value = ground.mesh.material.uniforms.uTallG.value; Object.assign(this.uniforms.uGrassFar, thicker(U).uGrassFar); }
}

/** What lies before the eyes in a headset: dark edges while the view moves, the red of a wound, and eyelids. */
export class Lens {
  constructor() {
    const v = (value) => ({ value });
    this.u = { uNarrow: v(0), uShut: v(0), uHurt: v(0), uFear: v(0) };
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: this.u,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      vertexShader: 'varying vec2 vT; void main() { vT = vec2((position.x + projectionMatrix[2][0]) / projectionMatrix[0][0], (position.y + projectionMatrix[2][1]) / projectionMatrix[1][1]); gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: /* glsl */`
        varying vec2 vT; // how far from straight ahead, 1 at 45 degrees
        uniform float uNarrow, uShut, uHurt, uFear;
        void main() {
          float r = length(vT);
          float edge = mix(1.7, 0.62, uNarrow);
          float dark = max(smoothstep(edge * 0.72, edge, r) * smoothstep(0.0, 0.08, uNarrow), uFear * 0.75 * smoothstep(0.35, 1.1, r));
          float red = uHurt * smoothstep(0.25, 0.95, r) * 0.6;
          float a = max(max(dark, red), uShut);
          gl_FragColor = vec4(vec3(0.62, 0.05, 0.02) * red * (1.0 - max(dark, uShut)) / max(a, 0.001), a);
        }`,
    }));
    Object.assign(this.mesh, { frustumCulled: false, renderOrder: 90 });
    this.mesh.userData.own = true;
  }

  set(narrow, { blink, hurt, fear }) {
    const { u } = this;
    u.uNarrow.value = narrow;
    u.uShut.value = blink.value;
    u.uHurt.value = Math.min(1, hurt.value);
    u.uFear.value = fear.value;
    this.mesh.visible = Object.values(u).some((n) => n.value > 0.01);
  }
}
