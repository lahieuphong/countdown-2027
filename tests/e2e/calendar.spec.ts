import type { Locator, Page } from '@playwright/test';
import { PANELS } from '../../src/calendar/content';
import { SHOW } from '../../src/config';
import { difference, expect, film, ignoreLostCard, measure, plainTest, test, withoutWebGL } from './film';

const LEAVES = PANELS.filter(({ kind }) => kind === 'leaf');

const sheet = (page: Page, id: string): Locator => page.locator(`#${id} + .sheet`);
/** Liên kết trên thước của tờ đang xem. */
const current = (page: Page): Locator => page.locator('.rail [aria-current]');

/** Chờ tới khi mốc của tờ này nằm ở mép trên màn hình, chênh một hai điểm ảnh vì trình duyệt làm tròn vị trí cuộn. */
async function expectAt(page: Page, id: string): Promise<void> {
  const shift = (): Promise<number> => page.locator(`#${id}`).evaluate((mark) => Math.abs(mark.getBoundingClientRect().top));
  await expect.poll(shift, { message: `khoảng lệch của tờ ${id}` }).toBeLessThan(3);
}

/** Mở trang ở tờ này. Phải chờ tới nơi, vì WebKit trượt dần và cú trượt đó đè lên mọi lệnh cuộn khác. */
async function open(page: Page, id?: string): Promise<void> {
  await page.goto(id ? `lich.html#${id}` : 'lich.html');
  if (id) await expectAt(page, id);
}

/**
 * Cuộn thẳng tới tờ này, không trượt dần. Khi máy bận, WebKit trên Windows lâu lâu bỏ mất cú cuộn, kể cả
 * khi trang không chạy JavaScript, nên phải nhảy lại tới khi được.
 */
async function jumpTo(page: Page, id: string): Promise<void> {
  await expect(async () => {
    await page.evaluate((target) => document.getElementById(target)?.scrollIntoView({ behavior: 'instant' }), id);
    await expect(current(page)).toHaveAttribute('href', `#${id}`, { timeout: 2_000 });
  }).toPass({ timeout: 20_000 });
}

/** Hình đang in trên tờ này dưới dạng PNG, rỗng khi khung ảnh còn trống. */
async function pictureOf(page: Page, id: string): Promise<Buffer> {
  const canvas = sheet(page, id).locator('canvas');
  const data = await canvas.evaluate((element: HTMLCanvasElement) => (element.width > 0 ? element.toDataURL().replace(/^.*,/, '') : ''));
  return Buffer.from(data, 'base64');
}

/** Chờ tới khi khung ảnh của tờ này có hình thật, tức độ lệch sáng vượt `contrast`. */
async function expectPicture(page: Page, id: string, contrast = 10): Promise<void> {
  const look = async (): Promise<number> => {
    const picture = await pictureOf(page, id);
    return picture.length > 0 ? (await measure(picture)).deviation : 0;
  };
  await expect.poll(look, { message: `hình của tờ ${id}` }).toBeGreaterThan(contrast);
}

/** Chờ trang vẽ thêm 30 khung hình. Không đếm giây, vì máy vẽ chậm thì phim cũng trôi chậm lại. */
async function nextFrames(page: Page): Promise<void> {
  await page.evaluate(async () => {
    for (let i = 0; i < 30; i += 1) await new Promise(requestAnimationFrame);
  });
}

/** Chờ phim trong khung ảnh chạy hết đoạn và dừng, rồi trả về hình cuối. */
async function lastPicture(page: Page, id: string): Promise<Buffer> {
  await expectPicture(page, id);
  let last = await pictureOf(page, id);
  const still = async (): Promise<boolean> => {
    const before = last;
    await nextFrames(page);
    last = await pictureOf(page, id);
    return last.equals(before);
  };
  await expect.poll(still, { timeout: 30_000 }).toBe(true);
  return last;
}

/** Chờ tới khi trang nghỉ hẳn, tức một giây liền không tải thêm tệp nào. */
async function expectRest(page: Page): Promise<void> {
  let requests = 0;
  page.on('request', () => (requests += 1));
  const during = async (): Promise<number> => {
    const before = requests;
    await page.waitForTimeout(1_000);
    return requests - before;
  };
  await expect.poll(during, { message: 'số tệp còn tải trong một giây' }).toBe(0);
}

// Chia ba vì WebKit trên Windows vẽ chậm.
for (const part of [PANELS.slice(0, 7), PANELS.slice(7, 13), PANELS.slice(13)]) {
  test(`từ #${part[0]?.id} tới #${part.at(-1)?.id}, cuộn tới đâu cũng có hình`, async ({ page }) => {
    await open(page);
    for (const { id } of part) {
      await jumpTo(page, id);
      await expectPicture(page, id);
      await expect(sheet(page, id).locator('.picture')).toBeInViewport({ ratio: 0.9 });
    }
  });
}

test('cuộn chuột xé một tờ, cuộn ngược lại thì tờ đó trở về còn nguyên hình', async ({ page }) => {
  await open(page, 'ha-noi');
  const before = await lastPicture(page, 'ha-noi');
  const leaf = sheet(page, 'ha-noi').getByRole('article');
  const turn = await page.evaluate(() => {
    const [first, second] = [...document.querySelectorAll('.panel__mark')].map((mark) => mark.getBoundingClientRect().top);
    return (second as number) - (first as number);
  });
  await page.mouse.move(400, 300);
  await page.mouse.wheel(0, turn);
  await expect(current(page)).toHaveAttribute('href', '#ha-long');
  await expect(leaf).not.toBeInViewport();
  await expectPicture(page, 'ha-long');
  await page.mouse.wheel(0, -turn);
  await expect(current(page)).toHaveAttribute('href', '#ha-noi');
  await expect(leaf).toBeInViewport({ ratio: 0.99 });
  expect((await pictureOf(page, 'ha-noi')).equals(before)).toBe(true);
});

test('thước bên phải và địa chỉ trang đưa tới đúng tờ', async ({ page }) => {
  await open(page, 'hue');
  await expect(current(page)).toHaveText('7');
  await page.getByRole('link', { name: 'Còn 3 ngày: Cần Thơ' }).click();
  await expect(current(page)).toHaveText('3');
  await expect(page).toHaveURL(/#can-tho$/);
  await expectPicture(page, 'can-tho');
  await page.goBack();
  await expect(current(page)).toHaveText('7');
});

test('phím Tab đi tới tờ nào thì tờ đó hiện ra', async ({ page }) => {
  await open(page);
  for (const { id } of LEAVES.slice(0, 3)) {
    const link = sheet(page, id).getByRole('link').first();
    await link.focus();
    await expect(current(page)).toHaveAttribute('href', `#${id}`);
    await expect(link).toBeInViewport();
  }
});

const WINDOWS = [
  [1280, 720], [1920, 1080], [2560, 1080], [1024, 768], [820, 1180], [430, 932], [390, 664], [360, 640], [932, 430], [667, 375],
  // Cửa sổ kéo nhỏ, hoặc trang phóng to.
  [1280, 530], [840, 592], [640, 512], [560, 512], [568, 320], [480, 360], [320, 256],
] as const;

test('chữ nằm gọn và ảnh còn chỗ trong tờ lịch ở mọi cỡ cửa sổ, trang không tràn ngang', async ({ page }) => {
  await open(page);
  await page.evaluate(() => document.fonts.ready);
  for (const [width, height] of WINDOWS) {
    await page.setViewportSize({ width, height });
    const { outside, narrowest, pageWidth } = await page.evaluate(() => {
      const leaves = [...document.querySelectorAll('.leaf')];
      return {
        outside: leaves.flatMap((leaf) => {
          const paper = leaf.getBoundingClientRect();
          return [...leaf.querySelectorAll('h1, h2, p, .date span')].flatMap((line) => {
            const { left, top, right, bottom } = line.getBoundingClientRect();
            const inside = left >= paper.left && top >= paper.top && right <= paper.right + 0.5 && bottom <= paper.bottom + 0.5;
            return inside ? [] : [line.textContent];
          });
        }),
        narrowest: Math.min(...leaves.flatMap((leaf) => [...leaf.querySelectorAll('canvas')]).flatMap((canvas) => [canvas.clientWidth, canvas.clientHeight])),
        pageWidth: document.documentElement.scrollWidth,
      };
    });
    const size = `cửa sổ ${width}×${height}`;
    expect(outside, size).toEqual([]);
    expect(narrowest, size).toBeGreaterThan(80);
    expect(pageWidth, size).toBeLessThanOrEqual(width);
  }
});

test('kéo cửa sổ cao thấp thì vẫn ở đúng tờ đang xem', async ({ page }) => {
  await open(page);
  for (const id of ['ha-long', 'phao-hoa-ha-noi', 'chuc-mung-nam-moi']) {
    await jumpTo(page, id);
    for (const height of [1000, 600, 720]) {
      await page.setViewportSize({ width: 1280, height });
      await expectAt(page, id);
    }
  }
});

test('xoay máy thì vẫn ở tờ đang xem, và hình được in lại theo khung mới trên cả tờ đã xé', async ({ page }) => {
  await page.setViewportSize({ width: 430, height: 932 });
  await open(page, 'ha-noi');
  await lastPicture(page, 'ha-noi');
  await jumpTo(page, 'ha-long');
  await expectPicture(page, 'ha-long');
  await page.setViewportSize({ width: 932, height: 430 });
  for (const id of ['ha-long', 'ha-noi']) {
    const skew = (): Promise<number> =>
      sheet(page, id)
        .locator('canvas')
        .evaluate((canvas: HTMLCanvasElement) => Math.abs(canvas.width / canvas.height - canvas.clientWidth / canvas.clientHeight));
    await expect.poll(skew, { message: `hình của tờ ${id}` }).toBeLessThan(0.02);
  }
  await expect(current(page)).toHaveAttribute('href', '#ha-long');
  await expect(sheet(page, 'ha-long').getByRole('article')).toBeInViewport({ ratio: 0.99 });
  await expectRest(page);
});

test('mất card đồ họa thì tờ đang xem và tờ vừa xé đều lấy lại được hình', async ({ page, problems }) => {
  // Giảm chuyển động thì tờ nào cũng hiện ngay hình cuối, khỏi phải chờ phim chạy hết.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  // Canvas của bộ vẽ không nằm trong trang, nên phải giữ lại từ lúc nó được tạo.
  await page.addInitScript(() => {
    const original = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, 'getContext')?.value as (...args: unknown[]) => RenderingContext | null;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
      const context = original.call(this, kind, ...rest);
      if (context instanceof WebGL2RenderingContext) Object.assign(window, { card: context.getExtension('WEBGL_lose_context') });
      return context;
    } as typeof HTMLCanvasElement.prototype.getContext;
  });
  await open(page, 'ha-noi');
  await expectPicture(page, 'ha-noi');
  await jumpTo(page, 'ha-long');
  await expectPicture(page, 'ha-long');
  const card = await page.evaluateHandle(() => (window as unknown as { card: WEBGL_lose_context }).card);
  await card.evaluate((extension) => {
    extension.loseContext();
    // Card đồ họa sập thật thì hình trên mọi canvas đều mất.
    for (const canvas of document.querySelectorAll('canvas')) canvas.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
  });
  await nextFrames(page);
  await card.evaluate((extension) => extension.restoreContext());
  for (const id of ['ha-long', 'ha-noi']) await expectPicture(page, id);
  await expectRest(page);
  ignoreLostCard(problems);
});

// Không soát lỗi, vì rời trang khi ảnh còn đang tải thì WebKit báo lỗi cho từng ảnh bị bỏ dở.
plainTest('đi qua lại giữa bản phim và bản lịch', async ({ page }) => {
  await page.goto('');
  await page.getByRole('link', { name: 'Xem bản lịch' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Mười tờ lịch cuối năm' })).toBeVisible();
  await page.getByRole('link', { name: 'Xem bản phim' }).first().click();
  await expect(film(page)).toHaveAttribute('data-phase', 'opening');
});

test('cuối trang có tờ lịch đầu năm và hộp nguồn tư liệu', async ({ page }) => {
  await open(page, 'chuc-mung-nam-moi');
  await page.getByRole('button', { name: 'Nguồn tư liệu' }).click();
  const dialog = page.getByRole('dialog', { name: 'Nguồn tư liệu' });
  await expect(dialog.getByRole('listitem')).toHaveCount(28);
  await dialog.getByRole('button', { name: 'Đóng' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator('.new-year time')).toHaveAttribute('datetime', `${SHOW.year}-01-01`);
  await page.getByRole('link', { name: 'Xé lại từ đầu' }).click();
  await expect(current(page)).toHaveText('Bìa');
});

test('máy không có WebGL2 vẫn có hình trên tờ lịch', async ({ page }) => {
  await withoutWebGL(page);
  await open(page);
  for (const id of ['mu-cang-chai', 'giao-thua', 'phao-hoa', 'chuc-mung-nam-moi']) {
    await jumpTo(page, id);
    await expectPicture(page, id);
  }
  // Lời chúc vẽ bằng phông mà chữ trên trang lịch không dùng tới.
  expect(await page.evaluate(() => [...document.fonts].filter(({ family }) => family === 'Lora').map(({ status }) => status))).toEqual(['loaded', 'loaded']);
});

test.describe('giảm chuyển động', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });
  test('tờ lịch hiện ngay hình cuối đoạn, rồi cả trang nghỉ', async ({ page }) => {
    const usual = await page.context().newPage();
    await usual.emulateMedia({ reducedMotion: 'no-preference' });
    await open(usual, 'ha-long');
    const end = await lastPicture(usual, 'ha-long');
    await usual.close();

    await open(page, 'ha-long');
    await expectPicture(page, 'ha-long');
    const still = await pictureOf(page, 'ha-long');
    // Máy quay đứng yên nên hình xê dịch đôi chút. Hình đầu đoạn chưa có chữ số thì lệch tới hơn 30.
    expect(await difference(still, end)).toBeLessThan(15);
    await expectRest(page);
    expect((await pictureOf(page, 'ha-long')).equals(still)).toBe(true);
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  });
});

test.describe('không có JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  // Không soát lỗi, vì WebKit nhắc rằng tệp JavaScript tải sẵn mà không dùng tới.
  plainTest('vẫn cuộn và đọc được mọi tờ lịch', async ({ page }) => {
    await open(page);
    await expect(page.getByRole('heading', { level: 1 })).toBeInViewport();
    await expect(page.locator('.leaf time')).toHaveCount(LEAVES.length);
    await expect(page.getByRole('button', { name: 'Nguồn tư liệu' })).toBeHidden();
    for (const id of ['hue', 'giao-thua']) {
      await open(page, id);
      await expect(sheet(page, id).getByRole('heading')).toBeInViewport();
      await expect(page.getByRole('heading', { level: 1 })).not.toBeInViewport();
    }
  });
});

plainTest('không tải được bộ vẽ thì vẫn cuộn và đọc được lịch', async ({ page }) => {
  let blocked = 0;
  await page.route(/assets\/(stage|canvasShow)-.*\.js/, (route) => {
    blocked += 1;
    return route.abort();
  });
  await open(page);
  await jumpTo(page, 'da-nang');
  await expect(sheet(page, 'da-nang').getByRole('heading')).toBeInViewport();
  expect(blocked).toBeGreaterThan(0);
});
