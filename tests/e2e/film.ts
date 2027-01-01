import { existsSync } from 'node:fs';
import path from 'node:path';
import { expect, test as base, type Locator, type Page, type Request } from '@playwright/test';
import sharp from 'sharp';
import { TARGET_MS } from '../../src/config';

const DIST = path.resolve(import.meta.dirname, '../../dist');

/**
 * Trình duyệt đọc thẳng bản build từ đĩa thay cho qua máy chủ: có máy giữ dữ liệu mạng nội bộ lại
 * hàng chục giây, khiến bài kiểm thử lúc đạt lúc không.
 */
export const plainTest = base.extend({
  context: async ({ context, baseURL }, use) => {
    await context.route(`${baseURL}**`, async (route) => {
      const { pathname } = new URL(route.request().url());
      const file = path.join(DIST, pathname === '/' ? 'index.html' : pathname);
      await route.fulfill(existsSync(file) ? { path: file } : { status: 404 });
    });
    await use(context);
  },
});

/** Mỗi bài kiểm thử đều thất bại nếu trang báo lỗi hoặc thiếu tệp. */
export const test = plainTest.extend<{ problems: string[] }>({
  problems: [
    async ({ page }, use) => {
      const problems: string[] = [];
      page.on('console', (message) => {
        if (message.type() === 'error' || message.type() === 'warning') problems.push(`${message.type()}: ${message.text()}`);
      });
      page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));
      page.on('response', (response) => {
        if (response.status() >= 400) problems.push(`${response.status()} ${response.url()}`);
      });
      await use(problems);
      expect(problems).toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

export const film = (page: Page): Locator => page.locator('#film');

export async function filmSecond(page: Page): Promise<number> {
  return Number(await page.locator('#seek').inputValue());
}

/** Giây của phim sau khi trang vẽ xong khung hình kế tiếp. */
export async function nextFilmSecond(page: Page): Promise<number> {
  await page.evaluate(() => new Promise((drawn) => requestAnimationFrame(drawn)));
  return filmSecond(page);
}

/** Mở trang sớm hơn mốc cần xem chừng này để đồng hồ chưa vượt mốc dù trang tải chậm. */
const EARLY_MS = 5 * 60_000;

/** Nhảy đồng hồ tới đúng `offsetSec` giây so với giao thừa, giữ yên ở đó và vẽ vài khung hình. */
export async function jumpTo(page: Page, offsetSec: number): Promise<void> {
  await page.clock.pauseAt(TARGET_MS + offsetSec * 1000);
  await page.clock.runFor(20);
}

/** Mở chế độ trình chiếu và dừng đồng hồ của trang ở đúng `offsetSec` giây so với giao thừa. */
export async function openLive(page: Page, offsetSec: number): Promise<void> {
  await page.clock.install({ time: TARGET_MS + offsetSec * 1000 - EARLY_MS });
  await page.goto('?mode=live');
  await expect(film(page)).toHaveAttribute('data-phase', /waiting|live|finished/);
  await jumpTo(page, offsetSec);
}

/** Giữ giờ đứng yên nhưng để trang vẽ đều, vì WebKit xóa canvas mỗi khi hiện xong một khung hình. */
export async function keepDrawing(page: Page, offsetSec: number): Promise<void> {
  await page.clock.setFixedTime(TARGET_MS + offsetSec * 1000);
  await page.clock.resume();
}

/** Giả như người xem chuyển sang tab khác hoặc quay lại. */
export async function setHidden(page: Page, hidden: boolean): Promise<void> {
  await page.evaluate((value) => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => value });
    document.dispatchEvent(new Event('visibilitychange'));
  }, hidden);
}

/** Dừng phim đúng giây t bằng thanh trượt. */
export async function pauseAt(page: Page, t: number): Promise<void> {
  if ((await film(page).getAttribute('data-phase')) === 'playing') await page.keyboard.press('k');
  await expect(film(page)).toHaveAttribute('data-phase', /paused|ended/);
  await page.locator('#seek').evaluate((slider: HTMLInputElement, value) => {
    slider.value = String(value);
    slider.dispatchEvent(new Event('input', { bubbles: true }));
  }, t);
}

/** Báo cho phim nhịp 60 hình/giây đều đặn, để máy bận cũng không tự hạ chất lượng. Gọi trước khi mở trang. */
export async function steadyPace(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const original = window.requestAnimationFrame.bind(window);
    let frames = 0;
    window.requestAnimationFrame = (draw) => original(() => draw((frames += 1) * 16.7));
  });
}

/** Giả như máy không có WebGL. Gọi trước khi mở trang. */
export async function withoutWebGL(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const canvas = HTMLCanvasElement.prototype;
    const original = Object.getOwnPropertyDescriptor(canvas, 'getContext')?.value as (...args: unknown[]) => RenderingContext | null;
    Object.defineProperty(canvas, 'getContext', {
      value(this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
        return kind.startsWith('webgl') ? null : original.call(this, kind, ...rest);
      },
    });
  });
}

/** Bỏ qua các cảnh báo mà trình duyệt luôn ghi khi mất card đồ họa. */
export function ignoreLostCard(problems: string[]): void {
  problems.splice(0, problems.length, ...problems.filter((line) => !/context (was )?lost|context restored|CONTEXT_LOST/i.test(line)));
}

/** Ảnh chụp khung phim, không kèm lớp điều khiển. */
async function frame(page: Page): Promise<Buffer> {
  return page.locator('#screen').screenshot({ style: '.controls, .opening, .film__place { visibility: hidden !important; }' });
}

/** Các tệp trang đang tải dở. Gọi trước khi mở trang. */
export function trackLoading(page: Page): ReadonlySet<Request> {
  const loading = new Set<Request>();
  page.on('request', (request) => loading.add(request));
  page.on('requestfinished', (request) => loading.delete(request));
  page.on('requestfailed', (request) => loading.delete(request));
  return loading;
}

/** Chờ tải xong mọi tệp và hình đứng yên, rồi trả về hình đó. */
export async function settledFrame(page: Page, loading: ReadonlySet<Request>): Promise<Buffer> {
  let picture = await frame(page);
  const change = async (): Promise<number> => {
    const quiet = loading.size === 0;
    const next = await frame(page);
    const moved = await difference(picture, next);
    picture = next;
    return quiet ? moved : Infinity;
  };
  await expect.poll(change, { intervals: [500], timeout: 20_000 }).toBeLessThan(0.01);
  return picture;
}

/** Độ sáng trung bình và độ lệch của khung hình, để biết hình có nội dung thật. */
export async function measure(image: Buffer): Promise<{ mean: number; deviation: number }> {
  const { channels } = await sharp(image).greyscale().stats();
  const [luminance] = channels;
  if (!luminance) throw new Error('Ảnh chụp không có dữ liệu');
  return { mean: luminance.mean, deviation: luminance.stdev };
}

/**
 * Chờ tới khi khung phim có hình thật, tức độ lệch sáng vượt `contrast`, rồi trả về số đo của hình đó.
 * Không kết luận từ một lần chụp, vì WebKit trên Windows có lúc xóa canvas đúng lúc chụp.
 */
export async function expectPicture(page: Page, contrast: number): Promise<{ mean: number; deviation: number }> {
  let seen = { mean: 0, deviation: 0 };
  const look = async (): Promise<number> => {
    seen = await measure(await frame(page));
    return seen.deviation;
  };
  await expect.poll(look).toBeGreaterThan(contrast);
  return seen;
}

/** Sai khác trung bình trên mỗi điểm ảnh, thang 0..255. */
export async function difference(a: Buffer, b: Buffer): Promise<number> {
  const [first, second] = await Promise.all([a, b].map((image) => sharp(image).resize(320).greyscale().raw().toBuffer()));
  if (!first || !second || first.length !== second.length) throw new Error('Hai ảnh khác kích thước');
  return first.reduce((sum, value, i) => sum + Math.abs(value - (second[i] as number)), 0) / first.length;
}
