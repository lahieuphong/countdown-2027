import { GLSL3, type Matrix4, Mesh, NoBlending, RawShaderMaterial, Vector3, type BufferGeometry, type IUniform } from 'three';
import { PREMULTIPLIED } from '../engine/blending';
import { NOISE } from '../engine/glsl';

const VERTEX = /* glsl */ `
precision highp float;
in vec3 position, normal;
uniform mat4 modelMatrix, viewMatrix, projectionMatrix;
out vec3 vLocal, vNormal;
void main() {
  vLocal = position;
  vNormal = mat3(modelMatrix) * normal;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.);
}`;

const FRAGMENT_HEAD = /* glsl */ `
precision highp float;
in vec3 vLocal, vNormal;
uniform float uReveal, uWidth;
out vec4 outColor;
${NOISE}
`;

abstract class Title {
  readonly mesh: Mesh<BufferGeometry, RawShaderMaterial>;
  /** 0 là chưa hiện, 1 là hiện đủ. */
  readonly reveal: IUniform<number> = { value: 0 };

  protected constructor(geometry: BufferGeometry, material: RawShaderMaterial, width: number, order: number) {
    Object.assign(material.uniforms, { uReveal: this.reveal, uWidth: { value: width } });
    this.mesh = new Mesh(geometry, material);
    this.mesh.matrixAutoUpdate = false;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = order;
  }

  place(matrix: Matrix4): void {
    this.mesh.matrix.copy(matrix);
    this.mesh.matrixWorld.copy(matrix);
  }

  update(): void {
    this.mesh.visible = this.reveal.value > 0;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

/** Dòng lời chúc phẳng màu kem, hiện dần từ trái sang phải sau khi hạt đã xếp thành chữ. */
export class FlatTitle extends Title {
  constructor(geometry: BufferGeometry, width: number, order: number) {
    super(
      geometry,
      new RawShaderMaterial({
        glslVersion: GLSL3,
        vertexShader: VERTEX,
        fragmentShader: `${FRAGMENT_HEAD}
void main() {
  float x = vLocal.x / uWidth + .5;
  float a = smoothstep(0., .16, uReveal * 1.2 - x - .05 * vnoise(vLocal.xy * 26.));
  if (a <= .003) discard;
  vec3 c = mix(vec3(.66, .56, .46), vec3(.92, .87, .8), smoothstep(-.1, .72, vLocal.y));
  outColor = vec4(c, 1.) * a;
}`,
        depthTest: false,
        depthWrite: false,
        ...PREMULTIPLIED,
      }),
      width,
      order,
    );
  }
}

/** Con số năm dạng khối vàng vát cạnh, đọng lại từ dưới lên. */
export class GoldTitle extends Title {
  readonly sweep: IUniform<number> = { value: -1 };

  constructor(geometry: BufferGeometry, width: number, order: number) {
    super(
      geometry,
      new RawShaderMaterial({
        glslVersion: GLSL3,
        vertexShader: VERTEX,
        fragmentShader: `${FRAGMENT_HEAD}
uniform float uSweep;
uniform vec3 uKey;
/** Phòng sáng giả lập cho kim loại: trần kem, sàn nâu, một dải đèn ngang. */
vec3 studio(vec3 r) {
  vec3 c = mix(vec3(.1, .045, .016), vec3(1.05, .82, .52), smoothstep(-.55, .85, r.y));
  c += vec3(1.5, 1.2, .82) * exp(-sq((r.y - .42) * 6.)) * .8;
  return c + vec3(.9, .5, .22) * exp(-sq((r.x + .55) * 4.)) * .4;
}
void main() {
  float x = vLocal.x / uWidth + .5, y = clamp(vLocal.y / .7, 0., 1.);
  float level = uReveal * 1.5 - x * .28 - y * .16 - vnoise(vLocal.xy * 13.) * .1;
  if (level < 0.) discard;
  vec3 n = normalize(vNormal), v = vec3(0., 0., 1.);
  vec3 metal = studio(reflect(-v, n)) * vec3(1., .78, .5);
  float front = smoothstep(.93, .995, n.z);
  vec3 face = mix(vec3(.6, .38, .19), vec3(.95, .85, .7), smoothstep(-.05, 1., y)) * (.97 + .06 * vnoise(vLocal.xy * vec2(160., 22.)));
  vec3 c = mix(metal * (.35 + .65 * max(dot(n, uKey), 0.)), face, front);
  float band = exp(-sq((x + y * .22 - uSweep) * 11.));
  c += vec3(1., .82, .55) * band * (.3 + .5 * (1. - front));
  c += vec3(1.7, 1.05, .45) * exp(-level * 26.) * 1.6;
  outColor = vec4(c, 1.);
}`,
        uniforms: { uKey: { value: new Vector3(-0.45, 0.72, 0.52).normalize() } },
        transparent: true,
        blending: NoBlending,
        depthTest: true,
        depthWrite: true,
      }),
      width,
      order,
    );
    this.mesh.material.uniforms.uSweep = this.sweep;
  }
}
