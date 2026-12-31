// What a bison does to the ground: grass bitten short or trampled, and a hollow rolled into the soil. And what the ground does to its coat: dust or mud.
// land.grazed: the grass as it was, for each square metre that was bitten. land.wallows: the hollows of this place. They stay from day to day, as they do for years on a real prairie.
import * as THREE from 'three';
import { } from '../land.js';
import { clamp, smooth } from '../util.js';

export const DEEP = 0.34; // m
const WIDE = 2.3; // m from the middle to the edge

/** Changes each square metre round a spot. change(i, d): its number, and how far it is from the middle. */
function round(land, { x, z }, far, change) {
  for (let j = -Math.ceil(far); j <= far; j += 1) for (let i = -Math.ceil(far); i <= far; i += 1) { const [px, pz] = [Math.floor(x + i) + 0.5, Math.floor(z + j) + 0.5]; const d = Math.hypot(px - x, pz - z); if (d <= far) change(land.cell(px, pz), d); }
}

/** Bites or tramples the grass: k of it stays. */
export function crop(land, at, far, k) {
  round(land, at, far, (i) => {
    if (!land.grazed.has(i)) land.grazed.set(i, land.cover.slice(i * 4, i * 4 + 2));
    const was = land.grazed.get(i);
    [0, 1].forEach((n) => { land.cover[i * 4 + n] = Math.max(was[n] * 0.3, land.cover[i * 4 + n] * k); }); // eslint-disable-line no-param-reassign
  });
  land.shorn = true; // eslint-disable-line no-param-reassign
}

/** Bare soil in the hollow, and none of the grass that stood there. */
const bare = (land, w) => round(land, w, WIDE, (i, d) => { const k = smooth(WIDE, WIDE * 0.55, d) * (w.deep / DEEP); [0, 1].forEach((n) => { land.cover[i * 4 + n] *= 1 - k; }); land.cover[i * 4 + 2] = Math.max(land.cover[i * 4 + 2], 235 * k); }); // eslint-disable-line no-param-reassign

/** Makes a hollow deeper, down to DEEP, and lays a low rim round it. */
export function dig(land, w, by) {
  const more = Math.min(by, DEEP - w.deep);
  if (more <= 0) return;
  w.deep += more; // eslint-disable-line no-param-reassign
  round(land, w, WIDE + 1, (i, d) => {
    land.heights[i] += more * (d < WIDE ? -smooth(WIDE, WIDE * 0.35, d) : 0.12); // eslint-disable-line no-param-reassign
    land.map.image.data[i] = THREE.DataUtils.toHalfFloat(land.heights[i]); // eslint-disable-line no-param-reassign
  });
  land.map.needsUpdate = true; // eslint-disable-line no-param-reassign
  bare(land, w);
  land.shorn = true; // eslint-disable-line no-param-reassign
}

/** A new day: the grass has grown again, the hollows are still there. */
export function regrow(land) {
  land.grazed?.forEach((was, i) => land.cover.set(was, i * 4));
  land.grazed = new Map(); // eslint-disable-line no-param-reassign
  land.wallows ??= []; // eslint-disable-line no-param-reassign
  land.wallows.forEach((w) => bare(land, w));
  land.shorn = true; // eslint-disable-line no-param-reassign
}

/** Sends what changed to the picture, at most twice a second. */
export function redraw(land, time) {
  if (!land.shorn || time < (land.drawn ?? 0)) return;
  Object.assign(land, { shorn: false, drawn: time + 0.5 });
  land.coverMap.needsUpdate = true; // eslint-disable-line no-param-reassign
}

// ---- the coat ----
const uniforms = { uMud: { value: 0 }, uDust: { value: 0 }, uDamp: { value: 0 } };
export const coat = {
  uniforms,
  vertex: /* glsl */`
  varying vec3 vRest;
  void coatShape(inout vec3 q, vec3 n, vec3 rest) { vRest = rest; }`,
  /** Rolled on the back and the sides: thick on hump and flanks, thin at the belly and the hoofs. Mud dries from dark to pale gray and falls off in flakes. */
  fragment: /* glsl */`
  uniform float uMud, uDust, uDamp;
  varying vec3 vRest;
  void coatSkin(inout vec3 c, inout vec3 n, vec3 p) {
    float soft = texture(uNoise, vRest.zy * 0.55 + vRest.x * 0.31).g, fine = texture(uNoise, vRest.zy * 2.9 + vRest.x * 1.7).g;
    float high = smoothstep(0.55, 1.25, vRest.y);
    float on = smoothstep(0.62, 0.42, soft * 0.7 + fine * 0.3 + (1.0 - uMud) * 0.75 - high * 0.22);
    vec3 mud = mix(vec3(0.20, 0.175, 0.14), vec3(0.045, 0.036, 0.026), uDamp) * (0.7 + 0.6 * fine);
    c = mix(c, mud, on * step(0.01, uMud) * 0.92);
    c = mix(c, vec3(0.36, 0.29, 0.19) * (0.75 + 0.5 * fine), uDust * (0.25 + 0.5 * high) * smoothstep(0.25, 0.75, soft + fine * 0.4));
  }
  vec3 coatGlow(vec3 n, vec3 e) { return vec3(0.0); }`,
};

/** Shows the coat of the one you play. */
export function wear({ mud, dust, damp }) { uniforms.uMud.value = clamp(mud); uniforms.uDust.value = clamp(dust); uniforms.uDamp.value = clamp(damp); }
