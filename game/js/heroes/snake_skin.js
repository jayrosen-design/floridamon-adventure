// The gloss of an indigo snake. Its scales are smooth and split the light: in the sun a blue and violet gleam wanders over the black.
export const coat = {
  vertex: 'void coatShape(inout vec3 q, vec3 n, vec3 rest) {}',
  fragment: /* glsl */`
  void coatSkin(inout vec3 c, inout vec3 n, vec3 p) {}
  vec3 coatGlow(vec3 n, vec3 e) {
    float rim = 1.0 - max(dot(n, e), 0.0);
    float spot = max(dot(n, normalize(uSun + e)), 0.0);
    vec3 split = 0.5 + 0.5 * cos(6.283 * (vec3(0.55, 0.30, 0.02) + spot * 1.7 + rim * 0.8));
    vec3 sun = uSunCol * shadowTapAt(vP) * (pow(spot, 90.0) * 0.16 * mix(vec3(1.0), split, 0.45) + pow(spot, 9.0) * 0.016 * split);
    return vR.x * (sun + uUp * pow(rim, 3.0) * vec3(0.10, 0.16, 0.30));
  }`,
};
