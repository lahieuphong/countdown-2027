import { CameraPath } from '../../engine/cameraPath';
import type { SceneFactory } from '../../engine/scene';
import { createFireworkScene, type ShellPlan } from './fireworkScene';
import { PINK, TEAL, WHITE } from './palette';

const SHELLS: readonly ShellPlan[] = [
  { t: 97.5, u: 0.5, v: -0.05, r: 0.23, kind: 'lotus', stars: 620, color: PINK, fade: [1.2, 0.62, 0.8], drag: 3, gravity: 0.1, life: 2.7, size: 0.0062 },
  { t: 98.1, u: 0.2, v: 0.02, r: 0.13, kind: 'sphere', stars: 170, color: TEAL, twinkle: 0.6 },
  { t: 98.3, u: 0.8, v: -0.02, r: 0.14, kind: 'sphere', stars: 180, color: PINK, fade: WHITE },
  { t: 98.95, u: 0.47, v: -0.08, r: 0.33, kind: 'lotus', stars: 980, color: [1.35, 0.3, 0.56], fade: [1.25, 0.72, 0.86], drag: 3, gravity: 0.08, life: 3, size: 0.0049 },
  { t: 99.02, u: 0.47, v: -0.1, r: 0.2, kind: 'lotus', stars: 420, color: [1.2, 0.95, 0.98], drag: 3, gravity: 0.08, life: 2.7, size: 0.0068, from: null },
  { t: 99.1, u: 0.47, v: 0.02, r: 0.27, kind: 'fan', stars: 90, color: TEAL, drag: 2.6, gravity: 0.5, life: 2.2, trail: 0.4, from: null },
  { t: 99.8, u: 0.82, v: 0, r: 0.16, kind: 'lotus', stars: 420, color: PINK, drag: 3, gravity: 0.1, life: 2.5, size: 0.0073 },
  { t: 100.2, u: 0.14, v: -0.04, r: 0.17, kind: 'lotus', stars: 440, color: [1.25, 0.5, 0.9], drag: 3, gravity: 0.1, life: 2.5, size: 0.0073 },
  { t: 100.7, u: 0.62, v: -0.12, r: 0.2, kind: 'core', stars: 240, color: TEAL, fade: WHITE },
  { t: 101.2, u: 0.36, v: -0.1, r: 0.22, kind: 'willow', stars: 260, color: PINK, fade: WHITE, life: 3, trail: 0.5 },
];

const GRADE = /* glsl */ `
vec3 grade(vec3 color, vec2 uv, vec3 mask) {
  float sky = (1. - smoothstep(.262, .282, uv.y)) * (1. - mask.r);
  vec3 heaven = nightSky(color, (.27 - skyUv.y) / .8, vec3(.01, .014, .04), vec3(.05, .06, .115), .45);
  heaven += starfield(skyUv, 1.33, .03) * (1. - smoothstep(-.1, .15, skyUv.y));
  // Hoa sen nhạt màu bắt trăng nhiều hơn lá.
  float bloom = smoothstep(.02, .22, color.r - color.g) * smoothstep(.2, .55, luma(color));
  vec3 land = nightLand(color, vec3(.045, .1, .17)) + color * bloom * vec3(.12, .1, .16);
  float mist = (1. - smoothstep(.27, .42, uv.y)) * smoothstep(.24, .29, uv.y) * (.5 + .5 * fbm(vec2(uv.x * 5. - uTime * .05, uv.y * 20.)));
  land = mix(land, vec3(.06, .075, .13), mist * .55);
  vec3 c = mix(land, heaven, sky);
  float near = exp(-abs(uv.y - .3) * 2.2);
  return c + (color * color * .5 + color * bloom * .35 + .004) * uFlash * mix(.34 * near + .05, .06, sky);
}
`;

const path = new CameraPath(
  {
    cx: [[96.5, 0.56], [102.5, 0.48]],
    cy: [[96.5, 0.32], [99, 0.16], [102.5, 0.1]],
    span: [[96.5, 0.72], [102.5, 0.84]],
    x: [[96.5, 0.55], [102.5, -0.45]],
    y: [[96.5, -0.5], [102.5, 0.35]],
    forward: [[96.5, 0], [102.5, 0.6]],
  },
  { cx: [[96.5, 0.56], [102.5, 0.5]], cy: [[96.5, 0.26], [102.5, 0.1]], span: [[96.5, 1.1], [102.5, 1.16]] },
  99.5,
);

/** Đồng Tháp: pháo sen nhiều lớp trên đầm sen thật. */
export const createPondShow: SceneFactory = (context) => createFireworkScene(context, { plate: 'dong-thap', path, grade: GRADE, shells: SHELLS, seed: 97 });
