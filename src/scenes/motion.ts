/** Đoạn chuyển động dùng chung cho các hạt tạo số. */
export const MOTION = /* glsl */ `
uniform vec3 uOrigin, uCameraAt;
uniform float uScale;
/** Đường Bézier bậc ba. */
vec3 curve(vec3 a, vec3 b, vec3 c, vec3 d, float t) {
  float s = 1. - t;
  return a * s * s * s + b * 3. * s * s * t + c * 3. * s * t * t + d * t * t * t;
}
/** Gió nhẹ riêng của từng hạt, mỗi trục trong khoảng −.5..5. */
vec3 breeze(vec4 r, float t) {
  return vec3(vnoise(vec2(t * .9 + r.x * 9., r.y * 40.)), vnoise(vec2(t * 1.1 + r.z * 9., r.w * 40.)), vnoise(vec2(t + r.y * 9., r.x * 40.))) - .5;
}
float ease(float x) { x = clamp(x, 0., 1.); return x * x * (3. - 2. * x); }
`;
