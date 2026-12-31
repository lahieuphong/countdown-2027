import { DURATION_SEC, MIDNIGHT_SEC } from '../timeline/timeline';

export type LivePhase = 'waiting' | 'running' | 'finished';

/**
 * Đồng hồ chế độ trình chiếu: giây của phim luôn suy ra từ giờ thực, nên khựng hình,
 * ẩn tab hay vào muộn đều trở lại đúng mốc.
 */
export class LiveClock {
  constructor(
    private readonly targetMs: number,
    private readonly wallClockMs: () => number = Date.now,
  ) {}

  /** Giây của phim, âm khi phim chưa bắt đầu và có thể vượt quá thời lượng. */
  now(): number {
    return MIDNIGHT_SEC + (this.wallClockMs() - this.targetMs) / 1000;
  }

  phase(): LivePhase {
    const t = this.now();
    if (t < 0) return 'waiting';
    return t < DURATION_SEC ? 'running' : 'finished';
  }

  /** Mili giây còn lại tới giao thừa, không âm. */
  msToMidnight(): number {
    return Math.max(this.targetMs - this.wallClockMs(), 0);
  }
}
