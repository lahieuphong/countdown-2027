import { describe, expect, it } from 'vitest';
import { PANELS } from '../../src/calendar/content';
import { leafDate, type LeafDate } from '../../src/calendar/dates';
import { panelsHtml, railHtml } from '../../src/calendar/markup';
import { advance } from '../../src/calendar/playhead';
import { SHOW, TARGET_MS } from '../../src/config';
import { shots } from '../../src/scenes';
import { SCENES, sceneIndexAt } from '../../src/timeline/timeline';

const DAY_MS = 86_400_000;
/** Số thứ tự của ngày theo giờ Việt Nam. */
const dayNumber = (ms: number): number => Math.floor((ms + 7 * 3_600_000) / DAY_MS);
/** Tờ lịch của một ngày cho trước, dù năm trong config.ts là năm nào. */
const leafOf = (iso: string): LeafDate => leafDate(dayNumber(TARGET_MS) - dayNumber(Date.parse(`${iso}T12:00:00+07:00`)));

/**
 * Thời điểm sóc thứ k kể từ đầu năm 2000, theo Jean Meeus, "Astronomical Algorithms", chương 49.
 * Chỉ giữ các số hạng lớn nên sai vài phút, thừa đủ để biết sóc rơi vào ngày nào.
 */
function newMoonMs(k: number): number {
  const sin = (degrees: number): number => Math.sin((degrees * Math.PI) / 180);
  const sun = 2.5534 + 29.1053567 * k;
  const moon = 201.5643 + 385.81693528 * k;
  const node = 160.7108 + 390.67050284 * k;
  const wobble =
    -0.4072 * sin(moon) + 0.1724 * sin(sun) + 0.0161 * sin(2 * moon) + 0.0104 * sin(2 * node) + 0.0074 * sin(moon - sun) - 0.0051 * sin(moon + sun);
  // Trừ 69 giây để đổi từ giờ động lực sang giờ quốc tế.
  return (2_451_550.09766 + 29.530588861 * k + wobble - 2_440_587.5) * DAY_MS - 69_000;
}

describe('ngày trên tờ lịch', () => {
  it('mười tờ là mười ngày cuối năm, rồi tới ngày đầu năm', () => {
    const dates = [10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0].map((daysLeft) => leafDate(daysLeft).iso);
    const december = [22, 23, 24, 25, 26, 27, 28, 29, 30, 31].map((day) => `${SHOW.year - 1}-12-${day}`);
    expect(dates).toEqual([...december, `${SHOW.year}-01-01`]);
  });

  it.each([
    // Mùng 1 Tết Giáp Tý.
    ['1984-02-02', 'Thứ Năm', '1/1', 'Bính Dần', 'Giáp Tý', 'weekday'],
    ['2000-01-01', 'Thứ Bảy', '25/11', 'Mậu Ngọ', 'Kỷ Mão', 'holiday'],
    ['2026-12-22', 'Thứ Ba', '14/11', 'Canh Ngọ', 'Bính Ngọ', 'weekday'],
    ['2026-12-26', 'Thứ Bảy', '18/11', 'Giáp Tuất', 'Bính Ngọ', 'saturday'],
    ['2026-12-27', 'Chủ Nhật', '19/11', 'Ất Hợi', 'Bính Ngọ', 'holiday'],
    ['2027-01-01', 'Thứ Sáu', '24/11', 'Canh Thìn', 'Bính Ngọ', 'holiday'],
  ] as const)('%s: %s, %s âm lịch, ngày %s, năm %s', (iso, weekday, lunar, dayName, yearName, ink) => {
    const date = leafOf(iso);
    expect(date).toMatchObject({ iso, weekday, dayName, yearName, ink });
    expect(`${date.lunarDay}/${date.lunarMonth}`).toBe(lunar);
  });

  it('ngày âm đếm từ đúng kỳ sóc theo giờ Việt Nam', () => {
    for (const { daysLeft } of PANELS) {
      if (daysLeft === undefined) continue;
      const noon = TARGET_MS - daysLeft * DAY_MS + DAY_MS / 2;
      let k = Math.ceil((noon - newMoonMs(0)) / (29.530588861 * DAY_MS)) + 1;
      while (dayNumber(newMoonMs(k)) > dayNumber(noon)) k -= 1;
      expect(leafDate(daysLeft).lunarDay).toBe(String(dayNumber(noon) - dayNumber(newMoonMs(k)) + 1));
    }
  });
});

describe('các tờ của bản lịch', () => {
  it('xếp đúng thứ tự: bìa, mười ngày, hết lịch, pháo hoa, thiệp', () => {
    expect(PANELS.flatMap(({ daysLeft }) => daysLeft ?? [])).toEqual([10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0]);
    const kinds = PANELS.map(({ kind }) => kind);
    expect(kinds.filter((kind, i) => kind !== kinds[i - 1])).toEqual(['cover', 'leaf', 'board', 'sky', 'card']);
  });

  it('mỗi tờ có một địa chỉ riêng, dùng được trong liên kết', () => {
    const ids = PANELS.map(({ id }) => id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z][a-z0-9-]*$/);
    const html = panelsHtml();
    const rail = railHtml();
    for (const id of ids) {
      expect(html).toContain(`id="${id}"`);
      expect(rail).toContain(`href="#${id}"`);
    }
  });

  it('đoạn phim dừng ở hình trọn vẹn: chữ số đã rõ và không dính phép chuyển cảnh', () => {
    const changes = shots.flatMap(({ startSec, enter }) => (enter ? [{ from: startSec - enter.before, to: startSec + enter.after }] : []));
    for (const { id, film, daysLeft } of PANELS) {
      expect(film.to, id).toBeGreaterThan(film.from);
      expect(changes.filter(({ from, to }) => film.to > from && film.to < to), id).toEqual([]);
      const scene = SCENES[sceneIndexAt(film.to)];
      expect(scene?.digit, id).toBe(daysLeft);
      if (daysLeft === undefined) continue;
      const [from = 0, to = 0] = scene?.holdSec ?? [];
      expect(film.to, id).toBeGreaterThan(from);
      expect(film.to, id).toBeLessThan(to);
    }
  });
});

describe('nhịp chiếu trong khung ảnh', () => {
  const clip = { from: 10, to: 16, speed: 1.5 };
  const play = (frameSec: number): number[] => {
    const seconds = [clip.from];
    while (seconds.at(-1) !== clip.to && seconds.length < 10_000) seconds.push(advance(clip, seconds.at(-1) as number, frameSec));
    return seconds;
  };

  it.each([1 / 144, 1 / 60, 0.1])('mỗi khung hình %f giây: chậm dần rồi đứng hẳn ở cuối đoạn', (frameSec) => {
    const seconds = play(frameSec);
    const steps = seconds.slice(1).map((t, i) => t - (seconds[i] as number));
    expect(steps[0]).toBeCloseTo(clip.speed * frameSec, 9);
    // Bước cuối là lúc dừng hẳn, mắt không thấy được.
    steps.slice(1, -1).forEach((step, i) => expect(step).toBeLessThanOrEqual((steps[i] as number) + 1e-9));
    expect(steps.at(-1)).toBeLessThan(0.02);
    expect(seconds.at(-1)).toBe(clip.to);
    expect(advance(clip, clip.to, frameSec)).toBe(clip.to);
    expect(steps.length * frameSec).toBeLessThan(11);
  });
});
