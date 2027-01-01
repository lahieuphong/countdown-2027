import {
  difference,
  expect,
  expectPicture,
  film,
  filmSecond,
  nextFilmSecond,
  pauseAt,
  setHidden,
  settledFrame,
  steadyPace,
  test,
  trackLoading,
} from './film';

const start = 'Xem ngay';

test('màn mở có mặt trống phía sau nút xem', async ({ page }) => {
  await page.goto('');
  await expect(page.getByRole('button', { name: start })).toBeEnabled();
  await expectPicture(page, 15);
});

test('xem ngay, tạm dừng, tua, thoát', async ({ page }) => {
  await page.goto('');
  await page.getByRole('button', { name: start }).click();
  await expect(film(page)).toHaveAttribute('data-phase', 'playing');
  await expect.poll(() => filmSecond(page)).toBeGreaterThan(0.5);

  await page.keyboard.press('k');
  await expect(film(page)).toHaveAttribute('data-phase', 'paused');
  const held = await nextFilmSecond(page);
  await page.waitForTimeout(500);
  expect(await filmSecond(page)).toBe(held);

  await page.keyboard.press('ArrowRight');
  await expect.poll(() => filmSecond(page)).toBeCloseTo(held + 5, 1);
  await page.keyboard.press('Escape');
  await expect(film(page)).toHaveAttribute('data-phase', 'opening');
  await expect(page.getByRole('button', { name: start })).toBeVisible();
});

test('phím mũi tên tua được nhiều lần khi đang dừng ở thanh trượt', async ({ page }) => {
  await page.goto('');
  await page.getByRole('button', { name: start }).click();
  await pauseAt(page, 30);
  await page.locator('#seek').focus();
  for (const [key, second] of [['ArrowRight', 35], ['ArrowRight', 40], ['ArrowLeft', 35]] as const) {
    await page.keyboard.press(key);
    expect(await nextFilmSecond(page)).toBeCloseTo(second, 1);
  }
});

test('bấm chuột xong thì thanh điều khiển tự ẩn và phím cách dừng phim', async ({ page }) => {
  await page.goto('');
  await page.getByRole('button', { name: start }).click();
  await page.mouse.move(200, 200);
  await page.getByRole('button', { name: 'Xem lại từ đầu' }).click();
  await expect(page.locator('#controls')).toHaveCSS('opacity', '0', { timeout: 5_000 });
  await expect(film(page)).toHaveCSS('cursor', 'none');
  await page.keyboard.press('Space');
  await expect(film(page)).toHaveAttribute('data-phase', 'paused');
});

test('ẩn tab thì phim dừng, mở lại thì chạy tiếp từ chỗ cũ', async ({ page }) => {
  await page.goto('');
  await page.getByRole('button', { name: start }).click();
  await expect.poll(() => filmSecond(page)).toBeGreaterThan(0.5);
  await setHidden(page, true);
  const held = await nextFilmSecond(page);
  await page.waitForTimeout(2_500);
  expect(await filmSecond(page)).toBeCloseTo(held, 1);
  await setHidden(page, false);
  await expect.poll(() => filmSecond(page)).toBeGreaterThan(held + 0.1);
  expect(await filmSecond(page)).toBeLessThan(held + 2);
});

test('tới cuối phim giữ thiệp chúc và xem lại được nhiều lần', async ({ page }) => {
  await page.goto('');
  await page.getByRole('button', { name: start }).click();
  for (let round = 0; round < 3; round += 1) {
    await pauseAt(page, 133.6);
    await page.keyboard.press('k');
    await expect(film(page)).toHaveAttribute('data-phase', 'ended');
    expect(await filmSecond(page)).toBe(134);
    await expectPicture(page, 10);
    await page.mouse.move(200 + round, 200);
    await page.getByRole('button', { name: 'Xem lại từ đầu' }).click();
    await expect(film(page)).toHaveAttribute('data-phase', 'playing');
    await expect.poll(() => filmSecond(page)).toBeLessThan(3);
  }
});

test('cùng một giây luôn cho cùng một hình, dù tua từ đâu tới', async ({ page }) => {
  await steadyPace(page);
  const loading = trackLoading(page);
  await page.goto('');
  await page.getByRole('button', { name: start }).click();
  const at = async (t: number): Promise<Buffer> => {
    await pauseAt(page, t);
    return settledFrame(page, loading);
  };
  const first = await at(13.5);
  const other = await at(99.5);
  const again = await at(13.5);
  expect(await difference(first, again)).toBeLessThan(0.05);
  expect(await difference(first, other)).toBeGreaterThan(10);
});

test('giao thừa và thiệp cuối không còn shader nào phải vẽ lần đầu', async ({ page }) => {
  await page.addInitScript(() => {
    const drawn = new Set<WebGLProgram | null>();
    const context = WebGL2RenderingContext.prototype;
    const original = Object.getOwnPropertyDescriptor(context, 'useProgram')?.value as WebGL2RenderingContext['useProgram'];
    // Three.js chỉ gọi hàm này ngay trước khi vẽ.
    context.useProgram = function (program) {
      drawn.add(program);
      original.call(this, program);
    };
    Object.assign(window, { drawn });
  });
  const shaders = (): Promise<number> => page.evaluate(() => (window as unknown as { drawn: Set<unknown> }).drawn.size);
  const loading = trackLoading(page);
  await page.goto('');
  await page.getByRole('button', { name: start }).click();
  await pauseAt(page, 80.9);
  await settledFrame(page, loading);
  // Đủ cho mỗi cảnh ghim được vẽ trước vài lần.
  await page.waitForTimeout(2_000);
  const known = await shaders();
  for (const t of [83.5, 84, 86, 90.5, 119, 126.5, 129, 133]) {
    await pauseAt(page, t);
    await nextFilmSecond(page);
    expect(await shaders(), `giây ${t}`).toBe(known);
  }
});

test('đổi kích thước giữa chừng, từ ngang sang dọc và ngược lại', async ({ page }) => {
  await page.goto('');
  await page.getByRole('button', { name: start }).click();
  await pauseAt(page, 60.5);
  for (const [width, height] of [[430, 932], [932, 430], [2560, 1080], [1366, 768]] as const) {
    await page.setViewportSize({ width, height });
    await expect.poll(() => page.locator('#screen').evaluate((canvas: HTMLCanvasElement) => canvas.width / canvas.height)).toBeCloseTo(width / height, 1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await expectPicture(page, 8);
  }
});

test('hộp nguồn tư liệu liệt kê tác giả và giấy phép', async ({ page }) => {
  await page.goto('');
  await page.getByRole('button', { name: 'Nguồn tư liệu' }).click();
  const dialog = page.getByRole('dialog', { name: 'Nguồn tư liệu' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('listitem')).toHaveCount(28);
  await expect(dialog.getByText('CC BY-SA 4.0').first()).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
});

test.describe('giảm chuyển động', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });
  test('phim vẫn chạy và không chớp trắng ở giao thừa', async ({ page }) => {
    await page.goto('');
    await page.getByRole('button', { name: start }).click();
    await pauseAt(page, 84.02);
    await page.waitForTimeout(600);
    const { mean } = await expectPicture(page, 4);
    expect(mean).toBeLessThan(150);
  });
});
