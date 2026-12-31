import { Matrix4, Quaternion, Vector3, Vector4 } from 'three';
import { CameraPath } from '../engine/cameraPath';
import { seeded } from '../engine/instances';
import { Decal } from '../engine/overlay';
import { PhotoScene } from '../engine/photoScene';
import { Random } from '../engine/random';
import type { SceneFactory } from '../engine/scene';
import { Sprites } from '../engine/sprites';
import type { View } from '../engine/view';
import { Cutouts, cutoutAspect, type CutoutId } from '../fx/cutouts';
import { Drum } from '../fx/drum';
import { Fireworks, type Shell } from '../fx/fireworks';
import { Flock } from '../fx/flock';
import { flatLine, lineWidth, raisedLine, scatterOn } from '../fx/lettering';
import { Petals } from '../fx/petals';
import { FlatTitle, GoldTitle } from '../fx/titles';
import { smoothRamp } from '../timeline/easing';
import { Track } from '../timeline/keyframes';
import { sceneById } from '../timeline/timeline';
import { NIGHT } from './night';
import { GOLD, SILVER, VIOLET } from './shows/palette';

const DISTANCE = 12;
const UP = new Vector3(0, 1, 0);
const { startSec: START } = sceneById('map');
/** Trống nhường chỗ cho lời chúc. */
const ASIDE = [125.4, 128] as const;
const WRITE = [127.3, 128.7] as const;
const YEAR = [128.35, 129.5] as const;

const path = new CameraPath(
  { cx: [[116, 0.5], [134, 0.5]], cy: [[116, 0.02], [121, 0.08], [134, 0.14]], span: [[116, 0.8], [134, 0.72]], x: [[116, -18], [134, 18]] },
  {},
  130,
);

/** Đêm xanh thẫm trên biển mây, tối hẳn phía sau chữ. */
const GRADE = /* glsl */ `
uniform vec3 uFlash;
vec3 grade(vec3 color, vec2 uv, vec3 mask) {
  float l = luma(color), sky = 1. - smoothstep(.3, .47, uv.y);
  vec3 cloud = mix(vec3(.003, .006, .011), vec3(.034, .055, .075), smoothstep(.06, .85, l)) * (1. - sky);
  float drift = fbm(vec2(skyUv.x * 3.4 - uTime * .012, skyUv.y * 4.2 + 3.));
  vec3 deep = mix(vec3(.008, .017, .026), vec3(.0035, .007, .015), 1. - smoothstep(-.4, .45, skyUv.y)) * (.55 + .95 * drift);
  deep += starfield(skyUv, 2.38, .02) * .35 * (1. - smoothstep(.35, .55, drift));
  return cloud + deep * sky + (cloud * .5 + vec3(.0035, .004, .006) * (.4 + drift)) * min(uFlash, vec3(1.6));
}
`;

/** Bố cục theo khung an toàn: x theo bề ngang, y theo chiều cao, cỡ theo cạnh ngắn hơn. */
interface Layout {
  readonly drumX: Track;
  readonly drumY: Track;
  /** Bán kính trống theo chiều cao khung 16:9 hoặc bề ngang khung dọc. */
  readonly drumRadius: Track;
  readonly greeting: { readonly x: number; readonly y: number; readonly width: number };
  readonly year: { readonly x: number; readonly y: number; readonly width: number };
  readonly apricot: { readonly x: number; readonly y: number; readonly height: number };
  readonly peach: { readonly x: number; readonly y: number; readonly height: number };
}

const WIDE: Layout = {
  drumX: new Track([[START, 0.5], [ASIDE[0], 0.5], [ASIDE[1], 0.735], [134, 0.74]]),
  drumY: new Track([[START, 0.5], [ASIDE[0], 0.5], [ASIDE[1], 0.52]]),
  drumRadius: new Track([[START, 0.3], [121.4, 0.38], [ASIDE[0], 0.43], [ASIDE[1], 0.575], [134, 0.585]]),
  greeting: { x: 0.256, y: 0.4, width: 0.43 },
  year: { x: 0.256, y: 0.705, width: 0.41 },
  apricot: { x: 0.125, y: 0.895, height: 0.33 },
  peach: { x: 0.905, y: 0.14, height: 0.5 },
};

const TALL: Layout = {
  drumX: new Track([[START, 0.5], [134, 0.5]]),
  drumY: new Track([[START, 0.47], [ASIDE[0], 0.46], [ASIDE[1], 0.31], [134, 0.31]]),
  drumRadius: new Track([[START, 0.36], [121.4, 0.43], [ASIDE[0], 0.46], [ASIDE[1], 0.54], [134, 0.55]]),
  greeting: { x: 0.5, y: 0.612, width: 0.86 },
  year: { x: 0.5, y: 0.758, width: 0.78 },
  apricot: { x: 0.24, y: 0.915, height: 0.42 },
  peach: { x: 0.84, y: 0.09, height: 0.62 },
};

/** Tàn pháo tụ về, thắp dần ngôi sao rồi các vành hoa văn. */
const GATHER = /* glsl */ `
uniform mat4 uDrum;
uniform float uScale;
Dot particle(float t) {
  vec4 r = aSeed, q = aSeedB;
  float radius = mix(.05, 1., sqrt(r.x)), reach = ${(START + 0.9).toFixed(2)} + radius * 2.3;
  float s = clamp((t - reach + 1.7) / 1.7, 0., 1.), e = s * s * (3. - 2. * s);
  float th = r.y * 6.28318 + (1. - e) * (1.8 + q.x);
  vec3 goal = vec3(cos(th) * radius, sin(th) * radius, .02);
  vec3 start = vec3((q.y - .5) * 5.2, (q.z - .35) * 3.4, .4 + q.w * 1.6);
  vec3 at = mix(start, goal, e);
  at.z += sin(e * 3.1416) * .5 * q.x;
  float age = max(t - reach, 0.), shown = smoothstep(${(START - 0.2).toFixed(2)}, ${(START + 0.6).toFixed(2)}, t - r.z * .6) * exp(-age * 2.6);
  vec3 color = mix(vec3(1.5, 1.14, .66), mix(vec3(1.1, .72, 1.3), vec3(1.3, .6, .7), q.w), (1. - e) * step(.45, r.w));
  float twinkle = .5 + .5 * sin(t * mix(5., 11., q.x) + r.w * 40.);
  return Dot((uDrum * vec4(at, 1.)).xyz, uScale * mix(.0036, .0095, r.z * r.z), vec4(color * shown * (.45 + .75 * twinkle), 0.));
}
`;

/** Hạt xếp thành lời chúc, dòng chữ nét hiện lên ngay sau đó. */
const SCRIBE = /* glsl */ `
uniform mat4 uLine;
uniform float uWidth, uEm;
Dot particle(float t) {
  vec4 r = aSeed;
  float x = aGoal.x / uWidth + .5, arrive = ${WRITE[0].toFixed(2)} + x * ${(WRITE[1] - WRITE[0]).toFixed(2)} + r.x * .22;
  float s = clamp((t - arrive + 1.1) / 1.1, 0., 1.), e = 1. - pow(1. - s, 3.);
  vec3 start = vec3(aGoal + vec2(mix(.6, 3.6, r.y), (r.z - .5) * 2.4), (r.w - .3) * 1.6);
  vec3 at = mix(start, vec3(aGoal, 0.), e);
  at.y += sin(s * 3.1416) * (r.w - .5) * .5;
  float shown = smoothstep(0., .25, s) * (1. - smoothstep(.1, .55, t - arrive));
  return Dot((uLine * vec4(at, 1.)).xyz, uEm * mix(.011, .024, r.z), vec4(mix(vec3(1.3, .95, .6), vec3(1.2, 1.12, 1.), r.w) * shown, 0.));
}
`;

/** Đàn chim Lạc: vào khung từ mép phải theo hình mũi tên rồi bay chéo lên góc trái. */
const FLYING = /* glsl */ `
uniform vec3 uGate, uTurn, uAway;
uniform float uScale;
vec3 route(float s) { float k = 1. - s; return uGate * k * k + uTurn * 2. * k * s + uAway * s * s; }
Bird fly(float t) {
  float rank = floor(aSeed.x * 11.), wing = mod(rank, 2.) < .5 ? -1. : 1., row = ceil(rank * .5);
  float s = (t - 125.7 - row * .13) / 7.6;
  vec3 at = route(s), ahead = normalize(route(s + .01) - at), side = normalize(cross(vec3(0., 0., 1.), ahead));
  at += side * wing * row * uScale * .17 * (1. + .15 * sin(t * .8 + rank)) + vec3(0., sin(t * 1.7 + rank) * uScale * .02, 0.);
  float shown = smoothstep(0., .06, s) * (1. - smoothstep(.93, 1., s));
  return Bird(at, ahead, side + vec3(0., .25, .5), uScale * .19 * mix(1.15, .62, s), sin(t * 7.2 + rank * 1.7) * .8, vec4(vec3(.95, 1.02, .92), shown), vec4(.12, .22, .19, shown));
}
`;

/** Cánh đào rơi chéo khung hình. */
const FALLING = /* glsl */ `
uniform vec3 uCameraAt;
uniform vec4 uText;
uniform float uWide, uTall;
Leaf flight(float t) {
  vec4 r = aSeed, q = aSeedB;
  float life = mix(7., 12., r.x), k = fract(r.y + t / life), depth = mix(3.5, 15., r.z);
  vec3 p = uCameraAt + vec3(((q.x - .5) * 1.25 - k * .16) * uWide * depth, mix(.62, -.62, k) * uTall * depth, -depth);
  p.x += sin(t * 1.1 + q.y * 20.) * .25;
  // Cánh hoa tan trước khi lướt qua lời chúc, để chữ luôn đọc rõ.
  vec4 clip = projectionMatrix * viewMatrix * vec4(p, 1.);
  vec2 off = abs(clip.xy / clip.w - uText.xy) / uText.zw;
  float shown = smoothstep(${(ASIDE[0] - 0.4).toFixed(2)}, ${(ASIDE[1] - 0.4).toFixed(2)}, t - r.w) * smoothstep(1., 1.3, max(off.x, off.y));
  return Leaf(p, mix(.09, .15, q.z), r.yzw - .5 + .01, t * (1.2 + 1.6 * r.x) + q.y * 30., .55, shown, q.w, .8);
}
`;

const DUST = /* glsl */ `
uniform vec3 uCameraAt;
uniform float uWide, uTall;
Dot particle(float t) {
  vec4 r = aSeed;
  float k = fract(r.y + t * mix(.02, .05, r.x)), depth = mix(4., 14., r.z);
  vec3 p = uCameraAt + vec3((r.x - .5) * uWide * depth + sin(t * .5 + r.w * 20.) * .2, mix(-.6, .6, k) * uTall * depth, -depth);
  float shown = smoothstep(${(START + 2).toFixed(2)}, ${(START + 5).toFixed(2)}, t) * smoothstep(0., .15, k) * (1. - smoothstep(.8, 1., k));
  return Dot(p, mix(.008, .02, r.w), vec4(vec3(1.2, .9, .55) * shown * (.2 + .6 * abs(sin(t * 1.6 + r.w * 30.))), 0.));
}
`;

/** Nền tối dịu sau lời chúc, để vành trống không lẫn vào chữ. */
const SHADE = 'uniform float uShade; vec4 decal(vec2 p, float t) { float a = (1. - smoothstep(.35, 1., length(p))) * .86 * uShade; return vec4(vec3(.002, .004, .008) * a, a); }';

const BRANCH = /* glsl */ `
uniform vec3 uAt;
uniform vec2 uHalf;
uniform float uTurned, uShown;
Card card(float t) {
  // Cành đung đưa quanh gốc nằm ngoài khung hình.
  float a = sin(t * .9 + uTurned) * .012 + sin(t * 2.1) * .004, c = cos(a) * uTurned, s = sin(a) * uTurned;
  return Card(uAt, vec3(c, s, 0.) * uHalf.x, vec3(-s, c, 0.) * uHalf.y, 0., vec4(vec3(1.), uShown));
}
`;

/** Hoa nhận ánh ấm từ mặt trống, mép ảnh mờ dần vào đêm. */
const branchPaint = (fade: string): string => /* glsl */ `
vec4 paint(vec3 photo, float alpha, vec2 uv, vec4 tint) {
  vec3 c = photo * mix(vec3(.62, .5, .52), vec3(1.05, .92, .95), smoothstep(.1, .75, luma(photo)));
  alpha *= ${fade} * tint.a;
  return vec4(c, 1.) * alpha;
}
`;

interface Branch {
  readonly cutout: Cutouts;
  readonly uAt: { readonly value: Vector3 };
  readonly uHalf: { readonly value: { x: number; y: number } };
  readonly uShown: { value: number };
}

const GATHERED = 3200;
const SCRIBED = 3400;
const PETALS = 90;
const MOTES = 260;

const ROSE = [1.3, 0.3, 0.42] as const;
/** Pháo xa: vài quả tiễn đêm hội lúc mở cảnh, sau đó thưa dần quanh lời chúc. */
const SHELLS: readonly (Omit<Shell, 'at' | 'radius' | 'burstSec'> & { readonly t: number; readonly u: number; readonly v: number; readonly r: number })[] = [
  { t: 116.9, u: 0.2, v: -0.06, r: 0.24, kind: 'willow', stars: 300, color: VIOLET, life: 3 },
  { t: 117.3, u: 0.74, v: 0.02, r: 0.2, kind: 'core', stars: 340, color: SILVER, fade: VIOLET },
  { t: 117.8, u: 0.4, v: -0.12, r: 0.2, kind: 'willow', stars: 280, color: ROSE, life: 2.8 },
  { t: 118.3, u: 0.62, v: -0.2, r: 0.16, kind: 'sphere', stars: 240, color: GOLD, twinkle: 0.6 },
  { t: 126.2, u: 0.2, v: 0.0, r: 0.07, kind: 'sphere', stars: 150, color: ROSE, bright: 0.7 },
  { t: 127.5, u: 0.3, v: -0.04, r: 0.055, kind: 'core', stars: 130, color: VIOLET, bright: 0.8 },
  { t: 129, u: 0.12, v: 0.0, r: 0.05, kind: 'sphere', stars: 120, color: SILVER, bright: 0.8 },
  { t: 130.4, u: 0.34, v: -0.1, r: 0.06, kind: 'sphere', stars: 130, color: GOLD, bright: 0.7 },
  { t: 131.7, u: 0.16, v: -0.06, r: 0.07, kind: 'core', stars: 150, color: SILVER, bright: 0.8 },
  { t: 132.7, u: 0.31, v: -0.02, r: 0.075, kind: 'sphere', stars: 160, color: [0.8, 0.86, 1.2], bright: 0.75 },
];

/** Trống đồng đón lời chúc năm mới giữa cành mai và cành đào. */
export const createClosing: SceneFactory = (context) => {
  const { assets } = context;
  const random = new Random(134);
  const flash = { value: new Vector3() };
  const scene = new PhotoScene(context, { plate: 'bien-may', path, grade: NIGHT + GRADE, uniforms: { uFlash: flash }, bloom: 1.05 });
  const { camera, plate } = scene;
  const distance = plate.spec.wall * 0.8;
  const fireworks = new Fireworks(
    SHELLS.map(({ t, u, v, r, ...shell }) => ({ ...shell, at: plate.place(u, v, distance), radius: r * plate.spec.lens.height * distance, burstSec: t })),
    { order: 10, seed: 134 },
  );
  flash.value = fireworks.flash.value;

  const drum = new Drum(assets, 20);
  const { uKeyAt, uKey, uFill, uSkyUp, uSkyDown, uStar, uBandB, uKeep, uEmber } = drum.uniforms;
  uFill.value.set(0.22, 0.34, 0.33);
  uSkyUp.value.set(0.2, 0.3, 0.3);
  uSkyDown.value.set(0.03, 0.05, 0.06);
  uEmber.value.set(1.4, 0.86, 0.36);
  uStar.value.set(1.5, 1.08, 0.62, 0);

  const letters = flatLine('greeting');
  const greeting = new FlatTitle(letters, lineWidth('greeting'), 62);
  const year = new GoldTitle(raisedLine('year', 0.1, 0.05), lineWidth('year'), 64);

  const gather = { uDrum: { value: drum.matrix }, uScale: { value: 1 } };
  const scribe = { uLine: { value: new Matrix4() }, uWidth: { value: lineWidth('greeting') }, uEm: { value: 1 } };
  const flying = { uGate: { value: new Vector3() }, uTurn: { value: new Vector3() }, uAway: { value: new Vector3() }, uScale: { value: 1 } };
  const frame = { uCameraAt: { value: camera.position }, uWide: { value: 1 }, uTall: { value: 1 } };
  /** Khung chữ theo tọa độ màn hình −1..1: tâm và nửa cạnh. */
  const text = { value: new Vector4() };
  const shade = { uShade: { value: 0 } };
  const veil = new Decal({ decal: SHADE, uniforms: shade, order: 45 });

  const branch = (id: CutoutId, turned: 1 | -1, fade: string): Branch => {
    const uAt = { value: new Vector3() };
    const uHalf = { value: { x: 1, y: 1 } };
    const uShown = { value: 0 };
    const cutout = new Cutouts({ assets, id, count: 1, motion: BRANCH, paint: branchPaint(fade), uniforms: { uAt, uHalf, uShown, uTurned: { value: turned } }, order: 70 });
    return { cutout, uAt, uHalf, uShown };
  };
  const apricot = branch('canh-mai', 1, '1.');
  // Cành đào xoay nửa vòng để gốc cành đi vào từ góc trên bên phải.
  const peach = branch('canh-dao-cay', -1, 'smoothstep(.0, .1, uv.y) * (1. - smoothstep(.86, 1., uv.x))');

  const flock = new Flock({ assets, seeds: Float32Array.from({ length: 44 }, (_, i) => (i % 4 === 0 ? (i / 4 + 0.5) / 11 : random.next())), motion: FLYING, uniforms: flying, order: 58 });
  scene.add(
    fireworks,
    drum,
    new Sprites({ count: GATHERED, attributes: seeded(random, GATHERED, 'aSeed', 'aSeedB'), motion: GATHER, uniforms: gather, order: 40 }),
    veil,
    new Sprites({ count: MOTES, attributes: seeded(random, MOTES, 'aSeed'), motion: DUST, uniforms: frame, order: 50 }),
    flock,
    greeting,
    new Sprites({ count: SCRIBED, attributes: { aGoal: { size: 2, array: scatterOn(letters, SCRIBED, random) }, ...seeded(random, SCRIBED, 'aSeed') }, motion: SCRIBE, uniforms: scribe, order: 63 }),
    year,
    apricot.cutout,
    peach.cutout,
    new Petals({
      assets,
      count: PETALS,
      attributes: seeded(random, PETALS, 'aSeed', 'aSeedB'),
      flight: FALLING,
      uniforms: { ...frame, uText: text },
      order: 80,
      sun: [0.85, 0.7, 0.66],
      sky: [0.3, 0.32, 0.38],
      focus: DISTANCE,
    }),
  );

  const layout = (view: View): Layout => (view.portrait ? TALL : WIDE);
  /** Khung an toàn 16:9 nằm giữa màn hình rộng, hoặc cả bề ngang ở khung dọc. */
  const safe = (view: View): number => (view.portrait ? 1 : Math.min(1, 16 / 9 / view.aspect));
  const at = (view: View, x: number, y: number, away = DISTANCE): Vector3 => camera.pointAt(0.5 + (x - 0.5) * safe(view), y, away);
  const turn = new Quaternion();
  const size = new Vector3();
  const matrix = new Matrix4();

  scene.onFrame = (t, view) => {
    const { drumX, drumY, drumRadius, greeting: line, year: number, apricot: mai, peach: dao } = layout(view);
    const height = camera.heightAt(1, DISTANCE);
    const width = height * view.aspect * safe(view);
    const unit = view.portrait ? width : height * Math.min(1, (view.aspect * 9) / 16);

    const center = at(view, drumX.at(t), drumY.at(t));
    const radius = drumRadius.at(t) * unit;
    const front = smoothRamp(START + 0.7, START + 3.5, t);
    drum.pose({ center, radius, pitch: -0.34 + 0.26 * smoothRamp(START + 1, START + 5, t), yaw: 0.16 * Math.cos((t - START) * 0.32), spin: (t - START) * 0.045 });
    uKeep.value.y = front >= 1 ? 1 : 0.04 + front * 0.98;
    uBandB.value.set(front, 0.03, 0.55 * smoothRamp(START + 0.7, START + 1.2, t) * (1 - smoothRamp(START + 3.1, START + 4, t)), 0);
    uStar.value.w = 0.25 + 0.65 * smoothRamp(START + 0.5, START + 1.6, t) - 0.3 * smoothRamp(START + 3.5, START + 6, t) + 0.05 * Math.sin(t * 1.9);
    // Khi nhường chỗ cho lời chúc, đèn chuyển sang phải để vành trái chìm vào bóng.
    const aside = smoothRamp(ASIDE[0], ASIDE[1], t);
    uKeyAt.value.set(-1.4 + 2.9 * aside + 0.4 * Math.sin(t * 0.35), 1.5 - 0.3 * aside, 1.1 - 0.5 * aside).multiplyScalar(radius).add(center);
    uKey.value.setScalar(2.4 * smoothRamp(START + 0.6, START + 3, t) * (1 - 0.35 * aside));
    uFill.value.set(0.22, 0.34, 0.33).multiplyScalar(1 - 0.62 * aside);
    gather.uScale.value = radius;

    const em = (line.width * width) / lineWidth('greeting');
    matrix.compose(at(view, line.x, line.y), turn.identity(), size.setScalar(em));
    greeting.place(matrix);
    greeting.reveal.value = smoothRamp(WRITE[0] + 0.2, WRITE[1] + 0.45, t);
    scribe.uLine.value.copy(matrix);
    scribe.uEm.value = em;

    const block = (number.width * width) / lineWidth('year');
    turn.setFromAxisAngle(UP, 0.05 * Math.sin((t - YEAR[0]) * 0.7) - 0.05);
    matrix.compose(at(view, number.x, number.y), turn, size.setScalar(block));
    year.place(matrix);
    year.reveal.value = smoothRamp(YEAR[0], YEAR[1], t);
    year.sweep.value = -0.4 + 2 * smoothRamp(130.2, 132, t);

    shade.uShade.value = smoothRamp(ASIDE[0] + 0.8, WRITE[1], t);
    const [above, below] = [line.y - 0.09, number.y + 0.03];
    text.value.set((line.x - 0.5) * safe(view) * 2, 1 - above - below, line.width * safe(view), below - above);
    veil.place(matrix.compose(at(view, line.x, (line.y + number.y) / 2 + 0.02), turn.identity(), size.set(width * line.width * 0.86, height * (view.portrait ? 0.24 : 0.46), 1)));

    for (const [{ cutout, uAt, uHalf, uShown }, spot, id, from, side] of [
      [apricot, mai, 'canh-mai', 125.7, -1],
      [peach, dao, 'canh-dao-cay', 125.9, 1],
    ] as const) {
      const slide = 1 - smoothRamp(from, from + 1.7, t);
      uAt.value.copy(camera.pointAt(spot.x + side * slide * 0.16, spot.y - side * slide * 0.12, DISTANCE));
      const half = (spot.height * unit) / 2;
      uHalf.value.x = half * cutoutAspect(id);
      uHalf.value.y = half;
      uShown.value = smoothRamp(from, from + 0.9, t);
      cutout.mesh.visible = uShown.value > 0;
    }

    flying.uScale.value = unit * 0.36;
    flying.uGate.value.copy(at(view, 1.12, 0.62));
    flying.uTurn.value.copy(at(view, view.portrait ? 0.7 : 0.72, -0.12));
    flying.uAway.value.copy(at(view, view.portrait ? 0.08 : 0.1, 0.16));
    frame.uTall.value = camera.heightAt(1, 1);
    frame.uWide.value = frame.uTall.value * view.aspect;
  };
  return scene;
};
