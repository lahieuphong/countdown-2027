import { SHOW } from '../config';
import { formatRemaining, splitRemaining } from '../clock/countdown';
import { DURATION_SEC, sceneIndexAt, SCENES } from '../timeline/timeline';
import { renderCredits } from './credits';
import { setIcon } from './icons';
import { placeAt } from './place';

/**
 * opening: màn mở đầu; playing/paused/ended: bản xem ngay;
 * waiting/live/finished: chế độ trình chiếu theo giờ thật.
 */
export type Phase = 'opening' | 'playing' | 'paused' | 'ended' | 'waiting' | 'live' | 'finished';

export interface UiHandlers {
  start(): void;
  toggle(): void;
  seek(t: number): void;
  replay(): void;
  exit(): void;
}

const START_LABEL: Partial<Record<Phase, string>> = { waiting: 'Xem thử', finished: 'Xem lại' };
const HIDE_AFTER_MS = 2600;
const SEEK_STEP_SEC = 5;

function element<T extends HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`Thiếu phần tử #${id}`);
  return found as T;
}

/** Lớp giao diện mỏng phía trên phim: màn mở, nhãn địa danh, thanh điều khiển, nguồn tư liệu. */
export class Ui {
  private readonly film = element('film');
  private readonly place = element('place');
  private readonly narration = element('narration');
  private readonly clock = element('clock');
  private readonly start = element<HTMLButtonElement>('start');
  private readonly toggle = element<HTMLButtonElement>('toggle');
  private readonly seek = element<HTMLInputElement>('seek');
  private readonly fullscreen = element<HTMLButtonElement>('fullscreen');
  private readonly credits = element<HTMLDialogElement>('credits');
  private phase: Phase = 'opening';
  private hideTimer = 0;
  private spoken = '';
  private shown = { text: '', corner: '', opacity: -1 };

  constructor(private readonly handlers: UiHandlers) {
    setIcon(element('replay'), 'replay');
    setIcon(element('exit'), 'exit');
    setIcon(element('close-credits'), 'close');
    this.seek.max = String(DURATION_SEC);
    this.start.disabled = false;
    this.bind();
    this.syncFullscreen();
    this.setPhase('opening');
  }

  setPhase(phase: Phase): void {
    this.phase = phase;
    this.film.dataset.phase = phase;
    const running = phase === 'playing';
    setIcon(this.toggle, running ? 'pause' : 'play');
    this.toggle.setAttribute('aria-label', running ? 'Tạm dừng' : 'Phát tiếp');
    this.start.textContent = START_LABEL[phase] ?? 'Xem ngay';
    this.clock.hidden = phase !== 'waiting';
    // Tới giờ chiếu thì không để hộp nguồn tư liệu che phim.
    if (phase === 'live') this.credits.close();
    this.reveal();
  }

  /** Cập nhật mọi chữ và thanh trượt theo giây của phim. */
  update(t: number): void {
    const filming = this.phase !== 'opening' && this.phase !== 'waiting';
    const label = placeAt(t);
    const opacity = filming ? Math.round(label.opacity * 100) / 100 : 0;
    if (label.text !== this.shown.text) this.place.textContent = label.text;
    if (label.corner !== this.shown.corner) this.place.dataset.corner = label.corner;
    if (opacity !== this.shown.opacity) this.place.style.opacity = String(opacity);
    this.shown = { text: label.text, corner: label.corner, opacity };

    this.seek.value = String(t);
    this.seek.style.setProperty('--progress', `${(t / DURATION_SEC) * 100}%`);
    if (filming) this.narrate(t);
  }

  /** Màn mở đã đủ ảnh: thay ảnh mờ tạm bằng khung hình thật. */
  unveil(): void {
    this.film.dataset.ready = 'true';
  }

  setRemaining(ms: number): void {
    const text = formatRemaining(splitRemaining(ms));
    if (this.clock.textContent === text) return;
    this.clock.textContent = text;
    this.clock.setAttribute('aria-label', `Còn ${text} tới giao thừa ${SHOW.year}`);
  }

  /** Đọc tên cảnh cho trình đọc màn hình, chỉ khi sang cảnh mới. */
  private narrate(t: number): void {
    const scene = SCENES[sceneIndexAt(t)];
    if (!scene) return;
    const text = scene.digit === undefined ? scene.title : `${scene.digit}. ${scene.title}`;
    if (text === this.spoken) return;
    this.spoken = text;
    this.narration.textContent = text;
    this.seek.setAttribute('aria-valuetext', text);
  }

  private bind(): void {
    const { handlers } = this;
    this.start.addEventListener('click', () => handlers.start());
    this.toggle.addEventListener('click', () => handlers.toggle());
    element('replay').addEventListener('click', () => handlers.replay());
    element('exit').addEventListener('click', () => handlers.exit());
    this.seek.addEventListener('input', () => handlers.seek(Number(this.seek.value)));
    this.fullscreen.addEventListener('click', () => void toggleFullscreen());
    document.addEventListener('fullscreenchange', () => this.syncFullscreen());
    element('open-credits').addEventListener('click', () => {
      renderCredits(element('credits-list'));
      this.credits.showModal();
    });
    element('close-credits').addEventListener('click', () => this.credits.close());
    this.credits.addEventListener('click', (event) => {
      if (event.target === this.credits) this.credits.close();
    });
    for (const type of ['pointermove', 'pointerdown', 'focusin'] as const) {
      this.film.addEventListener(type, () => this.reveal(), { passive: true });
    }
    // Bấm chuột xong thì nút thôi giữ tiêu điểm, để phím cách lại là dừng và chạy phim.
    this.film.addEventListener('click', ({ detail, target }) => {
      if (detail > 0) (target as Element).closest('button')?.blur();
    });
    document.addEventListener('keydown', (event) => this.onKey(event));
  }

  private onKey(event: KeyboardEvent): void {
    if (event.altKey || event.ctrlKey || event.metaKey || this.credits.open) return;
    this.reveal();
    if (event.key === 'f' || event.key === 'F') void toggleFullscreen();
    if (!['playing', 'paused', 'ended'].includes(this.phase)) return;
    const onButton = event.target instanceof HTMLButtonElement;
    const t = Number(this.seek.value);
    switch (event.key) {
      case ' ':
      case 'k':
      case 'K':
        if (onButton && event.key === ' ') return;
        event.preventDefault();
        this.handlers.toggle();
        break;
      case 'ArrowRight':
      case 'ArrowLeft':
        event.preventDefault();
        this.handlers.seek(t + (event.key === 'ArrowRight' ? SEEK_STEP_SEC : -SEEK_STEP_SEC));
        break;
      case 'Home':
        event.preventDefault();
        this.handlers.replay();
        break;
      case 'Escape':
        if (!document.fullscreenElement) this.handlers.exit();
        break;
    }
  }

  /** Hiện thanh điều khiển và con trỏ, rồi tự ẩn khi người xem thôi thao tác. */
  private reveal(): void {
    this.film.dataset.controls = 'true';
    window.clearTimeout(this.hideTimer);
    if (this.phase === 'paused') return;
    this.hideTimer = window.setTimeout(() => (this.film.dataset.controls = 'false'), HIDE_AFTER_MS);
  }

  private syncFullscreen(): void {
    this.fullscreen.hidden = !document.fullscreenEnabled;
    const active = document.fullscreenElement !== null;
    setIcon(this.fullscreen, active ? 'shrink' : 'fullscreen');
    this.fullscreen.setAttribute('aria-label', active ? 'Thoát toàn màn hình' : 'Toàn màn hình');
  }
}

async function toggleFullscreen(): Promise<void> {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
  } catch {
    // Trình duyệt từ chối toàn màn hình: phim vẫn chạy trong cửa sổ.
  }
}
