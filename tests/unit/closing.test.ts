import { describe, expect, it } from 'vitest';
import data from '../../src/data/lettering.json';
import { createView } from '../../src/engine/view';
import type { LineId } from '../../src/fx/lettering';
import { closingLayout, type PlacedLine } from '../../src/scenes/closingLayout';

/** Điện thoại gập, điện thoại lúc ẩn và lúc hiện thanh công cụ, máy tính bảng, cửa sổ vuông, tới màn hình siêu rộng. */
const SCREENS = [0.39, 430 / 932, 412 / 839, 9 / 16, 430 / 739, 393 / 659, 2 / 3, 3 / 4, 0.84, 0.86, 1, 4 / 3, 16 / 10, 16 / 9, 932 / 430, 21 / 9, 32 / 9];

/** Mép trên và mép dưới của nét chữ, theo chiều cao khung hình. */
function ink(id: LineId, { y, em }: PlacedLine): { top: number; bottom: number } {
  const { glyphs, units } = data[id];
  const heights = glyphs.flatMap((path) => [...path.matchAll(/-?\d+ (-?\d+)/g)].map(([, up]) => Number(up) / units));
  return { top: y - Math.max(...heights) * em, bottom: y - Math.min(...heights) * em };
}

describe.each(SCREENS)('thiệp cuối ở tỉ lệ màn hình %f', (aspect) => {
  const { drum, greeting, year } = closingLayout(132, createView(aspect * 1000, 1000));
  const upper = ink('greeting', greeting);
  const lower = ink('year', year);

  it('con số năm không đè lên lời chúc', () => {
    expect(lower.top - upper.bottom).toBeGreaterThan(0.2 * greeting.em);
  });

  it('hai dòng chữ nằm trọn trong khung hình', () => {
    for (const { x, width } of [greeting, year]) {
      expect(x - width / aspect / 2).toBeGreaterThan(0.03);
      expect(x + width / aspect / 2).toBeLessThan(0.97);
    }
    expect(upper.top).toBeGreaterThan(0.2);
    expect(lower.bottom).toBeLessThan(0.8);
  });

  it('lời chúc không che ngôi sao giữa mặt trống', () => {
    const star = 0.5 * drum.radius;
    const beside = Math.abs(drum.x - greeting.x) * aspect > star + greeting.width / 2;
    expect(beside || drum.y + star < upper.top).toBe(true);
  });
});
