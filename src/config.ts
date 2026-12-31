/**
 * Nơi duy nhất để đổi năm, lời chúc và thời điểm giao thừa.
 * Mốc cảnh của phim nằm trong data/timeline.json.
 */
export const SHOW = {
  year: 2027,
  greeting: 'Chúc Mừng Năm Mới',
  /** Khoảnh khắc giao thừa theo giờ Việt Nam. */
  targetISO: '2027-01-01T00:00:00+07:00',
} as const;

export const TARGET_MS = Date.parse(SHOW.targetISO);
