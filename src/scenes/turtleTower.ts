import { CameraPath } from '../engine/cameraPath';
import { seeded } from '../engine/instances';
import { PhotoScene } from '../engine/photoScene';
import type { CardSpec } from '../engine/plate';
import { Random } from '../engine/random';
import type { SceneFactory } from '../engine/scene';
import { Sprites } from '../engine/sprites';
import { Flock } from '../fx/flock';
import { ramp } from '../timeline/easing';
import { digitAttributes, digitRig } from './digitRig';
import { MOTION } from './motion';

const DISTANCE = 44;
/** Đỉnh Tháp Rùa trên ảnh nền. */
const SPIRE = [0.467, 0.356] as const;
const GRAINS = 3600;
const DUST = 360;

const path = new CameraPath(
  {
    cx: [[15.4, 0.6], [18.4, 0.53], [21.4, 0.482], [24.5, 0.47]],
    cy: [[15.4, 0.42], [18.4, 0.36], [21.4, 0.268], [24.5, 0.16]],
    span: [[15.4, 0.62], [18.4, 0.66], [21.4, 0.7], [24.5, 0.72]],
    x: [[15.4, 0.7], [18.4, 0.1], [21.4, 0], [24.5, -1.5]],
    y: [[15.4, -0.4], [21.4, 0.2], [24.5, 2.4]],
    forward: [[15.4, 0], [17.6, 1.1], [19.4, 2.7], [21.4, 6], [24.5, 14]],
  },
  {
    cx: [[15.4, 0.56], [18.4, 0.5], [21.4, 0.47], [24.5, 0.47]],
    cy: [[15.4, 0.42], [18.4, 0.34], [21.4, 0.24], [24.5, 0.16]],
    span: [[15.4, 0.8], [21.4, 0.98], [24.5, 1]],
  },
  21.4,
  0.8,
);

const GRADE = /* glsl */ `
uniform float uWarm;
/** Màu trời chiều theo độ cao: xanh lam phía trên, hồng đào sát chân trời. */
vec3 dusk(float h) {
  vec3 c = mix(vec3(.86, .46, .4), vec3(.52, .36, .52), smoothstep(0., .22, h));
  return mix(c, vec3(.085, .17, .43), smoothstep(.1, .66, h));
}
vec3 grade(vec3 color, vec2 uv, vec3 mask) {
  float l = luma(color);
  // Ảnh gốc nhuộm vàng: bỏ sắc vàng, giữ độ sáng tối rồi trả lại màu trời và cây.
  vec3 gray = mix(vec3(l), color, .22);
  float sky = smoothstep(.3, .62, l) * (1. - smoothstep(.36, .44, uv.y)) * (1. - mask.r) * (1. - mask.g);
  sky = max(sky, (1. - smoothstep(.2, .3, uv.y)) * smoothstep(.12, .3, l) * (1. - mask.g));
  float drift = fbm(vec2(skyUv.x * 2.2 - uTime * .012, skyUv.y * 9.)), wisp = smoothstep(.52, .82, drift) * (1. - smoothstep(.1, .5, skyUv.y));
  vec3 heaven = dusk((.44 - skyUv.y) * 1.25) * (.8 + .22 * l) + vec3(.3, .15, .17) * wisp * .5;
  vec3 water = dusk((uv.y - .56) * 1.5) * vec3(.68, .72, 1.02) * (.05 + 1.05 * smoothstep(.02, .75, l)) * .82;
  vec3 land = gray * vec3(.66, .5, .56) + vec3(.012, .01, .022);
  land = mix(land, color * vec3(.6, .66, .5), .25);
  // Nắng muộn chạm mặt phải của tháp và mái nhà.
  land += gray * vec3(.6, .28, .16) * smoothstep(.12, .5, l) * .6;
  vec3 tower = gray * vec3(1.15, .84, .78) + vec3(.014, .012, .022) + color * vec3(1.1, .7, .36) * uWarm;
  vec3 c = mix(mix(land, water, mask.b), tower, mask.r);
  c = mix(c, heaven, sky);
  c = mix(c, vec3(.008, .009, .016) + gray * vec3(.1, .09, .14), mask.g);
  float mist = exp(-sq((uv.y - .52) / .05)) * (1. - mask.r) * (1. - mask.g);
  return c + vec3(.1, .055, .07) * mist * (.5 + .5 * fbm(vec2(uv.x * 5. + uTime * .03, uv.y * 16.)));
}
`;

const GRAIN = /* glsl */ `
/** Hai luồng cuộn quanh trục Tháp Rùa, thu dần bán kính rồi bay lên. */
vec3 orbit(vec4 r, vec4 q, float t) {
  float side = r.x < .5 ? -1. : 1., s = (t - 16.9 - r.y * 1.1) / 3.2;
  float angle = side * (1.35 + s * 5.2) + (q.x - .5) * .5, radius = mix(2.5, .34, ease(s)) * mix(.88, 1.12, q.y);
  return vec3(sin(angle) * radius, mix(-.72, .42, ease(s * .95)) + (q.z - .5) * .2 + .07 * sin(t * 2. + q.w * 6.), cos(angle) * radius * .8);
}
Dot particle(float t) {
  vec4 r = aSeed, q = aSeedB;
  float arrive = 19.35 + aPoint.w * .95 + r.z * .2, s = (t - arrive + 1.05) / 1.05;
  float shown = smoothstep(0., .5, t - 16.9 - r.y * 1.1);
  if (shown <= 0.) return NONE;
  vec3 goal = aPoint.xyz + breeze(r, t * 1.1) * .012;
  vec3 at = mix(orbit(r, q, t), goal, ease(s));
  vec3 p = uOrigin + at * uScale;
  float settled = smoothstep(.85, 1., s);
  float shine = .5 + .5 * sin(t * mix(3., 7., q.y) + q.w * 40.);
  vec3 color = mix(vec3(1.5, 1.02, .42), vec3(1.6, 1.36, .92), q.x) * mix(.75, .6 + .7 * shine, settled);
  float size = uScale * mix(.0056, .0118, q.z * q.z) * mix(1.15, 1., settled);
  // Số tan thành bụi rơi xuống mặt hồ.
  float b = t - 22.38 - r.w * .55 - (.5 - aPoint.y) * .25;
  if (b > 0.) {
    p += (breeze(q, t * .8) * vec3(1.6, .4, 1.) * b * .5 - vec3(0., .16 * b + .2 * b * b, 0.)) * uScale;
    shown *= exp(-b * .9);
    p.y = max(p.y, .02);
  }
  return Dot(p, size, vec4(color, .9) * shown);
}
`;

/** Bụi sáng lẻ quanh số và trên mặt hồ. */
const LOOSE = /* glsl */ `
Dot particle(float t) {
  vec4 r = aSeed;
  float life = mix(3., 6., r.x), k = fract(t / life + r.y);
  vec3 p = uOrigin + vec3((r.z - .5) * 1.7 + sin(t * .7 + r.w * 20.) * .06, mix(-.62, .7, r.w) + k * .24, (r.x - .5) * .8) * uScale;
  float shown = smoothstep(17.4, 19., t) * (1. - smoothstep(23., 24., t)) * smoothstep(0., .2, k) * (1. - smoothstep(.6, 1., k));
  return Dot(p, uScale * mix(.003, .0075, r.z * r.z), vec4(vec3(1.35, 1.1, .72) * shown * (.4 + .6 * abs(sin(t * 2.4 + r.w * 30.))), 0.));
}
`;

/** Đàn chim xa cất cánh khi luồng sáng lướt qua. */
const BIRDS = /* glsl */ `
uniform vec3 uNest;
uniform float uSpan;
Bird fly(float t) {
  float s = t - 17.1 - aSeed.x * .9;
  vec3 ahead = normalize(vec3(.9 + aSeed.y * .3, .32 + .25 * cos(s * .8 + aSeed.z * 6.), -.35));
  vec3 p = uNest + (ahead * s * .19 + vec3(aSeed.y * .22, .05 * sin(s * 1.4 + aSeed.w * 6.), 0.)) * uSpan;
  float shown = smoothstep(0., .4, s) * (1. - smoothstep(5., 6.5, s));
  float size = uSpan * mix(.012, .019, aSeed.w), flap = sin(t * 9. + aSeed.z * 30.) * .9;
  return Bird(p, ahead, vec3(-ahead.y, ahead.x, .5), size, flap, vec4(.05, .045, .08, shown), vec4(.03, .028, .05, shown));
}
`;

/** Số 9 • Hà Nội: hai luồng sáng cuộn quanh trục Tháp Rùa rồi viết thành số trên hồ Gươm. */
export const createTurtleTower: SceneFactory = (context) => {
  const random = new Random(909);
  const warm = { value: 0 };
  const scene = new PhotoScene(context, {
    plate: 'ho-guom',
    path,
    grade: GRADE,
    uniforms: { uWarm: warm },
    water: { ripple: 0.05, scale: 0.6, flow: [0.015, 0], reflect: 0.85 },
    bloom: 1.05,
  });
  const uniforms = digitRig(scene, '9', DISTANCE);
  const spire = scene.plate.place(...SPIRE, (scene.plate.spec.cards[0] as CardSpec).distance);
  scene.onLayout(() => {
    // Màn hình siêu rộng đẩy tháp lên cao, số phải nhường chỗ để đuôi không chạm đỉnh tháp.
    const { position } = scene.camera;
    const tip = position.y + ((spire.y - position.y) * DISTANCE) / (position.z - spire.z);
    const { uOrigin, uScale } = uniforms;
    uOrigin.value.y = Math.max(uOrigin.value.y, tip + uScale.value * 0.55);
  });
  const nest = { uNest: { value: scene.plate.place(0.5, 0.43, 90) }, uSpan: { value: scene.plate.spec.lens.height * 90 } };
  const flock = new Flock({ assets: context.assets, seeds: random.seeds(9), motion: BIRDS, uniforms: nest, order: 16 });
  scene.add(
    flock,
    new Sprites({
      count: GRAINS,
      attributes: digitAttributes('9', GRAINS, random, {
        halfWidth: 0.052,
        depth: 0.03,
        // Hai đường viền mảnh và một dải hạt thưa ở giữa.
        across: (r) => (r.next() < 0.72 ? (r.next() < 0.5 ? -0.8 : 0.8) + r.normal() * 0.17 : r.range(-0.6, 0.6)),
      }),
      motion: MOTION + GRAIN,
      uniforms,
      order: 40,
      reflected: true,
    }),
    new Sprites({ count: DUST, attributes: seeded(random, DUST, 'aSeed'), motion: MOTION + LOOSE, uniforms, order: 42, reflected: true }),
  );
  scene.onFrame = (t) => {
    warm.value = 0.55 * ramp(18.2, 20.2, t) * (1 - ramp(22.4, 23.6, t));
  };
  return scene;
};
