import { Vector2 } from 'three';
import { CameraPath } from '../engine/cameraPath';
import { seeded } from '../engine/instances';
import { PhotoScene } from '../engine/photoScene';
import { Random } from '../engine/random';
import type { SceneFactory } from '../engine/scene';
import { Sprites } from '../engine/sprites';
import { ramp } from '../timeline/easing';
import { digitAttributes, digitRig } from './digitRig';
import { MOTION } from './motion';
import { NIGHT } from './night';

const DISTANCE = 600;
/** Đỉnh và chân tháp trên ảnh nền. */
const SPIRE = new Vector2(0.661, 0.168);
const FOOT = 0.6;
const GRAINS = 4200;
const TRAIL = 3000;

const path = new CameraPath(
  {
    cx: [[78.5, 0.5], [79.5, 0.6], [80.5, 0.642], [82.4, 0.642]],
    cy: [[78.5, 0.62], [79.3, 0.5], [80.5, 0.198], [81.4, 0.188], [82.4, 0.1]],
    span: [[78.5, 0.7], [79.3, 0.7], [80.5, 0.6], [82.4, 0.56]],
    x: [[78.5, -16], [82.4, 6]],
    y: [[78.5, -5], [82.4, 5]],
  },
  {
    cx: [[78.5, 0.6], [80.5, 0.661], [82.4, 0.661]],
    cy: [[78.5, 0.5], [80.5, 0.27], [82.4, 0.2]],
    span: [[78.5, 0.9], [80.5, 1.04], [82.4, 1]],
  },
  80.75,
);

const GRADE = /* glsl */ `
uniform float uPulse;
uniform vec2 uSpire;
vec3 grade(vec3 color, vec2 uv, vec3 mask) {
  float l = luma(color), sky = (1. - mask.r) * (1. - smoothstep(.56, .62, uv.y));
  vec3 c = color * mix(vec3(.75, .78, 1.05), vec3(1.12, 1.04, 1.), smoothstep(.03, .3, l));
  vec3 heaven = mix(vec3(.022, .02, .062), vec3(.0045, .0065, .022), 1. - smoothstep(-.35, .55, skyUv.y));
  heaven += starfield(skyUv, 1.5, .03) * .75 * (1. - smoothstep(.1, .45, skyUv.y));
  c = mix(c, heaven, sky);
  // Tháp sáng lên theo dòng hạt, ánh hồng loang quanh đỉnh.
  float tower = exp(-sq((uv.x - uSpire.x) / .022));
  c += color * vec3(1.5, .7, 1.3) * tower * mask.r * uPulse;
  vec2 d = (skyUv - uSpire) * vec2(1.5, 1.);
  c += vec3(.085, .016, .055) * uPulse * exp(-dot(d, d) * 26.) * mix(1., .4, mask.r);
  c += (color * .6 + vec3(.01, .003, .007)) * vec3(1., .45, .8) * uPulse * mask.b * exp(-sq((uv.x - uSpire.x) / .06)) * 1.4;
  return c;
}
`;

/** Đường xoắn quanh tháp, từ chân lên đỉnh. */
const HELIX = /* glsl */ `
uniform vec3 uBase, uTop;
const float START = 78.95, CLIMB = 1.2;
float turned(float s) { return 2.2 + s * 14.2; }
vec3 helix(float s, float swing) {
  float angle = turned(s), radius = distance(uBase, uTop) * mix(.3, .035, pow(s, .8)) * swing;
  return mix(uBase, uTop, pow(s, .92)) + vec3(sin(angle), 0., cos(angle)) * radius;
}
`;

/** Dòng hạt quấn quanh tháp; mỗi lớp chỉ vẽ nửa trước hoặc nửa sau để tháp che đúng chỗ. */
const STREAM = /* glsl */ `
uniform float uFront;
Dot particle(float t) {
  vec4 r = aSeed;
  float s = r.x, age = t - START - s * CLIMB;
  if (age < 0. || age > 2.6) return NONE;
  if ((cos(turned(s)) > 0. ? 1. : -1.) != uFront) return NONE;
  float unit = distance(uBase, uTop);
  vec3 p = helix(s, 1. + (r.y - .5) * .14 * (1. + age)) + (r.yzw - .5) * unit * (.012 + .05 * age * r.w);
  p.y -= age * age * unit * .012;
  float fresh = exp(-age * 5.), glow = exp(-age * 1.1) * (.5 + .7 * r.z) + fresh * 1.4;
  vec3 color = mix(vec3(1.5, .4, .85), vec3(1.4, 1.2, 1.35), max(fresh, step(.62, r.w)));
  return Dot(p, unit * mix(.0034, .0078, r.w * r.w) * (1. + fresh), vec4(color * glow, 0.));
}
`;

const GRAIN = /* glsl */ `
uniform vec3 uTop;
Dot particle(float t) {
  vec4 r = aSeed, q = aSeedB;
  float leave = 79.72 + aPoint.w * .5 + q.x * .12, s = clamp((t - leave) / .42, 0., 1.), e = ease(s);
  if (t < leave) return NONE;
  vec3 goal = uOrigin + aPoint.xyz * uScale;
  vec3 p = curve(uTop, uTop + vec3((q.y - .5) * .5, .2, .2) * uScale, goal + vec3((q.z - .5) * .5, -.12, .1) * uScale, goal, e);
  float settled = smoothstep(.85, 1., s);
  p += breeze(r, t * 2.) * uScale * mix(.05, .006, settled);
  vec3 color = mix(vec3(1.35, 1.25, 1.35), vec3(1.6, .34, .85), aRim) * (.55 + .7 * vnoise(vec2(aPoint.y * 12. - t * 5., r.x * 30.)));
  float size = uScale * mix(.0055, .0105, q.w);
  // Số thắt lại thành vành sáng, nối sang số 0.
  float b = t - 81.36 - r.w * .16 - (.5 - aPoint.y) * .12;
  if (b > 0.) {
    float k = ease(b / .5), a = r.x * 6.28318 + b * 5.;
    p = mix(p, uOrigin + vec3(cos(a) * .36, sin(a) * .44, .12 * sin(a)) * uScale * (1. + (r.y - .5) * .24), k);
    color = mix(color, vec3(1.4, .75, 1.), k);
  }
  return Dot(p, size, vec4(color, .5) * smoothstep(0., .1, s));
}
`;

/** Ngôi sao dẫn đường ở đầu dòng hạt, sau đó đậu trên đỉnh số. */
const STAR = /* glsl */ `
Dot particle(float t) {
  float s = (t - START) / CLIMB;
  if (s < 0. || t > 81.7) return NONE;
  vec3 crown = uOrigin + vec3(.01, .5, .02) * uScale;
  vec3 p = s < 1. ? helix(s, 1.) : mix(uTop, crown, ease((t - START - CLIMB) / .35));
  float power = smoothstep(0., .1, s) * (1. - smoothstep(81.4, 81.7, t)) * (.85 + .15 * sin(t * 19.));
  return Dot(p, uScale * mix(.09, .16, smoothstep(80.2, 80.6, t)), vec4(vec3(1.5, 1.1, 1.35) * power, 0.));
}
`;
const STAR_SHADE = /* glsl */ `
vec4 shade(vec2 p, float d) {
  float core = exp(-d * d * 60.) * 2.2, halo = pow(max(1. - d, 0.), 3.) * .22;
  float ray = exp(-abs(p.y) * 46.) * pow(max(1. - abs(p.x), 0.), 3.) + exp(-abs(p.x) * 46.) * pow(max(1. - abs(p.y), 0.), 3.) * .7;
  return vec4(vColor.rgb * (core + ray * .55) + vColor.rgb * vec3(1., .3, .6) * halo, 0.);
}
`;

/** Số 1 • TP. Hồ Chí Minh: dòng sáng quấn quanh tháp rồi dựng thành số trên đỉnh. */
export const createTower: SceneFactory = (context) => {
  const random = new Random(101);
  const pulse = { value: 0 };
  const scene = new PhotoScene(context, {
    plate: 'tp-hcm',
    path,
    grade: NIGHT + GRADE,
    uniforms: { uPulse: pulse, uSpire: { value: SPIRE } },
    water: { ripple: 0.08, scale: 0.12, flow: [0.02, 0], reflect: 0.8 },
    bloom: 1.3,
  });
  const { plate } = scene;
  const rig = digitRig(scene, '1', DISTANCE);
  const uniforms = { ...rig, uTop: { value: plate.place(SPIRE.x, SPIRE.y, DISTANCE) }, uBase: { value: plate.place(SPIRE.x, FOOT, DISTANCE) } };
  const seeds = random.seeds(TRAIL);
  const stream = (front: 1 | -1, order: number): Sprites =>
    new Sprites({
      count: TRAIL,
      attributes: { aSeed: { size: 4, array: seeds } },
      motion: HELIX + STREAM,
      uniforms: { ...uniforms, uFront: { value: front } },
      order,
      reflected: true,
    });
  const attributes = digitAttributes('1', GRAINS, random, {
    halfWidth: 0.05,
    depth: 0.012,
    across: (r) => r.normal() * 0.3,
    outline: { lanes: [0.92], share: 0.5 },
  });
  scene.add(
    stream(-1, 15),
    stream(1, 35),
    new Sprites({ count: GRAINS, attributes, motion: MOTION + GRAIN, uniforms, order: 40 }),
    new Sprites({
      count: 1,
      attributes: seeded(random, 1, 'aSeed'),
      motion: MOTION + HELIX + STAR,
      shade: STAR_SHADE,
      uniforms,
      order: 45,
      shutter: 0,
    }),
  );
  scene.onLayout(() => {
    // Chữ số luôn đứng trên đỉnh tháp ở mọi tỉ lệ màn hình.
    const { x, y } = uniforms.uTop.value;
    rig.uOrigin.value.setX(x).setY(y + rig.uScale.value / 2);
  });
  scene.onFrame = (t) => {
    pulse.value = ramp(79, 80.2, t) * (1 - ramp(81.4, 82, t));
  };
  return scene;
};
