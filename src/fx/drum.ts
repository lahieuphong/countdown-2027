import { CylinderGeometry, DoubleSide, Euler, GLSL3, Group, Matrix4, Mesh, PlaneGeometry, Quaternion, RawShaderMaterial, Vector3, Vector4 } from 'three';
import type { AssetStore, TextureSlot } from '../engine/assets';
import { PREMULTIPLIED } from '../engine/blending';
import { COLOR, NOISE } from '../engine/glsl';
import { mediaUrl } from '../engine/plateAssets';
import { shared } from '../engine/shared';

/** Tư thế mặt trống. Các góc theo radian, 0 là mặt trống nhìn thẳng vào máy. */
export interface DrumPose {
  readonly center: Vector3;
  readonly radius: number;
  readonly pitch: number;
  readonly yaw: number;
  readonly spin: number;
}

/** Nửa bề rộng tấm vẽ theo bán kính trống, chừa chỗ cho vân bậc thang lan ra ngoài vành. */
const REACH = 3.4;
const THICKNESS = 0.17;

const SURFACE = /* glsl */ `
precision highp float;
uniform sampler2D uField, uPatina;
uniform vec3 uCameraAt, uKeyAt, uKey, uFill, uSkyUp, uSkyDown;
uniform float uTime;
out vec4 outColor;
${NOISE}${COLOR}
vec3 shine(vec3 n, vec3 v, vec3 l, vec3 f0, float rough) {
  vec3 h = normalize(l + v);
  float nh = max(dot(n, h), 0.), nl = max(dot(n, l), 0.), nv = max(dot(n, v), .05), a = rough * rough, a2 = a * a;
  float d = nh * nh * (a2 - 1.) + 1., k = (rough + 1.) * (rough + 1.) / 8.;
  float g = nl / (nl * (1. - k) + k) * nv / (nv * (1. - k) + k);
  vec3 f = f0 + (1. - f0) * pow(clamp(1. - dot(h, v), 0., 1.), 5.);
  return f * (a2 / (3.1416 * d * d)) * g / (4. * nv);
}
vec3 bronze(vec3 at, vec3 n, float raised, vec3 patina) {
  vec3 v = normalize(uCameraAt - at), l = uKeyAt - at;
  l = normalize(l);
  vec3 fill = normalize(vec3(-.35, .8, .5));
  float wear = .75 + .5 * luma(patina);
  vec3 low = patina * vec3(.26, .4, .33) * .55, high = mix(vec3(.3, .29, .24), patina * vec3(.8, .95, .85), .45);
  vec3 albedo = mix(low, high, raised);
  vec3 f0 = mix(vec3(.05, .07, .06), vec3(.62, .6, .5) * wear, raised);
  float rough = mix(.74, .4, raised);
  vec3 light = uKey * max(dot(n, l), 0.) + uFill * max(dot(n, fill), 0.) + mix(uSkyDown, uSkyUp, n.y * .5 + .5) * .5;
  vec3 r = reflect(-v, n);
  vec3 sky = mix(uSkyDown, uSkyUp, smoothstep(-.3, .9, r.y));
  return albedo * light * mix(.5, 1., raised) + shine(n, v, l, f0, rough) * uKey + shine(n, v, fill, f0, .55) * uFill * .6 + sky * f0 * mix(.12, .5, raised);
}
`;

const FACE = /* glsl */ `
in vec2 vLocal;
in vec3 vWorld;
uniform mat4 modelMatrix;
uniform vec4 uStar, uBandA, uBandB;
uniform vec3 uEmber;
uniform vec2 uKeep;
uniform float uFade, uFlown, uTerrace, uLine;
float field(vec2 p) { return texture(uField, vec2(p.x, -p.y) * .5 + .5).r; }
vec4 terraces(float r) {
  vec2 q = vLocal * 1.7;
  float bend = fbm(q + vec2(3.1, 7.7)) * 1.7 + fbm(q * 2.3 + 11.) * .5;
  float level = r * 15. + bend * smoothstep(.1, 1.5, r) * 9. - uTime * 1.1;
  float f = fract(level), w = min(fwidth(level), .5);
  float edge = smoothstep(.0, w + .04, f) * (1. - smoothstep(.86 - w, 1., f));
  float line = 1. - smoothstep(.0, .16 + w, f) + smoothstep(.95 - w, 1., f);
  float hot = smoothstep(.42, .8, fbm(q * .8 + floor(level) * .07 + 2.));
  vec3 body = mix(vec3(.018, .012, .014), vec3(.1, .012, .022), hot) * edge;
  vec3 rim = mix(vec3(.4, .3, .32), vec3(.95, .06, .12), hot);
  return vec4(body + rim * line * (.55 + .6 * hot) * (1. - smoothstep(.4, 1.4, w * 4.)), 1.);
}
void main() {
  float r = length(vLocal), px = fwidth(r);
  float limit = mix(1., ${REACH.toFixed(1)} - .1, uTerrace * uTerrace);
  float alpha = (1. - smoothstep(limit - px - uTerrace * 1.2, limit, r)) * uFade;
  if (uKeep.x > 0. || uKeep.y < 1.) alpha *= smoothstep(uKeep.x - .02, uKeep.x + .02, r) * (1. - smoothstep(uKeep.y - .02, uKeep.y + .02, r));
  if (alpha < .003) discard;
  vec3 color = vec3(0.);
  if (r < 1. && uTerrace < .995) {
    float side = r < .2835 ? -1. : 1.;
    vec2 e = vec2(max(1.5 / 1024., px * .7), 0.);
    float f = (field(vLocal) - .5) * side + .5;
    vec2 slope = vec2(field(vLocal + e.xy) - field(vLocal - e.xy), field(vLocal + e.yx) - field(vLocal - e.yx)) * side / (e.x * 512.);
    float raised = smoothstep(.3, .72, f), bevel = smoothstep(.1, .5, f) * (1. - smoothstep(.55, 1., f));
    float birds = smoothstep(.708, .714, r) * (1. - smoothstep(.826, .832, r)) * uFlown;
    raised *= 1. - birds * .9;
    vec2 tilt = -slope * bevel * 1.5 * (1. - birds);
    tilt += vLocal / max(r, .001) * (smoothstep(.985, 1., r) * 1.4 - smoothstep(.968, .974, r) * (1. - smoothstep(.978, .984, r)) * .5);
    vec3 patina = textureLod(uPatina, vec2(vLocal.x, -vLocal.y) * .5 + .5, 1.6).rgb * (.86 + .28 * fbm(vLocal * 34.));
    if (side < 0.) patina = mix(patina, vec3(.2, .22, .19), .7);
    tilt += (vec2(fbm(vLocal * 40.), fbm(vLocal * 40. + 31.)) - .5) * .05;
    vec3 n = normalize(mat3(modelMatrix) * normalize(vec3(tilt, 1.)));
    color = bronze(vWorld, n, raised, patina);
    float ember = uBandA.z * exp(-sq((r - uBandA.x) / uBandA.y)) + uBandB.z * exp(-sq((r - uBandB.x) / uBandB.y));
    float breathe = .85 + .15 * vnoise(vec2(atan(vLocal.y, vLocal.x) * 4., uTime * 1.4));
    color = mix(color, color * .45, min(ember, 1.));
    color += uEmber * ember * breathe * mix(1., .1, raised);
    color += uEmber * ember * vec3(1., 1.6, 1.4) * bevel * .35;
    float inStar = step(r, .2835);
    float ray = raised * inStar;
    vec3 heat = mix(uStar.rgb, vec3(1.25, .74, .4), exp(-r * r * 60.));
    color *= 1. - .75 * inStar * min(uStar.w, 1.);
    color += heat * uStar.w * (ray * mix(.95, .5, r / .28) + exp(-r * r * 700.) * 1.1 + inStar * .05);
    color += uEmber * uStar.w * .22 * exp(-sq((r - .3) / .1)) * (1. - raised);
    color += vec3(1., .76, .38) * uLine * smoothstep(.42, .62, f);
  }
  if (uTerrace > 0.) {
    float spread = smoothstep(0., .35, uTerrace * 1.35 - abs(r - .32) * .55 + (fbm(vLocal * 5.) - .5) * .25);
    color = mix(color, terraces(r).rgb, spread);
    if (r > 1.) alpha *= spread;
  }
  outColor = vec4(color * alpha, alpha);
}
`;

const SIDE = /* glsl */ `
in vec3 vWorld;
in vec3 vNormal;
in vec2 vUv;
uniform float uFade;
void main() {
  vec3 patina = texture(uPatina, vec2(fract(vUv.x * 2.), .08 + .05 * vUv.y)).rgb;
  float groove = smoothstep(.1, .2, abs(fract(vUv.y * 4.) - .5));
  outColor = vec4(bronze(vWorld, normalize(vNormal), .35 * groove, patina) * mix(.25, 1., smoothstep(0., .9, vUv.y)) * uFade, uFade);
}
`;

/** Mặt trống Đông Sơn: phù điêu từ hoa văn vector, màu gỉ từ ảnh hiện vật, sáng dần từ ngôi sao giữa. */
export class Drum {
  readonly mesh = new Group();
  readonly slots: TextureSlot[];
  readonly matrix = new Matrix4();
  readonly uniforms = {
    uCameraAt: { value: new Vector3() },
    /** Nguồn sáng xiên trong không gian cảnh. */
    uKeyAt: { value: new Vector3() },
    uKey: { value: new Vector3(3, 3, 3) },
    uFill: { value: new Vector3(0.2, 0.2, 0.25) },
    uSkyUp: { value: new Vector3(0.3, 0.28, 0.32) },
    uSkyDown: { value: new Vector3(0.05, 0.05, 0.06) },
    uEmber: { value: new Vector3(1.6, 0.14, 0.06) },
    /** Màu cánh sao và độ sáng. */
    uStar: { value: new Vector4(1.6, 0.42, 0.12, 0) },
    /** Vành cháy: bán kính, nửa bề dày, độ sáng. */
    uBandA: { value: new Vector4(0.5, 0.05, 0, 0) },
    uBandB: { value: new Vector4(0.9, 0.06, 0, 0) },
    /** Chỉ giữ phần vành trong khoảng bán kính này; mặc định giữ cả mặt. */
    uKeep: { value: { x: -1, y: 1 } },
    uFade: { value: 1 },
    /** Chim đã rời vành. */
    uFlown: { value: 0 },
    /** Vân trống chảy thành bậc ruộng. */
    uTerrace: { value: 0 },
    /** Hoa văn sáng như nét vàng. */
    uLine: { value: 0 },
  };
  private readonly parts: Mesh[];
  private readonly side: Mesh | undefined;
  private readonly rotation = new Quaternion();
  private readonly spin = new Quaternion();
  private readonly euler = new Euler();
  private readonly scale = new Vector3();

  constructor(assets: AssetStore, order: number, { solid = true, compact = false } = {}) {
    const small = compact || Math.max(window.innerWidth, window.innerHeight) * window.devicePixelRatio < 1100;
    const names = ['trong-hoa-van-2048.webp', 'trong-hoa-van-1024.webp'].map(mediaUrl);
    const field = assets.slot({ candidates: small ? names.reverse() : names, color: false });
    const patina = assets.slot({ candidates: [mediaUrl('trong-gi.webp')], color: true, fill: [70, 84, 76, 255] });
    this.slots = [field, patina];
    const uniforms = { ...this.uniforms, uField: field.uniform, uPatina: patina.uniform, uTime: shared.uTime };
    const base = { glslVersion: GLSL3, uniforms, depthTest: false, depthWrite: false, ...PREMULTIPLIED } as const;
    const face = new Mesh(
      new PlaneGeometry(2 * REACH, 2 * REACH),
      new RawShaderMaterial({
        ...base,
        side: DoubleSide,
        vertexShader:
          'precision highp float; in vec3 position; uniform mat4 modelMatrix, viewMatrix, projectionMatrix; out vec2 vLocal; out vec3 vWorld; void main() { vLocal = position.xy; vec4 p = modelMatrix * vec4(position, 1.); vWorld = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
        fragmentShader: SURFACE + FACE,
      }),
    );
    face.renderOrder = order + 1;
    this.parts = [face];
    if (solid) {
      const wall = new CylinderGeometry(1, 0.985, THICKNESS, 160, 1, true).rotateX(Math.PI / 2).translate(0, 0, -THICKNESS / 2);
      const side = new Mesh(
        wall,
        new RawShaderMaterial({
          ...base,
          vertexShader:
            'precision highp float; in vec3 position, normal; in vec2 uv; uniform mat4 modelMatrix, viewMatrix, projectionMatrix; out vec3 vWorld, vNormal; out vec2 vUv; void main() { vUv = uv; vec4 p = modelMatrix * vec4(position, 1.); vWorld = p.xyz; vNormal = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * p; }',
          fragmentShader: SURFACE + SIDE,
        }),
      );
      side.renderOrder = order;
      this.parts.push(side);
      this.side = side;
    }
    for (const part of this.parts) {
      part.matrixAutoUpdate = false;
      part.frustumCulled = false;
      this.mesh.add(part);
    }
  }

  pose({ center, radius, pitch, yaw, spin }: DrumPose): void {
    this.rotation.setFromEuler(this.euler.set(pitch, yaw, 0, 'YXZ'));
    this.spin.setFromAxisAngle(FACING, spin);
    this.matrix.compose(center, this.rotation.multiply(this.spin), this.scale.setScalar(radius));
    for (const part of this.parts) {
      part.matrix.copy(this.matrix);
      part.matrixWorld.copy(this.matrix);
    }
  }

  update(camera: { readonly position: Vector3 }): void {
    const { uCameraAt, uFade, uKeep } = this.uniforms;
    uCameraAt.value.copy(camera.position);
    this.mesh.visible = uFade.value > 0.002;
    // Thành trống chỉ có khi vành ngoài đã hiện.
    if (this.side) this.side.visible = uKeep.value.y >= 1;
  }

  dispose(): void {
    for (const part of this.parts) {
      part.geometry.dispose();
      (part.material as RawShaderMaterial).dispose();
    }
  }
}

const FACING = new Vector3(0, 0, 1);
