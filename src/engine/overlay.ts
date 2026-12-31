import { GLSL3, type Matrix4, Mesh, PlaneGeometry, RawShaderMaterial, type IUniform } from 'three';
import { PREMULTIPLIED } from './blending';
import { COLOR, NOISE } from './glsl';
import { shared } from './shared';

interface LayerOptions {
  readonly uniforms?: Record<string, IUniform>;
  readonly order: number;
}

const plane = new PlaneGeometry(2, 2);

const FRAGMENT_HEAD = /* glsl */ `
precision highp float;
uniform float uTime;
uniform vec2 uResolution;
out vec4 outColor;
${NOISE}${COLOR}
`;

/** Lớp phủ kín màn hình: sương, khói, chớp sáng. `vec4 veil(vec2 uv, float t)`, uv gốc trái trên. */
export class Overlay {
  readonly mesh: Mesh<PlaneGeometry, RawShaderMaterial>;

  constructor({ veil, uniforms = {}, order }: LayerOptions & { readonly veil: string }) {
    this.mesh = new Mesh(
      plane,
      new RawShaderMaterial({
        glslVersion: GLSL3,
        uniforms: { ...uniforms, uTime: shared.uTime, uResolution: shared.uResolution },
        vertexShader: 'precision highp float; in vec3 position; void main() { gl_Position = vec4(position.xy, 0., 1.); }',
        fragmentShader: `${FRAGMENT_HEAD}${veil}
void main() {
  outColor = veil(vec2(gl_FragCoord.x, uResolution.y - gl_FragCoord.y) / uResolution, uTime);
  if (outColor.a <= 0. && outColor.r + outColor.g + outColor.b <= 0.) discard;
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
    this.mesh.material.dispose();
  }
}

/** Tấm phẳng phát sáng đặt trong không gian. `vec4 decal(vec2 p, float t)`, p chạy −1..1. */
export class Decal {
  readonly mesh: Mesh<PlaneGeometry, RawShaderMaterial>;

  constructor({ decal, uniforms = {}, order }: LayerOptions & { readonly decal: string }) {
    this.mesh = new Mesh(
      plane,
      new RawShaderMaterial({
        glslVersion: GLSL3,
        uniforms: { ...uniforms, uTime: shared.uTime, uResolution: shared.uResolution },
        vertexShader: /* glsl */ `
precision highp float;
in vec3 position;
uniform mat4 modelMatrix, viewMatrix, projectionMatrix;
out vec2 vLocal;
void main() {
  vLocal = position.xy;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.);
}`,
        fragmentShader: `${FRAGMENT_HEAD}in vec2 vLocal;\n${decal}
void main() {
  outColor = decal(vLocal, uTime);
  if (outColor.a <= 0. && outColor.r + outColor.g + outColor.b <= 0.) discard;
}`,
        depthTest: false,
        depthWrite: false,
        ...PREMULTIPLIED,
      }),
    );
    this.mesh.matrixAutoUpdate = false;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = order;
  }

  place(matrix: Matrix4): void {
    this.mesh.matrix.copy(matrix);
    this.mesh.matrixWorld.copy(matrix);
  }

  update(): void {}

  dispose(): void {
    this.mesh.material.dispose();
  }
}
