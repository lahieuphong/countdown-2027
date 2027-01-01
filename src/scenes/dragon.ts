import { Vector3 } from 'three';
import { CameraPath } from '../engine/cameraPath';
import { seeded } from '../engine/instances';
import { PhotoScene } from '../engine/photoScene';
import { Random } from '../engine/random';
import type { SceneFactory } from '../engine/scene';
import { Sprites } from '../engine/sprites';
import { fitStroke } from '../fx/digitPoints';
import { FLAME_SHADE } from '../fx/flame';
import { STROKE, strokeUniform } from '../fx/stroke';
import { clamp, smoothRamp } from '../timeline/easing';
import { digitAttributes, digitRig } from './digitRig';
import { MOTION } from './motion';
import { NIGHT } from './night';

const bridgePath = new CameraPath(
  {
    cx: [[39.4, 0.46], [41, 0.34], [43, 0.2]],
    cy: [[39.4, 0.5], [41, 0.54], [43, 0.62]],
    span: [[39.4, 0.62], [41, 0.52], [43, 0.32]],
    x: [[39.4, 24], [43, -30]],
    y: [[39.4, 4], [43, -6]],
  },
  { cx: [[39.4, 0.44], [41, 0.32], [43, 0.16]], span: [[39.4, 0.72], [41, 0.6], [43, 0.4]] },
  41,
);

/** Vệt sáng chạy dọc thân cầu về phía đầu rồng: độ gần vệt của một điểm trên ảnh. */
const WAVE = /* glsl */ `
float waveAt(float u, float t, float width) { return exp(-sq((u - mix(.6, .04, (t - 39.6) / 2.9)) / width)); }
`;

const BRIDGE = /* glsl */ `
vec3 grade(vec3 color, vec2 uv, vec3 mask) {
  vec3 c = color * vec3(.82, .8, 1.02);
  float gold = smoothstep(.05, .25, color.r - color.b) * step(uv.x, .56) * smoothstep(.46, .49, uv.y);
  c += color * vec3(1.9, 1.25, .5) * gold * (.35 + 1.6 * waveAt(uv.x, uTime, .05));
  // Mây đỏ trong ảnh được giữ, chỉ hạ sáng để hòa vào đầu cảnh đêm kế tiếp.
  float sky = 1. - smoothstep(.4, .49, uv.y);
  return mix(c, c * vec3(.72, .62, .95), sky);
}
`;

/** Ba nhịp vòm của thân rồng trên ảnh: đầu, đỉnh, cuối. */
const ARCHES = [
  [0.268, 0.622, 0.322, 0.543, 0.385, 0.57],
  [0.415, 0.552, 0.45, 0.486, 0.485, 0.528],
  [0.095, 0.655, 0.13, 0.632, 0.172, 0.678],
] as const;

const GLINT = /* glsl */ `
uniform float uUnit;
Dot particle(float t) {
  vec4 r = aSeed;
  float life = mix(.7, 1.5, r.x), k = fract(t / life + r.y);
  vec3 p = aFrom + vec3((r.z - .5) * .03 + (r.w - .5) * .05 * k, .05 * k * (.4 + r.z), 0.) * uUnit;
  float shown = smoothstep(0., .15, k) * (1. - smoothstep(.5, 1., k)) * (.25 + 1.5 * waveAt(aAlong, t, .09));
  return Dot(p, uUnit * mix(.0009, .0022, r.w), vec4(mix(vec3(1.5, .95, .4), vec3(1.4, 1.2, .95), r.z) * shown, 0.));
}
`;

const GLINTS = 520;

/** Đà Nẵng, nhịp đầu: máy lướt theo thân cầu Rồng về phía đầu rồng. */
export const createBridge: SceneFactory = (context) => {
  const random = new Random(640);
  const scene = new PhotoScene(context, {
    plate: 'da-nang-chieu',
    path: bridgePath,
    grade: WAVE + BRIDGE,
    water: { ripple: 0.08, scale: 0.05, flow: [0.02, 0], reflect: 0 },
  });
  const { plate } = scene;
  const distance = 420;
  const from = new Float32Array(GLINTS * 3);
  const along = new Float32Array(GLINTS);
  const point = new Vector3();
  for (let i = 0; i < GLINTS; i += 1) {
    const [u0, v0, u1, v1, u2, v2] = random.pick(ARCHES);
    const s = random.next();
    // Đỉnh vòm nằm giữa hai chân, nên nội suy bậc hai đi qua đủ ba điểm đo.
    const [a, b, c] = [(1 - s) * (1 - 2 * s), 4 * s * (1 - s), s * (2 * s - 1)];
    const u = a * u0 + b * u1 + c * u2;
    plate.place(u, a * v0 + b * v1 + c * v2, distance, point).toArray(from, i * 3);
    along[i] = u;
  }
  return scene.add(
    new Sprites({
      count: GLINTS,
      attributes: { aFrom: { size: 3, array: from }, aAlong: { size: 1, array: along }, ...seeded(random, GLINTS, 'aSeed') },
      motion: WAVE + GLINT,
      uniforms: { uUnit: { value: plate.spec.lens.height * distance } },
      order: 30,
    }),
  );
};

const GRAINS = 7800;
const PUFFS = 900;
const EMBERS = 260;
const DISTANCE = 40;
const HALF_WIDTH = 0.075;
/** Miệng rồng trên ảnh nền. */
const MOUTH = [0.578, 0.452] as const;

const firePath = new CameraPath(
  {
    cx: [[42, 0.68], [43.1, 0.62], [44.6, 0.5], [47.4, 0.49]],
    cy: [[42, 0.47], [43.1, 0.46], [44.6, 0.49], [47.4, 0.48]],
    span: [[42, 0.5], [43.1, 0.62], [44.6, 0.92], [47.4, 0.9]],
    roll: [[42, 0.03], [44.6, 0]],
  },
  {
    cx: [[42, 0.7], [43.1, 0.7], [44.6, 0.73], [47.4, 0.73]],
    cy: [[42, 0.44], [44.6, 0.15], [47.4, 0.15]],
    span: [[42, 0.66], [44.6, 1.67], [47.4, 1.64]],
  },
  45.75,
);

/** Ngọn lửa đi từ miệng rồng (0..1) rồi men theo nét số 6 (1..2). */
const FIRE_PATH = /* glsl */ `
uniform vec3 uMouth, uAim;
const float OPEN = 43.2, REACH = .5, WRITE = 1.45, BREAK = 46.28;
float front(float t) {
  float a = (t - OPEN) / REACH;
  return a < 1. ? max(a, 0.) : 1. + (t - OPEN - REACH) / WRITE;
}
vec3 flame(float g) {
  vec2 from = stroke(0.), way = normalize(stroke(.03) - from);
  vec3 start = uOrigin + vec3(from, 0.) * uScale;
  if (g < 1.) return curve(uMouth, uMouth + uAim * uScale * .34, start - vec3(way, 0.) * uScale * .3, start, max(g, 0.));
  return uOrigin + vec3(stroke(g - 1.), 0.) * uScale;
}
`;

const GRAIN = /* glsl */ `
Dot particle(float t) {
  vec4 r = aSeed, q = aSeedB;
  float goal = 1. + aPoint.w, s = front(t) - r.x * .3;
  if (s < 0.) return NONE;
  vec2 across = aPoint.xy - stroke(aPoint.w);
  float rim = length(across) / ${(HALF_WIDTH * fitStroke(HALF_WIDTH)).toFixed(4)};
  float settled = smoothstep(goal - .1, goal, s), at = min(s, goal);
  vec3 swirl = breeze(r, t * 3.4) * uScale;
  float spread = s < 1. ? mix(.02, .2, s) : .16;
  vec3 offset = vec3(across, aPoint.z) * uScale;
  vec3 p = flame(at) + mix(swirl * spread + offset * .5, offset + breeze(q, t * 1.3) * uScale * .014, settled);
  // Thời điểm hạt tới chỗ: lửa vừa đến thì trắng vàng, sau đó nguội dần về hồng.
  float age = max(t - (OPEN + REACH + (aPoint.w + r.x * .3) * WRITE), 0.);
  float heat = exp(-age * 1.15);
  float lick = 0.;
  if (r.w < .4) {
    lick = fract(t * mix(1.1, 1.9, r.z) + q.x);
    p.y += lick * lick * uScale * .1 * settled * (.4 + heat);
    p.x += sin(lick * 5. + q.y * 6.) * uScale * .012 * settled * lick;
  }
  vec3 core = mix(vec3(1.5, 1.02, .52), vec3(1.9, 1.3, .55), heat), edge = mix(vec3(1.4, .3, .1), vec3(1.6, .46, .08), heat);
  vec3 color = mix(core, edge, smoothstep(.3, .85, rim + lick * .55));
  if (q.z > .8) color = mix(color, vec3(1.35, .42, .62), .8 * (1. - heat));
  color *= (.6 + .8 * vnoise(vec2(aPoint.x * 9. + q.x * 2., aPoint.y * 9. - t * 3.2))) * (1. - .85 * lick * lick * settled) * mix(.3, 1., settled);
  float size = uScale * mix(.0056, .0125, q.w * q.w) * mix(1.3, 1., settled);
  float b = t - BREAK - r.y * .1;
  if (b > 0.) {
    // Tàn lửa bung tròn về phía người xem.
    vec3 way = normalize(vec3(aPoint.xy * 1.6 + (r.xz - .5) * 1.5, (r.w - .25) * 1.5));
    p += way * uScale * mix(.7, 2.6, q.x) * (1. - exp(-b * 2.1)) - vec3(0., b * b * .22 * uScale, 0.);
    color = mix(color, mix(vec3(1.5, .3, .42), vec3(1.6, .55, .2), step(.7, q.x)), min(b * 3.2, 1.)) * exp(-b * 1.1) * (.5 + 1.1 * q.y * q.y);
    size *= 1.15;
  }
  return Dot(p, size, vec4(color * smoothstep(0., .05, s), 0.));
}
`;

const PUFF = /* glsl */ `
/** Lửa nhỏ cháy âm ỉ dọc thân số cho tới lúc số bung ra. */
Dot smolder(vec4 r, float t) {
  float u = r.y, lit = t - (OPEN + REACH + u * WRITE), life = mix(.45, .9, r.z), k = fract(t / life + r.w);
  vec3 p = uOrigin + vec3(stroke(u), 0.) * uScale + (breeze(r, t * 1.6) * .05 + vec3(0., .075 * k * k, 0.)) * uScale;
  float power = smoothstep(0., .2, k) * pow(1. - k, .8) * (.3 + .7 * exp(-lit * 1.3)) * (1. - smoothstep(BREAK, BREAK + .25, t)) * step(0., lit);
  return Dot(p, uScale * mix(.05, .085, r.z) * mix(1.1, .6, k), vec4(mix(vec3(1.5, .62, .16), vec3(1.2, .2, .05), k) * power * .5, r.w));
}
/** Cụm lửa phụt từ miệng rồng, chạy theo đầu ngọn. */
Dot blaze(vec4 r, float t) {
  float age = t - OPEN - (r.x - .3) * 2.75, k = clamp(age / mix(.5, 1.15, r.y), 0., 1.);
  float g = age < REACH ? age / REACH : 1. + (age - REACH) / WRITE;
  vec3 p = flame(g) + breeze(r, t * 2.6) * uScale * mix(.03, .2, k) + vec3(0., k * k * uScale * .07, 0.);
  float size = uScale * mix(.026, .125, smoothstep(0., .7, k)) * mix(.75, 1.25, r.z);
  // Ngoài tuổi thọ thì tắt hẳn, và không cụm lửa nào vượt quá đầu ngọn.
  float power = smoothstep(0., .06, k) * pow(1. - k, 1.3) * step(g, front(t));
  return Dot(p, size, vec4(mix(vec3(1.5, .95, .4), vec3(1.2, .26, .06), smoothstep(.1, .8, k)) * power * .34, r.w));
}
Dot particle(float t) {
  Dot puff = blaze(aSeed, t);
  if (aSeed.x < .3) puff = smolder(aSeed, t);
  return puff;
}
`;

/** Tàn hồng bay quanh số trong khoảng giữ. */
const EMBER = /* glsl */ `
Dot particle(float t) {
  vec4 r = aSeed;
  float shown = smoothstep(43.6, 44.8, t) * (1. - smoothstep(46.4, 47., t));
  if (shown <= 0.) return NONE;
  float life = mix(1.2, 2.4, r.x), k = fract(t / life + r.y);
  vec3 p = uOrigin + vec3(stroke(r.z), 0.) * uScale + (breeze(r, t * 1.2) * mix(.1, .6, k) + vec3(.06 * k, .34 * k, 0.)) * uScale;
  float pop = smoothstep(0., .1, k) * (1. - smoothstep(.35, 1., k)) * (.5 + .5 * sin(t * 13. + r.w * 40.));
  return Dot(p, uScale * mix(.003, .007, r.w), vec4(mix(vec3(1.4, .5, .2), vec3(1.3, .4, .65), r.w) * pop * shown, 0.));
}
`;

const HEAD = /* glsl */ `
uniform float uFire;
uniform vec2 uGlow;
vec3 grade(vec3 color, vec2 uv, vec3 mask) {
  // Phần nền quanh đầu rồng rất tối, gom về một màu đêm để không lộ mép ảnh đã nới.
  float l = luma(color);
  vec3 c = color * smoothstep(.43, .53, uv.x) * smoothstep(.001, .022, l) * mix(vec3(.82, .82, .95), vec3(1.12, .98, .8), smoothstep(.02, .2, l));
  vec2 d = (uv - vec2(${MOUTH.join(', ')})) * vec2(1.786, 1.);
  // Lửa hắt lên hàm và bờm rồng, yếu dần theo khoảng cách.
  c += color * vec3(1.9, .85, .3) * uFire * exp(-dot(d, d) * 7.) * 2.2;
  vec2 g = (uv - uGlow) * vec2(1.786, 1.);
  c += vec3(.05, .017, .012) * uFire * exp(-dot(g, g) * 5.);
  float sky = 1. - smoothstep(.004, .03, l);
  return c + (vec3(.0045, .0065, .016) + starfield(uv * .9, 1.786, .022) * .6 * (1. - smoothstep(.1, .5, uv.y)) * (1. - smoothstep(.4, .62, uv.x))) * sky;
}
`;

/** Số 6 • Đà Nẵng: lửa rời miệng rồng, uốn thành số rồi tan thành tàn hồng. */
export const createDragonFire: SceneFactory = (context) => {
  const random = new Random(66);
  const fire = { value: 0 };
  const glow = { value: { x: 0.3, y: 0.45 } };
  const scene = new PhotoScene(context, { plate: 'dau-rong', path: firePath, grade: `${NIGHT}${HEAD}`, uniforms: { uFire: fire, uGlow: glow }, bloom: 1.35 });
  const rig = digitRig(scene, '6', DISTANCE);
  const uniforms = {
    ...rig,
    uStroke: strokeUniform('6', HALF_WIDTH),
    uMouth: { value: scene.plate.place(MOUTH[0], MOUTH[1], DISTANCE) },
    uAim: { value: new Vector3(-1, 0.12, 0.1).normalize() },
  };
  const head = `${MOTION}${STROKE}${FIRE_PATH}`;
  scene.add(
    new Sprites({ count: PUFFS, attributes: seeded(random, PUFFS, 'aSeed'), motion: head + PUFF, shade: FLAME_SHADE, uniforms, order: 40, shutter: 0 }),
    new Sprites({
      count: GRAINS,
      attributes: digitAttributes('6', GRAINS, random, { halfWidth: HALF_WIDTH, across: (r) => clamp(r.normal() * 0.52, -1, 1) }),
      motion: head + GRAIN,
      uniforms,
      order: 45,
    }),
    new Sprites({ count: EMBERS, attributes: seeded(random, EMBERS, 'aSeed'), motion: head + EMBER, uniforms, order: 50 }),
  );
  scene.onFrame = (t) => {
    const flicker = 0.86 + 0.14 * Math.sin(t * 23) * Math.sin(t * 9.7);
    fire.value = flicker * smoothRamp(43.1, 43.4, t) * (1 - 0.62 * smoothRamp(44.9, 45.5, t)) * (1 - smoothRamp(46.3, 46.9, t));
  };
  return scene;
};
