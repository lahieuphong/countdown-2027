import { describe, expect, it } from 'vitest';
import { Track } from '../../src/timeline/keyframes';

describe('đường chuyển động', () => {
  const track = new Track([[0, 0], [2, 1], [5, 4], [6, 4], [8, 1]]);

  it('đi qua mọi mốc và đứng yên ngoài hai đầu', () => {
    expect(track.at(-1)).toBe(0);
    expect(track.at(2)).toBeCloseTo(1, 9);
    expect(track.at(5)).toBeCloseTo(4, 9);
    expect(track.at(20)).toBe(1);
  });

  it('không vọt quá giá trị hai mốc kề', () => {
    for (let t = 0; t <= 8; t += 0.01) {
      expect(track.at(t)).toBeGreaterThanOrEqual(-1e-9);
      expect(track.at(t)).toBeLessThanOrEqual(4 + 1e-9);
    }
  });

  it('vận tốc liên tục tại các mốc', () => {
    const h = 1e-5;
    for (const key of [2, 5, 6]) {
      const before = (track.at(key) - track.at(key - h)) / h;
      const after = (track.at(key + h) - track.at(key)) / h;
      expect(Math.abs(before - after)).toBeLessThan(1e-2);
    }
  });
});
