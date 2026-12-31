import '@fontsource/be-vietnam-pro/vietnamese-400.css';
import '@fontsource/be-vietnam-pro/vietnamese-500.css';
import '@fontsource/be-vietnam-pro/latin-400.css';
import '@fontsource/be-vietnam-pro/latin-500.css';
import '@fontsource/lora/vietnamese-500.css';
import '@fontsource/lora/latin-500.css';
import './style.css';
import { Player, type Mode } from './app/player';
import type { Show } from './app/show';
import { LiveClock } from './clock/liveClock';
import { TARGET_MS } from './config';

const params = new URLSearchParams(window.location.search);
const mode: Mode = params.get('mode') === 'live' ? 'live' : 'replay';

/** Đồng hồ giả, chỉ có trong bản dev: `?mode=live&offset=-90` giả như còn 90 giây nữa tới giao thừa. */
function wallClock(): () => number {
  if (!import.meta.env.DEV || !params.has('offset')) return Date.now;
  const shift = TARGET_MS + Number(params.get('offset')) * 1000 - Date.now();
  return () => Date.now() + shift;
}

/**
 * Thử trên canvas riêng, vì một canvas chỉ nhận một loại ngữ cảnh. WebGL2 giả lập bằng CPU chỉ vẽ nổi
 * vài hình mỗi giây, chậm hơn hẳn bản Canvas 2D, nên coi như không có. Phim cũng cần vẽ được vào ảnh
 * số thực, vì ánh pháo và quầng sáng vượt quá mức trắng.
 */
function supportsWebGL2(): boolean {
  const context = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true });
  if (!context) return false;
  const usable = ['EXT_color_buffer_float', 'EXT_color_buffer_half_float'].some((name) => context.getExtension(name));
  context.getExtension('WEBGL_lose_context')?.loseContext();
  return usable;
}

async function createShow(canvas: HTMLCanvasElement): Promise<Show> {
  if (supportsWebGL2()) {
    const [{ Stage }, { shots }] = await Promise.all([import('./engine/stage'), import('./scenes')]);
    return new Stage(canvas, shots);
  }
  const { CanvasShow } = await import('./fallback/canvasShow');
  return new CanvasShow(canvas);
}

function begin(show: Show): void {
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  const fit = (): void => show.resize(window.innerWidth, window.innerHeight, window.devicePixelRatio, calm.matches);
  fit();
  window.addEventListener('resize', fit);
  calm.addEventListener('change', fit);

  new Player(show, mode, new LiveClock(TARGET_MS, wallClock())).run();

  if (import.meta.env.DEV) {
    // Chỉ có trong bản dev: dựng thẳng một giây bất kỳ để xem và so ảnh.
    Object.assign(window, { __show: show });
  }
}

/** Trình duyệt không tải lại mô-đun đã hỏng, nên khi rớt mạng chỉ còn cách tải lại cả trang. */
function offerReload(reason: unknown): void {
  console.error(reason);
  const start = document.getElementById('start') as HTMLButtonElement;
  start.textContent = 'Tải lại';
  start.disabled = false;
  start.addEventListener('click', () => window.location.reload());
}

createShow(document.getElementById('screen') as HTMLCanvasElement).then(begin, offerReload);
