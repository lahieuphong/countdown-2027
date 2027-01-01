import { CameraPath } from '../../engine/cameraPath';
import type { SceneFactory } from '../../engine/scene';
import { Flock } from '../../fx/flock';
import { MidnightBurst } from '../burst';
import { createFireworkScene, type ShellPlan } from './fireworkScene';
import { BLUE, GOLD, GREEN, PINK, RED, SILVER, TEAL, VIOLET, WHITE } from './palette';

const GRADE = /* glsl */ `
uniform float uGold;
vec3 grade(vec3 color, vec2 uv, vec3 mask) {
  float sky = (1. - smoothstep(.6, .66, uv.y)) * (1. - mask.r) * (1. - mask.g);
  // Ảnh chụp lúc chập tối: hạ trời về đêm, giữ nguyên ánh đèn trong nhà.
  float lamp = smoothstep(.12, .6, luma(color));
  vec3 city = mix(color * vec3(.34, .36, .46), color * vec3(1.2, 1.02, .82), lamp);
  vec3 heaven = mix(vec3(.034, .05, .105), vec3(.007, .011, .028), 1. - smoothstep(-.5, .62, skyUv.y));
  vec3 c = mix(city, heaven + starfield(skyUv, 1.78, .035) * (1. - smoothstep(-.2, .3, skyUv.y)), sky);
  float spread = mix(.55, .1, sky);
  c += (color * .5 + .01) * vec3(1.2, .86, .42) * uGold * mix(.8, .1, sky);
  return c + (color * .55 + .012) * uFlash * spread * mix(1., .7, mask.b);
}
`;

const path = new CameraPath(
  {
    cx: [[83, 0.4], [86, 0.42], [92.5, 0.5]],
    cy: [[83, -0.62], [84.6, -0.5], [87, 0.3], [89.5, 0.42], [92.5, 0.4]],
    span: [[83, 0.8], [87, 0.84], [92.5, 0.94]],
    x: [[86, -26], [92.5, 26]],
    y: [[86, 12], [92.5, 0]],
  },
  {
    cx: [[83, 0.36], [92.5, 0.46]],
    cy: [[83, -0.55], [84.6, -0.4], [87, 0.2], [92.5, 0.24]],
    span: [[83, 1.1], [87, 1.35], [92.5, 1.4]],
  },
  90.5,
);

const SHELLS: readonly ShellPlan[] = [
  { t: 87.5, u: 0.24, v: 0.14, r: 0.2, kind: 'core', stars: 260, color: RED, fade: GOLD },
  { t: 87.9, u: 0.56, v: 0.05, r: 0.24, kind: 'sphere', stars: 300, color: GOLD, twinkle: 0.7 },
  { t: 88.3, u: 0.76, v: 0.2, r: 0.17, kind: 'sphere', stars: 220, color: BLUE, fade: SILVER },
  { t: 88.7, u: 0.42, v: 0.12, r: 0.15, kind: 'ring', stars: 90, color: PINK },
  { t: 89, u: 0.13, v: 0.24, r: 0.15, kind: 'sphere', stars: 200, color: TEAL },
  { t: 89.35, u: 0.66, v: 0.02, r: 0.26, kind: 'willow', stars: 320, color: GOLD, life: 3.4, trail: 0.62, gravity: 0.32 },
  { t: 89.7, u: 0.3, v: 0.02, r: 0.23, kind: 'core', stars: 300, color: PINK, fade: VIOLET },
  { t: 90, u: 0.86, v: 0.12, r: 0.19, kind: 'core', stars: 240, color: GREEN, fade: WHITE },
  { t: 90.25, u: 0.5, v: 0.1, r: 0.2, kind: 'sphere', stars: 260, color: RED, twinkle: 0.6 },
  { t: 90.7, u: 0.18, v: 0.08, r: 0.2, kind: 'willow', stars: 260, color: GOLD, life: 3.2, trail: 0.6, gravity: 0.3 },
  { t: 91, u: 0.74, v: 0.06, r: 0.21, kind: 'sphere', stars: 260, color: VIOLET, fade: SILVER },
  { t: 91.5, u: 0.4, v: 0.04, r: 0.24, kind: 'core', stars: 300, color: WHITE, fade: GOLD },
];

/** Chim sáng bay ngang trời thành phố. */
const CROSSING = /* glsl */ `
uniform vec3 uFrom, uTo;
uniform float uScale;
Bird fly(float t) {
  float s = (t - 88. - aSeed.x * .6) / 3.6, lane = aSeed.y - .5;
  vec3 way = normalize(uTo - uFrom);
  vec3 p = mix(uFrom, uTo, s) + vec3(0., (lane * 3.2 + .7 * sin(s * 3.1416)) * uScale, 0.) + way * (aSeed.z - .5) * uScale * 6.;
  float shown = smoothstep(0., .08, s) * (1. - smoothstep(.9, 1., s));
  vec3 ahead = normalize(way + vec3(0., .34 * cos(s * 3.1416), 0.)), wing = vec3(-ahead.y, ahead.x, .25);
  float size = uScale * mix(.55, 1.05, aSeed.w), flap = sin(t * 7. + aSeed.z * 30.) * .85;
  return Bird(p, ahead, wing, size, flap, vec4(1.7, 1.25, .62, shown), vec4(.62, .34, .1, shown * .85));
}
`;

/** Pháo đầu năm và TP. Hồ Chí Minh dùng chung một không gian để máy hạ từ trời xuống phố. */
export const createCity: SceneFactory = (context) => {
  const uniforms = { uFrom: { value: { x: 0, y: 0, z: 0 } }, uTo: { value: { x: 0, y: 0, z: 0 } }, uScale: { value: 1 } };
  const glow = { value: 0 };
  const scene = createFireworkScene(context, {
    plate: 'tp-hcm-song',
    path,
    grade: GRADE,
    uniforms: { uGold: glow },
    shells: SHELLS,
    water: { ripple: 0.05, scale: 0.05, flow: [0.02, 0], reflect: 0.75 },
    seed: 87,
  });
  const burst = new MidnightBurst(scene, context);
  const seeds = Float32Array.from([0, 0.5, 0.5, 1, 0.3, 0.2, 0.2, 0.4, 0.5, 0.85, 0.1, 0.5, 0.2, 0.62, 0.9, 0.25, 0.7, 0.3, 0.7, 0.3]);
  const flock = new Flock({ assets: context.assets, seeds, motion: CROSSING, uniforms, order: 15 });
  scene.add(flock);
  const { plate } = scene;
  const distance = plate.spec.wall * 0.5;
  scene.onLayout((view) => {
    const reach = view.portrait ? 0.3 : 0.62;
    uniforms.uFrom.value = plate.place(0.45 - reach, 0.34, distance);
    uniforms.uTo.value = plate.place(0.45 + reach, 0.12, distance);
    uniforms.uScale.value = plate.spec.lens.height * distance * (view.portrait ? 0.06 : 0.075);
  });
  scene.onFrame = (t, view) => {
    burst.update(t, view);
    glow.value = MidnightBurst.light(t, view.calm);
  };
  return scene;
};
