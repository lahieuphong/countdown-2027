import { Vector2, Vector3 } from 'three';
import { CameraPath } from '../engine/cameraPath';
import { seeded } from '../engine/instances';
import { PhotoScene } from '../engine/photoScene';
import { Random } from '../engine/random';
import type { SceneFactory } from '../engine/scene';
import { Sprites } from '../engine/sprites';
import { Cutouts, cutoutAspect } from '../fx/cutouts';
import { ramp } from '../timeline/easing';
import { holdMiddle } from './anchors';
import { digitAttributes, digitRig } from './digitRig';
import { MOTION } from './motion';
import { NIGHT } from './night';

const DISTANCE = 520;
const LANTERNS = 156;
const DISTANT = 90;
const SPARKS = 420;
/** Vị trí trăng trên ảnh nền, luôn nằm bên trái chữ số. */
const MOON = { wide: [0.4, 0.14], tall: [0.312, 0.05] } as const;
/** Cự ly của biểu tượng con thuyền và chỗ đứng của nó theo bề ngang màn hình, luôn tránh chữ số. */
const MONUMENT = { distance: 100, wide: 0.165, tall: 0.2 } as const;

const path = new CameraPath(
  {
    cx: [[69.6, 0.6], [73, 0.54], [76.4, 0.5], [79.5, 0.51]],
    cy: [[69.6, 0.5], [73, 0.42], [76.4, 0.337], [78.4, 0.33], [79.5, 0.2]],
    span: [[69.6, 0.5], [73, 0.64], [76.4, 0.73], [79.5, 0.7]],
    x: [[69.6, 14], [76.4, 0], [79.5, -3]],
    y: [[69.6, -9], [73, -4], [76.4, 0], [79.5, 3]],
    forward: [[69.6, 0], [76.4, 8], [79.5, 12]],
  },
  {
    cx: [[69.6, 0.2], [71.6, 0.22], [76.4, 0.44], [79.5, 0.44]],
    x: [[69.6, 0], [79.5, 0]],
    cy: [[69.6, 0.46], [76.4, 0.3], [79.5, 0.2]],
    span: [[69.6, 0.8], [76.4, 1.02], [79.5, 1]],
  },
  77.25,
  0.65,
);

const GRADE = /* glsl */ `
uniform vec2 uMoon;
uniform float uWarm;
vec3 grade(vec3 color, vec2 uv, vec3 mask) {
  float l = luma(color), aspect = 1.333;
  float sky = 1. - smoothstep(.403, .409, uv.y), sea = max(mask.b, 1. - smoothstep(.43, .44, uv.y)) * (1. - sky);
  vec2 d = (skyUv - uMoon) * vec2(aspect, 1.);
  float r = length(d), veil = smoothstep(.28, .7, l);
  vec3 heaven = nightSky(color, (.4 - skyUv.y) / .75, vec3(.009, .017, .054), vec3(.03, .062, .13), .55);
  heaven += starfield(skyUv, aspect, .035) * (1. - smoothstep(.0, .34, skyUv.y)) * smoothstep(.1, .35, r);
  // Trăng làm sáng mây ở gần nó.
  heaven += vec3(.3, .38, .55) * (exp(-r * 9.) * .5 + exp(-r * 34.) * .7) * (.45 + .8 * veil);
  vec3 water = vec3(.011, .03, .066) * (.4 + .9 * l) * mix(1.5, .8, smoothstep(.406, .56, uv.y));
  float down = max(uv.y - .406, 0.);
  float path = exp(-sq((uv.x - uMoon.x) / (.012 + down * .32)));
  float wave = vnoise(vec2(uv.x * 190. + uTime * .6, uv.y * 900. - uTime * 3.)) * vnoise(vec2(uv.x * 70. - uTime * .4, uv.y * 420. + uTime * 1.7));
  water += vec3(.55, .68, .9) * path * smoothstep(.2, .55, wave) * .9;
  vec3 land = nightLand(color, vec3(.05, .078, .115)) * mix(1., .5, smoothstep(.25, .6, l)) + vec3(.002, .004, .006);
  // Đèn trên đường ra biển và mái nhà vọng cảnh.
  land += color * vec3(1.1, .66, .32) * (glowAt(uv, vec2(.645, .553), .05, aspect) + .5 * glowAt(uv, vec2(.2, .6), .09, aspect));
  land += color * vec3(.2, .08, .03) * uWarm * (1. - smoothstep(.5, .95, uv.y)) * (.4 + .6 * exp(-sq((uv.x - .62) / .3)));
  vec3 c = mix(land, water, sea);
  c = mix(c, heaven, sky);
  float mist = exp(-sq((uv.y - .41) / .02));
  return c + vec3(.02, .035, .06) * mist * .7;
}
`;

const PAPER = /* glsl */ `
/** Đèn trời: thân giấy loe dần lên đỉnh tròn, bấc cháy ở miệng dưới. */
vec4 shade(vec2 p, float d) {
  float half_ = mix(.4, .56, smoothstep(-.7, .45, p.y)), dome = clamp((p.y - .3) / .46, 0., 1.);
  half_ *= sqrt(max(1. - dome * dome, 0.));
  float body = (1. - smoothstep(-.04, .05, abs(p.x) - half_)) * smoothstep(-.76, -.68, p.y);
  float x = p.x / max(half_, .02), light = mix(1., .34, smoothstep(-.55, .75, p.y)) * (1. - .4 * x * x);
  vec3 paper = mix(vec3(.9, .15, .02), vec3(1.55, .72, .17), light) * (.35 + .95 * light);
  paper *= 1. - .16 * (1. - smoothstep(.0, .09, abs(abs(x) - .48)));
  vec2 f = (p - vec2(0., -.6)) * vec2(3., 3.4);
  paper += vec3(1.5, 1.05, .45) * exp(-dot(f, f));
  float halo = pow(max(1. - d, 0.), 2.4) * .2;
  return vec4((paper * body + vec3(1.2, .45, .1) * halo * (1. - body)) * vColor.rgb, body * vColor.a) * min(vColor.a * 4., 1.);
}
`;

const RISING = /* glsl */ `
uniform vec3 uSea;
Dot particle(float t) {
  vec4 r = aSeed, q = aSeedB;
  float leave = 72.1 + aPoint.w * 1.5 + q.x * .8, s = clamp((t - leave) / 2.35, 0., 1.), e = ease(s);
  float side = r.x < .72 ? -1. : 1.;
  // Đèn thả từ mặt biển, gặp gió rồi cuộn thành một dải trước khi vào chỗ.
  vec3 home = uSea + vec3(side * mix(.4, 2.1, r.y), -.02 + .05 * r.z, (r.w - .5) * .6) * uScale;
  home.y += max(t - 70.4 - q.y * 1.6, 0.) * uScale * .03;
  vec3 goal = uOrigin + aPoint.xyz * uScale;
  vec3 lift = home + vec3(side * -.35, .42 + .2 * q.z, 0.) * uScale, turn = goal + vec3(.55 + q.w * .2, -.35 + q.y * .5, .2) * uScale;
  vec3 p = curve(home, lift, turn, goal, e);
  float settled = smoothstep(.9, 1., s);
  p += breeze(r, t * .55) * uScale * mix(.05, .014, settled);
  float size = uScale * mix(.046, .06, q.z) * mix(.55, 1., e);
  float shown = smoothstep(70.4, 71.6, t - q.y * 1.3);
  float b = max(t - 78.42 - q.w * .4, 0.);
  p += (vec3((q.x - .5) * 1.1, .5 + .5 * q.y, .5) * b * b * .8 + breeze(q, t) * b * .3) * uScale;
  float glow = mix(.82, 1.12, r.w) * (.94 + .06 * sin(t * 6. + r.y * 40.));
  return Dot(p, size, vec4(vec3(glow), shown));
}
`;

const FAR = /* glsl */ `
uniform vec3 uSea;
Dot particle(float t) {
  vec4 r = aSeed;
  float climb = (t - 70.) * mix(.012, .035, r.w);
  vec3 p = uSea + vec3((r.x - .5) * 5.2, mix(.0, .34, r.y * r.y) + climb, -.4 - r.z) * uScale + breeze(r, t * .4) * uScale * .05;
  return Dot(p, uScale * mix(.009, .024, r.z * r.z), vec4(vec3(.95), smoothstep(70., 71.5, t - r.x)));
}
`;

const SPARK = /* glsl */ `
Dot particle(float t) {
  vec4 r = aSeed;
  float life = mix(1.6, 3.4, r.x), k = fract(t / life + r.y), shown = smoothstep(74.6, 76., t) * (1. - smoothstep(78.6, 79.4, t));
  vec3 p = uOrigin + vec3((r.z - .5) * 1.1, mix(-.55, .55, r.w) + k * .22, 0.) * uScale + breeze(r, t) * uScale * .12;
  return Dot(p, uScale * mix(.0035, .0085, r.w), vec4(vec3(1.5, .62, .2) * shown * smoothstep(0., .15, k) * (1. - smoothstep(.5, 1., k)), 0.));
}
`;

/** Đĩa trăng và biểu tượng mũi Cà Mau: mỗi thứ là một tấm cắt từ ảnh thật. */
const DISC = /* glsl */ `
uniform vec3 uAt;
uniform float uSize;
Card card(float t) { return Card(uAt, vec3(uSize, 0., 0.), vec3(0., uSize / ${cutoutAspect('trang').toFixed(4)}, 0.), 0., vec4(1.)); }
`;
const SAIL_LIGHT = /* glsl */ `
vec4 paint(vec3 photo, float alpha, vec2 uv, vec4 tint) {
  float up = smoothstep(.05, 1., uv.y);
  vec3 c = photo * vec3(.16, .2, .3) + photo * vec3(1.15, .8, .5) * up * up * 1.05;
  // Chân đài khuất dần vào rừng đước.
  alpha *= 1. - smoothstep(.9, 1., uv.y);
  return vec4(c, 1.) * alpha;
}
`;

/** Số 2 • Mũi Cà Mau: đèn trời dâng khỏi mặt biển, xếp thành số bên trăng. */
export const createCape: SceneFactory = (context) => {
  const random = new Random(202);
  const warm = { value: 0 };
  const moonUv = { value: new Vector2() };
  const moonAt = { value: new Vector3() };
  const scene = new PhotoScene(context, {
    plate: 'ca-mau-bien',
    path,
    grade: NIGHT + GRADE,
    uniforms: { uMoon: moonUv, uWarm: warm },
    water: { ripple: 0.12, scale: 0.05, flow: [0.02, 0.01], reflect: 1 },
    bloom: 1.2,
  });
  const { assets } = context;
  const { plate } = scene;
  const { height } = plate.spec.lens;
  const rig = digitRig(scene, '2', DISTANCE);
  const uniforms = { ...rig, uSea: { value: new Vector3() } };
  const beyond = plate.spec.wall * 0.95;
  const moon = new Cutouts({
    assets,
    id: 'trang',
    count: 1,
    motion: DISC,
    paint: 'vec4 paint(vec3 photo, float alpha, vec2 uv, vec4 tint) { return vec4((photo * 1.9 + .32) * vec3(.95, 1., 1.06), 1.) * alpha; }',
    uniforms: { uAt: moonAt, uSize: { value: 0.026 * height * beyond } },
    order: 5,
  });
  const monumentAt = { value: new Vector3() };
  const sailHeight = 0.2 * height * MONUMENT.distance;
  const monument = new Cutouts({
    assets,
    id: 'tuong-dai-ca-mau',
    count: 1,
    motion: /* glsl */ `
uniform vec3 uAt;
uniform vec2 uHalf;
Card card(float t) { return Card(uAt, vec3(uHalf.x, 0., 0.), vec3(0., uHalf.y, 0.), 0., vec4(1.)); }`,
    paint: SAIL_LIGHT,
    uniforms: { uAt: monumentAt, uHalf: { value: new Vector2((sailHeight / 2) * cutoutAspect('tuong-dai-ca-mau'), sailHeight / 2) } },
    order: 26,
  });
  scene.add(
    moon,
    new Sprites({
      count: DISTANT,
      attributes: seeded(random, DISTANT, 'aSeed'),
      motion: MOTION + FAR,
      shade: PAPER,
      uniforms,
      order: 22,
      reflected: true,
      shutter: 0,
      minPixels: 1.6,
    }),
    monument,
    new Sprites({
      count: LANTERNS,
      attributes: digitAttributes('2', LANTERNS, random, { halfWidth: 0.052, depth: 0.02 }),
      motion: MOTION + RISING,
      shade: PAPER,
      uniforms,
      order: 40,
      reflected: true,
      shutter: 0,
    }),
    new Sprites({ count: SPARKS, attributes: seeded(random, SPARKS, 'aSeed'), motion: MOTION + SPARK, uniforms, order: 45, reflected: true }),
  );
  scene.onLayout((view) => {
    const [left, v] = view.portrait ? MOON.tall : MOON.wide;
    // Khung ngang càng gần vuông thì trăng càng trôi về phía nhãn địa danh, nên đặt nhích sang phải.
    const u = view.portrait ? left : left + 0.12 * Math.max(0, 1.5 - view.aspect);
    moonUv.value.set(u, v);
    moonAt.value.copy(plate.place(u, v, beyond));
    // Mặt biển ngay dưới số, ở đúng cự ly của số.
    uniforms.uSea.value.copy(rig.uOrigin.value).setY(3);
    const { camera } = scene;
    scene.pose(holdMiddle('2'), view);
    const { x } = camera.pointAt(view.portrait ? MONUMENT.tall : MONUMENT.wide, 0, MONUMENT.distance + camera.position.z);
    plate.place(0, 0.507, MONUMENT.distance, monumentAt.value).setX(x);
  });
  scene.onFrame = (t) => {
    warm.value = ramp(74.4, 76.4, t) * (1 - ramp(78.4, 79.2, t));
  };
  return scene;
};
