import { CameraPath } from '../../engine/cameraPath';
import type { SceneFactory } from '../../engine/scene';
import { createFireworkScene, type ShellPlan } from './fireworkScene';
import { SILVER, VIOLET } from './palette';

const SHELLS: readonly ShellPlan[] = [
  { t: 102.5, u: 0.3, v: 0.36, r: 0.2, kind: 'core', stars: 280, color: VIOLET, fade: SILVER },
  { t: 103, u: 0.7, v: 0.32, r: 0.22, kind: 'willow', stars: 320, color: SILVER, life: 3.2, trail: 0.6 },
  { t: 103.55, u: 0.5, v: 0.26, r: 0.25, kind: 'sphere', stars: 340, color: VIOLET, twinkle: 0.7 },
  { t: 104, u: 0.16, v: 0.34, r: 0.2, kind: 'willow', stars: 280, color: SILVER, life: 3.2, trail: 0.6 },
  { t: 104.35, u: 0.84, v: 0.3, r: 0.2, kind: 'core', stars: 280, color: [0.95, 0.5, 1.3], fade: SILVER },
  { t: 104.75, u: 0.46, v: 0.3, r: 0.29, kind: 'core', stars: 420, color: VIOLET, fade: SILVER, trail: 0.42 },
  { t: 105.4, u: 0.66, v: 0.24, r: 0.24, kind: 'willow', stars: 340, color: SILVER, life: 3.2, trail: 0.62 },
  { t: 106, u: 0.28, v: 0.28, r: 0.25, kind: 'sphere', stars: 320, color: [0.6, 0.42, 1.35], fade: SILVER, twinkle: 0.6 },
];

const GRADE = /* glsl */ `
vec3 grade(vec3 color, vec2 uv, vec3 mask) {
  float sky = (1. - smoothstep(.73, .745, uv.y)) * (1. - mask.r);
  vec3 heaven = mix(vec3(.05, .042, .09), vec3(.008, .009, .026), 1. - smoothstep(.05, .72, skyUv.y));
  heaven += starfield(skyUv, 1.33, .05) * (1. - smoothstep(.1, .5, skyUv.y));
  vec3 lamps = max(color - .02, 0.) * vec3(1.05, .98, 1.08);
  vec3 hill = lamps + mask.r * vec3(.01, .012, .026) * (1.6 - smoothstep(.6, .72, uv.y));
  vec3 c = mix(hill, heaven + lamps * .4, sky);
  // Sương thung lũng trôi ngang, sáng lên theo chớp pháo.
  float drift = fbm(vec2(uv.x * 4.2 - uTime * .045, uv.y * 11. + uTime * .015)) * .65 + fbm(vec2(uv.x * 9. + uTime * .06, uv.y * 24.)) * .35;
  float mist = smoothstep(.5, .7, uv.y) * (1. - smoothstep(.72, .86, uv.y)) * smoothstep(.28, .75, drift);
  vec3 fog = vec3(.07, .066, .12) + uFlash * vec3(.05);
  c = mix(c, fog + lamps * .35, mist * .62);
  return c + (color * .4 + .008) * uFlash * mix(.3, .08, sky);
}
`;

const path = new CameraPath(
  {
    cx: [[101.5, 0.6], [107.5, 0.46]],
    cy: [[101.5, 0.52], [107.5, 0.46]],
    span: [[101.5, 0.68], [107.5, 0.74]],
    x: [[101.5, 8], [107.5, -8]],
    y: [[101.5, 0], [107.5, 2]],
  },
  { cx: [[101.5, 0.62], [107.5, 0.5]], cy: [[101.5, 0.5], [107.5, 0.46]], span: [[101.5, 0.96], [107.5, 1]] },
  105,
);

/** Đà Lạt: đèn ven hồ trong sương, pháo tím bạc sau sườn đồi. */
export const createValleyShow: SceneFactory = (context) =>
  createFireworkScene(context, {
    plate: 'da-lat-dem',
    path,
    grade: GRADE,
    shells: SHELLS,
    water: { ripple: 0.05, scale: 0.2, flow: [0.01, 0], reflect: 0.8 },
    seed: 102,
  });
