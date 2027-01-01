import { SHOW, TARGET_MS } from '../../src/config';
import { expect, expectPicture, film, filmSecond, jumpTo, keepDrawing, openLive, setHidden, test } from './film';

const narration = '#narration';
const card = `${SHOW.greeting} ${SHOW.year}`;

test('trước 23:58:36 đếm thời gian chờ thật và cho xem thử', async ({ page }) => {
  await openLive(page, -85);
  await expect(film(page)).toHaveAttribute('data-phase', 'waiting');
  await expect(page.locator('#clock')).toHaveText('00:01:25');
  await expect(page.getByRole('button', { name: 'Xem thử' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Xem bản lịch' })).toBeHidden();
});

/** Quyền giữ màn hình sáng giả, đếm số quyền đang giữ và cho phép trình duyệt thu lại. */
interface FakeLocks {
  held: number;
  takeBack(): void;
}

test('giữ màn hình sáng từ lúc chờ tới hết phim, kể cả khi trình duyệt thu quyền', async ({ page }) => {
  await page.addInitScript(() => {
    const locks: FakeLocks = { held: 0, takeBack: () => undefined };
    const request = (): Promise<EventTarget> => {
      const release = (): void => {
        locks.held -= 1;
        lock.dispatchEvent(new Event('release'));
      };
      const lock = Object.assign(new EventTarget(), { release });
      locks.held += 1;
      locks.takeBack = release;
      return Promise.resolve(lock);
    };
    Object.defineProperty(navigator, 'wakeLock', { value: { request } });
    Object.assign(window, { locks });
  });
  const held = (): Promise<number> => page.evaluate(() => (window as unknown as { locks: FakeLocks }).locks.held);
  await openLive(page, -600);
  await expect.poll(held).toBe(1);

  await page.evaluate(() => (window as unknown as { locks: FakeLocks }).locks.takeBack());
  expect(await held()).toBe(0);
  await setHidden(page, true);
  await setHidden(page, false);
  await expect.poll(held).toBe(1);

  await page.getByRole('button', { name: 'Xem thử' }).click();
  await page.clock.runFor(200);
  await page.keyboard.press('k');
  await page.clock.runFor(200);
  await page.keyboard.press('Escape');
  await page.clock.runFor(200);
  await expect(film(page)).toHaveAttribute('data-phase', 'waiting');
  expect(await held()).toBe(1);

  await jumpTo(page, -30);
  expect(await held()).toBe(1);
  await jumpTo(page, 51);
  await expect.poll(held).toBe(0);
});

test('tới giờ chiếu thì hộp nguồn tư liệu tự đóng', async ({ page }) => {
  await openLive(page, -90);
  await page.mouse.move(300, 300);
  await page.getByRole('button', { name: 'Nguồn tư liệu' }).click();
  const dialog = page.getByRole('dialog', { name: 'Nguồn tư liệu' });
  await expect(dialog).toBeVisible();
  await jumpTo(page, -84);
  await expect(film(page)).toHaveAttribute('data-phase', 'live');
  await expect(dialog).toBeHidden();
});

test('còn nhiều ngày thì hiện cả số ngày', async ({ page }) => {
  await openLive(page, -(3 * 86_400 + 3_661));
  await expect(page.locator('#clock')).toHaveText('3 ngày 01:01:01');
});

test('tới T−84 phim tự bắt đầu, kể cả khi đang xem thử', async ({ page }) => {
  await openLive(page, -90);
  await page.getByRole('button', { name: 'Xem thử' }).click();
  await expect(film(page)).toHaveAttribute('data-phase', 'playing');
  await jumpTo(page, -84);
  await expect(film(page)).toHaveAttribute('data-phase', 'live');
  expect(await filmSecond(page)).toBeLessThan(0.1);
});

for (const [offset, title] of [
  [-84, 'Mặt trống thức giấc'],
  [-38.25, '6. Đà Nẵng'],
  [-1, '0. Vòng trống'],
  [-0.05, '0. Vòng trống'],
  [0, 'Hoa pháo đầu năm'],
  [1, 'Hoa pháo đầu năm'],
  [10.5, 'Cần Thơ'],
  [49.9, card],
] as const) {
  test(`T${offset < 0 ? '−' : '+'}${Math.abs(offset)} giây là cảnh "${title}"`, async ({ page }) => {
    await openLive(page, offset);
    await expect(page.locator(narration)).toHaveText(title);
    await expect(film(page)).toHaveAttribute('data-phase', 'live');
    expect(Math.abs((await filmSecond(page)) - (84 + offset))).toBeLessThan(0.05);
  });
}

test('T+50 giữ thiệp chúc và cho xem lại', async ({ page }) => {
  await openLive(page, 50);
  await expect(film(page)).toHaveAttribute('data-phase', 'finished');
  await expect(page.locator(narration)).toHaveText(card);
  await page.getByRole('button', { name: 'Xem lại' }).click();
  await expect(film(page)).toHaveAttribute('data-phase', 'playing');
  await page.clock.runFor(500);
  expect(await filmSecond(page)).toBeCloseTo(0.5, 1);
});

test('vào muộn thì tới ngay đúng giây đang chiếu', async ({ page }) => {
  await page.clock.install({ time: TARGET_MS + 14_000 });
  await page.goto('?mode=live');
  await expect(film(page)).toHaveAttribute('data-phase', 'live');
  const drift = (): Promise<number> =>
    page.evaluate((target) => 84 + (Date.now() - target) / 1000 - Number(document.querySelector<HTMLInputElement>('#seek')?.value), TARGET_MS);
  await expect.poll(async () => Math.abs(await drift())).toBeLessThan(0.25);
});

test('đi qua giao thừa khi khung hình bị khựng vẫn vào đúng pha pháo', async ({ page }) => {
  await openLive(page, -0.8);
  await expect(page.locator(narration)).toHaveText('0. Vòng trống');
  await jumpTo(page, 1.1);
  await expect(page.locator(narration)).toHaveText('Hoa pháo đầu năm');
  expect(await filmSecond(page)).toBeCloseTo(85.12, 1);
  await keepDrawing(page, 1.12);
  await expectPicture(page, 4);
});

test('ẩn tab giữa chừng rồi mở lại thì vào đúng giây theo đồng hồ', async ({ page }) => {
  await openLive(page, -60);
  await setHidden(page, true);
  await jumpTo(page, -30);
  await setHidden(page, false);
  await page.clock.runFor(20);
  await expect(film(page)).toHaveAttribute('data-phase', 'live');
  expect(await filmSecond(page)).toBeCloseTo(54.04, 1);
});

test('không có nút tạm dừng và phím cách không dừng phim', async ({ page }) => {
  await openLive(page, -60);
  await expect(film(page)).toHaveAttribute('data-phase', 'live');
  await page.mouse.move(300, 300);
  for (const id of ['#toggle', '#seek', '#replay']) await expect(page.locator(id)).toBeHidden();
  await page.keyboard.press('Space');
  await jumpTo(page, -57);
  expect(await filmSecond(page)).toBeCloseTo(27.02, 1);
});

for (const timezoneId of ['America/Los_Angeles', 'Asia/Tokyo', 'Pacific/Kiritimati']) {
  test.describe(`máy đặt múi giờ ${timezoneId}`, () => {
    test.use({ timezoneId });
    test('vẫn bùng sáng theo giờ Việt Nam', async ({ page }) => {
      await openLive(page, 0);
      await expect(page.locator(narration)).toHaveText('Hoa pháo đầu năm');
    });
  });
}
