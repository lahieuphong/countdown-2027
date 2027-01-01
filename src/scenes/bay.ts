import { CameraPath } from '../engine/cameraPath';
import { seeded } from '../engine/instances';
import { PhotoScene } from '../engine/photoScene';
import { Random } from '../engine/random';
import type { SceneFactory } from '../engine/scene';
import { Sprites } from '../engine/sprites';
import { digitRig } from './digitRig';
import { MOTION } from './motion';

const sailPath = new CameraPath(
  {
    cx: [[23.4, 0.71], [26.4, 0.735]],
    cy: [[23.4, 0.62], [26.4, 0.66]],
    span: [[23.4, 0.7], [26.4, 0.58]],
    x: [[23.4, 5], [26.4, -5]],
    y: [[23.4, -1.6], [26.2, 0.8]],
    forward: [[23.4, 0], [26.2, 7]],
  },
  { cx: [[23.4, 0.72], [26.2, 0.86]], x: [[23.4, 3], [26.2, -3]], span: [[23.4, 0.86], [26.2, 0.8]], cy: [[23.4, 0.54], [26.2, 0.56]] },
  25,
);

const SAIL = /* glsl */ `
vec3 grade(vec3 color, vec2 uv, vec3 mask) {
  float sky = smoothstep(.16, .3, luma(color)) * (1. - smoothstep(.5, .62, uv.y));
  vec3 c = saturation(color, 1.12) * vec3(1.05, .88, 1.08);
  // Nắng tắt bên phải, trời ngả tím về bên trái.
  c = mix(c, mix(vec3(.16, .15, .38), vec3(.8, .34, .36), smoothstep(-.1, .56, skyUv.y) * (.55 + .45 * uv.x)) * (.62 + .7 * luma(color)), sky * .62);
  float haze = smoothstep(.36, .8, uv.y) * (1. - smoothstep(.8, .86, uv.y)) * (1. - sky);
  c += vec3(.055, .025, .045) * haze * (.5 + .5 * fbm(vec2(uv.x * 4. - uTime * .05, uv.y * 11.)));
  // Vệt nắng muộn lấp lánh trên mặt vịnh.
  float glint = mask.b * smoothstep(.83, .88, uv.y) * pow(vnoise(vec2(uv.x * 260. + uTime * .7, uv.y * 420. - uTime * 2.)), 9.);
  return c + vec3(1.7, .86, .5) * glint * smoothstep(.3, .95, uv.x) * 1.6;
}
`;

/** Hạt vàng bốc lên quanh những cánh buồm rồi gom về giữa vịnh. */
const GATHER = /* glsl */ `
uniform vec3 uLeft, uRight, uMeet;
uniform float uUnit;
Dot particle(float t) {
  vec4 r = aSeed;
  float s = t - 23.9 - r.y * 1.6;
  if (s < 0.) return NONE;
  vec3 from = (r.x < .5 ? uLeft : uRight) + vec3(r.z - .5, (r.w - .3) * .5, 0.) * uUnit * .13;
  float k = clamp(s / 2.6, 0., 1.);
  vec3 p = mix(from, uMeet + vec3(r.w - .5, r.z - .5, 0.) * uUnit * .1, k * k * (3. - 2. * k));
  p += vec3(sin(s * 2.2 + r.z * 20.), .8 + sin(s * 3.1 + r.w * 20.), 0.) * uUnit * .035 * sin(k * 3.1416);
  float shown = smoothstep(0., .4, s) * (.35 + .65 * abs(sin(t * 5. + r.w * 40.)));
  return Dot(p, uUnit * mix(.0012, .0034, r.w * r.w), vec4(vec3(1.7, 1.22, .6) * shown, 0.));
}
`;

const SPARKS = 620;

/** Hạ Long, nhịp đầu: buồm đỏ lúc chiều tà, hạt vàng bốc lên từ mặt vịnh. */
export const createSails: SceneFactory = (context) => {
  const random = new Random(824);
  const scene = new PhotoScene(context, {
    plate: 'ha-long-tim',
    path: sailPath,
    grade: SAIL,
    water: { ripple: 0.1, scale: 0.5, flow: [0.02, 0.01], reflect: 0.7 },
    bloom: 1.1,
  });
  const { plate } = scene;
  const distance = 90;
  return scene.add(
    new Sprites({
      count: SPARKS,
      attributes: seeded(random, SPARKS, 'aSeed'),
      motion: GATHER,
      uniforms: {
        uLeft: { value: plate.place(0.09, 0.76, distance) },
        uRight: { value: plate.place(0.85, 0.76, distance) },
        uMeet: { value: plate.place(0.5, 0.56, distance) },
        uUnit: { value: plate.spec.lens.height * distance },
      },
      order: 30,
      reflected: true,
    }),
  );
};

const DISTANCE = 62;
const GRAINS = 6400;
const FOAM = 700;

const divePath = new CameraPath(
  {
    cx: [[25, 0.5], [29.2, 0.5], [32.6, 0.5]],
    cy: [[25, 0.36], [27.4, 0.42], [29.4, 0.45], [30.3, 0.45], [32.3, 0.335]],
    span: [[25, 0.66], [27.4, 0.76], [30.2, 0.76], [32.4, 0.56]],
    y: [[25, -6], [27.6, 0], [30.2, 2], [32.2, -10]],
    x: [[25, 5], [28.5, 0], [32.6, 0]],
    forward: [[25, 0], [28, 3], [30.2, 5], [31.2, 24], [32.4, 66]],
    roll: [[25, 0], [30.4, 0], [32.4, 0.12]],
  },
  {
    cx: [[25, 0.5], [32.6, 0.5]],
    cy: [[25, 0.4], [27.4, 0.45], [30.3, 0.46], [32.3, 0.335]],
    span: [[25, 1], [30.2, 1.08], [32.4, 0.8]],
  },
  29.4,
  0.65,
);

const BAY = /* glsl */ `
vec3 grade(vec3 color, vec2 uv, vec3 mask) {
  float l = luma(color), sky = smoothstep(.62, .8, l) * (1. - smoothstep(.3, .37, uv.y));
  vec3 c = color * color * vec3(.34, .36, .46) + color * vec3(.06, .08, .12);
  // Mặt vịnh giữ sắc ngọc, tối dần về phía máy.
  c = mix(c, saturation(color, 1.1) * vec3(.15, .235, .27) * mix(1., .5, smoothstep(.36, .95, uv.y)), mask.b);
  vec3 heaven = mix(vec3(.6, .3, .36), vec3(.12, .11, .32), 1. - smoothstep(-.12, .33, skyUv.y));
  c = mix(c, heaven * (.75 + .25 * l), sky);
  c += vec3(.12, .05, .06) * (1. - smoothstep(.2, .5, uv.y)) * (1. - sky) * .5;
  float glint = mask.b * pow(vnoise(vec2(uv.x * 300. + uTime, uv.y * 520. - uTime * 2.)), 11.) * smoothstep(.55, 1., uv.x + .2);
  c += vec3(1.1, .62, .42) * glint * .7;
  // Tán lá sát máy chìm vào bóng chiều.
  float leaves = smoothstep(.72, .84, uv.y) * (1. - mask.b) * (1. - mask.r);
  return mix(c, c * vec3(.5, .55, .62), leaves);
}
`;

/** Hai vành đồng tâm trục nhìn; hạt không đứng yên mà chạy vòng ngược chiều nhau. */
const RINGS = /* glsl */ `
const float SHRINK = 1. / 1.15;
Dot particle(float t) {
  vec4 r = aSeed, q = aSeedB;
  float upper = step(.565, r.x), way = mix(1., -1., upper);
  vec2 center = mix(vec2(.01, -.23), vec2(.01, .27), upper) * SHRINK, radius = mix(vec2(.3, .27), vec2(.235, .23), upper) * SHRINK;
  float lane = (r.z + q.x - 1.) * .078;
  float a = r.y * 6.28318 + way * t * mix(.5, .85, q.y);
  vec3 ring = vec3(center + vec2(cos(a), sin(a)) * (radius + lane), (q.z - .5) * .1 + sin(a * 2. + t) * .02);
  // Hạt rời mặt vịnh thành một vòng xoáy rộng rồi thắt lại thành hai vành.
  float rise = 25.5 + r.w * 1.5, s = ease((t - rise) / 1.9);
  float wide = mix(2.1, 1., s);
  vec3 low = vec3(cos(a + (1. - s) * 2.2) * wide * .62, -.62 + sin(a) * .1 + .5 * s, sin(a + (1. - s) * 2.2) * wide * .6);
  vec3 at = mix(low, ring, s);
  float shown = smoothstep(0., .35, t - rise);
  if (shown <= 0.) return NONE;
  at += breeze(r, t * 1.4) * mix(.12, .016, s);
  vec3 p = uOrigin + at * uScale;
  float shine = .45 + .75 * sq(.5 + .5 * sin(t * mix(3., 8., q.w) + r.w * 50.));
  vec3 color = mix(vec3(1.5, .98, .36), vec3(1.6, 1.36, .86), q.z) * shine;
  float size = uScale * mix(.0056, .0135, q.w * q.w);
  // Bị luồng máy lao qua cuốn theo.
  float b = max(t - 30.35, 0.);
  p += (p - uCameraAt) * vec3(.012, .012, 0.) * b * b + breeze(q, t) * uScale * .12 * b;
  return Dot(p, size, vec4(color, .9) * shown * exp(-b * .35));
}
`;

/** Bọt biển văng qua ống kính khi máy lao xuống mặt vịnh. */
const SPRAY = /* glsl */ `
Dot particle(float t) {
  vec4 r = aSeed;
  float s = (t - 30.75 - r.x * .9) / mix(.45, .8, r.y);
  if (s < 0. || s > 1.) return NONE;
  float a = r.z * 6.28318, reach = mix(.35, 1.6, r.w);
  vec3 p = uCameraAt + vec3(cos(a) * reach * 2.2, sin(a) * reach * 1.4 - .3 + s * s * .4, -mix(16., .4, s));
  return Dot(p, mix(.012, .07, r.y * r.y), vec4(vec3(.86, .96, 1.05) * smoothstep(0., .3, s) * .8, 0.));
}
`;

/** Số 8 • Hạ Long: hạt vàng chạy trên hai vành, máy lao xuyên vành dưới xuống mặt nước. */
export const createRings: SceneFactory = (context) => {
  const random = new Random(808);
  const scene = new PhotoScene(context, {
    plate: 'ha-long-cao',
    path: divePath,
    grade: BAY,
    water: { ripple: 0.05, scale: 0.05, flow: [0.02, 0.01], reflect: 0.55 },
    bloom: 1.15,
  });
  const uniforms = digitRig(scene, '8', DISTANCE);
  return scene.add(
    new Sprites({
      count: GRAINS,
      attributes: seeded(random, GRAINS, 'aSeed', 'aSeedB'),
      motion: MOTION + RINGS,
      uniforms,
      order: 40,
      reflected: true,
    }),
    new Sprites({ count: FOAM, attributes: seeded(random, FOAM, 'aSeed'), motion: MOTION + SPRAY, uniforms, order: 45 }),
  );
};
