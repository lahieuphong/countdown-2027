import { CameraPath } from '../engine/cameraPath';
import { seeded } from '../engine/instances';
import { Overlay } from '../engine/overlay';
import { PhotoScene } from '../engine/photoScene';
import { Random } from '../engine/random';
import type { SceneFactory } from '../engine/scene';
import { Sprites } from '../engine/sprites';
import { Drum } from '../fx/drum';
import { Flock } from '../fx/flock';
import { Petals } from '../fx/petals';
import { smoothRamp } from '../timeline/easing';
import { Track } from '../timeline/keyframes';

const DISTANCE = 12;
const BIRDS = 16;
const SPARKS = 1500;
const FLAKES = 900;

const path = new CameraPath(
  {
    cx: [[0, 0.4], [4, 0.44], [8, 0.52]],
    cy: [[0, 0.72], [3, 0.7], [8, 0.62]],
    span: [[0, 0.5], [4, 0.56], [8, 0.48]],
    x: [[0, -14], [8, 14]],
    forward: [[0, 0], [8, 26]],
  },
  { cx: [[0, 0.46], [8, 0.54]], span: [[0, 0.62], [8, 0.62]] },
  4,
);

/** Tư thế trống theo thời gian: tâm trên màn hình, bán kính theo chiều cao khung, góc nghiêng. */
const wide = {
  x: new Track([[0, 0.18], [1.9, 0.36], [2.8, 0.5], [8.4, 0.5]]),
  y: new Track([[0, 0.12], [1.9, 0.46], [2.8, 0.58], [4.6, 0.6], [5.6, 0.57], [8.4, 0.54]]),
  radius: new Track([[0, 2.7], [1.5, 1.75], [2.8, 0.84], [4.2, 0.58], [5.6, 0.72], [6.7, 1.15], [8.4, 1.8]]),
  pitch: new Track([[0, -1.02], [2.6, -1.1], [4.4, -1.06], [5.7, -0.8], [6.8, -0.72], [8.4, -1.0]]),
};
const tall = { ...wide, radius: new Track([[0, 1.5], [1.5, 1.05], [2.8, 0.42], [4.2, 0.27], [5.6, 0.33], [6.7, 0.6], [8.4, 1.2]]) };

const GRADE = /* glsl */ `
vec3 grade(vec3 color, vec2 uv, vec3 mask) {
  float l = luma(color);
  vec3 dusk = mix(vec3(.035, .026, .036), vec3(.36, .29, .33), smoothstep(.03, .8, l));
  vec3 c = mix(dusk, color * vec3(.42, .34, .42), .28);
  float wake = smoothstep(.3, 2.6, uTime);
  return c * mix(.06, 1., wake) * (1. - .45 * (1. - smoothstep(.1, .46, uv.y)));
}
`;

const RISING = /* glsl */ `
uniform mat4 uDrum;
uniform float uScale;
Bird fly(float t) {
  float s = max(t - 2.95 - aSeed.y * .75, 0.), up = 1. - exp(-s * 1.1);
  float th = aSeed.x * 6.28318 + .5 * s * smoothstep(0., 1.6, s);
  float r = .77 + .24 * smoothstep(0., 2.6, s) + .03 * sin(t * 1.3 + aSeed.z * 9.) * up;
  vec2 c = vec2(cos(th), sin(th));
  vec3 local = vec3(c * r, .03 + up * up * (.42 + .16 * aSeed.w) + .03 * sin(t * 2.1 + aSeed.z * 20.) * up);
  mat3 frame = mat3(uDrum);
  vec3 ahead = frame * vec3(-c.y, c.x, .32 * up * exp(-s * .5)), wing = frame * vec3(c * (1. - .2 * up), .5 * up);
  float shown = smoothstep(0., .3, s) * (1. - smoothstep(6.3, 7., t)), glow = 1. - .35 * up;
  return Bird((uDrum * vec4(local, 1.)).xyz, ahead, wing, uScale * mix(.16, .2, up), sin(t * 8.5 + aSeed.z * 20.) * .75 * up + .25 * up,
    vec4(vec3(.86, 1., .92) * glow, shown), vec4(.07, .16, .125, shown));
}
`;

/** Đường bay của chim đầu đàn trong hệ tọa độ mặt trống, lướt ngang trước máy ở giây 5,5. */
const ROUTE = /* glsl */ `
vec3 route(float t) {
  float s = (t - 4.1) / 2.6;
  return vec3(mix(1.15, -.7, s * s * .6 + s * .4) - .2 * sin(s * 3.1), mix(-.7, .5, s), .05 + .72 * sin(clamp(s, 0., 1.) * 2.5));
}
`;

const LEADING = /* glsl */ `
uniform mat4 uDrum;
uniform float uScale;
${ROUTE}
Bird fly(float t) {
  vec3 at = route(t), ahead = route(t + .05) - at;
  float shown = smoothstep(4.1, 4.5, t) * (1. - smoothstep(6.4, 6.9, t));
  vec3 wing = normalize(cross(ahead, vec3(0., 0., 1.)));
  return Bird((uDrum * vec4(at, 1.)).xyz, mat3(uDrum) * ahead, mat3(uDrum) * (wing + vec3(0., 0., .35 * sin(t * 2.4))), uScale * .5,
    sin(t * 6.8) * .7 + .1, vec4(.92, 1.06, .96, shown), vec4(.08, .24, .18, shown));
}
`;

const DUST = /* glsl */ `
uniform mat4 uDrum;
uniform float uScale;
${ROUTE}
Dot particle(float t) {
  vec4 r = aSeed;
  vec3 at, color;
  float glow;
  if (r.w < .42) {
    // Vệt bụi sáng rơi lại sau đuôi chim đầu đàn.
    float born = 4.25 + r.x * 2.5, age = t - born;
    if (age < 0. || age > 1.5) return NONE;
    vec3 jitter = vec3(hash11(r.y * 91.), hash11(r.z * 57.), hash11(r.x * 73.)) - .5;
    at = route(born) + jitter * (.05 + age * .3) - vec3(0., 0., age * age * .12);
    glow = exp(-age * 2.4) * 1.7;
    color = mix(vec3(1., .92, .88), vec3(1., .3, .28), r.y * r.y);
  } else {
    // Bụi đỏ trắng cuộn quanh vành trống.
    float s = t - 4.3 - r.y * .9;
    if (s < 0.) return NONE;
    float th = r.x * 6.28318 + s * (.9 + .5 * r.z), radius = .78 + .34 * r.y + .1 * s * r.z;
    at = vec3(cos(th) * radius, sin(th) * radius, .02 + s * .16 * r.z * r.z + .05 * vnoise(vec2(th * 3., t)));
    glow = smoothstep(0., .5, s) * (.35 + .65 * vnoise(vec2(r.x * 60., t * 5.))) * .8;
    color = r.z < .5 ? vec3(1.1, .16, .1) : vec3(1., .84, .8);
  }
  return Dot((uDrum * vec4(at, 1.)).xyz, uScale * mix(.0028, .0062, r.z), vec4(color * glow * (1. - smoothstep(6.6, 7.4, t)) * 1.5, 0.));
}
`;

const FLAKE = /* glsl */ `
uniform mat4 uDrum;
uniform float uScale;
Leaf flight(float t) {
  vec4 r = aSeed;
  float s = t - 5.55 - r.x * .8;
  if (s < 0.) return NONE;
  float th = r.y * 6.28318 + s * (.5 + r.z * .6), radius = sqrt(r.z) * 1.5 + s * .16;
  vec3 at = vec3(cos(th) * radius, sin(th) * radius, .05 + s * (.12 + .5 * r.w * r.w));
  return Leaf((uDrum * vec4(at, 1.)).xyz, uScale * mix(.02, .042, r.w), r.yzw - .5 + .01, t * (2. + 3. * r.x) + r.y * 30., .6, smoothstep(0., .3, s), r.w, 1.);
}
`;

const MIST = /* glsl */ `
uniform float uCover;
vec4 veil(vec2 uv, float t) {
  float aspect = uResolution.x / uResolution.y;
  vec2 p = (uv - .5) * vec2(aspect, 1.);
  float drift = fbm(p * 2.1 / (.6 + uCover) + vec2(t * .16, -t * .1)) * .65 + fbm(p * 5.2 + vec2(-t * .22, t * .07)) * .35;
  float a = smoothstep(.72 - uCover, 1.12 - uCover, drift + .12 * (uv.y - .5));
  vec3 tone = mix(vec3(.36, .3, .33), vec3(.66, .58, .6), drift);
  // Đèn đầu phim: từ tối hẳn mở dần.
  float dark = 1. - smoothstep(.05, 1.3, t);
  return mix(vec4(tone * a, a), vec4(0., 0., 0., 1.), dark);
}
`;

/** Mở màn: ánh xiên quét mặt trống đồng giữa biển mây, chim Lạc rời vành, vân trống hóa bậc ruộng. */
export const createOpening: SceneFactory = (context) => {
  const random = new Random(2027);
  const scene = new PhotoScene(context, { plate: 'bien-may', path, grade: GRADE, bloom: 1.1 });
  const drum = new Drum(context.assets, 30);
  const uniforms = { uDrum: { value: drum.matrix }, uScale: { value: 1 } };
  const seeds = new Float32Array(BIRDS * 4);
  for (let i = 0; i < BIRDS; i += 1) seeds.set([(i + 0.45) / BIRDS, ((i * 5) % BIRDS) / BIRDS, random.next(), random.next()], i * 4);
  const flock = new Flock({ assets: context.assets, seeds, motion: RISING, uniforms, order: 40 });
  const leader = new Flock({ assets: context.assets, seeds: random.seeds(1), motion: LEADING, uniforms, order: 60 });
  const mist = { uCover: { value: 0 } };
  scene.add(
    drum,
    flock,
    new Sprites({ count: SPARKS, attributes: seeded(random, SPARKS, 'aSeed'), motion: DUST, uniforms, order: 50 }),
    leader,
    new Petals({
      assets: context.assets,
      count: FLAKES,
      attributes: seeded(random, FLAKES, 'aSeed'),
      flight: FLAKE,
      uniforms,
      order: 70,
      sun: [0.9, 0.72, 0.74],
      sky: [0.5, 0.42, 0.46],
      focus: DISTANCE,
    }),
    new Overlay({ veil: MIST, uniforms: mist, order: 90 }),
  );

  const { uKeyAt, uKey, uStar, uBandA, uBandB, uFlown, uTerrace } = drum.uniforms;
  scene.onFrame = (t, view) => {
    const track = view.portrait ? tall : wide;
    const center = scene.camera.pointAt(track.x.at(t), track.y.at(t), DISTANCE);
    const radius = scene.camera.heightAt(track.radius.at(t), DISTANCE);
    uniforms.uScale.value = radius;
    drum.pose({ center, radius, pitch: track.pitch.at(t), yaw: 0.05, spin: 0.5 - t * 0.055 });
    // Ánh xiên quét từ trái sang phải trong ba giây đầu rồi đứng yên phía sau trống.
    const sweep = smoothRamp(0.3, 3, t);
    uKeyAt.value.set(-1.5 + sweep * 0.9, 0.5 + sweep * 0.75, -1.7 + sweep * 0.2).multiplyScalar(radius).add(center);
    uKey.value.set(4.2, 4.1, 3.9).multiplyScalar(0.25 + 0.75 * smoothRamp(0.2, 1.6, t));
    uStar.value.w = smoothRamp(2.7, 4.1, t) * (1 - 0.6 * smoothRamp(5.9, 6.7, t));
    uBandA.value.set(0.5, 0.075, 0.62 * smoothRamp(3.1, 3.9, t) * (1 - smoothRamp(4.4, 5.6, t)), 0);
    uBandB.value.set(0.875, 0.05, 0.7 * smoothRamp(3.9, 4.7, t), 0);
    uFlown.value = smoothRamp(2.95, 3.9, t);
    uTerrace.value = smoothRamp(5.6, 7, t);
    mist.uCover.value = 1.15 * smoothRamp(6.6, 8.4, t);
  };
  return scene;
};
