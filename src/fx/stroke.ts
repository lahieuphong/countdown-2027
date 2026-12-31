import { Vector2, type IUniform } from 'three';
import { fitStroke } from './digitPoints';
import { Glyph } from './glyphs';

const POINTS = 64;

/** Đường tâm nét của một chữ số, cùng hệ tọa độ với `sampleDigits`: tâm ở gốc, cao 1. */
export function strokeUniform(symbol: string, halfWidth: number): IUniform<Vector2[]> {
  const glyph = new Glyph(symbol);
  const shrink = fitStroke(halfWidth);
  return {
    value: Array.from({ length: POINTS }, (_, i) => {
      const { x, y } = glyph.at(i / (POINTS - 1));
      return new Vector2((x - glyph.width / 2) * shrink, (y - 0.5) * shrink);
    }),
  };
}

/** Lấy điểm và pháp tuyến trên đường tâm nét ngay trong shader. */
export const STROKE = /* glsl */ `
uniform vec2 uStroke[${POINTS}];
vec2 stroke(float u) {
  float f = clamp(u, 0., 1.) * ${(POINTS - 1).toFixed(1)};
  int i = int(min(f, ${(POINTS - 2).toFixed(1)}));
  return mix(uStroke[i], uStroke[i + 1], f - float(i));
}
vec2 strokeSide(float u) {
  vec2 d = stroke(min(u + .012, 1.)) - stroke(max(u - .012, 0.));
  return normalize(vec2(-d.y, d.x) + 1e-6);
}
`;
