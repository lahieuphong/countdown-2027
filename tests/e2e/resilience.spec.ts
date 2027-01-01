import type { Page } from '@playwright/test';
import { expect, expectPicture, film, filmSecond, measure, pauseAt, plainTest, test } from './film';

/** Giữ mọi ảnh lại như khi mạng chậm, cho tới khi gọi hàm trả về. Gọi trước khi mở trang. */
async function holdPictures(page: Page): Promise<() => void> {
  let release = (): void => undefined;
  const released = new Promise<void>((resolve) => (release = resolve));
  await page.route(/media\/.*\.webp/, async (route) => {
    await released;
    await route.fallback();
  });
  return release;
}

test('mạng chậm thì hiện mặt trống mờ, đủ ảnh mới thay bằng khung thật', async ({ page }) => {
  const release = await holdPictures(page);
  await page.goto('');
  await expect(page.getByRole('button', { name: 'Xem ngay' })).toBeEnabled();
  await page.waitForTimeout(1_000);
  await expect(page.locator('#screen')).toHaveCSS('opacity', '0');
  expect((await measure(await page.screenshot())).deviation).toBeGreaterThan(12);
  release();
  await expect(page.locator('#screen')).toHaveCSS('opacity', '1');
});

test('mạng chậm vẫn bấm xem được ngay, trống mờ không lẫn vào phim', async ({ page }) => {
  const release = await holdPictures(page);
  await page.goto('');
  await page.getByRole('button', { name: 'Xem ngay' }).click();
  await expect(film(page)).toHaveCSS('background-image', 'none');
  await expect(page.locator('#screen')).toHaveCSS('opacity', '1');
  await expect.poll(() => filmSecond(page)).toBeGreaterThan(0.5);
  release();
});

test('máy không có WebGL2 vẫn xem được bản dự phòng', async ({ page }) => {
  await page.addInitScript(() => {
    const canvas = HTMLCanvasElement.prototype;
    const original = Object.getOwnPropertyDescriptor(canvas, 'getContext')?.value as (...args: unknown[]) => RenderingContext | null;
    Object.defineProperty(canvas, 'getContext', {
      value(this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
        return kind.startsWith('webgl') ? null : original.call(this, kind, ...rest);
      },
    });
  });
  await page.goto('');
  await expectPicture(page, 12);
  await page.getByRole('button', { name: 'Xem ngay' }).click();
  for (const t of [13.5, 45.75, 90.5, 131]) {
    await pauseAt(page, t);
    await expectPicture(page, 12);
  }
});

test('mất card đồ họa đúng lúc sang cảnh khác thì phim vẫn vẽ tiếp khi có lại', async ({ page, problems }) => {
  await page.goto('');
  await page.getByRole('button', { name: 'Xem ngay' }).click();
  await pauseAt(page, 29.5);
  await expectPicture(page, 15);
  const card = await page.locator('#screen').evaluateHandle((canvas: HTMLCanvasElement) => canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context'));
  await card.evaluate((extension) => extension?.loseContext());
  await pauseAt(page, 60.5);
  await page.waitForTimeout(400);
  await card.evaluate((extension) => extension?.restoreContext());
  await expectPicture(page, 15);
  // Cảnh cũ được dọn sau vài giây, lúc đó cũng không được sinh lỗi.
  await page.waitForTimeout(3_200);
  await page.keyboard.press('k');
  await expect.poll(() => filmSecond(page)).toBeGreaterThan(61);
  await expect(film(page)).toHaveAttribute('data-phase', 'playing');
  // Trình duyệt luôn ghi cảnh báo khi mất ngữ cảnh đồ họa.
  problems.splice(0, problems.length, ...problems.filter((line) => !/context (was )?lost|context restored|CONTEXT_LOST/i.test(line)));
});

plainTest('ảnh hỏng thì dùng ảnh thu nhỏ có sẵn, phim không dừng', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const broken = { status: 200, contentType: 'image/webp', body: 'hỏng' };
  await page.route(/media\/.*\.webp/, (route) => (route.request().url().includes('mu-cang-chai') ? route.abort() : route.fulfill(broken)));
  await page.goto('');
  await page.getByRole('button', { name: 'Xem ngay' }).click();
  for (const t of [13.5, 60.5, 131]) {
    await pauseAt(page, t);
    await page.waitForTimeout(500);
    await expectPicture(page, 4);
  }
  expect(errors).toEqual([]);
});

plainTest('rớt mạng khi đang tải thì mời tải lại, tải lại xong là xem được', async ({ page }) => {
  let online = false;
  await page.route(/assets\/stage-.*\.js/, (route) => (online ? route.fallback() : route.abort()));
  await page.goto('');
  const reload = page.getByRole('button', { name: 'Tải lại' });
  await expect(reload).toBeEnabled();
  online = true;
  await reload.click();
  await page.getByRole('button', { name: 'Xem ngay' }).click();
  await expect(film(page)).toHaveAttribute('data-phase', 'playing');
});
