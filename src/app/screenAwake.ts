/**
 * Giữ màn hình sáng khi phim đang chạy hoặc đang chờ giờ chiếu. Trình duyệt thu quyền này mỗi lần trang
 * bị ẩn, và có máy chỉ cấp sau một thao tác của người xem, nên phải xin lại ở những lúc đó.
 */
export class ScreenAwake {
  private wanted = false;
  private asking = false;
  private lock: WakeLockSentinel | null = null;

  constructor() {
    for (const type of ['visibilitychange', 'pointerup', 'keydown']) document.addEventListener(type, () => void this.sync());
  }

  keep(wanted: boolean): void {
    if (wanted === this.wanted) return;
    this.wanted = wanted;
    void this.sync();
  }

  private async sync(): Promise<void> {
    if (!this.wanted) return this.lock?.release();
    if (this.lock || this.asking || document.hidden || !('wakeLock' in navigator)) return;
    this.asking = true;
    try {
      this.lock = await navigator.wakeLock.request('screen');
      this.lock.addEventListener('release', () => (this.lock = null));
    } catch {
      // Máy từ chối, ví dụ khi sắp hết pin; thao tác kế tiếp sẽ xin lại.
    }
    this.asking = false;
    if (!this.wanted) await this.sync();
  }
}
