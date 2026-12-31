/** Hàm nội suy thuần, dùng chung cho camera, nhãn và hiệu ứng. */

export const clamp = (x: number, low: number, high: number): number => Math.min(Math.max(x, low), high);

export const clamp01 = (x: number): number => clamp(x, 0, 1);

export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Tiến độ 0→1 của x trong khoảng [from, to]. */
export const ramp = (from: number, to: number, x: number): number => clamp01((x - from) / (to - from));

const smooth = (x: number): number => {
  const t = clamp01(x);
  return t * t * (3 - 2 * t);
};

export const smoothRamp = (from: number, to: number, x: number): number => smooth(ramp(from, to, x));

export const easeOutCubic = (x: number): number => 1 - (1 - clamp01(x)) ** 3;
