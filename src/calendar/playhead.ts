/** Đoạn phim chạy trong khung ảnh của một tờ. */
export interface Clip {
  readonly from: number;
  readonly to: number;
  /** Số giây phim trôi qua trong một giây thật. */
  readonly speed: number;
}

/** Gần hết đoạn thì phim trôi chậm dần rồi mới đứng lại; số này là độ dài của quãng chậm. */
const EASE_SEC = 1.5;
/** Còn cách cuối đoạn ít hơn chừng này giây phim thì mắt không phân biệt được nữa. */
const NEAR_SEC = 0.02;

/** Giây phim sau khi trôi thêm `sec` giây thật. */
export function advance({ to, speed }: Clip, t: number, sec: number): number {
  const left = to - t;
  return left < NEAR_SEC ? to : t + sec * Math.min(speed, left / EASE_SEC);
}
