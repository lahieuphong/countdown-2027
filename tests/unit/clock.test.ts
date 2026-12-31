import { describe, expect, it } from 'vitest';
import { formatRemaining, splitRemaining } from '../../src/clock/countdown';
import { LiveClock } from '../../src/clock/liveClock';
import { ReplayClock } from '../../src/clock/replayClock';
import { SHOW, TARGET_MS } from '../../src/config';
import { SCENES, sceneIndexAt } from '../../src/timeline/timeline';

const liveAt = (offsetSec: number) => new LiveClock(TARGET_MS, () => TARGET_MS + offsetSec * 1000);
const sceneAt = (t: number) => SCENES[sceneIndexAt(t)]?.id;

describe('đồng hồ giao thừa', () => {
  it('đích là 0 giờ ngày 1/1 của năm mới, giờ Việt Nam', () => {
    expect(TARGET_MS).toBe(Date.UTC(SHOW.year - 1, 11, 31, 17, 0, 0));
  });

  it.each([
    [-85, 'waiting', -1],
    [-84, 'running', 0],
    [-1, 'running', 83],
    [0, 'running', 84],
    [1, 'running', 85],
    [50, 'finished', 134],
  ] as const)('T%i giây: %s, phim ở giây %i', (offset, phase, t) => {
    const clock = liveAt(offset);
    expect(clock.phase()).toBe(phase);
    expect(clock.now()).toBeCloseTo(t, 6);
  });

  it('người vào muộn thấy đúng cảnh', () => {
    expect(sceneAt(liveAt(-40).now())).toBe('6');
    expect(sceneAt(liveAt(10.5).now())).toBe('fw-ct');
    expect(sceneAt(liveAt(3600).now())).toBe('closing');
  });

  it('đi qua giao thừa khi rớt khung hình vẫn đúng pha pháo', () => {
    let nowMs = TARGET_MS - 30;
    const clock = new LiveClock(TARGET_MS, () => nowMs);
    expect(sceneAt(clock.now())).toBe('zero');
    nowMs = TARGET_MS + 1370;
    expect(sceneAt(clock.now())).toBe('burst');
    expect(clock.now()).toBeCloseTo(85.37, 6);
  });

  it('đếm thời gian chờ thật', () => {
    expect(formatRemaining(splitRemaining(liveAt(-85).msToMidnight()))).toBe('00:01:25');
    expect(formatRemaining(splitRemaining(26 * 3_600_000 + 61_000))).toBe('1 ngày 02:01:01');
    expect(liveAt(5).msToMidnight()).toBe(0);
  });
});

describe('đồng hồ xem ngay', () => {
  const setup = () => {
    let nowMs = 5_000;
    return { clock: new ReplayClock(() => nowMs), advance: (ms: number) => (nowMs += ms) };
  };

  it('bắt đầu từ 0 và không chạy trước khi bấm', () => {
    const { clock, advance } = setup();
    advance(4_000);
    expect(clock.now()).toBe(0);
    clock.play();
    advance(1_500);
    expect(clock.now()).toBeCloseTo(1.5, 6);
  });

  it('bù thời gian tạm dừng, không nhảy khi quay lại', () => {
    const { clock, advance } = setup();
    clock.play();
    advance(10_000);
    clock.pause();
    advance(600_000);
    expect(clock.now()).toBeCloseTo(10, 6);
    clock.play();
    advance(250);
    expect(clock.now()).toBeCloseTo(10.25, 6);
  });

  it('tua thẳng, chặn hai đầu và giữ cuối phim', () => {
    const { clock, advance } = setup();
    clock.play();
    clock.seek(83.9);
    advance(100);
    expect(clock.now()).toBeCloseTo(84, 6);
    clock.seek(500);
    expect(clock.now()).toBe(134);
    expect(clock.finished).toBe(true);
    clock.seek(-3);
    expect(clock.now()).toBe(0);
  });

  it('xem lại nhiều lần không cộng dồn sai lệch', () => {
    const { clock, advance } = setup();
    for (let round = 0; round < 5; round += 1) {
      clock.seek(0);
      clock.play();
      for (let frame = 0; frame < 1_000; frame += 1) advance(134.7);
      expect(clock.now()).toBe(134);
    }
    clock.seek(0);
    advance(1_000);
    expect(clock.now()).toBeCloseTo(1, 6);
  });
});
