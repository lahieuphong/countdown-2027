import { TARGET_MS } from '../config.ts';

const DAY_MS = 86_400_000;
/** Chênh lệch giữa giờ Việt Nam và giờ quốc tế. */
const OFFSET_MS = 7 * 3_600_000;
const CAN = ['Giáp', 'Ất', 'Bính', 'Đinh', 'Mậu', 'Kỷ', 'Canh', 'Tân', 'Nhâm', 'Quý'] as const;
const CHI = ['Tý', 'Sửu', 'Dần', 'Mão', 'Thìn', 'Tỵ', 'Ngọ', 'Mùi', 'Thân', 'Dậu', 'Tuất', 'Hợi'] as const;
const ZONE = { timeZone: 'Asia/Ho_Chi_Minh' } as const;

/** Mực in theo lệ của lịch bloc: ngày thường mực xanh, thứ Bảy xanh lá, Chủ nhật và ngày lễ mực đỏ. */
export type Ink = 'weekday' | 'saturday' | 'holiday';

export interface LeafDate {
  /** Dạng 2026-12-22 cho thẻ time. */
  readonly iso: string;
  readonly day: string;
  readonly month: string;
  readonly year: string;
  readonly weekday: string;
  readonly lunarDay: string;
  readonly lunarMonth: string;
  /** Can chi của ngày và của năm âm lịch, ví dụ "Giáp Tý". */
  readonly dayName: string;
  readonly yearName: string;
  readonly ink: Ink;
}

const solar = new Intl.DateTimeFormat('vi-VN', { ...ZONE, weekday: 'long', day: 'numeric', month: 'numeric', year: 'numeric' });
/**
 * Âm lịch trong bộ quốc tế hóa tính theo giờ Trung Quốc. Có năm trăng mới rơi vào khoảng lệch một giờ
 * so với giờ Việt Nam thì sai một ngày, nên bài kiểm thử đối chiếu lại với thời điểm sóc.
 */
const lunar = new Intl.DateTimeFormat('en-u-ca-chinese', { ...ZONE, day: 'numeric', month: 'numeric', year: 'numeric' });

const partsOf = (format: Intl.DateTimeFormat, ms: number): Partial<Record<string, string>> =>
  Object.fromEntries(format.formatToParts(ms).map(({ type, value }) => [type, value]));

/** Tên của vị trí thứ n trong vòng sáu mươi, tính từ Giáp Tý. */
const canChi = (n: number): string => `${CAN[n % CAN.length]} ${CHI[n % CHI.length]}`;

/** Ngày ghi trên tờ lịch khi còn `daysLeft` ngày tới năm mới; 0 là ngày đầu năm. */
export function leafDate(daysLeft: number): LeafDate {
  const noon = TARGET_MS - daysLeft * DAY_MS + DAY_MS / 2;
  const iso = new Date(noon + OFFSET_MS).toISOString().slice(0, 10);
  const { day = '', month = '', year = '', weekday = '' } = partsOf(solar, noon);
  const { day: lunarDay = '', month: lunarMonth = '', relatedYear } = partsOf(lunar, noon);
  // Ngày 1/1/1970 là Tân Tỵ, thứ 17 trong vòng; năm 4 sau Công nguyên là Giáp Tý.
  const dayName = canChi(Math.floor((noon + OFFSET_MS) / DAY_MS) + 17);
  const yearName = canChi(Number(relatedYear) - 4);
  const holiday = weekday === 'Chủ Nhật' || (day === '1' && month === '1');
  const ink: Ink = holiday ? 'holiday' : weekday === 'Thứ Bảy' ? 'saturday' : 'weekday';
  return { iso, day, month, year, weekday, lunarDay, lunarMonth, dayName, yearName, ink };
}
