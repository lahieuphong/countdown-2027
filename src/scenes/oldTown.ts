import { CameraPath } from '../engine/cameraPath';
import { seeded } from '../engine/instances';
import { PhotoScene } from '../engine/photoScene';
import { Random } from '../engine/random';
import type { SceneFactory } from '../engine/scene';
import { Sprites } from '../engine/sprites';
import { clamp, ramp } from '../timeline/easing';
import { digitAttributes, digitRig } from './digitRig';
import { MOTION } from './motion';
import { NIGHT } from './night';

const lanternPath = new CameraPath(
  {
    cx: [[46.4, 0.4], [47.6, 0.4], [49.9, 0.6]],
    cy: [[46.4, 0.36], [47.6, 0.35], [49.9, 0.3]],
    span: [[46.4, 0.2], [47.4, 0.26], [49.9, 0.58]],
    x: [[46.4, -0.16], [49.9, 0.22]],
    forward: [[46.4, 0.7], [49.9, 0]],
  },
  {
    cx: [[46.4, 0.4], [49.9, 0.5]],
    cy: [[46.4, 0.36], [49.9, 0.34]],
    span: [[46.4, 0.3], [49.9, 0.66]],
  },
  48.4,
);

const LANTERNS = /* glsl */ `
/** Bóng đổ mềm trong một khung: trái, trên, phải, dưới. */
float shadow(vec2 uv, vec4 box) {
  vec2 near = smoothstep(box.xy - .008, box.xy + .008, uv) * (1. - smoothstep(box.zw - .008, box.zw + .008, uv));
  return near.x * near.y;
}
vec3 grade(vec3 color, vec2 uv, vec3 mask) {
  // Chỉ để đèn lồng sáng, phần cửa tiệm phía sau chìm vào bóng tối.
  float l = luma(color), lamp = smoothstep(.05, .3, max(color.r, max(color.g, color.b)));
  vec3 c = color * mix(vec3(.26, .22, .3), vec3(1.12, 1., .94), lamp);
  // Người thợ giữa tiệm và biển hiệu phía trên chìm hẳn vào bóng tối.
  float dark = max(shadow(uv, vec4(.463, .425, .566, .56)), shadow(uv, vec4(.45, .55, .602, .76)));
  dark = max(dark, shadow(uv, vec4(.55, .485, .579, .56)));
  dark = max(dark, max(shadow(uv, vec4(.35, -.1, .71, .08)), shadow(uv, vec4(.475, -.1, .585, .1))));
  dark = max(dark, max(shadow(uv, vec4(.458, .07, .486, .135)), shadow(uv, vec4(.57, .07, .594, .135))));
  dark = max(dark, glowAt(uv, vec2(.577, .35), .03, 1.5));
  c *= 1. - .9985 * dark;
  c *= smoothstep(-.01, .1, uv.y);
  return c * (.96 + .04 * sin(uTime * 3. + uv.x * 14.)) + c * l * .35;
}
`;

const MOTE = /* glsl */ `
uniform vec3 uCameraAt;
Dot particle(float t) {
  vec4 r = aSeed;
  vec3 p = uCameraAt + vec3((r.x - .5) * 3.4 + sin(t * .4 + r.w * 20.) * .1, (r.y - .5) * 2. + .1 * sin(t * .6 + r.z * 20.), -mix(1.2, 3.4, r.z));
  return Dot(p, mix(.002, .006, r.w), vec4(vec3(1.2, .6, .34) * (.2 + .5 * abs(sin(t * 1.4 + r.x * 30.))), 0.));
}
`;

const MOTES = 160;

/** Hội An, nhịp đầu: lùi dần khỏi chùm đèn lồng trong phố cổ. */
export const createOldTown: SceneFactory = (context) => {
  const scene = new PhotoScene(context, { plate: 'den-long', path: lanternPath, grade: NIGHT + LANTERNS, bloom: 1.25 });
  return scene.add(
    new Sprites({
      count: MOTES,
      attributes: seeded(new Random(549), MOTES, 'aSeed'),
      motion: MOTE,
      uniforms: { uCameraAt: { value: scene.camera.position } },
      order: 40,
    }),
  );
};

const DISTANCE = 46;
const GRAINS = 6000;

const riverPath = new CameraPath(
  {
    cx: [[48.8, 0.4], [51.4, 0.5], [53.4, 0.53], [55.4, 0.54]],
    cy: [[48.8, 0.46], [51, 0.36], [53.4, 0.262], [54.3, 0.28], [55.4, 0.5]],
    span: [[48.8, 0.6], [51, 0.68], [53.4, 0.74], [55.4, 0.72]],
    x: [[48.8, -1.4], [53.4, 1], [55.4, 1.6]],
    y: [[48.8, -1.2], [53.4, 0.3], [55.4, -0.6]],
    forward: [[48.8, 0], [55.4, 2.4]],
  },
  {
    cx: [[48.8, 0.4], [53.4, 0.56], [55.4, 0.56]],
    cy: [[48.8, 0.42], [53.4, 0.22], [55.4, 0.4]],
    span: [[48.8, 0.8], [53.4, 1.04], [55.4, 0.96]],
  },
  53.4,
);

const RIVERSIDE = /* glsl */ `
uniform float uShine;
vec3 grade(vec3 color, vec2 uv, vec3 mask) {
  vec3 c = saturation(color, 1.08) * mix(vec3(.9, .88, 1.05), vec3(1.05), smoothstep(.02, .2, luma(color)));
  // Trời trong ảnh gần như đen, thêm chút xanh đêm và sao để tách khỏi hàng cây.
  float sky = (1. - smoothstep(.003, .02, luma(color))) * (1. - smoothstep(.2, .31, uv.y)) * smoothstep(.12, .62, uv.x + uv.y * .6);
  c += (vec3(.0075, .011, .036) * (.7 + .6 * smoothstep(-.3, .3, uv.y)) + starfield(skyUv, 1.38, .03) * .5 * (1. - smoothstep(.0, .24, skyUv.y))) * sky;
  // Số trắng hồng rọi xuống những con sóng gần nhất.
  c += (color * .7 + vec3(.012, .006, .01)) * vec3(1., .72, .86) * uShine * mask.b * exp(-sq((uv.x - .62) / .2));
  return c;
}
`;

const GRAIN = /* glsl */ `
Dot particle(float t) {
  vec4 r = aSeed, q = aSeedB;
  float white = 1. - aRim;
  // Hạt tách ra từ đèn trên phố và trên ghe, bay thành dải rồi viết số theo thứ tự nét.
  float leave = 50.1 + aPoint.w * 1.25 + r.x * .5, s = clamp((t - leave) / 1.35, 0., 1.), e = ease(s);
  if (t < leave) return NONE;
  vec3 goal = uOrigin + aPoint.xyz * uScale;
  vec3 home = uOrigin + vec3(mix(-1.75, .7, r.y), mix(-1., -.72, r.z), mix(-.6, .8, r.w)) * uScale;
  vec3 lift = home + vec3((q.x - .6) * .5, .55, 0.) * uScale, turn = goal + vec3(-.34 - q.y * .3, .1 + (q.z - .5) * .5, .1) * uScale;
  vec3 p = curve(home, lift, turn, goal, e);
  float settled = smoothstep(.92, 1., s);
  p += breeze(r, t * 1.2) * uScale * mix(.05 * step(.001, s), white > .5 ? .008 : .004, settled);
  vec3 pale = mix(vec3(1.05, .98, 1.), vec3(1.15, .8, .92), q.w * q.w);
  pale *= mix(.7, .5 + .7 * vnoise(vec2(t * 5. + r.x * 60., r.y * 60.)), settled);
  vec3 color = white > .5 ? pale : vec3(1.5, .3, .62);
  float size = uScale * (white > .5 ? mix(.0052, .0098, q.z) : .0058);
  float b = t - 54.08 - r.w * .3 - (.5 - aPoint.y) * .2;
  float shown = smoothstep(0., .1, s);
  if (b > 0.) {
    // Số vỡ thành hạt rơi xuống sông.
    p += (breeze(q, t * .7) * vec3(1.3, .5, 1.) * b - vec3(0., .18 * b + .62 * b * b, 0.)) * uScale;
    if (p.y < 0.) return NONE;
    shown *= exp(-b * .7);
    color = mix(color, vec3(1.3, .5, .8), min(b, 1.) * .6);
  }
  return Dot(p, size, vec4(color, .75) * shown);
}
`;

/** Số 5 • Hội An: hạt trắng viền hồng trên trời sông Hoài, bóng vỡ theo sóng. */
export const createRiverside: SceneFactory = (context) => {
  const random = new Random(505);
  const shine = { value: 0 };
  const scene = new PhotoScene(context, {
    plate: 'hoi-an',
    path: riverPath,
    grade: NIGHT + RIVERSIDE,
    uniforms: { uShine: shine },
    water: { ripple: 0.1, scale: 0.9, flow: [0.02, 0.01], reflect: 1 },
    bloom: 1.15,
  });
  const uniforms = digitRig(scene, '5', DISTANCE);
  scene.add(
    new Sprites({
      count: GRAINS,
      // Lõi hạt trắng, bao quanh là hai đường viền hồng.
      attributes: digitAttributes('5', GRAINS, random, {
        halfWidth: 0.058,
        depth: 0.012,
        across: (r) => clamp(r.normal() * 0.42, -0.82, 0.82),
        outline: { lanes: [1.04, 1.32], share: 0.42 },
      }),
      motion: MOTION + GRAIN,
      uniforms,
      order: 40,
      reflected: true,
    }),
  );
  scene.onFrame = (t) => {
    shine.value = ramp(51.4, 52.8, t) * (1 - ramp(54.2, 54.9, t));
  };
  return scene;
};
