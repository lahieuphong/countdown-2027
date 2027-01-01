import { CameraPath } from '../../engine/cameraPath';
import type { SceneFactory } from '../../engine/scene';
import { createFireworkScene, type ShellPlan } from './fireworkScene';
import { GOLD, SILVER, WHITE } from './palette';

/** Giàn pháo quạt sát mặt nước dọc bờ, bắn từ dưới lên nên không có đường phóng riêng. */
const FAN = { v: 0.475, kind: 'fan', fade: WHITE, from: null, depth: 0.86 } as const;

const SHELLS: readonly ShellPlan[] = [
  ...[0.08, 0.24, 0.42, 0.58, 0.76, 0.92].flatMap((u, i): ShellPlan[] => [
    { ...FAN, t: 92.5 + i * 0.14, u, r: 0.2, stars: 46, color: SILVER, life: 1.7, trail: 0.42, gravity: 0.8, drag: 1.5, size: 0.0062 },
    { ...FAN, t: 94.05 + i * 0.09, u, r: 0.27, stars: 54, color: GOLD, life: 2, trail: 0.5, gravity: 0.7, drag: 1.4, size: 0.0057 },
    { ...FAN, t: 95.5 + (5 - i) * 0.1, u, r: 0.24, stars: 50, color: SILVER, life: 1.9, trail: 0.46, gravity: 0.75, drag: 1.5, size: 0.0057 },
  ]),
  { t: 92.9, u: 0.47, v: 0.13, r: 0.22, kind: 'core', stars: 320, color: WHITE, fade: SILVER },
  { t: 93.5, u: 0.76, v: 0.17, r: 0.2, kind: 'willow', stars: 300, color: SILVER, life: 3.2, trail: 0.6, gravity: 0.34 },
  { t: 94.1, u: 0.14, v: 0.12, r: 0.21, kind: 'sphere', stars: 280, color: GOLD, twinkle: 0.7 },
  { t: 94.4, u: 0.5, v: 0.08, r: 0.29, kind: 'core', stars: 420, color: WHITE, fade: GOLD, trail: 0.44 },
  { t: 95.1, u: 0.84, v: 0.1, r: 0.21, kind: 'willow', stars: 320, color: SILVER, life: 3.2, trail: 0.62, gravity: 0.34 },
  { t: 95.6, u: 0.3, v: 0.05, r: 0.25, kind: 'willow', stars: 340, color: SILVER, life: 3.2, trail: 0.62, gravity: 0.34 },
  { t: 96.2, u: 0.62, v: 0.08, r: 0.25, kind: 'core', stars: 340, color: WHITE, fade: SILVER },
];

const GRADE = /* glsl */ `
float lampRow(vec2 uv) {
  // Đèn dọc mặt cầu: bám đúng độ võng của cầu trong ảnh.
  float deck = uv.x < .5 ? mix(.411, .432, uv.x / .5) : .432 + .058 * pow((uv.x - .5) / .25, 1.25);
  float x = fract(uv.x * 46.) - .5, y = (uv.y - deck + .006) * 34.5;
  return exp(-(x * x * 34. + y * y * 34.)) * step(uv.x, .76);
}
vec3 grade(vec3 color, vec2 uv, vec3 mask) {
  float sky = (1. - smoothstep(.485, .5, uv.y)) * (1. - mask.r);
  // Phần trời kéo giãn cho khung dọc chỉ giữ dải màu, bỏ vân mây bị kéo dài.
  float clouds = smoothstep(-.1, .16, skyUv.y);
  vec3 heaven = nightSky(color, (.49 - skyUv.y) / .8, vec3(.008, .013, .034), vec3(.05, .055, .1), .75 * clouds);
  heaven += starfield(skyUv, 1.33, .02) * (1. - smoothstep(-.1, .2, skyUv.y));
  vec3 water = vec3(.014, .026, .055) * (.35 + 1.6 * luma(color));
  vec3 land = nightLand(color, vec3(.1, .13, .2));
  vec3 c = mix(mix(land, water, mask.b), heaven, sky);
  // Trụ tháp được rọi đèn vàng từ mặt cầu hắt lên.
  float uplight = mask.r * exp(-abs(uv.y - .43) * 6.) * (1. - smoothstep(.3, .45, uv.y));
  c += color * vec3(1.3, .82, .4) * uplight * .8;
  c += vec3(1.7, 1.1, .5) * lampRow(uv) * (.4 + mask.r);
  vec3 lit = mix(color, mix(vec3(.3), color, clouds), sky);
  return c + (lit * .5 + .01) * uFlash * mix(.42, .05, sky) * mix(1., .28, mask.b);
}
`;

const path = new CameraPath(
  {
    cx: [[91.5, 0.4], [97.5, 0.52]],
    cy: [[91.5, 0.42], [97.5, 0.33]],
    span: [[91.5, 0.72], [97.5, 0.8]],
    x: [[91.5, -9], [97.5, 9]],
    y: [[91.5, -0.8], [97.5, 1.4]],
    forward: [[91.5, 0], [97.5, 6]],
  },
  { cx: [[91.5, 0.3], [97.5, 0.44]], cy: [[91.5, 0.36], [97.5, 0.28]], span: [[91.5, 1.02], [97.5, 1.08]] },
  94.5,
);

/** Cần Thơ: pháo quạt dọc bờ, mưa bạc và bóng cầu dây văng trên sông Hậu. */
export const createRiverShow: SceneFactory = (context) =>
  createFireworkScene(context, {
    plate: 'cau-can-tho',
    path,
    grade: GRADE,
    shells: SHELLS,
    water: { ripple: 0.09, scale: 0.35, flow: [0.02, 0.01], reflect: 0.95 },
    seed: 92,
  });
