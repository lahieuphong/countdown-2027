/**
 * Dựng ánh đêm cho ảnh chụp ban ngày theo từng loại bề mặt: trời lấy lại độ sâu và giữ hình mây,
 * mặt đất chỉ còn ánh trăng, vật liệu vẫn nhận màu của nguồn sáng trong cảnh.
 */
export const NIGHT = /* glsl */ `
vec3 nightSky(vec3 photo, float height, vec3 zenith, vec3 low, float clouds) {
  float h = clamp(height, 0., 1.);
  vec3 c = mix(low, zenith, pow(h, .55));
  return c * mix(1., .35 + 1.3 * luma(photo), clouds);
}
vec3 nightLand(vec3 photo, vec3 moon) {
  vec3 c = saturation(photo, .7);
  return c * moon * (.35 + 1.1 * luma(photo));
}
float glowAt(vec2 uv, vec2 at, float radius, float aspect) {
  vec2 d = (uv - at) * vec2(aspect, 1.) / radius;
  return exp(-dot(d, d));
}
vec3 starfield(vec2 uv, float aspect, float amount) {
  vec2 g = uv * vec2(aspect, 1.) * 110., id = floor(g), h = hash22(id);
  float on = step(1. - amount, hash12(id * 1.7 + 4.)), d = length(fract(g) - .5 - (h - .5) * .7);
  float twinkle = .75 + .25 * sin(uTime * (1. + 3. * h.x) + h.y * 40.);
  return mix(vec3(.7, .82, 1.), vec3(1., .9, .76), h.x) * on * (1. - smoothstep(0., .1, d)) * (.3 + .7 * h.y) * twinkle;
}
`;
