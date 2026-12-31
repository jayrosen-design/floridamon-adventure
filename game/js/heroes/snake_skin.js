// The gloss of an indigo snake. Its scales are smooth and split the light: in the sun a blue and violet gleam wanders over the black.
export const coat = {
  vertex: 'void coatShape(inout vec3 q, vec3 n, vec3 rest) {}',
  fragment: /* glsl */`
  void coatSkin(inout vec3 c, inout vec3 n, vec3 p) {}
  vec3 coatGlow(vec3 n, vec3 e) {
    float rim = 1.0 - max(dot(n, e), 0.0);
    float spot = max(dot(n, normalize(uSun + e)), 0.0);
    vec3 split = mix(vec3(0.20, 0.45, 1.0), vec3(0.62, 0.30, 1.0), 0.5 + 0.5 * cos(6.283 * (spot * 1.3 + rim * 0.7)));
    vec3 sun = uSunCol * shadowTapAt(vP) * (pow(spot, 90.0) * 0.16 * mix(vec3(1.0), split, 0.4) + pow(spot, 9.0) * 0.012 * split);
    return vR.x * (sun + uUp * pow(rim, 3.0) * vec3(0.06, 0.08, 0.12));
  }`,
};
