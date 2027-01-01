import { CameraPath } from '../engine/cameraPath';
import { seeded } from '../engine/instances';
import { PhotoScene } from '../engine/photoScene';
import { Random } from '../engine/random';
import type { SceneFactory } from '../engine/scene';
import { Sprites } from '../engine/sprites';
import { clamp, ramp } from '../timeline/easing';
import { digitAttributes, digitRig } from './digitRig';
import { MOTION } from './motion';
import { NIGHT } from './night';

const DISTANCE = 40;
const GRAINS = 1500;
const ROAMING = 420;

const path = new CameraPath(
  {
    cx: [[54.4, 0.4], [58, 0.47], [61, 0.52], [63.5, 0.55]],
    cy: [[54.4, 0.58], [57, 0.47], [60.6, 0.33], [61.8, 0.35], [63.5, 0.6]],
    span: [[54.4, 0.56], [57, 0.68], [60.6, 0.82], [63.5, 0.66]],
    x: [[54.4, -2.2], [60.6, 0], [63.5, 1.6]],
    y: [[54.4, -0.7], [60.6, 0.1], [63.5, 0.6]],
    forward: [[54.4, 0], [60.6, 4], [63.5, 11]],
  },
  {
    cx: [[54.4, 0.42], [60.6, 0.55], [63.5, 0.56]],
    cy: [[54.4, 0.5], [60.6, 0.3], [63.5, 0.5]],
    span: [[54.4, 0.84], [60.6, 1.1], [63.5, 1]],
  },
  60.7,
);

const GRADE = /* glsl */ `
uniform float uGlow;
vec3 grade(vec3 color, vec2 uv, vec3 mask) {
  float l = luma(color), aspect = 2.05;
  float ground = smoothstep(.575, .6, uv.y), sky = (1. - ground) * smoothstep(.1, .42, l) * (1. - mask.r);
  // Trời vàng cuối ngày hạ về đêm xanh, hình mây lấy từ chính bức ảnh.
  float clouds = .66 + .5 * smoothstep(.35, .95, l);
  vec3 heaven = mix(vec3(.052, .085, .19), vec3(.008, .014, .046), 1. - smoothstep(-.16, .56, skyUv.y)) * clouds;
  heaven += starfield(skyUv, aspect, .04) * (1. - smoothstep(.0, .42, skyUv.y));
  // Nước soi lại bầu trời: chỗ sáng trong ảnh là trời, chỗ tối là bóng thốt nốt.
  vec3 water = mix(vec3(.05, .08, .175), vec3(.012, .02, .06), smoothstep(.6, 1., uv.y)) * smoothstep(.06, .7, l) * 1.05 + vec3(.0012, .002, .005);
  float grass = smoothstep(.03, .16, color.g - color.r * .72) * ground;
  vec3 field = vec3(.012, .03, .036) * (.35 + 1.9 * l);
  vec3 land = vec3(.004, .007, .014) + color * vec3(.02, .03, .05);
  vec3 c = mix(land, mix(water, field, grass), ground);
  c = mix(c, heaven, sky);
  c = mix(c, vec3(.0025, .004, .009) + color * vec3(.012, .02, .03), mask.r);
  // Đom đóm tỏa sáng xanh lên đồng và mặt nước.
  float near = exp(-sq((uv.x - .57) / .22));
  c += (color * vec3(.24, .5, .4) + vec3(.004, .009, .009)) * uGlow * near * mix(.1, .35, ground) * (1. - sky);
  float mist = exp(-sq((uv.y - .585) / .035)) * (.45 + .55 * fbm(vec2(uv.x * 7. - uTime * .06, uv.y * 24.)));
  return c + vec3(.022, .038, .068) * mist * (1. - .75 * mask.r);
}
`;

const HABIT = /* glsl */ `
/** Mỗi con chớp theo nhịp riêng: sáng nhanh, tắt chậm. */
float blink(vec4 r, float t) {
  float k = fract(t * mix(.55, 1.05, r.x) + r.y);
  return smoothstep(0., .12, k) * pow(1. - smoothstep(.12, 1., k), 1.6);
}
vec3 roam(vec4 r, float t) {
  float side = r.x < .5 ? -1. : 1.;
  float far = mix(12., 88., r.z);
  vec3 p = vec3(side * mix(.16, .62, r.y) * far * 1.2, mix(.1, 2.6, r.w * r.w), -far);
  return p + vec3(sin(t * .7 + r.w * 30.), .55 * sin(t * 1.1 + r.x * 30.) + .4, cos(t * .6 + r.y * 30.)) * .5;
}
`;

/** Đom đóm rời bờ ruộng, đậu thành số rồi tản đi. */
const SETTLING = /* glsl */ `
Dot particle(float t) {
  vec4 r = aSeed, q = aSeedB;
  vec3 home = roam(r, t), goal = uOrigin + aPoint.xyz * uScale;
  float leave = 57.1 + aPoint.w * .75 + q.x * .7, s = clamp((t - leave) / (1.5 + q.y * .5), 0., 1.), e = ease(s);
  vec3 lift = home + vec3(sign(-home.x) * uScale * .12, uScale * .26, 0.), turn = goal + vec3((q.z - .2) * .5, -.42 * q.w, (q.x - .4) * .5) * uScale;
  vec3 p = curve(home, lift, turn, goal, e);
  float settled = smoothstep(.9, 1., s);
  p += breeze(r, t * 1.5) * uScale * mix(.07 * step(.001, s), .022, settled);
  float glow = mix(.14 + 1.05 * blink(q, t), .55 + .85 * blink(q, t * 1.35), settled);
  float size = uScale * mix(.0075, .0155, q.z * q.z) * mix(.8, 1., settled);
  float b = max(t - 61.75 - q.w * .7, 0.);
  if (b > 0.) p = mix(p, home + vec3(0., .4, 0.), ease(b / 1.6)) + breeze(q, t) * uScale * .22 * min(b, 1.);
  vec3 color = mix(vec3(.62, 1.35, .92), vec3(1.15, 1.4, .82), q.y);
  return Dot(p, size, vec4(color * glow * smoothstep(54.6, 55.6, t), 0.));
}
`;

const ROAMER = /* glsl */ `
Dot particle(float t) {
  vec4 r = aSeed;
  vec3 p = roam(r, t * 1.1 + 7.);
  vec3 color = mix(vec3(.62, 1.35, .9), vec3(1.2, 1.4, .8), r.x) * (.08 + blink(r.wzyx, t)) * smoothstep(54.6, 55.6, t);
  return Dot(p, mix(.02, .055, r.w) * (-p.z / 30.), vec4(color, 0.));
}
`;

/** Lõi nhỏ sáng trắng, quầng xanh lục nhạt. */
const GLOW = /* glsl */ `
vec4 shade(vec2 p, float d) {
  float core = 1. - smoothstep(.05, .3, d), halo = pow(max(1. - d, 0.), 2.6);
  return vec4(vColor.rgb * (halo * .42 + core * 1.2) + vec3(.35) * core * vColor.g, 0.);
}
`;

/** Số 4 • An Giang: đom đóm rời hai bờ ruộng, đậu thành số giữa hàng thốt nốt. */
export const createPalms: SceneFactory = (context) => {
  const random = new Random(404);
  const glow = { value: 0 };
  const scene = new PhotoScene(context, {
    plate: 'an-giang',
    path,
    grade: NIGHT + GRADE,
    uniforms: { uGlow: glow },
    water: { ripple: 0.05, scale: 1.1, flow: [0.015, 0.01], reflect: 0.9 },
    bloom: 1.25,
  });
  const uniforms = digitRig(scene, '4', DISTANCE);
  scene.add(
    new Sprites({
      count: GRAINS,
      attributes: digitAttributes('4', GRAINS, random, { halfWidth: 0.05, depth: 0.05, across: (r) => clamp(r.normal() * 0.6, -1.3, 1.3) }),
      motion: MOTION + HABIT + SETTLING,
      shade: GLOW,
      uniforms,
      order: 40,
      reflected: true,
    }),
    new Sprites({
      count: ROAMING,
      attributes: seeded(random, ROAMING, 'aSeed'),
      motion: MOTION + HABIT + ROAMER,
      shade: GLOW,
      uniforms,
      order: 42,
      reflected: true,
    }),
  );
  scene.onFrame = (t) => {
    glow.value = ramp(57.6, 59.6, t) * (1 - ramp(61.8, 63, t));
  };
  return scene;
};
