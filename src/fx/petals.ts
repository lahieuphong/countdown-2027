import { DoubleSide, GLSL3, Mesh, NoBlending, PlaneGeometry, RawShaderMaterial, Vector3, type InstancedBufferGeometry, type IUniform } from 'three';
import type { AssetStore, TextureSlot } from '../engine/assets';
import type { FilmCamera } from '../engine/filmCamera';
import { NOISE } from '../engine/glsl';
import { declare, instanced, type Attributes } from '../engine/instances';
import { mediaUrl } from '../engine/plateAssets';
import { shared } from '../engine/shared';

export interface PetalOptions {
  readonly assets: AssetStore;
  readonly count: number;
  readonly attributes: Attributes;
  /** `Leaf flight(float t)`: vị trí, cỡ, trục và góc lật của cánh hoa tại giây t. */
  readonly flight: string;
  readonly uniforms?: Record<string, IUniform>;
  readonly order: number;
  /** Hướng tới nguồn sáng, màu nắng và màu trời. */
  readonly light?: readonly [number, number, number];
  readonly sun?: readonly [number, number, number];
  readonly sky?: readonly [number, number, number];
  /** Cự ly nét nhất, tính theo đơn vị cảnh. */
  readonly focus: number;
}

/** Cánh hoa cong hai mặt, lật theo gió, vẽ bằng instancing với vân cánh thật. */
export class Petals {
  readonly mesh: Mesh<InstancedBufferGeometry, RawShaderMaterial>;
  readonly slots: readonly TextureSlot[];
  private readonly count: number;
  private readonly focal = { value: 1 };

  constructor(options: PetalOptions) {
    const { assets, count, attributes, flight, uniforms = {}, order, light = [0.4, 0.8, 0.45], sun = [1.25, 1.12, 0.98], sky = [0.5, 0.5, 0.58], focus } = options;
    this.count = count;
    const atlas = assets.slot({ candidates: [mediaUrl('canh-dao.webp')], color: true, fill: [0, 0, 0, 255] });
    this.slots = [atlas];
    const material = new RawShaderMaterial({
      glslVersion: GLSL3,
      side: DoubleSide,
      // Cờ trong suốt chỉ để vẽ đúng thứ tự lớp; mép cánh do alpha-to-coverage xử lý.
      transparent: true,
      blending: NoBlending,
      alphaToCoverage: true,
      uniforms: {
        ...uniforms,
        uTime: shared.uTime,
        uResolution: shared.uResolution,
        uAtlas: atlas.uniform,
        uLight: { value: new Vector3(...light).normalize() },
        uSun: { value: new Vector3(...sun) },
        uSky: { value: new Vector3(...sky) },
        uFocus: { value: focus },
        uFocal: this.focal,
        uShutter: { value: 1 / 45 },
      },
      vertexShader: /* glsl */ `
precision highp float;
in vec3 position;
${declare(attributes)}
uniform mat4 viewMatrix, projectionMatrix;
uniform vec2 uResolution;
uniform float uTime, uFocus, uFocal, uShutter;
out vec2 vUv;
out vec2 vEdge;
out vec3 vNormal, vView;
flat out float vBlur, vTone, vFade;
struct Leaf { vec3 position; float size; vec3 axis; float angle; float bend; float fade; float kind; float tone; };
const Leaf NONE = Leaf(vec3(0.), 0., vec3(0., 1., 0.), 0., 0., 0., 0., 1.);
${NOISE}
vec3 turn(vec3 v, vec3 k, float a) { float c = cos(a), s = sin(a); return v * c + cross(k, v) * s + k * dot(k, v) * (1. - c); }
${flight}
void main() {
  gl_Position = vec4(2., 2., 2., 1.);
  vUv = vec2(0.); vEdge = vec2(0.); vNormal = vec3(0., 0., 1.); vView = vec3(0., 0., 1.); vBlur = 0.; vTone = 1.; vFade = 0.;
  Leaf leaf = flight(uTime);
  if (leaf.size <= 0. || leaf.fade <= .01) return;
  vec3 k = normalize(leaf.axis);
  vec2 q = position.xy;
  vec3 local = vec3(q, leaf.bend * (q.x * q.x * 1.5 - q.y * q.y * .9 + .1));
  vec3 normal = normalize(vec3(-leaf.bend * 3. * q.x, leaf.bend * 1.8 * q.y, 1.));
  vec3 offset = turn(local, k, leaf.angle) * leaf.size;
  // Kéo mép sau theo quãng đường đi trong lúc mở màn trập, thành vệt mờ chuyển động.
  vec3 travel = leaf.position - flight(uTime - uShutter).position;
  float swift = length(travel);
  float trail = swift > leaf.size * .08 ? clamp(.5 - dot(offset, travel) / (swift * leaf.size), 0., 1.) : 0.;
  vec3 p = leaf.position + offset - travel * trail * min(1., leaf.size * 2.2 / max(swift, 1e-4));
  vNormal = turn(normal, k, leaf.angle);
  vec4 view = viewMatrix * vec4(p, 1.);
  vView = -view.xyz;
  if (view.z > -.15) return;
  gl_Position = projectionMatrix * view;
  float far = -view.z;
  float pixels = max(leaf.size * uFocal / far * uResolution.y * .5, 1.);
  vBlur = abs(uFocus / far - 1.) * .0011 * uResolution.y / pixels;
  vEdge = q;
  vFade = leaf.fade * smoothstep(.15, .6, far);
  vTone = leaf.tone;
  float cell = floor(leaf.kind * 4.);
  vUv = (vec2(q.x + .5, .5 - q.y) * .94 + .03 + vec2(mod(cell, 2.), floor(cell / 2.))) * .5;
}`,
      fragmentShader: /* glsl */ `
precision highp float;
in vec2 vUv;
in vec2 vEdge;
in vec3 vNormal, vView;
flat in float vBlur, vTone, vFade;
uniform sampler2D uAtlas;
uniform vec3 uLight, uSun, uSky;
out vec4 outColor;
void main() {
  float bias = clamp(log2(1. + vBlur * 60.), 0., 3.6);
  vec3 color = texture(uAtlas, vec2(vUv.x * .5, vUv.y), bias).rgb;
  float alpha = texture(uAtlas, vec2(vUv.x * .5 + .5, vUv.y), bias).g * vFade;
  vec2 rim = .5 - abs(vEdge);
  alpha *= smoothstep(.0, .03 + .012 * bias * bias, min(rim.x, rim.y));
  if (alpha < .3) discard;
  vec3 n = normalize(gl_FrontFacing ? vNormal : -vNormal), v = normalize(vView);
  float facing = dot(n, uLight);
  float wrap = max((facing + .35) / 1.35, 0.), through = max(-facing, 0.) * .55 + pow(max(dot(-uLight, v), 0.), 3.) * .35;
  float sheen = pow(max(dot(reflect(-uLight, n), v), 0.), 14.) * .16;
  vec3 tint = mix(color, vec3(dot(color, vec3(.33))) * vec3(1.12, .98, 1.02), gl_FrontFacing ? .12 : .4);
  vec3 lit = tint * (uSun * (wrap + through) + uSky * (.7 + .3 * n.y)) * vTone + uSun * sheen;
  outColor = vec4(lit, smoothstep(.3, .62, alpha));
}`,
    });
    this.mesh = new Mesh(instanced(new PlaneGeometry(1, 1, 3, 4), count, attributes), material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = order;
  }

  update(camera: FilmCamera, density: number): void {
    this.focal.value = camera.focal;
    this.mesh.geometry.instanceCount = Math.ceil(this.count * density);
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
