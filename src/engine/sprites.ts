import { GLSL3, Mesh, PlaneGeometry, RawShaderMaterial, type InstancedBufferGeometry, type IUniform } from 'three';
import { PREMULTIPLIED } from './blending';
import type { FilmCamera } from './filmCamera';
import { NOISE } from './glsl';
import { declare, instanced, type Attributes } from './instances';
import { REFLECTED_LAYER, shared } from './shared';

export interface SpriteOptions {
  readonly count: number;
  readonly attributes: Attributes;
  /**
   * `Dot particle(float t)`: trạng thái hạt là hàm thuần của thời gian, nên tua tới giây nào
   * cũng dựng lại đúng hình và vệt chuyển động suy ra từ hai thời điểm liền nhau.
   */
  readonly motion: string;
  /** `vec4 shade(vec2 p, float d)`: p là tọa độ trong hạt, d là khoảng cách tới lõi 0..1. */
  readonly shade?: string;
  readonly uniforms?: Record<string, IUniform>;
  readonly order: number;
  /** Có bóng trên mặt nước. */
  readonly reflected?: boolean;
  /** Bán kính nhỏ nhất theo điểm ảnh, tránh hạt nhấp nháy khi ở xa. */
  readonly minPixels?: number;
  /** Thời gian mở màn trập tính bằng giây, quyết định độ dài vệt. */
  readonly shutter?: number;
}

const DEFAULT_SHADE = /* glsl */ `
vec4 shade(vec2 p, float d) {
  float core = 1. - smoothstep(.0, .42, d), halo = pow(max(1. - d, 0.), 3.);
  return vec4(vColor.rgb * (core + halo * .3), vColor.a * core);
}
`;

const quad = new PlaneGeometry(2, 2);

/** Các hạt vẽ trong một lệnh bằng instancing, tính toàn bộ quỹ đạo trên GPU. */
export class Sprites {
  readonly mesh: Mesh<InstancedBufferGeometry, RawShaderMaterial>;
  private readonly count: number;
  private readonly focal = { value: 1 };

  constructor(options: SpriteOptions) {
    const { count, attributes, motion, shade = DEFAULT_SHADE, uniforms = {}, order, reflected = false, minPixels = 0.9, shutter = 1 / 50 } = options;
    this.count = count;
    const material = new RawShaderMaterial({
      glslVersion: GLSL3,
      uniforms: {
        ...uniforms,
        uTime: shared.uTime,
        uMirror: shared.uMirror,
        uResolution: shared.uResolution,
        uFocal: this.focal,
        uShutter: { value: shutter },
        uMinPixels: { value: minPixels },
      },
      vertexShader: /* glsl */ `
precision highp float;
in vec3 position;
${declare(attributes)}
uniform mat4 viewMatrix, projectionMatrix;
uniform float uTime, uMirror, uFocal, uShutter, uMinPixels;
uniform vec2 uResolution;
out vec2 vLocal;
flat out float vReach;
flat out vec4 vColor;
struct Dot { vec3 position; float radius; vec4 color; };
const Dot NONE = Dot(vec3(0.), 0., vec4(0.));
${NOISE}
${motion}
vec4 project(vec3 p) { return projectionMatrix * viewMatrix * vec4(p.x, p.y * uMirror, p.z, 1.); }
void main() {
  vLocal = vec2(0.);
  vReach = 0.;
  vColor = vec4(0.);
  gl_Position = vec4(2., 2., 2., 1.);
  Dot now = particle(uTime);
  if (now.radius <= 0. || max(max(now.color.r, now.color.g), max(now.color.b, now.color.a)) < .0008) return;
  vec4 a = project(now.position), b = project(particle(uTime - uShutter).position);
  if (a.w < .08) return;
  float aspect = uResolution.x / uResolution.y;
  vec2 pa = a.xy / a.w, pb = b.w > .08 ? b.xy / b.w : pa;
  vec2 move = (pa - pb) * vec2(aspect, 1.);
  float len = min(length(move), .6);
  float r = now.radius * uFocal / a.w, least = uMinPixels * 2. / uResolution.y, gain = 1.;
  if (r < least) { gain = r * r / (least * least); r = least; }
  vec2 axis = len > 1e-5 ? normalize(move) : vec2(1., 0.);
  float reach = len * .5 / r;
  vec2 offset = axis * position.x * (r + len * .5) + vec2(-axis.y, axis.x) * position.y * r;
  vec2 center = pa - axis * len * .5 / vec2(aspect, 1.);
  gl_Position = vec4((center + offset / vec2(aspect, 1.)) * a.w, a.z, a.w);
  vLocal = vec2(position.x * (1. + reach), position.y);
  vReach = reach;
  vColor = now.color * gain / (1. + reach * .9);
}`,
      fragmentShader: /* glsl */ `
precision highp float;
in vec2 vLocal;
flat in float vReach;
flat in vec4 vColor;
uniform float uTime;
out vec4 outColor;
${NOISE}
${shade}
void main() {
  float d = length(vec2(max(abs(vLocal.x) - vReach, 0.), vLocal.y));
  if (d >= 1.) discard;
  outColor = shade(vLocal, d);
}`,
      depthTest: false,
      depthWrite: false,
      ...PREMULTIPLIED,
    });
    this.mesh = new Mesh(instanced(quad, count, attributes), material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = order;
    if (reflected) this.mesh.layers.enable(REFLECTED_LAYER);
  }

  /** Cập nhật tiêu cự và số hạt theo mức chất lượng. */
  update(camera: FilmCamera, density: number): void {
    this.focal.value = camera.focal;
    this.mesh.geometry.instanceCount = Math.ceil(this.count * density);
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
