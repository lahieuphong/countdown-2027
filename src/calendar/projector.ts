import { Pace } from '../app/pace';
import type { Show } from '../app/show';
import { advance, type Clip } from './playhead';
import type { Reel } from './reel';

/** Khung ảnh của một tờ. Canvas rộng 0 là chưa in hình, khi đó nền màu của cảnh hiện thay. */
interface Picture {
  readonly canvas: HTMLCanvasElement;
  readonly pen: CanvasRenderingContext2D;
  readonly clip: Clip;
  /** Giây phim đang hiện. */
  t: number;
  /** Cỡ khung lúc in hình, để biết khi nào phải in lại. */
  size: string;
}

/** Cuộn lướt qua tờ nào nhanh hơn chừng này thì không chiếu tờ đó. */
const SETTLE_MS = 90;
/** Thẻ vừa bị ẩn hoặc máy vừa khựng thì phim không nhảy cóc quá một bước này. */
const MAX_STEP_MS = 100;

/**
 * Chiếu phim vào khung ảnh của tờ đang xem. Cả trang chỉ có một bộ vẽ; mỗi khung hình dựng xong được in
 * sang canvas của tờ, nên tờ nào đã chiếu thì giữ hình của mình, kể cả khi bị xé bay đi.
 */
export class Projector {
  private readonly pictures: readonly Picture[];
  private readonly pace = new Pace();
  private readonly calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  private live = -1;
  private liveSinceMs = 0;
  private lastMs = 0;
  /** Cỡ bộ vẽ đang đặt. */
  private size = '';

  constructor(
    private readonly show: Show,
    private readonly screen: HTMLCanvasElement,
    private readonly reel: Reel,
  ) {
    this.pictures = reel.panels.map(createPicture);
    // Tiến trình đồ họa sập thì hình đã in trên các tờ cũng mất theo, nên phải in lại hết.
    screen.addEventListener('webglcontextrestored', () => {
      for (const picture of this.pictures) picture.size = '';
    });
  }

  run(): void {
    requestAnimationFrame(this.frame);
  }

  private readonly frame = (nowMs: number): void => {
    // Đặt lịch trước khi vẽ để một khung hình lỗi không làm đứng cả trang.
    requestAnimationFrame(this.frame);
    const stepSec = Math.min(nowMs - this.lastMs, MAX_STEP_MS) / 1000;
    this.lastMs = nowMs;
    if (this.reel.live !== this.live) this.turnTo(this.reel.live, nowMs);
    const busy = nowMs - this.liveSinceMs >= SETTLE_MS && this.play(stepSec);
    const frameMs = this.pace.mark(nowMs, !busy);
    if (frameMs !== null) this.show.adapt(frameMs);
  };

  /** Sang tờ khác. Tờ đã ở xa thì trả lại bộ nhớ, và lần sau gặp lại sẽ chiếu từ đầu. */
  private turnTo(live: number, nowMs: number): void {
    this.live = live;
    this.liveSinceMs = nowMs;
    this.pictures.forEach((picture, i) => {
      if (!this.reel.isFar(i)) return;
      picture.canvas.width = 0;
      picture.size = '';
      picture.t = picture.clip.from;
    });
  }

  /** Chiếu tiếp tờ đang xem. Trả về false khi không có gì mới để vẽ. */
  private play(stepSec: number): boolean {
    const picture = this.pictures[this.live] as Picture;
    const { clip } = picture;
    // Người xem cần giảm chuyển động thấy ngay hình cuối đoạn.
    if (this.calm.matches) for (const each of this.pictures) each.t = each.clip.to;
    if (!this.show.prepare(picture.t)) {
      // Ảnh hỏng được tải lại sau ít giây. Có ảnh rồi thì phải in lại, dù phim đã chạy hết đoạn.
      picture.size = '';
      return false;
    }
    if (this.isPrinted(picture)) {
      const halfway = picture.t > (clip.from + clip.to) / 2;
      const done = picture.t === clip.to;
      // Lo cho tờ kế tiếp từ giữa đoạn, cho tờ vừa xé khi đã rảnh, để cuộn đi đâu cũng có sẵn hình.
      if ((halfway && this.printAhead(this.live + 1)) || (done && this.printAhead(this.live - 1))) return true;
      if (done) return false;
    }
    picture.t = advance(clip, picture.t, stepSec);
    this.print(picture);
    return true;
  }

  /** In sẵn một khung hình cho tờ bên cạnh. Trả về false khi tờ đó đã có hình hoặc còn chờ ảnh. */
  private printAhead(index: number): boolean {
    const picture = this.pictures[index];
    if (!picture || this.isPrinted(picture) || !this.show.loadAt(picture.t)) return false;
    this.print(picture);
    return true;
  }

  private print(picture: Picture): void {
    const { canvas, pen, t } = picture;
    picture.size = this.sizeOf(canvas);
    if (picture.size !== this.size) {
      this.size = picture.size;
      this.show.resize(canvas.clientWidth, canvas.clientHeight, window.devicePixelRatio, this.calm.matches);
    }
    this.show.renderAt(t);
    const { width, height } = this.screen;
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    pen.drawImage(this.screen, 0, 0);
  }

  /** Hình đã in còn đúng cỡ khung ảnh, tức người xem chưa xoay máy hay kéo cửa sổ. */
  private isPrinted({ canvas, size }: Picture): boolean {
    return size === this.sizeOf(canvas);
  }

  private sizeOf({ clientWidth, clientHeight }: HTMLCanvasElement): string {
    return [clientWidth, clientHeight, window.devicePixelRatio, this.calm.matches].join();
  }
}

function createPicture(panel: HTMLElement): Picture {
  const canvas = panel.querySelector('canvas');
  const pen = canvas?.getContext('2d', { alpha: false });
  if (!canvas || !pen) throw new Error(`Tờ "${panel.dataset.kind}" không có khung ảnh`);
  const { from, to, speed } = panel.dataset;
  const clip = { from: Number(from), to: Number(to), speed: Number(speed) };
  return { canvas, pen, clip, t: clip.from, size: '' };
}
