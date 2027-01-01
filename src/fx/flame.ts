import { type Vector3 } from 'three';
import { seeded } from '../engine/instances';
import type { Random } from '../engine/random';
import { Sprites } from '../engine/sprites';

/** Hạt lửa: cụm khói phát sáng cuộn dần, số riêng của hạt gửi qua kênh alpha của màu. */
export const FLAME_SHADE = /* glsl */ `
vec4 shade(vec2 p, float d) {
  float n = fbm(p * 1.6 + vec2(vColor.a * 191., vColor.a * 57. - uTime * 2.4));
  float body = 1. - smoothstep(.15, 1., d + (n - .5) * 1.1);
  vec3 hot = vColor.rgb + vColor.r * vec3(.25, .5, .3) * smoothstep(.55, .95, body * n * 1.7);
  return vec4(hot * body * smoothstep(.2, .7, n), 0.);
}
`;

export type Blast = readonly [from: number, to: number];

export interface FlameJetOptions {
  readonly mouth: Vector3;
  /** Hướng và tầm phun. */
  readonly reach: Vector3;
  readonly blasts: readonly Blast[];
  readonly random: Random;
  readonly order: number;
}

const COUNT = 620;

const jetMotion = (blasts: readonly Blast[]): string => /* glsl */ `
uniform vec3 uMouth, uReach;
float burning(float t) { return ${blasts.map(([from, to]) => `step(${from.toFixed(2)}, t) * step(t, ${to.toFixed(2)})`).join(' + ')}; }
Dot particle(float t) {
  vec4 r = aSeed;
  float life = mix(.6, 1.5, r.x), k = fract(t / life + r.y);
  if (burning(t - k * life) <= 0.) return NONE;
  float range = length(uReach);
  vec3 gust = vec3(vnoise(vec2(t * 2.2 + r.x * 9., r.y * 40.)), vnoise(vec2(t * 2.6 + r.z * 9., r.w * 40.)), vnoise(vec2(t * 2. + r.y * 9., r.x * 40.))) - .5;
  vec3 p = uMouth + uReach * (1. - pow(1. - k, 1.8)) * mix(.62, 1.08, r.z) + gust * range * mix(.02, .52, k) + vec3(0., k * k * range * .14, 0.);
  float power = smoothstep(0., .05, k) * pow(1. - k, 1.25) * .26;
  vec3 color = mix(vec3(1.5, .72, .2), vec3(1.05, .17, .03), smoothstep(.05, .6, k)) * power;
  return Dot(p, range * mix(.02, .115, smoothstep(0., .7, k)) * mix(.7, 1.3, r.w), vec4(color, r.w));
}
`;

/** Luồng lửa phun theo đợt, có bóng trên mặt nước. */
export const createFlameJet = ({ mouth, reach, blasts, random, order }: FlameJetOptions): Sprites =>
  new Sprites({
    count: COUNT,
    attributes: seeded(random, COUNT, 'aSeed'),
    motion: jetMotion(blasts),
    shade: FLAME_SHADE,
    uniforms: { uMouth: { value: mouth }, uReach: { value: reach } },
    order,
    reflected: true,
    shutter: 0,
  });
