import '@fontsource/be-vietnam-pro/vietnamese-400.css';
import '@fontsource/be-vietnam-pro/vietnamese-500.css';
import '@fontsource/be-vietnam-pro/latin-400.css';
import '@fontsource/be-vietnam-pro/latin-500.css';
import '@fontsource/lora/vietnamese-500.css';
import '@fontsource/lora/latin-500.css';
import './base.css';
import './style.css';
import { createShow } from './app/createShow';
import { element } from './app/element';
import { Player, type Mode } from './app/player';
import type { Show } from './app/show';
import { LiveClock } from './clock/liveClock';
import { TARGET_MS } from './config';

const params = new URLSearchParams(window.location.search);
const mode: Mode = params.get('mode') === 'live' ? 'live' : 'replay';
// Trong buổi trình chiếu thì màn hình chỉ có một việc là chờ giao thừa.
element('calendar').hidden = mode === 'live';

/** Đồng hồ giả, chỉ có trong bản dev: `?mode=live&offset=-90` giả như còn 90 giây nữa tới giao thừa. */
function wallClock(): () => number {
  if (!import.meta.env.DEV || !params.has('offset')) return Date.now;
  const shift = TARGET_MS + Number(params.get('offset')) * 1000 - Date.now();
  return () => Date.now() + shift;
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
  const start = element<HTMLButtonElement>('start');
  start.textContent = 'Tải lại';
  start.disabled = false;
  start.addEventListener('click', () => window.location.reload());
}

createShow(element<HTMLCanvasElement>('screen')).then(begin, offerReload);
