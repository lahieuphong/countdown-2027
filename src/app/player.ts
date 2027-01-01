import type { LiveClock, LivePhase } from '../clock/liveClock';
import { ReplayClock } from '../clock/replayClock';
import { clampShowTime } from '../timeline/timeline';
import { Pace } from './pace';
import { ScreenAwake } from './screenAwake';
import type { Show } from './show';
import { Ui } from './ui';

export type Mode = 'replay' | 'live';

/** Giây phim làm hình nền cho màn mở và màn chờ: trọn mặt trống, tâm sao vừa ửng sáng. */
const COVER_SEC = 3.1;
/** Hình nền đứng yên nên chỉ cần vẽ lại thưa, để máy không nóng khi phải chờ hàng giờ. */
const COVER_REDRAW_MS = 250;

/** Nối đồng hồ, bộ vẽ và giao diện trong một vòng requestAnimationFrame duy nhất. */
export class Player {
  private readonly replay = new ReplayClock();
  private readonly ui: Ui;
  private readonly pace = new Pace();
  private readonly awake = new ScreenAwake();
  /** Đang xem bản xem ngay, kể cả khi mở ở chế độ trình chiếu. */
  private previewing = false;
  private resumeOnReturn = false;
  private livePhase: LivePhase | null = null;
  private drawnMs = -Infinity;

  constructor(
    private readonly show: Show,
    private readonly mode: Mode,
    private readonly live: LiveClock,
  ) {
    this.ui = new Ui({
      start: () => this.startReplay(),
      toggle: () => this.toggle(),
      seek: (t) => this.seek(t),
      replay: () => this.startReplay(),
      exit: () => this.exit(),
    });
    document.addEventListener('visibilitychange', () => this.onVisibility());
    // Đổi kích thước làm canvas trống, phải vẽ lại ngay.
    window.addEventListener('resize', () => (this.drawnMs = -Infinity));
  }

  run(): void {
    this.syncLivePhase();
    requestAnimationFrame(this.frame);
  }

  private readonly frame = (nowMs: number): void => {
    // Đặt lịch trước khi vẽ để một khung hình lỗi không làm đứng cả phim.
    requestAnimationFrame(this.frame);
    const t = this.advance();
    const { covered } = this;
    this.awake.keep(this.watching);
    const ready = this.show.prepare(t);
    if (covered && ready) this.ui.unveil();
    this.ui.update(t);
    if (!covered || nowMs - this.drawnMs >= COVER_REDRAW_MS) {
      this.show.renderAt(t);
      this.drawnMs = nowMs;
    }
    const frameMs = this.pace.mark(nowMs, covered);
    if (frameMs !== null) this.show.adapt(frameMs);
  };

  /** Đang ở màn mở hoặc màn chờ, phim chưa chạy. */
  private get covered(): boolean {
    return !this.previewing && (this.mode === 'replay' || this.livePhase === 'waiting');
  }

  /** Đang xem phim, hoặc đang chờ để vào đúng giờ chiếu. */
  private get watching(): boolean {
    return this.replay.running || (this.mode === 'live' && this.livePhase !== 'finished');
  }

  /** Theo kịp đồng hồ: đổi pha khi tới giờ chiếu, dừng khi hết phim. Trả về giây phim cần vẽ. */
  private advance(): number {
    this.syncLivePhase();
    if (this.covered) return COVER_SEC;
    if (!this.previewing) return clampShowTime(this.live.now());
    if (this.replay.running && this.replay.finished) {
      this.replay.pause();
      this.ui.setPhase('ended');
    }
    return this.replay.now();
  }

  /** Tới giờ phát thì rời bản xem thử để vào đúng mốc của buổi trình chiếu. */
  private syncLivePhase(): void {
    if (this.mode !== 'live') return;
    const phase = this.live.phase();
    if (phase === 'waiting') this.ui.setRemaining(this.live.msToMidnight());
    if (phase === this.livePhase) return;
    this.livePhase = phase;
    if (phase === 'running') this.previewing = false;
    if (this.previewing) return;
    this.ui.setPhase(phase === 'running' ? 'live' : phase);
  }

  private startReplay(): void {
    this.previewing = true;
    this.replay.seek(0);
    this.replay.play();
    this.ui.setPhase('playing');
  }

  private toggle(): void {
    if (!this.previewing) return;
    if (this.replay.running) {
      this.replay.pause();
      this.ui.setPhase('paused');
    } else if (this.replay.finished) {
      this.startReplay();
    } else {
      this.replay.play();
      this.ui.setPhase('playing');
    }
  }

  private seek(t: number): void {
    if (!this.previewing) return;
    this.replay.seek(t);
    if (!this.replay.running) this.ui.setPhase(this.replay.finished ? 'ended' : 'paused');
  }

  private exit(): void {
    this.replay.pause();
    this.replay.seek(0);
    this.previewing = false;
    this.livePhase = null;
    if (this.mode === 'live') this.syncLivePhase();
    else this.ui.setPhase('opening');
  }

  private onVisibility(): void {
    this.pace.reset();
    if (document.hidden) {
      this.resumeOnReturn = this.replay.running;
      this.replay.pause();
    } else if (this.resumeOnReturn && this.previewing) {
      this.replay.play();
    }
  }
}
