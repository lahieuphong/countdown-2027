import { DoubleSide, GLSL3, Mesh, PlaneGeometry, RawShaderMaterial, type InstancedBufferGeometry, type IUniform } from 'three';
import type { AssetStore, TextureSlot } from '../engine/assets';
import { PREMULTIPLIED } from '../engine/blending';
import { NOISE, PAIRED } from '../engine/glsl';
import { declare, instanced, type Attributes } from '../engine/instances';
import { mediaUrl } from '../engine/plateAssets';
import { shared } from '../engine/shared';

export interface FlockOptions {
  readonly assets: AssetStore;
  /** Bốn số riêng cho mỗi con. */
  readonly seeds: Float32Array;
  /** `Bird fly(float t)`: đường bay là hàm thuần của thời gian. */
  readonly motion: string;
  readonly uniforms?: Record<string, IUniform>;
  readonly order: number;
}

/** Đàn chim Lạc cắt từ hoa văn mặt trống, gập cánh quanh trục thân. */
export class Flock {
  readonly mesh: Mesh<InstancedBufferGeometry, RawShaderMaterial>;
  readonly slots: readonly TextureSlot[];

  constructor({ assets, seeds, motion, uniforms = {}, order }: FlockOptions) {
    const bird = assets.slot({ candidates: [mediaUrl('chim-lac.webp')], color: false, fill: [0, 0, 0, 255] });
    this.slots = [bird];
    const attributes: Attributes = { aSeed: { size: 4, array: seeds } };
    this.mesh = new Mesh(
      instanced(new PlaneGeometry(2, 1, 8, 6), seeds.length / 4, attributes),
      new RawShaderMaterial({
        glslVersion: GLSL3,
        side: DoubleSide,
        uniforms: { ...uniforms, uTime: shared.uTime, uBird: bird.uniform },
        vertexShader: /* glsl */ `
precision highp float;
in vec3 position;
${declare(attributes)}
uniform mat4 viewMatrix, projectionMatrix;
uniform float uTime;
out vec2 vUv;
flat out vec4 vLine, vBody;
struct Bird { vec3 position; vec3 ahead; vec3 wing; float size; float flap; vec4 line; vec4 body; };
${NOISE}
${motion}
void main() {
  Bird bird = fly(uTime);
  gl_Position = vec4(2., 2., 2., 1.);
  vUv = position.xy * vec2(.5, -1.) + .5;
  vLine = bird.line; vBody = bird.body;
  if (bird.size <= 0. || bird.line.a <= .003) return;
  vec3 ahead = normalize(bird.ahead), wing = normalize(bird.wing - ahead * dot(bird.wing, ahead)), up = cross(ahead, wing);
  // Gập dần từ thân ra đầu cánh; đuôi và mỏ gần như thẳng.
  float reach = abs(position.y), fold = bird.flap * reach * 1.7 * exp(-sq((position.x - .12) * 1.9));
  vec3 p = bird.position - ahead * position.x * bird.size
         + wing * position.y * cos(fold) * bird.size + up * reach * sin(fold) * bird.size;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`,
        fragmentShader: /* glsl */ `
precision highp float;
in vec2 vUv;
flat in vec4 vLine, vBody;
uniform sampler2D uBird;
out vec4 outColor;
${PAIRED}
void main() {
  vec2 q = clamp(vUv, .004, .996);
  float ink = leftHalf(uBird, q).r, alpha = rightHalf(uBird, q).r;
  if (alpha < .01) discard;
  vec4 body = vec4(vBody.rgb, 1.) * vBody.a, line = vec4(vLine.rgb, 1.) * vLine.a;
  outColor = mix(body, line, ink) * alpha;
}`,
        depthTest: false,
        depthWrite: false,
        ...PREMULTIPLIED,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = order;
  }

  update(): void {}

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
