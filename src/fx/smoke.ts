import { seeded } from '../engine/instances';
import { Random } from '../engine/random';
import { Sprites } from '../engine/sprites';
import { SHELL_DEFAULTS, SKY, type Shell, type Sky } from './fireworks';

const PUFFS = 3;

/** Khói mỏng còn lại sau mỗi quả pháo, sáng lên theo chớp rồi trôi theo gió. */
export function createSmoke(shells: readonly Shell[], order: number, sky: Sky): Sprites {
  const random = new Random(shells.length + 11);
  const list = shells.filter(({ kind }) => kind !== 'fan');
  const count = Math.max(list.length * PUFFS, 1);
  const at = new Float32Array(count * 4);
  const light = new Float32Array(count * 4);
  list.forEach(({ at: center, radius, burstSec, color, life = SHELL_DEFAULTS.life }, i) => {
    for (let k = 0; k < PUFFS; k += 1) {
      const angle = random.next() * Math.PI * 2;
      const spread = radius * random.range(0.1, 0.45);
      at.set([center.x + Math.cos(angle) * spread, center.y + Math.sin(angle) * spread, center.z, burstSec + random.range(0.05, 0.3)], (i * PUFFS + k) * 4);
      light.set([color[0] / life, color[1] / life, color[2] / life, radius * random.range(0.65, 1)], (i * PUFFS + k) * 4);
    }
  });
  return new Sprites({
    count,
    attributes: { aAt: { size: 4, array: at }, aLight: { size: 4, array: light }, ...seeded(random, count, 'aSeed') },
    uniforms: { uSky: { value: sky } },
    motion: /* glsl */ `
${SKY}
Dot particle(float t) {
  float age = t - aAt.w, size = aLight.w * uSky.scale;
  if (age < 0. || age > 7.) return NONE;
  float grow = .55 + .75 * (1. - exp(-age * .7));
  vec3 p = lowered(aAt.xyz) + vec3(.09 * age + .1 * sin(age * .5 + aSeed.x * 6.), .03 * age, 0.) * size;
  vec3 lit = aLight.rgb * (exp(-age * 1.5) * .42 + .03) + vec3(.008, .01, .014);
  float cover = smoothstep(0., .5, age) * exp(-age * .5);
  return Dot(p, size * grow, vec4(lit * cover, .22 * cover));
}`,
    shade: /* glsl */ `
vec4 shade(vec2 p, float d) {
  float n = fbm(p * 1.9 + vColor.rg * 157. + uTime * .05);
  return vColor * (1. - smoothstep(.15, 1., d)) * smoothstep(.22, .78, n);
}`,
    order,
    shutter: 0,
  });
}
