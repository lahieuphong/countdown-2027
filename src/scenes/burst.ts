import { Matrix4, Vector3 } from 'three';
import { seeded } from '../engine/instances';
import { Decal, Overlay } from '../engine/overlay';
import type { PhotoScene } from '../engine/photoScene';
import { Random } from '../engine/random';
import type { SceneContext } from '../engine/scene';
import { Sprites } from '../engine/sprites';
import type { View } from '../engine/view';
import { Drum } from '../fx/drum';
import { smoothRamp } from '../timeline/easing';
import { Track } from '../timeline/keyframes';
import { MIDNIGHT_SEC } from '../timeline/timeline';

const GRAINS = 6400;
const EMBERS = 1300;
const DISTANCE = 60;
const RAYS = 14;

const T0 = MIDNIGHT_SEC.toFixed(3);

const GRAIN = /* glsl */ `
uniform vec3 uCenter;
uniform float uScale, uHeat;
Dot particle(float t) {
  float u = t - ${T0};
  if (u < 0.) return NONE;
  vec4 r = aSeed;
  float open = 1. - exp(-u * 9.);
  float turn = u * .1 * (1. - smoothstep(.7, 1.6, u));
  mat2 spin = mat2(cos(turn), sin(turn), -sin(turn), cos(turn));
  vec2 star = spin * aStar.xy * open * (1. - .16 * smoothstep(.5, 1.2, u));
  // Từ ngôi sao mặt trống nở thành hoa mai, mỗi hạt đi lệch nhịp một chút.
  float k = smoothstep(0., 1., (u - .78 - r.x * .42) / .62);
  vec2 at = mix(star, aFlower.xy * (1. + .05 * sin(u * 2.2)), k);
  at += vec2(cos(k * 3.1416), sin(k * 3.1416)) * sin(k * 3.1416) * (r.y - .5) * .3;
  // Tàn cánh hoa rơi như liễu rủ.
  float loose = max(u - 2.05 - r.z * 1.1, 0.);
  at.y -= .55 * (loose - (1. - exp(-1.6 * loose)) / 1.6) * 1.6;
  at.x += (r.w - .5) * .05 * loose;
  float fade = 1. - smoothstep(.5, 2.1, loose);
  float shimmer = .5 + .9 * step(.35, fract(r.w * 31. + t * (3. + 4. * r.y)));
  vec3 gold = mix(vec3(1.3, .9, .42), vec3(1.25, 1.08, .8), r.y), white = vec3(1.2, 1.18, 1.15);
  vec3 color = mix(mix(vec3(1.25, 1.08, .78), gold, k), white, aFlower.z * k);
  float edge = mix(aStar.z, aFlower.w, k);
  float hot = mix(smoothstep(0., .8, u), 1. + 2.5 * exp(-u * 5.), uHeat);
  vec3 p = uCenter + vec3(at, (r.z - .5) * .04) * uScale;
  return Dot(p, uScale * mix(.006, .0115, r.w) * mix(1., .8, k), vec4(color * hot * fade * shimmer * mix(.8, 1.9, edge), 0.));
}
`;

const EMBER = /* glsl */ `
uniform vec3 uCenter;
uniform float uScale, uHeat;
Dot particle(float t) {
  float u = t - ${T0};
  if (u < 0.) return NONE;
  vec4 r = aSeed;
  float th = r.x * 6.28318, y = r.y * 2. - 1., s = sqrt(1. - y * y), k = 1.5 + r.z;
  vec3 way = vec3(cos(th) * s, sin(th) * s, y) * mix(1.4, 5.2, pow(r.w, .8));
  vec3 at = way * (1. - exp(-k * u)) / k * 1.9 - vec3(0., .17 * (u - (1. - exp(-1.4 * u)) / 1.4), 0.);
  at.x += .05 * sin(t * 1.3 + r.y * 30.) * u;
  float flicker = .35 + .8 * step(.45, fract(r.z * 23. + t * (1.6 + 3. * r.x)));
  float fade = smoothstep(0., .05, u) * (1. - smoothstep(2.4 + r.z, 3.8 + r.z, u)) * 1.5;
  vec3 color = mix(vec3(1.2, .84, .4), vec3(1.05, 1.02, 1.), step(.42, r.z));
  float hot = mix(.7 * smoothstep(0., .8, u), .7 + 2. * exp(-u * 3.), uHeat);
  return Dot(uCenter + at * uScale, uScale * mix(.004, .0105, r.w * r.x), vec4(color * flicker * fade * hot, 0.));
}
`;

/** Ba vòng chấm sáng theo dải răng lược của mặt trống. */
const DASHES = /* glsl */ `
uniform float uShow;
vec4 decal(vec2 p, float t) {
  float u = t - ${T0}, r = length(p), a = atan(p.y, p.x);
  vec3 sum = vec3(0.);
  float shrink = 1. - .2 * smoothstep(.45, 1.1, u), stretch = 1. + 2.2 * smoothstep(.6, 1.3, u);
  for (int i = 0; i < 3; i++) {
    float fi = float(i), n = 72. + fi * 14., radius = (.72 + fi * .115) * shrink * (1. - exp(-u * (11. - fi * 1.8)));
    float cell = (fract(a / 6.28318 * n + fi * .5 + (mod(fi, 2.) - .5) * u * 2.2) - .5) * 6.28318 * radius / n;
    vec2 d = vec2(cell, r - radius);
    float bar = length(max(abs(d) - vec2(.002, .022 * stretch), 0.)) - .0095;
    float on = .75 + .5 * vnoise(vec2(a * 9. + fi * 7., t * 4.));
    sum += vec3(1.25, 1.12, .84) * on * ((1. - smoothstep(-.004, .006, bar)) * 1.5 + exp(-max(bar, 0.) * 70.) * .16);
  }
  return vec4(sum * uShow, 0.);
}
`;

const FLASH = /* glsl */ `
uniform float uPeak;
uniform vec2 uAt;
vec4 veil(vec2 uv, float t) {
  float u = t - ${T0};
  vec2 p = (uv - uAt) * vec2(uResolution.x / uResolution.y, 1.);
  float d = length(p), white = exp(-u * 9.) * uPeak, ring = exp(-sq((d - u * 1.9) / .09)) * exp(-u * 4.5) * .55 * uPeak;
  vec3 c = vec3(1.7, 1.62, 1.46) * white * (.45 + .9 * exp(-d * d * 3.)) + vec3(1.2, .95, .6) * ring;
  c += vec3(1., .8, .46) * exp(-d * 5.5) * .24 * exp(-u * .7);
  return vec4(c, clamp(white * .8, 0., 1.));
}
`;

/** Từ tâm trống: sao mười bốn cánh, ba vòng chấm sáng, rồi hoa mai năm cánh rơi tàn vàng. */
export class MidnightBurst {
  /** uHeat = 1 là lóe sáng lúc nổ, 0 là sáng dần lên. */
  private readonly uniforms = { uCenter: { value: new Vector3() }, uScale: { value: 1 }, uHeat: { value: 1 } };
  private readonly flash = { uPeak: { value: 1 }, uAt: { value: { x: 0.5, y: 0.5 } } };
  private readonly dashes = { uShow: { value: 1 } };
  private readonly rings: Decal;
  private readonly drum: Drum;
  private readonly matrix = new Matrix4();
  private readonly scale = new Vector3();
  /** Độ cao của tâm trên khung hình, theo giây kể từ giao thừa. */
  private readonly height = new Track([[0, 0.5], [1, 0.47], [2, 0.4], [3.4, 0.33]]);

  constructor(
    private readonly scene: PhotoScene,
    context: SceneContext,
  ) {
    const random = new Random(84);
    const star = new Float32Array(GRAINS * 4);
    const flower = new Float32Array(GRAINS * 4);
    for (let i = 0; i < GRAINS; i += 1) {
      star.set(starPoint(random), i * 4);
      flower.set(flowerPoint(random), i * 4);
    }
    this.drum = new Drum(context.assets, 30, { solid: false, compact: true });
    this.rings = new Decal({ decal: DASHES, uniforms: this.dashes, order: 41 });
    const { uniforms } = this;
    scene.add(
      this.drum,
      this.rings,
      new Sprites({
        count: GRAINS,
        attributes: { aStar: { size: 4, array: star }, aFlower: { size: 4, array: flower }, ...seeded(random, GRAINS, 'aSeed') },
        motion: GRAIN,
        uniforms,
        order: 42,
      }),
      new Sprites({ count: EMBERS, attributes: seeded(random, EMBERS, 'aSeed'), motion: EMBER, uniforms, order: 43, shutter: 1 / 28 }),
      new Overlay({ veil: FLASH, uniforms: this.flash, order: 90 }),
    );
  }

  update(t: number, view: View): void {
    const { camera } = this.scene;
    const u = t - MIDNIGHT_SEC;
    const y = this.height.at(u);
    const center = camera.pointAt(0.5, y, DISTANCE);
    const unit = camera.heightAt(view.portrait ? 0.2 : 0.33, DISTANCE);
    this.uniforms.uCenter.value.copy(center);
    this.uniforms.uScale.value = unit;
    this.uniforms.uHeat.value = view.calm ? 0 : 1;
    this.dashes.uShow.value = 0.75 * (1 - smoothRamp(0.8, 1.4, u));
    this.rings.place(this.matrix.makeTranslation(center).scale(this.scale.setScalar(unit * 1.25)));
    this.drum.pose({ center, radius: unit * 1.75, pitch: 0, yaw: 0, spin: u * 0.12 });
    const { uFade, uLine, uKey, uFill, uSkyUp } = this.drum.uniforms;
    uFade.value = 0.16 * smoothRamp(0.4, 1, u) * (1 - smoothRamp(1.7, 2.7, u));
    uLine.value = 0.5;
    uKey.value.setScalar(0);
    uFill.value.setScalar(0);
    uSkyUp.value.setScalar(0.02);
    this.flash.uAt.value.y = y;
    this.flash.uPeak.value = view.calm ? 0 : 1;
  }

  /** Ánh vàng hắt xuống thành phố; sáng lên từ từ khi người xem cần giảm chuyển động. */
  static light(t: number, calm: boolean): number {
    const u = t - MIDNIGHT_SEC;
    const afterglow = 0.55 * Math.exp(-u * 0.35);
    if (calm) return afterglow * smoothRamp(0, 1.5, u);
    return u < 0 ? 0 : Math.exp(-u * 3) * 2.2 + afterglow;
  }
}

/** Ngôi sao mười bốn cánh: viền sáng, lòng rải hạt thưa. Thành phần z là độ gần viền. */
function starPoint(random: Random): number[] {
  const ray = Math.floor(random.next() * RAYS);
  const angle = (ray / RAYS) * Math.PI * 2 + Math.PI / 2;
  const s = random.next() ** 0.8;
  const half = 0.066 * Math.sin(Math.PI * Math.min(s * 0.86 + 0.1, 1)) ** 0.8;
  const onEdge = random.next() < 0.62;
  const across = onEdge ? (random.next() < 0.5 ? -half : half) : random.range(-half, half);
  const along = s * 0.92;
  return [Math.cos(angle) * along - Math.sin(angle) * across, Math.sin(angle) * along + Math.cos(angle) * across, onEdge ? 1 : 0.35, 0];
}

/** Bán kính cánh hoa mai năm cánh theo góc; 1 là đầu cánh. */
function blossomRadius(angle: number): number {
  const petal = Math.abs(Math.cos((angle - Math.PI / 2) * 2.5));
  return 0.36 + 0.64 * petal ** 0.62 * (1 - 0.07 * petal ** 24);
}

/** Hoa mai: viền cánh, lòng cánh và nhụy trắng tỏa tia. z = 1 là nhụy, w là độ gần viền. */
function flowerPoint(random: Random): number[] {
  if (random.next() < 0.2) {
    const tick = Math.round(random.next() * 46) / 46;
    const r = random.range(0.05, 0.4) * (0.86 + 0.14 * Math.cos(tick * 46 * 2.1));
    return [Math.cos(tick * Math.PI * 2) * r, Math.sin(tick * Math.PI * 2) * r, 1, 1];
  }
  const angle = random.next() * Math.PI * 2;
  const onEdge = random.next() < 0.46;
  const r = blossomRadius(angle) * (onEdge ? random.range(0.965, 1.005) : Math.sqrt(random.range(0.12, 0.97)));
  return [Math.cos(angle) * r, Math.sin(angle) * r, 0, onEdge ? 1 : 0.3];
}
