import { CameraPath } from '../../engine/cameraPath';
import { Random } from '../../engine/random';
import type { SceneFactory } from '../../engine/scene';
import { createFlameJet, type Blast } from '../../fx/flame';
import { ramp } from '../../timeline/easing';
import { createFireworkScene, type ShellPlan } from './fireworkScene';
import { BLUE, GOLD, RED, SILVER, WHITE } from './palette';

const SHELLS: readonly ShellPlan[] = [
  { t: 107.5, u: 0.72, v: 0.1, r: 0.2, kind: 'core', stars: 280, color: BLUE, fade: SILVER },
  { t: 107.9, u: 0.3, v: 0, r: 0.22, kind: 'sphere', stars: 300, color: RED, fade: GOLD },
  { t: 108.4, u: 0.56, v: 0.06, r: 0.2, kind: 'willow', stars: 300, color: BLUE, fade: SILVER, life: 3, trail: 0.56 },
  { t: 108.8, u: 0.88, v: 0.08, r: 0.18, kind: 'sphere', stars: 240, color: RED },
  { t: 109.1, u: 0.44, v: -0.03, r: 0.27, kind: 'core', stars: 400, color: BLUE, fade: WHITE, trail: 0.4 },
  { t: 109.6, u: 0.14, v: 0.06, r: 0.18, kind: 'core', stars: 260, color: [0.3, 0.8, 1.4], fade: SILVER },
  { t: 110, u: 0.7, v: 0, r: 0.24, kind: 'sphere', stars: 320, color: RED, fade: GOLD, twinkle: 0.6 },
  { t: 110.6, u: 0.34, v: 0.02, r: 0.24, kind: 'willow', stars: 340, color: [0.4, 0.66, 1.4], fade: SILVER, life: 3.1, trail: 0.6 },
  { t: 111.2, u: 0.58, v: 0, r: 0.25, kind: 'core', stars: 360, color: BLUE, fade: WHITE },
];

const GRADE = /* glsl */ `
vec3 grade(vec3 color, vec2 uv, vec3 mask) {
  float sky = (1. - smoothstep(.5, .6, uv.y)) * (1. - mask.r) * (1. - mask.g);
  vec3 heaven = mix(vec3(.034, .036, .07), vec3(.006, .009, .026), 1. - smoothstep(-.2, .55, skyUv.y)) + max(color - vec3(.03, .026, .03), 0.) * .9;
  vec3 c = mix(color * vec3(1.04, .96, .9), heaven + starfield(skyUv, 1.78, .025) * (1. - smoothstep(-.1, .3, skyUv.y)), sky);
  // Lửa ở đầu cầu bên trái hắt ánh ấm lên thân rồng và mặt sông.
  float warm = glowAt(uv, vec2(.02, .42), .5, 1.78) * uFire;
  c += (color * 1.2 + .012) * vec3(1.6, .66, .2) * warm;
  return c + (color * .45 + .008) * uFlash * mix(.32, .06, sky);
}
`;

const path = new CameraPath(
  {
    cx: [[106.5, 0.42], [112.5, 0.52]],
    cy: [[106.5, 0.42], [112.5, 0.36]],
    span: [[106.5, 0.8], [112.5, 0.96]],
    x: [[106.5, -5], [112.5, 5]],
    y: [[106.5, 0], [112.5, 1.5]],
  },
  { cx: [[106.5, 0.3], [112.5, 0.42]], cy: [[106.5, 0.4], [112.5, 0.32]], span: [[106.5, 1.18], [112.5, 1.24]] },
  109.5,
);

const BLASTS: readonly Blast[] = [[108.1, 109.9], [110.3, 111.7]];

/** Đà Nẵng: góc rộng Cầu Rồng, lửa ấm tương phản pháo xanh. */
export const createDragonShow: SceneFactory = (context) => {
  const fire = { value: 0 };
  const scene = createFireworkScene(context, {
    plate: 'rong-cau',
    path,
    grade: `uniform float uFire;\n${GRADE}`,
    uniforms: { uFire: fire },
    shells: SHELLS,
    water: { ripple: 0.05, scale: 0.2, flow: [0.015, 0], reflect: 0.85 },
    seed: 107,
  });
  // Đầu rồng nằm ngoài mép trái ảnh, lửa phun chếch lên vào khung hình.
  const { plate } = scene;
  const distance = plate.spec.wall * 0.8;
  const mouth = plate.place(-0.02, 0.44, distance);
  scene.add(createFlameJet({ mouth, reach: plate.place(0.27, 0.3, distance).sub(mouth), blasts: BLASTS, random: new Random(108), order: 50 }));
  scene.onFrame = (t) => {
    fire.value = Math.max(...BLASTS.map(([from, to]) => Math.min(ramp(from, from + 0.35, t), 1 - ramp(to - 0.2, to + 0.7, t))));
  };
  return scene;
};
