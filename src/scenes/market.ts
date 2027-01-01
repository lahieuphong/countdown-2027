import { Vector3, Vector4 } from 'three';
import { CameraPath } from '../engine/cameraPath';
import { seeded } from '../engine/instances';
import { PhotoScene } from '../engine/photoScene';
import { Random } from '../engine/random';
import type { SceneFactory } from '../engine/scene';
import { Sprites } from '../engine/sprites';
import { fitStroke } from '../fx/digitPoints';
import { STROKE, strokeUniform } from '../fx/stroke';
import { ramp } from '../timeline/easing';
import { anchorFor, holdMiddle } from './anchors';
import { NIGHT } from './night';

const path = new CameraPath(
  {
    cx: [[62.4, 0.47], [66, 0.5], [70.6, 0.51]],
    cy: [[62.4, 0.43], [64.6, 0.47], [67.6, 0.68], [70.6, 0.76]],
    span: [[62.4, 0.5], [64.6, 0.58], [67.6, 0.72], [70.6, 0.73]],
    x: [[62.4, 1.6], [66, 0.2], [70.6, 0]],
    y: [[62.4, -1.9], [64.6, -0.6], [67.6, 2.1], [70.6, 3.1]],
    forward: [[62.4, 0], [66, 1], [70.6, 2.6]],
  },
  {
    cx: [[62.4, 0.8], [65, 0.7], [67.2, 0.53], [70.6, 0.52]],
    cy: [[62.4, 0.42], [64.6, 0.46], [67.6, 0.62], [70.6, 0.7]],
    span: [[62.4, 0.8], [70.6, 1]],
  },
  68.5,
);

/** Đèn treo trên ghe và nhà ven sông: u, v trên ảnh, cự ly, độ sáng. */
const LAMPS: readonly (readonly [number, number, number, number])[] = [
  [0.036, 0.415, 24, 1],
  [0.232, 0.402, 25, 0.9],
  [0.865, 0.392, 24, 1.1],
  [0.752, 0.41, 25, 0.8],
  [0.958, 0.432, 23, 0.6],
  [0.118, 0.366, 70, 0.8],
  [0.205, 0.356, 80, 0.7],
  [0.338, 0.372, 75, 0.8],
  [0.424, 0.366, 80, 0.9],
  [0.538, 0.362, 110, 0.8],
  [0.602, 0.357, 120, 0.7],
  [0.638, 0.366, 95, 0.9],
  [0.7, 0.356, 100, 0.7],
  [0.806, 0.345, 70, 0.7],
  [0.03, 0.352, 90, 0.6],
  [0.48, 0.358, 130, 0.5],
];

const GRADE = /* glsl */ `
uniform vec4 uLamps[${LAMPS.length}];
uniform float uDigit;
vec3 grade(vec3 color, vec2 uv, vec3 mask) {
  float l = luma(color), boat = max(mask.r, mask.g);
  float sky = smoothstep(.12, .34, l) * (1. - smoothstep(.3, .345, uv.y)) * (1. - boat);
  sky = max(sky, (1. - smoothstep(.2, .24, uv.y)) * (1. - boat));
  vec3 heaven = nightSky(color, (.3 - skyUv.y) / .5, vec3(.012, .02, .056), vec3(.055, .075, .15), .85);
  heaven += starfield(skyUv, 1.333, .02) * (1. - smoothstep(-.05, .16, skyUv.y));
  vec3 water = vec3(.017, .036, .088) * (.16 + 3.2 * l * l + .7 * l) * mix(1.25, .8, smoothstep(.35, .9, uv.y));
  vec3 land = nightLand(color, vec3(.085, .115, .2));
  vec3 c = mix(mix(land, water, mask.b), heaven, sky);
  // Mỗi ngọn đèn sưởi ấm phần ghe và mái nhà quanh nó.
  float warm = 0.;
  for (int i = 0; i < ${LAMPS.length}; i++) warm += uLamps[i].w * glowAt(uv, uLamps[i].xy, uLamps[i].z, 1.333);
  c += color * vec3(1.35, .82, .4) * warm * mix(1., .28, mask.b) * (1. - sky);
  // Hơi sương cuối sông.
  float mist = exp(-sq((uv.y - .335) / .035)) * (.6 + .4 * fbm(vec2(uv.x * 6. - uTime * .06, uv.y * 14.)));
  c += vec3(.02, .028, .05) * mist * (1. - boat);
  return c + color * vec3(.16, .15, .14) * uDigit * boat;
}
`;

const LAMP = /* glsl */ `
Dot particle(float t) {
  float sway = sin(t * 1.3 + aLamp.w * 40.), flicker = .9 + .1 * sin(t * 9. + aLamp.w * 70.);
  return Dot(aLamp.xyz + vec3(.03, .05, 0.) * sway, aPower * .34 * (-aLamp.z / 24.) * .62, vec4(vec3(1.9, 1.25, .62) * flicker, 0.));
}
`;

const LAMP_SHADE = /* glsl */ `
vec4 shade(vec2 p, float d) {
  return vec4(vColor.rgb * ((1. - smoothstep(.08, .2, d)) * 1.5 + pow(max(1. - d, 0.), 4.) * .3), 0.);
}
`;

const GLINTS = 3000;
const HALF_WIDTH = 0.082;

/**
 * Số 3 nằm trên mặt sông: mỗi đốm là giao điểm của tia nhìn qua nét số với mặt nước, nên khi máy
 * dâng cao hay tiến tới, số vẫn dính vào mặt sông và đi theo phối cảnh.
 */
const WATER_DIGIT = /* glsl */ `
uniform vec3 uEye, uRay, uRight, uUp;
const float BEGIN = 65.55, WRITE = 1.9, LEAVE = 69.62;
vec3 onWater(vec2 p) {
  p.x *= mix(1.06, .9, p.y + .5);
  vec3 ray = uRay + uRight * p.x + uUp * p.y;
  return uEye + ray * (-uEye.y / min(ray.y, -.004));
}
Dot particle(float t) {
  vec4 r = aSeed, q = aSeedB;
  float s = fract(r.x + t * .028), head = (t - BEGIN) / WRITE;
  if (s > head) return NONE;
  float lane = (r.y + r.z - 1.) * 1.05;
  vec2 at = stroke(s) + strokeSide(s) * lane * ${(HALF_WIDTH * fitStroke(HALF_WIDTH)).toFixed(4)};
  // Sóng nâng nhẹ và làm vỡ mép số.
  at += (vec2(vnoise(vec2(at.y * 14. + t * .9, q.x * 5.)), vnoise(vec2(at.x * 14. - t * .8, q.y * 5.))) - .5) * vec2(.022, .008);
  vec3 p = onWater(at);
  float far = distance(p, uCameraAt), unit = length(uUp) * far;
  float glint = smoothstep(.3, .74, vnoise(vec2(p.x * 1.6 + q.z * 3., p.z * 1.3 + t * 1.5 + q.w * 3.)));
  float fresh = exp(-(head - s) * WRITE * 1.7);
  vec3 color = mix(vec3(1.2, 1.06, .92), vec3(.82, .98, 1.18), step(.76, q.x));
  float power = (.05 + .4 * glint) * (1. - .45 * smoothstep(.55, 1.05, abs(lane))) + fresh * .3;
  power *= smoothstep(0., .012, s) * (1. - smoothstep(.988, 1., s));
  float b = t - LEAVE - (1. - s) * .22 - r.w * .12;
  if (b > 0.) {
    // Các vệt rời số, trôi thành một dòng về cuối sông, khuất sau mạn ghe bên phải.
    float e = b * b * 1.5 / (.4 + b), k = clamp(e, 0., 1.);
    vec3 bend = vec3(9.5 + q.y * 1.6, .02, -30.), out_ = vec3(23. + q.z * 5., .02, -150.);
    p = mix(mix(p, bend, k), mix(bend, out_, k), k);
    far = distance(p, uCameraAt);
    unit = length(uUp) * far;
    power *= 1. - smoothstep(.55, 1., k);
  }
  return Dot(p + vec3(0., .02, 0.), unit * mix(.012, .026, q.w), vec4(color * power, 0.));
}
`;

/** Đốm sáng dẹt theo mặt sóng. */
const GLINT_SHADE = /* glsl */ `
vec4 shade(vec2 p, float d) {
  float x = p.x, y = p.y * 4.6 + .5 * sin(p.x * 3. + vColor.r * 30.) * .35;
  float body = 1. - smoothstep(.25, 1., x * x + y * y);
  return vec4(vColor.rgb * body, 0.);
}
`;

/** Cỡ chữ số tính tại cự ly 1 trước máy. */
const UNIT = 1;

/** Số 3 • Cần Thơ: vệt sáng chảy trên mặt nước chợ nổi Cái Răng. */
export const createMarket: SceneFactory = (context) => {
  const random = new Random(303);
  const digit = { value: 0 };
  const scene = new PhotoScene(context, {
    plate: 'cho-noi',
    path,
    grade: `${NIGHT}${GRADE}`,
    uniforms: { uLamps: { value: LAMPS.map(([u, v, distance, power]) => new Vector4(u, v, distance < 40 ? 0.085 : 0.03, power * 1.3)) }, uDigit: digit },
    water: { ripple: 0.12, scale: 0.42, flow: [0.03, 0.02], reflect: 0.9 },
    bloom: 1.2,
  });
  const lamps = new Float32Array(LAMPS.length * 4);
  LAMPS.forEach(([u, v, distance], i) => lamps.set([...scene.plate.place(u, v, distance).toArray(), random.next()], i * 4));

  const uniforms = {
    uStroke: strokeUniform('3', HALF_WIDTH),
    uEye: { value: new Vector3() },
    uRay: { value: new Vector3() },
    uRight: { value: new Vector3() },
    uUp: { value: new Vector3() },
    uCameraAt: { value: scene.camera.position },
  };
  scene.add(
    new Sprites({
      count: GLINTS,
      attributes: seeded(random, GLINTS, 'aSeed', 'aSeedB'),
      motion: `uniform vec3 uCameraAt;${STROKE}${WATER_DIGIT}`,
      shade: GLINT_SHADE,
      uniforms,
      order: 12,
      shutter: 0,
    }),
    new Sprites({
      count: LAMPS.length,
      attributes: { aLamp: { size: 4, array: lamps }, aPower: { size: 1, array: Float32Array.from(LAMPS, (lamp) => lamp[3]) } },
      motion: LAMP,
      shade: LAMP_SHADE,
      order: 35,
      reflected: true,
      shutter: 0,
    }),
  );
  scene.onLayout((view) => {
    const { camera } = scene;
    scene.pose(holdMiddle('3'), view);
    const [x, y, height] = anchorFor('3', view);
    const middle = camera.pointAt(x, y, UNIT);
    uniforms.uEye.value.copy(camera.position);
    uniforms.uRay.value.copy(middle).sub(camera.position);
    uniforms.uUp.value.set(0, camera.heightAt(height, UNIT), 0);
    uniforms.uRight.value.set(camera.heightAt(height, UNIT), 0, 0);
  });
  scene.onFrame = (t) => {
    digit.value = ramp(65.6, 67.4, t) * (1 - ramp(69.7, 70.2, t));
  };
  return scene;
};
