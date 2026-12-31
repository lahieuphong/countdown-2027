import { describe, expect, it } from 'vitest';
import { Pace } from '../../src/app/pace';

/** Cho chạy các khung hình cách nhau `gaps` mili giây, trả về những lần máy bị coi là không kịp. */
function play(pace: Pace, gaps: readonly number[], from = 0): { readonly atMs: number; readonly typical: number }[] {
  const results: { atMs: number; typical: number }[] = [];
  let now = from;
  for (const gap of [0, ...gaps]) {
    now += gap;
    const typical = pace.mark(now);
    if (typical !== null) results.push({ atMs: now - from, typical });
  }
  return results;
}

const steady = (ms: number, count: number): number[] => Array.from({ length: count }, () => ms);

describe('đo nhịp khung hình', () => {
  it.each([[16.7, 60], [33.3, 30], [41.7, 24]])('máy theo kịp màn hình cách nhau %s ms (%s Hz) thì không bị coi là chậm', (gap) => {
    expect(play(new Pace(), steady(gap, 400))).toEqual([]);
  });

  it('máy không kịp màn hình 60 Hz thì báo sau mỗi 1,5 giây', () => {
    const results = play(new Pace(), [17, ...steady(33, 100)]);
    expect(results.map(({ typical }) => typical)).toEqual([33, 33]);
    expect(results[0]?.atMs).toBeLessThan(1600);
  });

  it('cứ năm khung hình trễ một thì vẫn là hụt nhịp dù đa số ra đúng nhịp', () => {
    const [first] = play(new Pace(), Array.from({ length: 200 }, (_, i) => (i % 5 === 4 ? 33 : 17)));
    expect(first?.typical).toBe(17);
  });

  it('màn hình 144 Hz mà phim vẫn đạt 72 hình/giây thì không bị coi là chậm', () => {
    expect(play(new Pace(), [7, ...steady(14, 400)])).toEqual([]);
  });

  it('máy chỉ vẽ nổi hai khung hình mỗi giây vẫn có kết quả trong vài giây', () => {
    const [first] = play(new Pace(), steady(500, 10));
    expect(first).toEqual({ atMs: 3000, typical: 500 });
  });

  it('một cú khựng dài không khiến máy nhanh bị coi là chậm', () => {
    expect(play(new Pace(), [17, 4000, ...steady(17, 200)])).toEqual([]);
  });

  it('quãng thẻ bị ẩn không tính vào nhịp', () => {
    const pace = new Pace();
    play(pace, [17, ...steady(33, 20)]);
    pace.reset();
    expect(play(pace, steady(33, 60), 60_000).map(({ typical }) => typical)).toEqual([33]);
  });

  it('lúc trang đứng yên chỉ dùng để biết nhịp quét của màn hình', () => {
    const pace = new Pace();
    for (let now = 0; now < 5000; now += 17) expect(pace.mark(now, true)).toBeNull();
    expect(play(pace, steady(33, 60), 5000).map(({ typical }) => typical)).toEqual([33]);
  });
});
