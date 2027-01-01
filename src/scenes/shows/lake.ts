import { CameraPath } from '../../engine/cameraPath';
import type { SceneFactory } from '../../engine/scene';
import { createFireworkScene, type ShellPlan } from './fireworkScene';
import { GOLD, RED, WHITE } from './palette';

const SHELLS: readonly ShellPlan[] = [
  { t: 112.4, u: 0.56, v: -0.02, r: 0.2, kind: 'sphere', stars: 280, color: RED, fade: GOLD },
  { t: 112.9, u: 0.86, v: -0.16, r: 0.24, kind: 'core', stars: 320, color: GOLD },
  { t: 113.4, u: 0.36, v: -0.06, r: 0.24, kind: 'willow', stars: 320, color: GOLD, life: 3.4, trail: 0.64, gravity: 0.3 },
  { t: 113.9, u: 0.68, v: -0.18, r: 0.28, kind: 'core', stars: 420, color: WHITE, fade: RED, trail: 0.42 },
  { t: 114.4, u: 0.96, v: -0.3, r: 0.32, kind: 'willow', stars: 420, color: GOLD, life: 3.6, trail: 0.7, gravity: 0.3 },
  { t: 114.7, u: 0.46, v: -0.28, r: 0.32, kind: 'willow', stars: 420, color: GOLD, life: 3.6, trail: 0.7, gravity: 0.3 },
  { t: 115, u: 0.7, v: -0.32, r: 0.42, kind: 'core', stars: 700, color: WHITE, fade: [1.35, 0.55, 0.22], life: 3, trail: 0.5, size: 0.0047, bright: 0.55 },
  { t: 115.7, u: 0.52, v: -0.5, r: 0.3, kind: 'sphere', stars: 340, color: RED, fade: GOLD, twinkle: 0.7 },
  { t: 116.1, u: 0.9, v: -0.56, r: 0.34, kind: 'core', stars: 420, color: GOLD, fade: WHITE },
  { t: 116.55, u: 0.7, v: -0.66, r: 0.44, kind: 'willow', stars: 620, color: GOLD, life: 3.4, trail: 0.7, gravity: 0.26, bright: 0.65 },
];

const GRADE = /* glsl */ `
vec3 grade(vec3 color, vec2 uv, vec3 mask) {
  float sky = (1. - smoothstep(.4, .47, uv.y)) * (1. - mask.r) * (1. - mask.g);
  vec3 heaven = mix(vec3(.036, .032, .052), vec3(.007, .008, .022), 1. - smoothstep(-.6, .4, skyUv.y));
  heaven += starfield(skyUv, 1.78, .03) * (1. - smoothstep(-.4, 0., skyUv.y));
  vec3 c = mix(color * vec3(1., .94, .9), heaven, sky);
  return c + (color * .55 + .008) * uFlash * mix(.26, .05, sky);
}
`;

const path = new CameraPath(
  {
    cx: [[111.5, 0.6], [114, 0.68], [118, 0.7]],
    cy: [[111.5, 0.42], [113.4, 0.2], [115.5, -0.02], [118, -0.62]],
    span: [[111.5, 0.62], [115.5, 0.92], [118, 0.96]],
    x: [[111.5, -2.2], [118, 2.2]],
    y: [[111.5, -0.5], [118, 1.2]],
  },
  {
    cx: [[111.5, 0.8], [118, 0.76]],
    cy: [[111.5, 0.3], [115.5, -0.02], [118, -0.5]],
    span: [[111.5, 1.05], [115.5, 1.3], [118, 1.3]],
  },
  115.5,
);

/** Hà Nội: Tháp Rùa bên hồ, chùm pháo lớn nâng máy nhìn lên trời. */
export const createLakeShow: SceneFactory = (context) =>
  createFireworkScene(context, {
    plate: 'ho-guom-dem',
    path,
    grade: GRADE,
    shells: SHELLS,
    water: { ripple: 0.06, scale: 0.4, flow: [0.01, 0], reflect: 0.85 },
    seed: 112,
  });
