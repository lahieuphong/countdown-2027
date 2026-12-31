import {
  BufferAttribute,
  BufferGeometry,
  CustomBlending,
  GLSL3,
  Mesh,
  NoBlending,
  OneFactor,
  OneMinusSrcAlphaFactor,
  PlaneGeometry,
  RawShaderMaterial,
  Vector2,
  Vector3,
  Vector4,
  type IUniform,
  type Object3D,
} from 'three';
import type { TextureSlot } from './assets';
import type { FilmCamera, Lens, Pose } from './filmCamera';
import { COLOR, NOISE } from './glsl';
import { shared } from './shared';

/** Lớp cắt từ ảnh, dựng đứng tại cự ly đo từ chân vật trên mặt nước hoặc mặt đất. */
export interface CardSpec {
  /** Kênh của ảnh mặt nạ: 0 là đỏ, 1 là lục. */
  readonly channel: 0 | 1;
  readonly distance: number;
  /** Khung bao theo tỉ lệ ảnh: trái, trên, phải, dưới. */
  readonly bounds: readonly [number, number, number, number];
}

export interface PlateSpec {
  readonly lens: Lens;
  /** Cự ly bức vách phía sau: bờ xa, dãy núi và bầu trời. */
  readonly wall: number;
  /** Từ mép này trở lên chỉ có trời, được phép kéo giãn khi khung dọc cần thêm trời. */
  readonly skyTop: number;
  readonly skyExtend: number;
  /** Mặt nước chủ yếu là bóng của bờ xa: khi rê máy ngang, bóng đi theo bờ chứ không trượt chéo. */
  readonly mirror: boolean;
  /** Chỗ lấy vân thay cho phần bị che, tính lệch về phía giữa ảnh; `[0, 0]` là kéo màu từ hai bên mép. */
  readonly clone: readonly [number, number];
  /** Phủ rộng quanh vật thể; dùng khi nền phía sau đồng đều như trời đêm. */
  readonly wide: boolean;
  readonly cards: readonly CardSpec[];
}

export interface PlateOptions {
  readonly spec: PlateSpec;
  readonly photo: TextureSlot;
  readonly mask: TextureSlot;
  /** `vec3 grade(vec3 color, vec2 uv, vec3 mask)`: cân màu và ánh sáng riêng của cảnh. */
  readonly grade?: string;
  readonly uniforms?: Record<string, IUniform>;
  readonly water?: WaterOptions;
}

export interface WaterOptions {
  /** Độ lớn gợn, tỉ lệ gợn, hướng trôi trên mặt nước. */
  readonly ripple: number;
  readonly scale: number;
  readonly flow: readonly [number, number];
  /** Cường độ bóng hiệu ứng trên mặt nước. */
  readonly reflect: number;
}

const STILL: WaterOptions = { ripple: 0, scale: 1, flow: [0, 0], reflect: 0 };

const COMMON = /* glsl */ `
precision highp float;
uniform sampler2D uPhoto, uMask, uReflect;
uniform vec4 uWindow, uLens, uCam, uWall, uWater;
uniform vec3 uHide;
uniform vec2 uFlow, uClone, uResolution;
uniform float uTime, uViewAspect;
out vec4 outColor;
${NOISE}${COLOR}
/** Tọa độ ảnh trước khi kéo giãn phần trời, để sao và dải màu trời không bị méo. */
vec2 skyUv;
vec2 stretchSky(vec2 uv) {
  float v0 = uWall.y, e = uWall.z;
  if (e > 0. && uv.y < v0) {
    float s = clamp((v0 - uv.y) / (v0 + e), 0., 1.);
    uv.y = v0 * pow(1. - s, (v0 + e) / v0);
  }
  return uv;
}
`;

const BACKDROP = /* glsl */ `
in vec2 vNdc;
vec2 waves(vec2 p, float t) {
  vec2 a = vec2(vnoise(p * vec2(1., 2.6) + vec2(t * .7, t * 1.1)), vnoise(p.yx * vec2(2.3, 1.1) + vec2(9.2 - t * .9, t * .6)));
  vec2 b = vec2(vnoise(p * vec2(2.7, 6.1) + vec2(3.1 - t * 1.3, t * 1.9)), vnoise(p.yx * vec2(5.3, 2.9) + vec2(t * 1.7, 5.4 + t)));
  return (a - .5) + (b - .5) * .6;
}
void main() {
  float cr = cos(uCam.w), sr = sin(uCam.w);
  vec2 ndc = vec2(cr * vNdc.x + sr / uViewAspect * vNdc.y, -sr * uViewAspect * vNdc.x + cr * vNdc.y);
  vec2 q = uWindow.xy + vec2(ndc.x, -ndc.y) * uWindow.zw;
  float aspect = uLens.x, k = uLens.y, horizon = uLens.z, eye = uLens.w;
  vec2 dir = vec2((q.x - .5) * aspect, horizon - q.y) * k;
  float camY = eye + uCam.y;
  float toWall = uWall.x - uCam.z;
  float toFloor = dir.y < 0. ? camY / -dir.y : 1e9;
  bool onFloor = toFloor < toWall;
  float s = min(toFloor, toWall), d = uCam.z + s;
  vec3 p = vec3(uCam.x + dir.x * s, camY + dir.y * s, d);
  vec2 uv = vec2(.5 + p.x / (d * k * aspect), horizon - (p.y - eye) / (d * k));
  if (onFloor && uWall.w > .5) uv.x = .5 + (uCam.x + dir.x * toWall) / (uWall.x * k * aspect);
  skyUv = uv;
  uv = stretchSky(uv);
  vec2 gx = dFdx(q), gy = dFdy(q);
  bool cloned = uClone != vec2(0.);
  float hidden = smoothstep(uHide.y, uHide.z, dot(textureLod(uMask, uv, uHide.x).rg, vec2(1.)));
  vec2 spare = uv + uClone * vec2(uv.x < .5 ? 1. : -1., 1.);
  float wet = textureGrad(uMask, uv, gx, gy).b;
  // Chỗ vật thể che cũng là nước hay bờ như vùng ngay cạnh, để màu nền liền một mảng.
  if (hidden > 0.) wet = mix(wet, cloned ? textureGrad(uMask, spare, gx, gy).b : smoothstep(.04, .3, textureLod(uMask, uv, 5.).b) * step(horizon, uv.y), hidden);
  float water = onFloor ? wet : 0.;
  vec2 n = vec2(0.);
  float near = max(uv.y - horizon, 0.);
  vec3 color;
  if (water > .002 && uWater.x > 0.) {
    n = waves(vec2(p.x, d) * uWater.y, uTime);
    vec2 shift = n * vec2(.5, 1.) * uWater.x * near * water;
    float phase = fract(uTime * .22), other = fract(phase + .5);
    vec2 flow = uFlow * near;
    vec3 a = textureGrad(uPhoto, uv + shift + flow * (phase - .5), gx, gy).rgb;
    vec3 b = textureGrad(uPhoto, uv + shift + flow * (other - .5), gx, gy).rgb;
    color = mix(a, b, abs(phase * 2. - 1.));
    color = mix(textureGrad(uPhoto, uv, gx, gy).rgb, color, water);
  } else {
    color = textureGrad(uPhoto, uv, gx, gy).rgb;
  }
  if (hidden > 0.) color = mix(color, cloned ? textureGrad(uPhoto, spare, gx, gy).rgb : fillBehind(uv), hidden);
  // Lớp nền không chứa các vật đã cắt ra, nên không nhận ánh sáng dành riêng cho chúng.
  color = grade(color, uv, vec3(0., 0., wet));
  if (water > .002 && uWater.z > 0.) {
    vec2 screen = gl_FragCoord.xy / uResolution;
    float reach = .012 + near * .16;
    vec3 sum = vec3(0.);
    float weight = 0.;
    for (int i = -3; i <= 3; i++) {
      float f = float(i) / 3., w = 1. - .75 * abs(f);
      vec2 r = screen + vec2(n.x * .02, n.y * .06 + f * reach) * (.35 + near * 3.);
      sum += texture(uReflect, r).rgb * w;
      weight += w;
    }
    float glitter = .55 + .9 * smoothstep(-.25, .5, n.y + n.x * .4);
    color += sum / weight * glitter * uWater.z * water;
  }
  outColor = vec4(color, 1.);
}
`;

/** Phần bị vật thể che được kéo màu từ hai bên mép, chỉ lộ vài điểm ảnh khi rê máy. */
const FILL = /* glsl */ `
vec3 fillBehind(vec2 uv) {
  vec3 sum = vec3(0.);
  float total = 0.;
  for (int i = 0; i < 10; i++) {
    float side = i % 2 == 0 ? 1. : -1., reach = .02 + .045 * float(i / 2);
    vec2 p = uv + vec2(side * reach, 0.);
    float open = 1. - smoothstep(.0, .1, dot(textureLod(uMask, p, 4.).rg, vec2(1.)));
    float w = (open + 1e-4) / (1. + float(i / 2));
    sum += textureLod(uPhoto, p, 3.).rgb * w;
    total += w;
  }
  return sum / total;
}
`;

const CARD = /* glsl */ `
in vec2 vUv;
uniform vec2 uChannel;
void main() {
  skyUv = vUv;
  vec3 mask = texture(uMask, vUv).rgb;
  float alpha = smoothstep(.08, .92, dot(mask.rg, uChannel));
  if (alpha < .004) discard;
  outColor = vec4(grade(texture(uPhoto, vUv).rgb, vUv, mask) * alpha, alpha);
}
`;

const IDENTITY = 'vec3 grade(vec3 color, vec2 uv, vec3 mask) { return color; }';

const triangle = new BufferGeometry();
triangle.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));

const BACKDROP_ORDER = 0;
const CARD_ORDER = 20;

/** Ảnh chụp dựng thành không gian: mặt nước, bức vách phía sau và các lớp cắt đứng. */
export class Plate {
  readonly spec: PlateSpec;
  readonly backdrop: Mesh;
  readonly cards: Mesh[];
  private readonly window = new Vector4();
  private readonly cam = new Vector4();
  private readonly viewAspect = { value: 1 };
  private readonly materials: RawShaderMaterial[] = [];
  private readonly geometries: BufferGeometry[] = [];

  constructor({ spec, photo, mask, grade = IDENTITY, uniforms = {}, water = STILL }: PlateOptions) {
    this.spec = spec;
    const { lens } = spec;
    const common = {
      ...uniforms,
      uPhoto: photo.uniform,
      uMask: mask.uniform,
      uReflect: shared.uReflect,
      uTime: shared.uTime,
      uResolution: shared.uResolution,
      uViewAspect: this.viewAspect,
      uWindow: { value: this.window },
      uCam: { value: this.cam },
      uLens: { value: new Vector4(lens.aspect, lens.height, lens.horizon, lens.eye) },
      uWall: { value: new Vector4(spec.wall, spec.skyTop, spec.skyExtend, spec.mirror ? 1 : 0) },
      uWater: { value: new Vector4(water.ripple, water.scale, water.reflect, 0) },
      uFlow: { value: new Vector2(...water.flow) },
      uClone: { value: new Vector2(...spec.clone) },
      // Vùng phủ lên chỗ vật thể đã cắt ra: mức mờ của mặt nạ và hai ngưỡng.
      uHide: { value: spec.wide || spec.clone.some(Boolean) ? new Vector3(3.6, 0.004, 0.07) : new Vector3(2.5, 0.02, 0.3) },
    };
    this.backdrop = new Mesh(
      triangle,
      this.track(
        new RawShaderMaterial({
          glslVersion: GLSL3,
          vertexShader:
            'precision highp float; in vec3 position; out vec2 vNdc; void main() { vNdc = position.xy; gl_Position = vec4(position.xy, 1., 1.); }',
          fragmentShader: `${COMMON}${FILL}${grade}${BACKDROP}`,
          uniforms: common,
          depthTest: false,
          depthWrite: false,
          blending: NoBlending,
        }),
      ),
    );
    this.backdrop.frustumCulled = false;
    this.backdrop.renderOrder = BACKDROP_ORDER;

    this.cards = spec.cards.map((card, index) => {
      const mesh = new Mesh(
        this.cardGeometry(card),
        this.track(
          new RawShaderMaterial({
            glslVersion: GLSL3,
            vertexShader:
              'precision highp float; in vec3 position; in vec2 uv; out vec2 vUv; uniform mat4 viewMatrix, projectionMatrix; void main() { vUv = uv; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }',
            fragmentShader: `${COMMON}${grade}${CARD}`,
            uniforms: { ...common, uChannel: { value: new Vector2(card.channel === 0 ? 1 : 0, card.channel === 1 ? 1 : 0) } },
            depthTest: false,
            depthWrite: false,
            transparent: true,
            blending: CustomBlending,
            blendSrc: OneFactor,
            blendDst: OneMinusSrcAlphaFactor,
          }),
        ),
      );
      mesh.frustumCulled = false;
      mesh.renderOrder = CARD_ORDER + index * 10;
      return mesh;
    });
  }

  addTo(root: Object3D): this {
    root.add(this.backdrop, ...this.cards);
    return this;
  }

  /** Đặt máy quay và cập nhật cửa sổ nhìn cho lớp nền. */
  frame(camera: FilmCamera, pose: Readonly<Pose>, viewAspect: number): void {
    const { lens } = this.spec;
    camera.frame(lens, pose, viewAspect);
    const half = pose.span / 2;
    this.window.set(pose.cx, pose.cy, (half * viewAspect) / lens.aspect, half);
    this.cam.set(pose.x, pose.y, pose.forward, pose.roll);
    this.viewAspect.value = viewAspect;
  }

  /** Điểm trong không gian của một tọa độ trên ảnh, ở cự ly cho trước. */
  place(u: number, v: number, distance: number, target = new Vector3()): Vector3 {
    const { aspect, height, horizon, eye } = this.spec.lens;
    return target.set((u - 0.5) * aspect * height * distance, eye + (horizon - v) * height * distance, -distance);
  }

  dispose(): void {
    for (const item of [...this.materials, ...this.geometries]) item.dispose();
  }

  private track<T extends RawShaderMaterial>(material: T): T {
    this.materials.push(material);
    return material;
  }

  private cardGeometry({ bounds: [left, top, right, bottom], distance }: CardSpec): BufferGeometry {
    const geometry = new PlaneGeometry(1, 1);
    const position = geometry.getAttribute('position') as BufferAttribute;
    const uv = geometry.getAttribute('uv') as BufferAttribute;
    const point = new Vector3();
    for (let i = 0; i < position.count; i += 1) {
      const u = position.getX(i) < 0 ? left : right;
      const v = position.getY(i) < 0 ? bottom : top;
      this.place(u, v, distance, point);
      position.setXYZ(i, point.x, point.y, point.z);
      uv.setXY(i, u, v);
    }
    this.geometries.push(geometry);
    return geometry;
  }
}
