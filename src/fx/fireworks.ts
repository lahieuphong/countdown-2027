import {
  DoubleSide,
  InstancedInterleavedBuffer,
  InterleavedBufferAttribute,
  PlaneGeometry,
  Vector3,
  type InstancedBufferGeometry,
  type Mesh,
  type RawShaderMaterial,
} from 'three';
import { effectMesh } from '../engine/effectMesh';
import type { FilmCamera } from '../engine/filmCamera';
import { instanced } from '../engine/instances';
import { Random } from '../engine/random';
import { shared } from '../engine/shared';
import { shellVelocities, type ShellKind } from './shells';

type Rgb = readonly [number, number, number];

/** Một quả pháo. Vị trí theo đơn vị cảnh, thời điểm theo giây của phim. */
export interface Shell {
  readonly at: Vector3;
  readonly burstSec: number;
  readonly kind: ShellKind;
  /** Bán kính nở hết cỡ. */
  readonly radius: number;
  readonly stars: number;
  readonly color: Rgb;
  /** Màu cuối đời của hạt; mặc định giữ màu đầu. */
  readonly fade?: Rgb;
  readonly life?: number;
  /** Độ dài đuôi tính bằng giây. */
  readonly trail?: number;
  /** Hạt nhấp nháy ở cuối đời. */
  readonly twinkle?: number;
  /** Điểm phóng. Không có thì nổ thẳng, không thấy đường lên. */
  readonly from?: Vector3;
  readonly riseSec?: number;
  /** Độ dày hạt so với bán kính. */
  readonly size?: number;
  readonly drag?: number;
  /** Gia tốc rơi, tính theo bán kính mỗi giây bình phương. */
  readonly gravity?: number;
  readonly bright?: number;
}

export const SHELL_DEFAULTS = { life: 2.3, trail: 0.32, twinkle: 0, riseSec: 1.25, size: 0.0055, drag: 2.1, gravity: 0.24, bright: 1 } as const;

/** Vùng trời dành cho pháo: `eye` là độ cao chân trời, `scale` là mức thu cả màn pháo về phía đó. */
export interface Sky {
  readonly eye: number;
  scale: number;
}

const OPEN_SKY: Sky = { eye: 0, scale: 1 };

/** Vị trí sau khi thu, dùng chung cho sao pháo và khói. */
export const SKY = /* glsl */ `
struct Sky { float eye, scale; };
uniform Sky uSky;
vec3 lowered(vec3 p) { return vec3(p.x, uSky.eye + (p.y - uSky.eye) * uSky.scale, p.z); }
`;

interface FireworksOptions {
  readonly order: number;
  /** Có bóng trên mặt nước. */
  readonly reflected?: boolean;
  readonly seed?: number;
  readonly sky?: Sky;
}

const SEGMENTS = 7;
/** Dải mỏng dọc theo đuôi sao pháo: x là vị trí dọc đuôi 0..1, y là mép trái hay phải. */
const ribbon = new PlaneGeometry(1, 2, SEGMENTS, 1).translate(0.5, 0, 0);

/**
 * Bảng số của các sao pháo, mỗi sao một hàng, mỗi cột bốn số: điểm sinh và giây sinh; vận tốc và tuổi
 * thọ; màu đầu và độ nhấp nháy; màu cuối và độ dài đuôi; bề dày, lực cản, gia tốc rơi và số riêng của
 * sao, trong đó −1 là đường phóng.
 */
const FIELDS = ['aOrigin', 'aVelocity', 'aColor', 'aFade', 'aBody'] as const;

/** Màu lõi trắng ấm của các loại pháo có lõi. */
const CORE: Rgb = [1.1, 1.02, 0.86];

/** Các sao tỏa ra khi quả pháo nổ. */
function starRows(shell: Shell, random: Random): number[][] {
  const { at, radius, color, fade = color, burstSec, kind, stars } = shell;
  const { life, trail, twinkle, size, drag, gravity, bright } = { ...SHELL_DEFAULTS, ...shell };
  const speed = (radius * drag) / (1 - Math.exp(-drag * life));
  return shellVelocities(kind, stars, random).map((star) => {
    const lifetime = life * star.life * random.range(0.82, 1.08);
    const [first, last] = star.core ? [CORE, CORE] : [color, fade];
    return [
      ...[at.x + star.from.x * radius, at.y + star.from.y * radius, at.z + star.from.z * radius, burstSec + star.delay],
      ...[star.x * speed, star.y * speed, star.z * speed, lifetime],
      ...[...first.map((c) => c * bright), twinkle],
      ...[...last.map((c) => c * bright), trail * star.trail],
      ...[radius * size * random.range(0.75, 1.15), drag, gravity * radius, random.next()],
    ];
  });
}

/** Đường phóng: giải ngược vận tốc đầu để tới đúng điểm nổ đúng giây. */
function launchRows({ at, from, radius, burstSec, riseSec = SHELL_DEFAULTS.riseSec }: Shell): number[][] {
  if (!from) return [];
  const drag = 0.9;
  const gravity = radius * 0.9;
  const reach = (1 - Math.exp(-drag * riseSec)) / drag;
  const drop = (gravity * (riseSec - reach)) / drag;
  return [0, 0.012, 0.024].map((delay) => [
    ...[from.x, from.y, from.z, burstSec - riseSec + delay],
    ...[(at.x - from.x) / reach, (at.y - from.y + drop) / reach, (at.z - from.z) / reach, riseSec],
    ...[1.5, 1.05, 0.6, 0],
    ...[1.1, 0.62, 0.28, 0.42],
    ...[radius * 0.0065, drag, gravity, -1],
  ]);
}

const VERTEX = /* glsl */ `
precision highp float;
in vec3 position;
in vec4 ${FIELDS.join(', ')};
uniform mat4 viewMatrix, projectionMatrix;
uniform float uTime, uMirror, uFocal;
uniform vec2 uResolution;
out vec2 vSide;
out vec3 vColor;
${SKY}
// Nghiệm đóng của chuyển động có lực cản tuyến tính và trọng lực.
vec3 travel(vec3 v, float k, float g, float s) {
  float e = (1. - exp(-k * s)) / k;
  return v * e - vec3(0., g * (s - e) / k, 0.);
}
float luminance(vec3 c) { return dot(c, vec3(.3, .59, .11)); }
vec4 project(float s) {
  // Đường phóng giữ nguyên phương ngang để vẫn lên đúng tâm nổ.
  vec3 fit = aBody.w < 0. ? vec3(1., uSky.scale, 1.) : vec3(uSky.scale);
  vec3 p = lowered(aOrigin.xyz) + travel(aVelocity.xyz, aBody.y, aBody.z, max(s, 0.)) * fit;
  return projectionMatrix * viewMatrix * vec4(p.x, p.y * uMirror, p.z, 1.);
}
void main() {
  gl_Position = vec4(2., 2., 2., 1.);
  vSide = vec2(0.); vColor = vec3(0.);
  float age = uTime - aOrigin.w, life = aVelocity.w, trail = aFade.w;
  if (age <= 0. || age > life + trail * .6) return;
  float tail = position.x, s = min(age, life) - tail * min(trail, age);
  vec4 here = project(s), ahead = project(s + .02);
  if (here.w < .1) return;
  float aspect = uResolution.x / uResolution.y;
  vec2 way = (ahead.xy / ahead.w - here.xy / here.w) * vec2(aspect, 1.);
  vec2 axis = length(way) > 1e-6 ? normalize(way) : vec2(0., 1.);
  float k = age / life, bright = smoothstep(0., .05, k + .02) * (1. - smoothstep(.55, 1., k));
  // Vừa nổ thì trắng nóng, sau đó về màu muối kim loại rồi ngả màu tàn.
  vec3 color = mix(aColor.rgb, aFade.rgb, smoothstep(.3, .85, k));
  color = mix(color, vec3(luminance(color) * 1.1 + .15), exp(-age * 6.) * step(0., aBody.w));
  // Lúc mới nổ các tia còn chồng lên nhau, giảm từng tia để tâm không cháy thành đĩa trắng.
  color *= bright * pow(1. - tail, 1.5) * mix(.16, 1.35, aBody.w < 0. ? 1. : smoothstep(.02, .5, age));
  color *= mix(1., step(.45, fract(aBody.w * 43. + uTime * (9. + 5. * aBody.w))) * 1.9, aColor.w * smoothstep(.4, .75, k));
  float r = aBody.x * uSky.scale * uFocal / here.w * mix(1., .45, tail), least = 1.05 / uResolution.y;
  float gain = 1.;
  if (r < least) { gain = r / least; r = least; }
  vec2 side = vec2(-axis.y, axis.x) * position.y * r * 1.9 + axis * (tail == 0. ? r : 0.);
  gl_Position = vec4(here.xy + side / vec2(aspect, 1.) * here.w, here.z, here.w);
  vSide = vec2(position.y, tail);
  vColor = color * gain;
}
`;

const FRAGMENT = /* glsl */ `
precision highp float;
in vec2 vSide;
in vec3 vColor;
out vec4 outColor;
void main() {
  float d = abs(vSide.x), core = 1. - smoothstep(.1, 1., d);
  outColor = vec4(vColor * core * core, 0.);
}
`;

/** Màn pháo hoa vẽ trong một lệnh: đường phóng, sao pháo có đuôi, tàn rơi và ánh hắt xuống cảnh. */
export class Fireworks {
  readonly mesh: Mesh<InstancedBufferGeometry, RawShaderMaterial>;
  /** Ánh sáng tổng của các quả vừa nổ, dùng để hắt lên ảnh nền. */
  readonly flash = { value: new Vector3() };
  private readonly count: number;
  private readonly focal = { value: 1 };

  constructor(
    private readonly shells: readonly Shell[],
    { order, reflected, seed = 7, sky = OPEN_SKY }: FireworksOptions,
  ) {
    const random = new Random(seed);
    // Trộn thứ tự để khi giảm số hạt, mọi quả pháo thưa đều chứ không mất hẳn quả nào.
    const rows = random.shuffle(shells.flatMap((shell) => [...starRows(shell, random), ...launchRows(shell)]));
    this.count = rows.length;
    const geometry = instanced(ribbon, this.count, {});
    const table = new InstancedInterleavedBuffer(Float32Array.from(rows.flat()), FIELDS.length * 4);
    FIELDS.forEach((name, slot) => geometry.setAttribute(name, new InterleavedBufferAttribute(table, 4, slot * 4)));
    const { uTime, uMirror, uResolution } = shared;
    const uniforms = { uTime, uMirror, uResolution, uFocal: this.focal, uSky: { value: sky } };
    this.mesh = effectMesh(geometry, order, { side: DoubleSide, uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT }, reflected);
  }

  update(camera: FilmCamera, density: number): void {
    this.focal.value = camera.focal;
    this.mesh.geometry.instanceCount = Math.ceil(this.count * density);
    this.light(shared.uTime.value);
  }

  /** Cộng ánh chớp của từng quả: lóe nhanh, tắt theo tuổi sao pháo. */
  private light(t: number): void {
    const flash = this.flash.value.set(0, 0, 0);
    for (const { burstSec, color, life = SHELL_DEFAULTS.life, stars, bright = 1 } of this.shells) {
      const age = t - burstSec;
      if (age < 0 || age > life) continue;
      const power = (Math.exp(-age * 5) * 1.6 + (1 - age / life) * 0.5) * Math.min(stars / 260, 1.4) * bright;
      flash.x += color[0] * power;
      flash.y += color[1] * power;
      flash.z += color[2] * power;
    }
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
