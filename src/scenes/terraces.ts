import { CameraPath } from '../engine/cameraPath';
import { seeded } from '../engine/instances';
import { PhotoScene } from '../engine/photoScene';
import { Random } from '../engine/random';
import type { SceneFactory } from '../engine/scene';
import { Petals } from '../fx/petals';
import { holdMiddle } from './anchors';
import { digitAttributes, digitRig } from './digitRig';
import { MOTION } from './motion';

const DISTANCE = 46;
const FORMING = 2700;
const DRIFTING = 420;

const path = new CameraPath(
  {
    cx: [[7, 0.36], [10.5, 0.42], [13.5, 0.46], [17, 0.47]],
    cy: [[7, 0.66], [9.6, 0.58], [11.6, 0.485], [13.5, 0.46], [17, 0.43]],
    span: [[7, 0.5], [9.6, 0.68], [11.6, 0.82], [13.5, 0.86], [17, 0.9]],
    x: [[7, -20], [12, -4], [17, 4]],
    y: [[7, -22], [12, -4], [17, 6]],
    forward: [[7, 0], [12, 14], [17, 30]],
    roll: [[7, 0.05], [11, 0.012], [14, 0], [17, -0.012]],
  },
  { cx: [[7, 0.3], [11, 0.4], [17, 0.46]] },
  holdMiddle('10'),
  1,
);

/** Nắng cuối chiều: xanh dịu, sương mỏng ở thung lũng xa. */
const GRADE = /* glsl */ `
vec3 grade(vec3 color, vec2 uv, vec3 mask) {
  vec3 c = saturation(color, .74) * vec3(1.03, .97, .93);
  c = mix(c, c * c * 1.35, .35);
  float drift = fbm(vec2(uv.x * 3.2 - uTime * .035, uv.y * 7. + uTime * .012));
  float haze = (1. - smoothstep(-.1, .5, uv.y)) * .5 + (1. - smoothstep(.0, .34, uv.y + (drift - .5) * .3)) * .5;
  return mix(c, vec3(.6, .53, .55), haze * (1. - mask.r));
}
`;

/** Hai luồng cánh đào từ hai sườn núi, lùa sát ruộng rồi cuộn lên thành số. */
const FORMATION = /* glsl */ `
Leaf flight(float t) {
  vec4 r = aSeed, q = aSeedB;
  float spin = (r.x - .5) * 3.4 + sign(r.x - .5) * 1.1, side = r.x < .5 ? -1. : 1.;
  vec3 axis = normalize(r.yzw - .5 + vec3(.001)), target = uOrigin + aPoint.xyz * uScale;
  float size = uScale * mix(.036, .062, q.x), begin = 8.9 + r.y * 1.35 + aPoint.w * .3, s = clamp((t - begin) / (2. + r.z * .35), 0., 1.);
  vec3 start = uOrigin + uScale * vec3(side * mix(1.7, 2.9, q.y), mix(-1.9, -.7, q.z), mix(-1.2, .9, q.w));
  vec3 lift = uOrigin + uScale * vec3(side * mix(.5, 1.5, q.w), mix(-1.7, -1.05, r.w), mix(-1.6, -.4, q.x));
  vec3 sweep = uOrigin + uScale * vec3(-side * mix(.1, 1.2, q.w), mix(-1.1, -.35, q.y), (r.w - .5) * 1.6);
  vec3 p = curve(start, lift, sweep, target, ease(s)), gust = breeze(r, t);
  p += gust * uScale * (.34 * smoothstep(0., .25, s) * (1. - smoothstep(.72, 1., s)) + .018);
  p.x += sin(t * 1.4 + target.y * .4) * uScale * .006;
  // Bung về phía máy: mỗi cánh nhắm một điểm quanh ống kính rồi bay qua.
  float b = max(t - 14.62 - r.z * .42 - .1 * length(aPoint.xy), 0.);
  if (b > 0.) {
    vec3 aim = uCameraAt + vec3((q.y - .5) * 7., (q.z - .5) * 4.6, 2.) + vec3(aPoint.xy * 5., 0.);
    p += (aim - target) * (.16 * b + .74 * b * b) + gust * uScale * .35 * min(b * 2., 1.);
    size *= mix(1., .42, smoothstep(.0, 1.1, b));
  }
  float settle = mix(1., .22, smoothstep(.8, 1., s)) + min(b * 1.6, 1.4);
  float angle = r.w * 40. + spin * (min(t, begin + 2.) * 1.7 + max(t - begin - 2., 0.) * .45) + settle * sin(t * 1.8 + r.x * 30.) * .5 + b * b * spin * 2.;
  return Leaf(p, size, axis, angle, mix(.35, .8, r.y), smoothstep(0., .08, s), q.w, mix(.9, 1.1, r.x));
}
`;

/** Cánh lẻ bay theo gió, lặp trong một khối quanh trục nhìn. */
const DRIFT = /* glsl */ `
Leaf flight(float t) {
  vec4 r = aSeed, q = aSeedB;
  float k = fract(r.x + t / 9.), spin = (r.x - .5) * 3.4 + sign(r.x - .5) * 1.1;
  vec3 p = vec3(mix(-46., 46., fract(q.y + k * .55)), 100. + mix(30., -34., fract(q.z + k * .8)), uCameraAt.z - mix(9., 78., r.w));
  p.xy += vec2(sin(t * 1.3 + r.y * 20.) * 1.6, sin(t * 1.9 + r.z * 20.) * .9);
  float shown = smoothstep(8.8, 10.4, t) * smoothstep(0., .1, k) * (1. - smoothstep(.9, 1., k));
  return Leaf(p, uScale * mix(.04, .068, q.x), normalize(r.yzw - .5 + vec3(.001)), t * spin + r.y * 40., .5, shown, q.w, 1.);
}
`;

/** Số 10 • Mù Cang Chải: cánh đào từ hai sườn núi tụ thành số rồi bung sát máy. */
export const createTerraces: SceneFactory = (context) => {
  const random = new Random(1010);
  const scene = new PhotoScene(context, { plate: 'mu-cang-chai', path, grade: GRADE });
  const uniforms = digitRig(scene, '10', DISTANCE);
  const look = { assets: context.assets, uniforms, light: [0.55, 0.75, 0.5], sun: [1.5, 1.34, 1.24], sky: [0.74, 0.7, 0.74], focus: DISTANCE } as const;
  return scene.add(
    new Petals({
      ...look,
      count: DRIFTING,
      attributes: seeded(random, DRIFTING, 'aSeed', 'aSeedB'),
      flight: MOTION + DRIFT,
      order: 38,
    }),
    new Petals({
      ...look,
      count: FORMING,
      attributes: digitAttributes('10', FORMING, random, { halfWidth: 0.082, spacing: 0.17, depth: 0.07 }),
      flight: MOTION + FORMATION,
      order: 40,
    }),
  );
};
