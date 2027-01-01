import type { Random } from '../engine/random';
import { Glyph } from './glyphs';

export interface DigitPoint {
  /** Tọa độ quanh tâm số, chiều cao cả số bằng 1. */
  readonly x: number;
  readonly y: number;
  /** Tiến độ dọc nét 0..1 của chữ số chứa điểm này. */
  readonly u: number;
  /** Điểm nằm trên viền thay vì trong lòng nét. */
  readonly rim: boolean;
}

export interface DigitLayout {
  readonly halfWidth: number;
  readonly spacing?: number;
  /** Cách rải ngang nét, mặc định đều. */
  readonly across?: (random: Random) => number;
  /** Viền bao quanh nét: các cự ly tính theo `halfWidth` và phần hạt dành cho viền. */
  readonly outline?: { readonly lanes: readonly number[]; readonly share: number };
}

/** Bước tỉ lệ vàng: lấy bao nhiêu hạt đầu thì nét vẫn kín đều, kể cả khi số hạt bị giảm. */
const GOLDEN = 0.618033988749895;

/** Nét có bề dày, nên thu đường tâm lại để cả số vừa đúng chiều cao 1. */
export const fitStroke = (halfWidth: number): number => 1 / (1 + 2 * halfWidth);

/** Rải điểm đều theo độ dài nét của một hoặc nhiều chữ số. */
export function sampleDigits(text: string, count: number, random: Random, layout: DigitLayout): DigitPoint[] {
  const { halfWidth, spacing = 0.2, across = (r) => r.range(-1, 1), outline } = layout;
  const glyphs = [...text].map((symbol) => new Glyph(symbol));
  const lefts = glyphs.map((_, k) => glyphs.slice(0, k).reduce((sum, { width }) => sum + width + spacing, 0));
  const middle = ((lefts.at(-1) as number) + (glyphs.at(-1) as Glyph).width) / 2;
  const shrink = fitStroke(halfWidth);
  const place = (index: number, x: number, y: number, u: number, rim: boolean): DigitPoint => ({
    x: ((lefts[index] as number) + x - middle) * shrink,
    y: (y - 0.5) * shrink,
    u,
    rim,
  });
  const edge = outline
    ? glyphs.flatMap((glyph, k) => outline.lanes.flatMap((lane) => glyph.outline(lane * halfWidth).map(({ x, y, u }) => place(k, x, y, u, true))))
    : [];
  const all = glyphs.reduce((sum, { length }) => sum + length, 0);

  const points: DigitPoint[] = [];
  let onEdge = 0;
  for (let i = 0; i < count; i += 1) {
    if (outline && random.next() < outline.share) {
      points.push(edge[Math.floor(((onEdge * GOLDEN) % 1) * edge.length)] as DigitPoint);
      onEdge += 1;
      continue;
    }
    let along = (((i - onEdge) * GOLDEN + random.next() * 0.002) % 1) * all;
    let index = 0;
    while (index < glyphs.length - 1 && along > (glyphs[index] as Glyph).length) {
      along -= (glyphs[index] as Glyph).length;
      index += 1;
    }
    const glyph = glyphs[index] as Glyph;
    const u = along / glyph.length;
    const { x, y, nx, ny } = glyph.at(u);
    const v = across(random) * halfWidth;
    points.push(place(index, x + nx * v, y + ny * v, u, false));
  }
  return points;
}
