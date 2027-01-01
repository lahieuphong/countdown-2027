import { Matrix4, Vector3 } from 'three';
import { CameraPath } from '../engine/cameraPath';
import { seeded } from '../engine/instances';
import { Decal, Overlay } from '../engine/overlay';
import { PhotoScene } from '../engine/photoScene';
import { Random } from '../engine/random';
import type { SceneFactory } from '../engine/scene';
import { Sprites } from '../engine/sprites';
import { Drum } from '../fx/drum';
import { smoothRamp } from '../timeline/easing';
import { MIDNIGHT_SEC, sceneById } from '../timeline/timeline';
import { anchorFor } from './anchors';
import { NIGHT } from './night';

const DISTANCE = 12;
const SPARKS = 900;
const { startSec: START } = sceneById('zero');

const path = new CameraPath(
  { cx: [[81, 0.45], [84.5, 0.5]], cy: [[81, 0.3], [84.5, 0.16]], span: [[81, 0.8], [84.5, 0.72]] },
  { span: [[81, 0.8], [84.5, 0.76]] },
  83.4,
);

/** Đêm trên biển mây: lấy hình khối của ảnh, hạ về ánh trăng và thêm sao phía trên chân trời. */
const NIGHT_CLOUDS = /* glsl */ `
uniform float uGlow;
vec3 grade(vec3 color, vec2 uv, vec3 mask) {
  float l = luma(color), sky = 1. - smoothstep(.3, .47, uv.y);
  vec3 moon = mix(vec3(.004, .008, .018), vec3(.17, .21, .3), smoothstep(.06, .85, l)) * (1. - sky);
  vec3 deep = mix(vec3(.02, .034, .07), vec3(.006, .011, .028), 1. - smoothstep(-.2, .45, skyUv.y));
  // Hai lớp sao cỡ khác nhau cho trời có chiều sâu.
  vec3 stars = starfield(skyUv * .82, 2.38, .1) + starfield(skyUv * 1.55 + 3.7, 2.38, .1);
  return moon + deep * sky + stars * sky * sky + color * uGlow * (.25 + .75 * smoothstep(.2, .9, l));
}
`;

/** Đĩa sáng mở lòng thành số 0; mười hạt sáng nằm trong lòng vành. */
const DISC = /* glsl */ `
uniform float uOpen, uShow;
vec4 decal(vec2 p, float t) {
  p *= 1.5;
  vec2 q = p / vec2(.74, 1.);
  float r = length(q), a = atan(q.y, q.x);
  float inner = uOpen * .56, width = (1. - inner) * .5, middle = inner + width;
  float x = (r - middle) / width;
  float inside = 1. - smoothstep(.93, 1., abs(x));
  if (uOpen < .05) inside = 1. - smoothstep(.97, 1., r);
  float bulge = sqrt(max(1. - x * x, 0.));
  float light = .5 + .5 * sin(a + 1.1);
  float grain = vnoise(vec2(a * 40., r * 34. - t * 2.)) * .5 + vnoise(vec2(a * 90. + t, r * 80.)) * .5;
  vec3 cream = mix(vec3(.62, .53, .47), vec3(1.25, 1.12, .98), bulge * (.45 + .55 * light));
  vec3 color = cream * (.8 + .34 * grain);
  float halo = exp(-max(abs(x) - 1., 0.) * width * 9.) * .16 + exp(-max(abs(x) - 1., 0.) * width * 30.) * .28;
  // Mười đốm sáng nhắc lại mười con số vừa qua.
  float cell = 6.28318 / 10., k = floor((a + t * .5) / cell + .5) * cell - t * .5;
  vec2 bead = vec2(cos(k), sin(k)) * middle;
  float d = length(q - bead);
  float lit = smoothstep(.0, 1., uOpen) * (.8 + .2 * sin(t * 7. + k * 3.));
  color += (vec3(1.5, 1.05, 1.2) * (1. - smoothstep(.02, .075, d)) + vec3(1., .42, .62) * exp(-d * d * 130.) * .7) * lit;
  vec3 glow = vec3(1., .8, .72) * halo * (1. - inside);
  return vec4((color * inside + glow) * uShow, inside * uShow);
}
`;

const FALLING = /* glsl */ `
uniform vec3 uCenter;
uniform float uScale;
/** Sao chổi hồng vòng về đỉnh vành sáng. */
Dot comet(vec4 r, float t) {
  float born = ${(START - 0.15).toFixed(2)} + r.x * 1.5, age = t - born, alive = step(0., age) * step(age, 1.1);
  float s = r.x, th = mix(-.9, 1.5, s);
  vec3 at = vec3(cos(th) * mix(1.9, .86, s), sin(th) * mix(1.4, 1.02, s), .2);
  at += (vec3(hash11(r.y * 91.), hash11(r.z * 57.), 0.) - vec3(.5, .5, 0.)) * (.03 + age * .28) - vec3(0., age * age * .16, 0.);
  vec3 color = mix(vec3(1.3, .5, .74), vec3(1.3, 1.1, 1.08), r.y) * exp(-age * 3.2) * 1.5 * alive;
  return Dot(uCenter + at * uScale, uScale * mix(.004, .012, r.z * r.z), vec4(color, 0.));
}
Dot particle(float t) {
  vec4 r = aSeed;
  if (r.w < .34) return comet(r, t);
  // Bụi sáng rơi quanh vành.
  float life = 2.2, k = fract(r.x + t / life);
  vec3 at = vec3((r.y - .5) * 3.6, mix(1.25, -1.25, k) + (r.z - .5) * .8, (r.z - .5) * 2.);
  at.x += .06 * sin(t * 2. + r.y * 30.);
  float shown = smoothstep(0., .15, k) * (1. - smoothstep(.6, 1., k)) * (.4 + .6 * step(.4, fract(r.z * 17. + t * 3.)));
  return Dot(uCenter + at * uScale, uScale * mix(.003, .008, r.z), vec4(vec3(1.1, .95, .88) * shown * .8, 0.));
}
`;

const FLARE = /* glsl */ `
uniform vec2 uAt;
uniform float uPower, uWhite;
vec4 veil(vec2 uv, float t) {
  float aspect = uResolution.x / uResolution.y;
  vec2 p = (uv - uAt) * vec2(aspect, 1.);
  float d = length(p);
  vec3 c = vec3(1.2, .5, .85) * exp(-d * 13.) * .8 + vec3(1.2, 1.1, 1.15) * exp(-d * 48.) * 1.6;
  c += vec3(1., .62, .82) * exp(-abs(p.y) * 190.) * exp(-abs(p.x) * 7.) * .6;
  vec2 q = (uv - .5) * vec2(aspect, 1.);
  float core = uWhite * (exp(-dot(q, q) * mix(60., .8, uWhite)) + smoothstep(.75, 1., uWhite) * .5);
  return vec4(c * uPower + vec3(1., .97, .9) * core * 1.6, 0.);
}
`;

/** Số 0: đĩa sáng mở lòng trong vành chim Lạc, tâm trống lóe đúng nhịp giao thừa. */
export const createZero: SceneFactory = (context) => {
  const random = new Random(8200);
  const glow = { value: 0 };
  const scene = new PhotoScene(context, {
    plate: 'bien-may',
    path,
    grade: NIGHT + NIGHT_CLOUDS,
    uniforms: { uGlow: glow },
    bloom: 1.25,
  });
  const drum = new Drum(context.assets, 30, { solid: false });
  const disc = { uOpen: { value: 0 }, uShow: { value: 0 } };
  const falling = { uCenter: { value: new Vector3() }, uScale: { value: 1 } };
  const flare = { uAt: { value: { x: 0.5, y: 0.2 } }, uPower: { value: 0 }, uWhite: { value: 0 } };
  const ring = new Decal({ decal: DISC, uniforms: disc, order: 36 });
  scene.add(
    drum,
    ring,
    new Sprites({ count: SPARKS, attributes: seeded(random, SPARKS, 'aSeed'), motion: FALLING, uniforms: falling, order: 50 }),
    new Overlay({ veil: FLARE, uniforms: flare, order: 60 }),
  );
  const { uKeyAt, uKey, uFill, uSkyUp, uSkyDown, uStar, uBandB, uKeep, uFade } = drum.uniforms;
  uFill.value.set(0.32, 0.4, 0.44);
  uSkyUp.value.set(0.34, 0.42, 0.46);
  uSkyDown.value.set(0.06, 0.09, 0.11);
  uStar.value.set(1.8, 1.15, 0.6, 0);
  uKey.value.set(3.4, 3.6, 3.3);
  uKeep.value.x = 0.7;
  uKeep.value.y = 0.985;

  const matrix = new Matrix4();
  const scale = new Vector3();
  scene.onFrame = (t, view) => {
    const [x, y, height] = anchorFor('zero', view);
    const center = scene.camera.pointAt(x, y, DISTANCE);
    const half = scene.camera.heightAt(height / 2, DISTANCE);
    const open = smoothRamp(START + 0.42, START + 1.02, t);
    const sway = Math.sin((t - START) * 1.6);
    const opening = 0.62 + 0.38 * smoothRamp(START - 0.3, START + 0.9, t);
    drum.pose({ center, radius: half * 1.55, pitch: -0.2 + sway * 0.05, yaw: 0.42 - (t - START) * 0.12, spin: (t - START) * 0.22 });
    uFade.value = smoothRamp(START + 0.3, START + 1, t);
    uKeyAt.value.set(-1.6, 1.8, 0.7).multiplyScalar(half * 1.55).add(center);
    uBandB.value.set(0.86, 0.09, 0.05 * open, 0);
    matrix.makeRotationY(sway * 0.05).setPosition(center);
    ring.place(matrix.scale(scale.setScalar(half * 1.5 * opening)));
    disc.uOpen.value = open;
    disc.uShow.value = smoothRamp(START - 0.25, START + 0.25, t);
    falling.uCenter.value.copy(center);
    falling.uScale.value = half;
    flare.uAt.value.x = x + 0.02;
    flare.uAt.value.y = y - (height / 2) * 0.92;
    const beat = smoothRamp(START + 1.5, MIDNIGHT_SEC + 0.04, t);
    flare.uPower.value = smoothRamp(START - 0.1, START + 0.4, t) * (1 - 0.55 * open);
    flare.uWhite.value = view.calm ? beat * 0.4 : beat ** 4;
    glow.value = 0.015 + 0.3 * beat ** 3;
  };
  return scene;
};
