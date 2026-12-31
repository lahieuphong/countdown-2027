import {
  DoubleSide,
  GLSL3,
  InstancedInterleavedBuffer,
  InterleavedBufferAttribute,
  Mesh,
  PlaneGeometry,
  RawShaderMaterial,
  Vector3,
  type InstancedBufferGeometry,
} from 'three';
import { PREMULTIPLIED } from '../engine/blending';
import type { FilmCamera } from '../engine/filmCamera';
import { instanced } from '../engine/instances';
import { Random } from '../engine/random';
import { REFLECTED_LAYER, shared } from '../engine/shared';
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

const SEGMENTS = 7;
export const SHELL_DEFAULTS = { life: 2.3, trail: 0.32, twinkle: 0, riseSec: 1.25, size: 0.0055, drag: 2.1, gravity: 0.24, bright: 1 } as const;

/** Dải mỏng dọc theo đuôi sao pháo: x là vị trí dọc đuôi 0..1, y là mép trái hay phải. */
const ribbon = new PlaneGeometry(1, 2, SEGMENTS, 1).translate(0.5, 0, 0);

/** Thứ tự các nhóm bốn số của một sao pháo, xếp liền nhau trong cùng một bảng. */
const FIELDS = ['aOrigin', 'aVelocity', 'aColor', 'aFade', 'aBody'] as const;

const MOTION = /* glsl */ `
// Nghiệm đóng của chuyển động có lực cản tuyến tính và trọng lực.
vec3 travel(vec3 v, float k, float g, float s) {
  float e = (1. - exp(-k * s)) / k;
  return v * e - vec3(0., g * (s - e) / k, 0.);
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
    { order, reflected = false, seed = 7, sky = OPEN_SKY }: { readonly order: number; readonly reflected?: boolean; readonly seed?: number; readonly sky?: Sky },
  ) {
    const random = new Random(seed);
    const rows: number[][] = [];
    for (const shell of shells) {
      const s = { ...SHELL_DEFAULTS, ...shell };
      const fade = shell.fade ?? shell.color;
      const gravity = s.gravity * shell.radius;
      const speed = (shell.radius * s.drag) / (1 - Math.exp(-s.drag * s.life));
      const { at } = shell;
      for (const v of shellVelocities(shell.kind, shell.stars, random)) {
        const life = s.life * v.life * random.range(0.82, 1.08);
        const tint = v.core ? ([1.1, 1.02, 0.86] as const) : shell.color;
        rows.push([
          ...[at.x + v.from.x * shell.radius, at.y + v.from.y * shell.radius, at.z + v.from.z * shell.radius, shell.burstSec + v.delay],
          ...[v.x * speed, v.y * speed, v.z * speed, life],
          ...[...tint.map((c) => c * s.bright), s.twinkle],
          ...[...(v.core ? tint : fade).map((c) => c * s.bright), s.trail * v.trail],
          ...[shell.radius * s.size * random.range(0.75, 1.15), s.drag, gravity, random.next()],
        ]);
      }
      if (shell.from) {
        // Đường phóng: giải ngược vận tốc đầu để tới đúng điểm nổ đúng giây.
        const k = 0.9;
        const g = shell.radius * 0.9;
        const e = (1 - Math.exp(-k * s.riseSec)) / k;
        const drop = (g * (s.riseSec - e)) / k;
        for (let i = 0; i < 3; i += 1) {
          rows.push([
            ...[shell.from.x, shell.from.y, shell.from.z, shell.burstSec - s.riseSec + i * 0.012],
            ...[(at.x - shell.from.x) / e, (at.y - shell.from.y + drop) / e, (at.z - shell.from.z) / e, s.riseSec],
            ...[1.5, 1.05, 0.6, 0],
            ...[1.1, 0.62, 0.28, 0.42],
            ...[shell.radius * 0.0065, k, g, -1],
          ]);
        }
      }
    }
    // Trộn thứ tự để khi giảm số hạt, mọi quả pháo thưa đều chứ không mất hẳn quả nào.
    for (let i = rows.length - 1; i > 0; i -= 1) {
      const j = Math.floor(random.next() * (i + 1));
      [rows[i], rows[j]] = [rows[j] as number[], rows[i] as number[]];
    }
    this.count = rows.length;
    const geometry = instanced(ribbon, this.count, {});
    const table = new InstancedInterleavedBuffer(Float32Array.from(rows.flat()), FIELDS.length * 4);
    FIELDS.forEach((name, slot) => geometry.setAttribute(name, new InterleavedBufferAttribute(table, 4, slot * 4)));
    this.mesh = new Mesh(
      geometry,
      new RawShaderMaterial({
        glslVersion: GLSL3,
        side: DoubleSide,
        uniforms: { uTime: shared.uTime, uMirror: shared.uMirror, uResolution: shared.uResolution, uFocal: this.focal, uSky: { value: sky } },
        vertexShader: /* glsl */ `
precision highp float;
in vec3 position;
in vec4 ${FIELDS.join(', ')};
uniform mat4 viewMatrix, projectionMatrix;
uniform float uTime, uMirror, uFocal;
uniform vec2 uResolution;
out vec2 vSide;
out vec3 vColor;
${SKY}${MOTION}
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
}`,
        fragmentShader: /* glsl */ `
precision highp float;
in vec2 vSide;
in vec3 vColor;
out vec4 outColor;
void main() {
  float d = abs(vSide.x), core = 1. - smoothstep(.1, 1., d);
  outColor = vec4(vColor * core * core, 0.);
}`,
        depthTest: false,
        depthWrite: false,
        ...PREMULTIPLIED,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = order;
    if (reflected) this.mesh.layers.enable(REFLECTED_LAYER);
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
