import { Vector3 } from 'three';
import type { Random } from '../engine/random';

export type ShellKind = 'sphere' | 'core' | 'willow' | 'ring' | 'fan' | 'lotus';

/** Vận tốc đầu của một sao pháo, chuẩn hóa để sao xa nhất dừng ở bán kính 1. */
export interface StarVelocity {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** Độ lệch điểm sinh so với tâm nổ. */
  readonly from: { readonly x: number; readonly y: number; readonly z: number };
  readonly delay: number;
  readonly life: number;
  readonly trail: number;
  /** Sao thuộc lõi trắng. */
  readonly core: boolean;
}

const CENTER = { x: 0, y: 0, z: 0 };
const star = (x: number, y: number, z: number, extra: Partial<StarVelocity> = {}): StarVelocity =>
  ({ x, y, z, from: CENTER, delay: 0, life: 1, trail: 1, core: false, ...extra });

/** Hướng rải đều trên mặt cầu theo dãy Fibonacci, có xê dịch nhẹ. */
function direction(i: number, count: number, random: Random): Vector3 {
  const y = 1 - (2 * (i + 0.5)) / count;
  const angle = i * 2.399963 + random.range(-0.12, 0.12);
  const r = Math.sqrt(Math.max(1 - y * y, 0));
  return new Vector3(Math.cos(angle) * r, y + random.range(-0.03, 0.03), Math.sin(angle) * r).normalize();
}

interface LotusPetal {
  readonly tilt: number;
  readonly length: number;
  readonly width: number;
  readonly layer: number;
}

const LOTUS: readonly LotusPetal[] = [
  { tilt: 0, length: 0.95, width: 0.27, layer: 0 },
  { tilt: 0.42, length: 0.92, width: 0.26, layer: 1 },
  { tilt: 0.86, length: 0.92, width: 0.24, layer: 2 },
  { tilt: 1.3, length: 0.94, width: 0.2, layer: 3 },
];

/** Một điểm trên bông sen nhìn nghiêng: viền cánh nhọn và vài gân dọc. */
function lotusPoint(random: Random): { x: number; y: number; layer: number } {
  const petal = random.pick(LOTUS);
  const side = petal.tilt === 0 || random.next() < 0.5 ? 1 : -1;
  const s = random.next();
  const spread = Math.pow(Math.sin(Math.PI * Math.pow(s, 0.8)), 0.8) * petal.width;
  const across = random.next() < 0.72 ? (random.next() < 0.5 ? -1 : 1) : random.range(-0.8, 0.8);
  const px = across * spread;
  const py = s * petal.length;
  const angle = petal.tilt * side;
  return { x: px * Math.cos(angle) + py * Math.sin(angle), y: -px * Math.sin(angle) + py * Math.cos(angle) - 0.42, layer: petal.layer };
}

export function shellVelocities(kind: ShellKind, count: number, random: Random): StarVelocity[] {
  return Array.from({ length: count }, (_, i) => {
    switch (kind) {
      case 'sphere': {
        const d = direction(i, count, random).multiplyScalar(random.range(0.93, 1.03));
        return star(d.x, d.y, d.z);
      }
      case 'core': {
        const inner = i % 4 === 0;
        const d = direction(i, count, random).multiplyScalar(inner ? random.range(0.3, 0.42) : random.range(0.92, 1.03));
        return star(d.x, d.y, d.z, { core: inner, life: inner ? 0.8 : 1, trail: inner ? 0.6 : 1 });
      }
      case 'willow': {
        const d = direction(i, count, random).multiplyScalar(random.range(0.72, 1.02));
        return star(d.x, d.y * 0.9 + 0.12, d.z, { life: random.range(0.85, 1.15), trail: 1.6 });
      }
      case 'ring': {
        const angle = (i / count) * Math.PI * 2;
        return star(Math.cos(angle), Math.sin(angle), 0, { trail: 0.6 });
      }
      case 'fan': {
        const angle = ((i + 0.5) / count - 0.5) * 1.75;
        const reach = random.range(0.86, 1.04);
        return star(Math.sin(angle) * reach, Math.cos(angle) * reach, random.range(-0.06, 0.06), { delay: Math.abs(angle) * 0.16, trail: 1.5 });
      }
      case 'lotus': {
        const { x, y, layer } = lotusPoint(random);
        return star(x, y, (layer - 1.5) * 0.06, { delay: layer * 0.07, trail: 0.45, core: layer === 0 && i % 3 === 0 });
      }
    }
  });
}
