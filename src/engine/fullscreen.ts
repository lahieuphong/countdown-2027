import {
  BufferAttribute,
  BufferGeometry,
  Camera,
  GLSL3,
  Mesh,
  NoBlending,
  RawShaderMaterial,
  type IUniform,
  type WebGLRenderer,
  type WebGLRenderTarget,
} from 'three';

/** Một tam giác đủ lớn để phủ kín màn hình, không có đường chéo ở giữa như khi ghép hai tam giác. */
export const FULLSCREEN = new BufferGeometry();
FULLSCREEN.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));

const VERTEX = /* glsl */ `
in vec3 position;
out vec2 vUv;
void main() { vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }
`;

const camera = new Camera();

/** Một lượt vẽ phủ kín màn hình. */
export class FullscreenPass<U extends Record<string, IUniform>> {
  readonly uniforms: U;
  private readonly mesh: Mesh;

  constructor(fragmentShader: string, uniforms: U) {
    this.uniforms = uniforms;
    const material = new RawShaderMaterial({
      glslVersion: GLSL3,
      vertexShader: `precision highp float;${VERTEX}`,
      fragmentShader: `precision highp float;\nin vec2 vUv;\nout vec4 outColor;\n${fragmentShader}`,
      uniforms,
      depthTest: false,
      depthWrite: false,
      blending: NoBlending,
    });
    this.mesh = new Mesh(FULLSCREEN, material);
    this.mesh.frustumCulled = false;
  }

  /** Dịch shader từ sớm, chạy song song nên không chặn khung hình nào. */
  compile(renderer: WebGLRenderer): void {
    renderer.compile(this.mesh, camera);
  }

  render(renderer: WebGLRenderer, target: WebGLRenderTarget | null): void {
    renderer.setRenderTarget(target);
    renderer.render(this.mesh, camera);
  }
}
