/** Đủ dài để bỏ qua một cú khựng lẻ, đủ ngắn để máy yếu không phải chờ lâu. */
const WINDOW_MS = 1500;
const MIN_FRAMES = 6;
/** Phim nhắm tới 60 hình/giây, màn hình nhanh hơn cũng không cần hơn. */
const TARGET_MS = 1000 / 60;
/** Lâu hơn nhịp cần đạt chừng này lần mới tính là ra trễ, vì nhịp trình duyệt báo về luôn xê dịch đôi chút. */
const BEHIND = 1.3;
/** Quá chừng này phần số khung hình ra trễ thì mắt thấy giật. */
const TOLERATED = 0.1;

/** Đo nhịp khung hình thực của máy. */
export class Pace {
  private gaps: number[] = [];
  private total = 0;
  private lastMs: number | null = null;
  /** Nhịp nhanh nhất từng thấy, xem như nhịp quét của màn hình. Không màn hình nào chậm hơn 24 Hz. */
  private fastest = 1000 / 24;

  /** Bỏ số đo dở dang, ví dụ khi thẻ vừa bị ẩn. */
  reset(): void {
    this.gaps = [];
    this.total = 0;
    this.lastMs = null;
  }

  /**
   * Ghi nhận một khung hình. Hết mỗi khoảng đo thì trả về số mili giây điển hình của một khung hình nếu
   * máy hụt nhịp, còn lại trả về null: màn hình 30 Hz luôn cách nhau 33 ms dù máy rảnh.
   * `resting` là lúc trang đứng yên, chỉ dùng để biết nhịp quét của màn hình.
   */
  mark(nowMs: number, resting = false): number | null {
    const gap = this.lastMs === null ? null : nowMs - this.lastMs;
    if (resting) this.reset();
    this.lastMs = nowMs;
    if (gap === null) return null;
    this.fastest = Math.min(this.fastest, gap);
    if (resting) return null;
    this.gaps.push(gap);
    this.total += gap;
    if (this.total < WINDOW_MS || this.gaps.length < MIN_FRAMES) return null;
    const gaps = this.gaps.sort((a, b) => a - b);
    this.gaps = [];
    this.total = 0;
    const limit = BEHIND * Math.max(this.fastest, TARGET_MS);
    // Trừ đi một khung hình để cú khựng lẻ không bị tính.
    const late = gaps.filter((ms) => ms > limit).length - 1;
    return late > gaps.length * TOLERATED ? (gaps[gaps.length >> 1] as number) : null;
  }
}
