import { CameraPath } from '../engine/cameraPath';
import { seeded } from '../engine/instances';
import { PhotoScene } from '../engine/photoScene';
import { Random } from '../engine/random';
import type { SceneFactory } from '../engine/scene';
import { Sprites } from '../engine/sprites';
import { Cutouts, cutoutAspect } from '../fx/cutouts';
import { ramp } from '../timeline/easing';
import { digitAttributes, digitRig } from './digitRig';
import { MOTION } from './motion';
import { NIGHT } from './night';

const DISTANCE = 34;
const LAMPS = 220;
const FLOATING = 90;
const STREAKS = 900;

const path = new CameraPath(
  {
    cx: [[31.4, 0.44], [35, 0.49], [38.4, 0.5], [40.6, 0.5]],
    cy: [[31.4, 0.56], [34.4, 0.5], [37, 0.45], [38.4, 0.46], [40.6, 0.52]],
    span: [[31.4, 0.6], [35, 0.72], [38.4, 0.73], [40.6, 0.6]],
    x: [[31.4, 3], [35, -4], [37.5, -9], [40.6, -10]],
    y: [[31.4, -3.4], [35, -0.6], [38, 0.8], [40.6, 0]],
    forward: [[31.4, 0], [35, 1], [38.6, 2.5], [40.4, 24]],
  },
  {
    cx: [[31.4, 0.5], [37.5, 0.54], [40.6, 0.54]],
    cy: [[31.4, 0.5], [37, 0.42], [40.6, 0.48]],
    span: [[31.4, 0.86], [35, 1.02], [40.6, 0.9]],
    x: [[31.4, 2], [37.5, -3]],
  },
  37.4,
  0.65,
);

const GRADE = /* glsl */ `
uniform float uGlow;
vec3 grade(vec3 color, vec2 uv, vec3 mask) {
  float l = luma(color);
  float sky = max(smoothstep(.012, .05, l) * (1. - smoothstep(.545, .57, uv.y)), 1. - smoothstep(.44, .47, uv.y)) * (1. - mask.r);
  // Hoàng hôn cam trong ảnh chuyển sang giờ xanh: giữ hình mây, đổi dải màu theo độ cao.
  vec3 low = vec3(.36, .13, .34), high = vec3(.03, .036, .14);
  vec3 dusk = mix(low, high, 1. - smoothstep(-.12, .5, skyUv.y));
  vec3 heaven = dusk * (.3 + .85 * sqrt(l)) + saturation(color, .8) * vec3(.1, .035, .1);
  heaven += starfield(skyUv, 1.333, .025) * (1. - smoothstep(-.1, .2, skyUv.y)) * .7;
  vec3 water = mix(vec3(.1, .05, .15), vec3(.018, .026, .085), smoothstep(.58, .86, uv.y)) * (.25 + 5. * l);
  vec3 land = color * vec3(.35, .3, .5) + vec3(.004, .005, .014);
  vec3 c = mix(mix(land, water, mask.b), heaven, sky);
  // Ánh nến hồng hắt lên mặt sông và mạn thuyền rồng.
  c += (color * vec3(1.6, .6, .55) + vec3(.02, .006, .009)) * uGlow * smoothstep(.6, .75, uv.y) * (1. - smoothstep(.7, 1.05, uv.y)) * (.4 + .6 * mask.b);
  c += vec3(.5, .25, .1) * mask.r * uGlow * .06;
  float mist = exp(-sq((uv.y - .575) / .03)) * (1. - mask.r);
  return c + vec3(.05, .02, .055) * mist * (.4 + .6 * fbm(vec2(uv.x * 5. - uTime * .05, uv.y * 20.)));
}
`;

/** Chỗ mỗi hoa đăng thả trên sông, xếp thưa dần về phía xa. */
const ADRIFT = /* glsl */ `
vec3 adrift(vec4 r, float t) {
  float far = mix(13., 128., r.x);
  float drift = (t - 34.) * (.16 + .1 * r.w);
  return vec3((r.y - .5) * far * 1.25 + drift + sin(t * .5 + r.z * 20.) * .12, .05 * sin(t * 1.7 + r.w * 30.), -far);
}
Card lamp(vec3 p, float size, float cell, vec4 tint, float tilt) {
  float c = cos(tilt), s = sin(tilt);
  vec3 right = vec3(c, s, 0.) * size, up = vec3(-s, c, 0.) * size / ${cutoutAspect('hoa-dang').toFixed(4)};
  return Card(p + vec3(0., size * .72, 0.), right, up, cell, tint);
}
`;

const RISING = /* glsl */ `
Card card(float t) {
  vec4 r = aSeed, q = aSeedB;
  vec3 home = adrift(r, t), goal = uOrigin + aPoint.xyz * uScale;
  float leave = 33.7 + aPoint.w * 1.15 + q.x * .55, s = clamp((t - leave) / (1.25 + q.y * .45), 0., 1.), e = ease(s);
  // Bay thành dòng: rướn lên khỏi mặt nước, vòng qua một bên rồi lượn vào chỗ.
  float side = q.z < .5 ? -1. : 1.;
  vec3 lift = home + vec3(side * uScale * .1, uScale * .18, 0.);
  vec3 turn = goal + vec3(side * uScale * mix(.35, .8, q.w), -uScale * mix(.15, .5, q.x), uScale * (q.y - .3) * .5);
  vec3 p = curve(home, lift, turn, goal, e);
  float settled = smoothstep(.9, 1., s);
  p += breeze(r, t * .7) * uScale * mix(.05 * step(.001, s), .016, settled);
  float size = uScale * mix(.037, .05, q.y) * mix(.95, 1., settled), tilt = sin(t * 1.3 + r.w * 30.) * mix(.06, .16, sin(s * 3.1416));
  vec4 tint = vec4(mix(vec3(1.05, .8, .82), vec3(1.2, 1., .92), q.w), 1.);
  // Số tan: hoa đăng tỏa ra quanh người xem.
  float b = max(t - 38.62 - q.x * .3 - (.5 - aPoint.y) * .22, 0.);
  if (b > 0.) {
    vec3 way = normalize(vec3(aPoint.xy + (q.xy - .5) * .9, .9));
    p += way * uScale * (b * .5 + b * b * 1.5);
    tint.a *= 1. - smoothstep(.7, 1.3, b);
  }
  if (-p.z < .8 - uCameraAt.z) return NONE;
  return lamp(p, size, floor(r.w * 3.99), tint, tilt);
}
`;

/** Hoa đăng ở lại trên sông; bông gần nhất nở lớn trước ống kính ở cuối cảnh. */
const STAYING = /* glsl */ `
Card card(float t) {
  vec4 r = aSeed;
  if (r.w < 0.) {
    float s = (t - 37.95) / 1.05;
    if (s < 0. || s > 1.4) return NONE;
    float e = 1. - pow(1. - min(s, 1.), 3.);
    vec3 ahead = uCameraAt + vec3((uOrigin.x - uCameraAt.x) * 6. / ${DISTANCE.toFixed(1)}, mix(-2.6, -.72, e) + s * s * .1, -6.);
    float size = mix(.2, 1.45, e) * (1. + .5 * max(s - .8, 0.));
    return lamp(ahead, size, 0., vec4(vec3(1.05, .9, .85), smoothstep(0., .12, s) * (1. - smoothstep(1., 1.4, s))), 0.);
  }
  float far = mix(8., 110., r.x);
  vec3 p = adrift(vec4(r.x * .98 + .01, r.yzw), t);
  if (abs(p.x - 8.) < 9. && p.z < -58. && p.z > -78.) p.x += 20.;
  vec4 tint = vec4(mix(vec3(1., .72, .74), vec3(1.15, .98, .8), r.z), smoothstep(31.2, 32., t));
  return lamp(p, mix(.42, .62, r.z), floor(r.w * 3.99), tint, sin(t * 1.1 + r.w * 30.) * .06);
}
`;

/** Lõi nến: thêm quầng ấm vào giữa bông hoa giấy. */
const CANDLE = /* glsl */ `
vec4 paint(vec3 photo, float alpha, vec2 uv, vec4 tint) {
  vec2 d = (uv - vec2(.5, .56)) * vec2(1.25, 1.);
  float core = exp(-dot(d, d) * 11.);
  vec3 c = photo * mix(photo, vec3(1.), .25) * tint.rgb * vec3(.82, .34, .4) + photo * vec3(1.05, .66, .34) * core;
  return vec4(c, 1.) * alpha * tint.a;
}
`;

/** Vệt sáng tỏa tâm khi chuyển sang cầu Rồng. */
const RADIAL = /* glsl */ `
Dot particle(float t) {
  vec4 r = aSeed;
  float s = (t - 38.95 - r.x * .75) / mix(.3, .6, r.y);
  if (s < 0. || s > 1.) return NONE;
  float a = r.z * 6.28318, reach = mix(1.4, 7., r.w);
  vec3 p = uCameraAt + vec3(cos(a) * reach, sin(a) * reach * .75, -mix(60., 1., s * s));
  return Dot(p, mix(.008, .03, r.y), vec4(mix(vec3(1.4, .6, .8), vec3(1.2, 1., 1.3), r.w) * smoothstep(0., .4, s) * 1.6, 0.));
}
`;

/** Số 7 • Huế: hoa đăng rời mặt sông Hương, xếp thành số trên bến có thuyền rồng. */
export const createRiver: SceneFactory = (context) => {
  const random = new Random(707);
  const glow = { value: 0 };
  const scene = new PhotoScene(context, {
    plate: 'song-huong',
    path,
    grade: `${NIGHT}${GRADE}`,
    uniforms: { uGlow: glow },
    water: { ripple: 0.12, scale: 0.35, flow: [0.02, 0.01], reflect: 0.8 },
    bloom: 1.2,
  });
  const uniforms = digitRig(scene, '7', DISTANCE);
  const { assets } = context;
  const staying = random.seeds(FLOATING);
  staying[3] = -1;
  const lamps = new Cutouts({
    assets,
    id: 'hoa-dang',
    count: LAMPS,
    attributes: digitAttributes('7', LAMPS, random, { halfWidth: 0.082, depth: 0.05 }),
    motion: MOTION + ADRIFT + RISING,
    paint: CANDLE,
    uniforms,
    order: 40,
    reflected: true,
  });
  const river = new Cutouts({
    assets,
    id: 'hoa-dang',
    count: FLOATING,
    attributes: { aSeed: { size: 4, array: staying } },
    motion: MOTION + ADRIFT + STAYING,
    paint: CANDLE,
    uniforms,
    order: 44,
    reflected: true,
  });
  const streaks = new Sprites({
    count: STREAKS,
    attributes: seeded(random, STREAKS, 'aSeed'),
    motion: MOTION + RADIAL,
    uniforms,
    order: 50,
    shutter: 1 / 30,
  });
  scene.add(lamps, river, streaks);
  scene.onFrame = (t) => {
    glow.value = 0.45 + 0.55 * ramp(33.8, 36.2, t);
  };
  return scene;
};
