import { DoubleSide, GLSL3, Mesh, PlaneGeometry, RawShaderMaterial, Vector3, type InstancedBufferGeometry, type IUniform } from 'three';
import data from '../data/cutouts.json';
import type { AssetStore, TextureSlot } from '../engine/assets';
import { PREMULTIPLIED } from '../engine/blending';
import type { FilmCamera } from '../engine/filmCamera';
import { COLOR, NOISE, PAIRED } from '../engine/glsl';
import { declare, instanced, type Attributes } from '../engine/instances';
import { mediaUrl } from '../engine/plateAssets';
import { REFLECTED_LAYER, shared } from '../engine/shared';

export type CutoutId = keyof typeof data;

export interface CutoutOptions {
  readonly assets: AssetStore;
  readonly id: CutoutId;
  readonly count: number;
  readonly attributes?: Attributes;
  /**
   * `Card card(float t)`: tâm vật, vectơ nửa cạnh phải và nửa cạnh trên, số ô trong bảng và màu nhân.
   * Trả về `NONE` khi không hiện.
   */
  readonly motion: string;
  /** `vec4 paint(vec3 photo, float alpha, vec2 uv, vec4 tint)`, đầu ra đã nhân alpha. */
  readonly paint?: string;
  readonly uniforms?: Record<string, IUniform>;
  readonly order: number;
  readonly reflected?: boolean;
}

const PAINT = 'vec4 paint(vec3 photo, float alpha, vec2 uv, vec4 tint) { return vec4(photo * tint.rgb, 1.) * alpha * tint.a; }';

/** Tỉ lệ rộng/cao của vật cắt. */
export const cutoutAspect = (id: CutoutId): number => data[id].aspect;

/** Vật thể cắt từ ảnh thật, dựng thành các tấm có vị trí trong không gian, vẽ trong một lệnh. */
export class Cutouts {
  readonly mesh: Mesh<InstancedBufferGeometry, RawShaderMaterial>;
  readonly slots: readonly TextureSlot[];
  private readonly count: number;

  constructor({ assets, id, count, attributes = {}, motion, paint = PAINT, uniforms = {}, order, reflected = false }: CutoutOptions) {
    const { src, columns, rows, aspect } = data[id];
    this.count = count;
    const sheet = assets.slot({ candidates: [mediaUrl(src)], color: true, fill: [0, 0, 0, 255] });
    this.slots = [sheet];
    this.mesh = new Mesh(
      instanced(new PlaneGeometry(2, 2, 6, 6), count, attributes),
      new RawShaderMaterial({
        glslVersion: GLSL3,
        side: DoubleSide,
        uniforms: { ...uniforms, uTime: shared.uTime, uMirror: shared.uMirror, uSheet: sheet.uniform, uGrid: { value: new Vector3(columns, rows, aspect) } },
        vertexShader: /* glsl */ `
precision highp float;
in vec3 position;
${declare(attributes)}
uniform mat4 viewMatrix, projectionMatrix;
uniform float uTime, uMirror;
uniform vec3 uGrid;
out vec2 vSheet, vUv;
flat out vec4 vTint;
struct Card { vec3 position; vec3 right; vec3 up; float cell; vec4 tint; };
const Card NONE = Card(vec3(0.), vec3(0.), vec3(0.), 0., vec4(0.));
${NOISE}
${motion}
void main() {
  Card c = card(uTime);
  gl_Position = vec4(2., 2., 2., 1.);
  vUv = position.xy * vec2(.5, -.5) + .5;
  vec2 cell = vec2(mod(c.cell, uGrid.x), floor(c.cell / uGrid.x));
  vSheet = (cell + clamp(vUv, .004, .996)) / uGrid.xy;
  vTint = c.tint;
  if (c.tint.a <= .003 || dot(c.up, c.up) <= 0.) return;
  vec3 p = c.position + c.right * position.x + c.up * position.y;
  p.y *= uMirror;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`,
        fragmentShader: /* glsl */ `
precision highp float;
in vec2 vSheet, vUv;
flat in vec4 vTint;
uniform sampler2D uSheet;
uniform float uTime;
out vec4 outColor;
${NOISE}${COLOR}${PAIRED}
${paint}
void main() {
  // Độ phủ lưu trong ảnh màu nên đã bị giải mã sRGB, cần mã hóa lại.
  float alpha = pow(rightHalf(uSheet, vSheet).g, .4545);
  if (alpha < .01) discard;
  outColor = paint(leftHalf(uSheet, vSheet).rgb, alpha, vUv, vTint);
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

  update(_camera: FilmCamera, density: number): void {
    this.mesh.geometry.instanceCount = this.count < 8 ? this.count : Math.ceil(this.count * Math.max(density, 0.7));
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
