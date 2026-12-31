import {
  HalfFloatType,
  LinearFilter,
  NoColorSpace,
  Vector2,
  WebGLRenderTarget,
  type Texture,
  type WebGLRenderer,
} from 'three';
import { FullscreenPass } from './fullscreen';
import { COLOR, NOISE } from './glsl';

export function createTarget(width: number, height: number, samples = 0, depthBuffer = false): WebGLRenderTarget {
  return new WebGLRenderTarget(Math.max(1, Math.round(width)), Math.max(1, Math.round(height)), {
    type: HalfFloatType,
    colorSpace: NoColorSpace,
    minFilter: LinearFilter,
    magFilter: LinearFilter,
    generateMipmaps: false,
    depthBuffer,
    samples,
  });
}

/** Lấy phần sáng vượt trắng, thu nhỏ rồi cộng dồn ngược lên thành quầng sáng mềm. */
export class Bloom {
  private targets: WebGLRenderTarget[] = [];
  private readonly down = new FullscreenPass(
    /* glsl */ `
uniform sampler2D uSource; uniform vec2 uTexel; uniform float uThreshold;
vec3 fetch(vec2 o) {
  vec3 c = min(texture(uSource, vUv + o * uTexel).rgb, vec3(24.));
  if (uThreshold > 0.) { float m = max(c.r, max(c.g, c.b)); c *= smoothstep(uThreshold, uThreshold * 2.2, m); }
  return c;
}
void main() {
  vec3 c = fetch(vec2(0.)) * .25;
  c += (fetch(vec2(-1., -1.)) + fetch(vec2(1., -1.)) + fetch(vec2(-1., 1.)) + fetch(vec2(1., 1.))) * .125;
  c += (fetch(vec2(-2., 0.)) + fetch(vec2(2., 0.)) + fetch(vec2(0., -2.)) + fetch(vec2(0., 2.))) * .0625;
  outColor = vec4(c, 1.);
}`,
    { uSource: { value: null as Texture | null }, uTexel: { value: new Vector2() }, uThreshold: { value: 0 } },
  );
  private readonly up = new FullscreenPass(
    /* glsl */ `
uniform sampler2D uSource, uBase; uniform vec2 uTexel;
void main() {
  vec3 c = texture(uSource, vUv).rgb * .25;
  c += (texture(uSource, vUv + uTexel * vec2(-1., 0.)).rgb + texture(uSource, vUv + uTexel * vec2(1., 0.)).rgb
      + texture(uSource, vUv + uTexel * vec2(0., -1.)).rgb + texture(uSource, vUv + uTexel * vec2(0., 1.)).rgb) * .125;
  c += (texture(uSource, vUv + uTexel * vec2(-1., -1.)).rgb + texture(uSource, vUv + uTexel * vec2(1., -1.)).rgb
      + texture(uSource, vUv + uTexel * vec2(-1., 1.)).rgb + texture(uSource, vUv + uTexel * vec2(1., 1.)).rgb) * .0625;
  outColor = vec4(texture(uBase, vUv).rgb + c * .75, 1.);
}`,
    { uSource: { value: null as Texture | null }, uBase: { value: null as Texture | null }, uTexel: { value: new Vector2() } },
  );
  private scratch: WebGLRenderTarget[] = [];

  resize(width: number, height: number, levels: number): void {
    this.dispose();
    for (let i = 1; i <= levels; i += 1) {
      this.targets.push(createTarget(width >> i, height >> i));
      if (i < levels) this.scratch.push(createTarget(width >> i, height >> i));
    }
  }

  render(renderer: WebGLRenderer, source: Texture): Texture | null {
    let input: Texture = source;
    this.targets.forEach((target, index) => {
      this.down.uniforms.uSource.value = input;
      const image = input.image as { width: number; height: number };
      this.down.uniforms.uTexel.value.set(1 / image.width, 1 / image.height);
      this.down.uniforms.uThreshold.value = index === 0 ? 0.85 : 0;
      this.down.render(renderer, target);
      input = target.texture;
    });
    for (let i = this.scratch.length - 1; i >= 0; i -= 1) {
      const target = this.scratch[i] as WebGLRenderTarget;
      const base = this.targets[i] as WebGLRenderTarget;
      const image = input.image as { width: number; height: number };
      this.up.uniforms.uSource.value = input;
      this.up.uniforms.uBase.value = base.texture;
      this.up.uniforms.uTexel.value.set(1 / image.width, 1 / image.height);
      this.up.render(renderer, target);
      input = target.texture;
    }
    return this.targets.length > 0 ? input : null;
  }

  dispose(): void {
    for (const target of [...this.targets, ...this.scratch]) target.dispose();
    this.targets = [];
    this.scratch = [];
  }
}

/** Cách nối hai cảnh. Tâm và hướng lấy theo chuyển động ở cuối cảnh trước. */
export const TRANSITION_KIND = { melt: 0, iris: 1, tiltUp: 2, tiltDown: 3, push: 4 } as const;
export type TransitionKind = keyof typeof TRANSITION_KIND;

export class TransitionPass {
  readonly pass = new FullscreenPass(
    /* glsl */ `
uniform sampler2D uFrom, uTo;
uniform float uProgress, uAspect;
uniform vec2 uCenter;
uniform vec3 uRim;
uniform int uKind;
${NOISE}${COLOR}
vec3 zoomed(sampler2D tex, vec2 uv, float scale, float blur) {
  vec3 sum = vec3(0.);
  float jitter = hash12(gl_FragCoord.xy);
  for (int i = 0; i < 12; i++) {
    float k = scale * (1. + blur * (float(i) + jitter) / 12.);
    sum += texture(tex, uCenter + (uv - uCenter) / k).rgb;
  }
  return sum / 12.;
}
vec3 slid(sampler2D tex, vec2 uv, float offset, float blur) {
  vec3 sum = vec3(0.);
  float jitter = hash12(gl_FragCoord.xy) - .5;
  for (int i = 0; i < 10; i++) sum += texture(tex, clamp(uv + vec2(0., offset + blur * ((float(i) + jitter) / 9. - .5)), 0., 1.)).rgb;
  return sum / 10.;
}
void main() {
  float p = uProgress, e = p * p * (3. - 2. * p), speed = 4. * p * (1. - p);
  vec2 span = (vUv - uCenter) * vec2(uAspect, 1.);
  if (uKind == ${TRANSITION_KIND.melt}) {
    vec3 a = zoomed(uFrom, vUv, 1. + .22 * p * p, .16 * e), b = zoomed(uTo, vUv, 1. + .1 * (1. - e), .1 * (1. - e));
    float order = .55 * fbm(vUv * vec2(uAspect, 1.) * 2.6) + .45 * smoothstep(.0, .9, sqrt(max(luma(a), 0.)));
    float m = smoothstep(order - .22, order + .22, e * 1.44 - .22);
    outColor = vec4(mix(a, b, m), 1.);
  } else if (uKind == ${TRANSITION_KIND.iris}) {
    float edge = (fbm(vUv * 7. + uProgress) - .5) * .16;
    float radius = pow(p, 1.7) * 1.9, d = length(span) + edge * smoothstep(0., .2, radius);
    vec3 a = zoomed(uFrom, vUv, 1. + 1.1 * p * p, .22 * e), b = zoomed(uTo, vUv, mix(.86, 1., e), .14 * (1. - e));
    float m = 1. - smoothstep(radius - .09, radius + .03, d);
    float rim = exp(-sq((d - radius) / .07)) * speed;
    outColor = vec4(mix(a, b, m) + uRim * rim, 1.);
  } else if (uKind == ${TRANSITION_KIND.push}) {
    float m = smoothstep(.36, .64, p + (fbm(vUv * 3.) - .5) * .25);
    vec3 a = zoomed(uFrom, vUv, 1. + 1.6 * p * p * p, .5 * e), b = zoomed(uTo, vUv, mix(.72, 1., 1. - pow(1. - p, 3.)), .4 * (1. - e));
    outColor = vec4(mix(a, b, m) + uRim * pow(speed, 6.) * exp(-dot(span, span) * 1.5), 1.);
  } else {
    float way = uKind == ${TRANSITION_KIND.tiltUp} ? 1. : -1.;
    float line = way > 0. ? 1. - e : e, blur = speed * .11;
    float m = way > 0. ? smoothstep(line - .16, line + .16, vUv.y) : 1. - smoothstep(line - .16, line + .16, vUv.y);
    vec3 a = slid(uFrom, vUv, way * e * .62, blur), b = slid(uTo, vUv, -way * (1. - e) * .62, blur);
    outColor = vec4(mix(a, b, m), 1.);
  }
}`,
    {
      uFrom: { value: null as Texture | null },
      uTo: { value: null as Texture | null },
      uProgress: { value: 0 },
      uAspect: { value: 1 },
      uCenter: { value: new Vector2(0.5, 0.5) },
      uRim: { value: { x: 0, y: 0, z: 0 } },
      uKind: { value: 0 },
    },
  );
}

/** Đường cong sáng, quầng sáng, tối góc và hạt phim, xuất ra màn hình sRGB. */
export class CompositePass {
  readonly pass = new FullscreenPass(
    /* glsl */ `
uniform sampler2D uScene, uGlow;
uniform float uBloom, uSeed, uAspect;
${NOISE}
vec3 shoulder(vec3 c) {
  const float knee = .72;
  vec3 over = max(c - knee, 0.);
  return min(c, knee) + (1. - knee) * (1. - exp(-over / (1. - knee)));
}
vec3 encode(vec3 c) { return mix(c * 12.92, 1.055 * pow(max(c, vec3(1e-5)), vec3(1. / 2.4)) - .055, step(vec3(.0031308), c)); }
void main() {
  vec3 c = max(texture(uScene, vUv).rgb, 0.) + texture(uGlow, vUv).rgb * uBloom;
  vec2 q = (vUv - .5) * vec2(min(uAspect, 1.9) / 1.9 + .25, 1.);
  c *= 1. - .55 * smoothstep(.18, 1.05, dot(q, q) * 2.4);
  vec3 s = encode(shoulder(c));
  float grain = hash12(gl_FragCoord.xy + uSeed * 61.7) + hash12(gl_FragCoord.xy * 1.3 - uSeed * 37.1) - 1.;
  s += grain * (.011 * (1. - s) + 1. / 255.);
  outColor = vec4(s, 1.);
}`,
    {
      uScene: { value: null as Texture | null },
      uGlow: { value: null as Texture | null },
      uBloom: { value: 0 },
      uSeed: { value: 0 },
      uAspect: { value: 1 },
    },
  );
}
