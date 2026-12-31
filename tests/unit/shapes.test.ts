import { describe, expect, it } from 'vitest';
import { SHOW } from '../../src/config';
import lettering from '../../src/data/lettering.json';
import { Random } from '../../src/engine/random';
import { sampleDigits, type DigitLayout } from '../../src/fx/digitPoints';
import { flatLine, lineWidth, raisedLine, scatterOn } from '../../src/fx/lettering';
import { shellVelocities } from '../../src/fx/shells';

const GRID = 72;

/** Số vùng trống tách rời khi chấm các hạt của chữ số lên lưới ô vuông. */
function emptyRegions(text: string, layout: DigitLayout): number {
  const filled = new Uint8Array(GRID * GRID);
  for (const { x, y } of sampleDigits(text, 9000, new Random(5), layout)) {
    filled[Math.floor((y + 0.6) / 1.2 * GRID) * GRID + Math.floor((x + 0.6) / 1.2 * GRID)] = 1;
  }
  let regions = 0;
  for (let start = 0; start < filled.length; start += 1) {
    if (filled[start]) continue;
    regions += 1;
    const queue = [start];
    filled[start] = 1;
    for (let at = queue.pop(); at !== undefined; at = queue.pop()) {
      const column = at % GRID;
      for (const next of [column > 0 ? at - 1 : -1, column < GRID - 1 ? at + 1 : -1, at - GRID, at + GRID]) {
        if (next < 0 || next >= filled.length || filled[next]) continue;
        filled[next] = 1;
        queue.push(next);
      }
    }
  }
  return regions;
}

/** Vùng bên ngoài cộng với các lỗ của từng chữ số. */
const REGIONS = [['0', 2], ['1', 1], ['2', 1], ['3', 1], ['4', 2], ['5', 1], ['6', 2], ['7', 1], ['8', 3], ['9', 2]] as const;

describe('chữ số', () => {
  it.each(REGIONS)('số %s giữ đúng số lỗ hở', (text, regions) => {
    expect(emptyRegions(text, { halfWidth: 0.085 })).toBe(regions);
  });

  it.each(REGIONS)('viền số %s khép kín quanh nét', (text, regions) => {
    // Chỉ có viền thì lòng nét cũng là một vùng trống riêng.
    expect(emptyRegions(text, { halfWidth: 0.085, outline: { lanes: [1], share: 1 } })).toBe(regions + 1);
  });

  it.each(['10', '0', '1', '2', '3', '4', '5', '6', '7', '8', '9'])('số %s cao vừa đúng 1 và nằm giữa gốc tọa độ', (text) => {
    const ontoEdge = (random: Random): number => (random.next() < 0.5 ? -1 : 1);
    const ys = sampleDigits(text, 4000, new Random(3), { halfWidth: 0.08, across: ontoEdge }).map(({ y }) => y);
    expect(Math.max(...ys)).toBeLessThanOrEqual(0.5 + 1e-6);
    expect(Math.min(...ys)).toBeGreaterThanOrEqual(-0.5 - 1e-6);
    expect(Math.max(...ys)).toBeGreaterThan(0.42);
    expect(Math.min(...ys)).toBeLessThan(-0.42);
  });

  it('cùng hạt giống thì rải điểm giống hệt nhau', () => {
    const once = sampleDigits('8', 300, new Random(8), { halfWidth: 0.05 });
    expect(sampleDigits('8', 300, new Random(8), { halfWidth: 0.05 })).toEqual(once);
  });
});

describe('lời chúc', () => {
  it('chữ đã dựng khớp với config.ts', () => {
    expect(lettering.greeting.text).toBe(SHOW.greeting);
    expect(lettering.year.text).toBe(String(SHOW.year));
  });

  it.each(['greeting', 'year'] as const)('dòng %s dựng được thành khối và rải hạt nằm trong chữ', (id) => {
    const flat = flatLine(id);
    const half = lineWidth(id) / 2;
    const points = scatterOn(flat, 500, new Random(1));
    for (let i = 0; i < points.length; i += 2) {
      expect(Math.abs(points[i] as number)).toBeLessThanOrEqual(half + 0.1);
      expect(points[i + 1]).toBeGreaterThan(-0.4);
      expect(points[i + 1]).toBeLessThan(1.2);
    }
    const raised = raisedLine(id, 0.1, 0.05);
    expect([...raised.getAttribute('position').array].every(Number.isFinite)).toBe(true);
  });
});

describe('pháo hoa', () => {
  it.each(['sphere', 'core', 'willow', 'ring', 'fan', 'lotus'] as const)('kiểu %s nở trong bán kính 1', (kind) => {
    const stars = shellVelocities(kind, 200, new Random(2));
    expect(stars).toHaveLength(200);
    for (const { x, y, z, life } of stars) {
      expect(Math.hypot(x, y, z)).toBeLessThan(1.2);
      expect(life).toBeGreaterThan(0);
    }
  });
});
