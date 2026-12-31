import { clampShowTime, DURATION_SEC } from '../timeline/timeline';

/** Đồng hồ chế độ xem ngay: chạy theo performance.now(), bù đúng phần thời gian tạm dừng. */
export class ReplayClock {
  private base = 0;
  private startedAtMs: number | null = null;

  constructor(private readonly monotonicMs: () => number = () => performance.now()) {}

  get running(): boolean {
    return this.startedAtMs !== null;
  }

  now(): number {
    if (this.startedAtMs === null) return this.base;
    return clampShowTime(this.base + (this.monotonicMs() - this.startedAtMs) / 1000);
  }

  play(): void {
    if (this.startedAtMs === null) this.startedAtMs = this.monotonicMs();
  }

  pause(): void {
    this.base = this.now();
    this.startedAtMs = null;
  }

  seek(t: number): void {
    this.base = clampShowTime(t);
    if (this.startedAtMs !== null) this.startedAtMs = this.monotonicMs();
  }

  get finished(): boolean {
    return this.now() >= DURATION_SEC;
  }
}
