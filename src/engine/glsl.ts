/**
 * Đoạn GLSL dùng chung. Mọi hàm nhiễu đều xác định theo đầu vào, không dùng trạng thái.
 *
 * Bình phương bằng `sq(x)`, không bằng `pow(x, 2.)`: GLSL không định nghĩa `pow` với cơ số âm, và trên
 * máy Apple kết quả là NaN. Cũng vậy, `smoothstep` cần biên dưới nhỏ hơn biên trên; muốn giảm dần thì lấy
 * `1. - smoothstep(…)`.
 */

export const NOISE = /* glsl */ `
float sq(float x) { return x * x; }
float hash11(float p) { p = fract(p * .1031); p *= p + 33.33; p *= p + p; return fract(p); }
float hash12(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 hash22(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(hash12(i), hash12(i + vec2(1, 0)), f.x), mix(hash12(i + vec2(0, 1)), hash12(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) {
  float s = 0., a = .5;
  for (int i = 0; i < 5; i++) { s += a * vnoise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.3; a *= .5; }
  return s;
}
`;

export const COLOR = /* glsl */ `
float luma(vec3 c) { return dot(c, vec3(.2126, .7152, .0722)); }
vec3 saturation(vec3 c, float s) { return max(mix(vec3(luma(c)), c, s), 0.); }
`;

/**
 * Ảnh ghép đôi: nửa trái là màu, nửa phải là độ phủ. Hai nửa giáp nhau nên bản thu nhỏ của chúng lẫn
 * vào nhau ở mép; chừa một điểm ảnh ở chỗ giáp thì không còn vệt.
 */
export const PAIRED = /* glsl */ `
vec4 leftHalf(sampler2D pair, vec2 uv) { return texture(pair, vec2(.5 * min(uv.x, 1. - fwidth(uv.x)), uv.y)); }
vec4 rightHalf(sampler2D pair, vec2 uv) { return texture(pair, vec2(.5 + .5 * max(uv.x, fwidth(uv.x)), uv.y)); }
`;
