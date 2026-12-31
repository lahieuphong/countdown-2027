import type { View } from '../engine/view';
import { sceneById } from '../timeline/timeline';

export type Anchor = readonly [x: number, y: number, height: number];

/** Điểm neo chữ số cho khung dọc, chọn riêng để không che địa danh và không cắt chữ. */
const PORTRAIT: Record<string, Anchor> = {
  10: [0.5, 0.3, 0.27],
  9: [0.5, 0.29, 0.32],
  8: [0.5, 0.42, 0.42],
  7: [0.5, 0.36, 0.4],
  6: [0.5, 0.26, 0.32],
  5: [0.5, 0.27, 0.31],
  4: [0.5, 0.3, 0.32],
  3: [0.5, 0.6, 0.36],
  2: [0.5, 0.3, 0.33],
  1: [0.5, 0.29, 0.28],
  zero: [0.5, 0.46, 0.42],
};

/** Đầu rồng trong ảnh thật quay về bên trái, nên số 6 đứng trước miệng rồng ở nửa trái khung hình. */
const WIDE: Record<string, Anchor> = {
  6: [0.28, 0.42, 0.56],
};

export function anchorFor(id: string, view: View): Anchor {
  const anchor = view.portrait ? PORTRAIT[id] : (WIDE[id] ?? sceneById(id).anchor);
  if (!anchor) throw new Error(`Cảnh "${id}" chưa có điểm neo`);
  return anchor;
}

/** Giữa khoảng đọc rõ của chữ số. */
export function holdMiddle(id: string): number {
  const hold = sceneById(id).holdSec;
  if (!hold) throw new Error(`Cảnh "${id}" không có khoảng giữ số`);
  return (hold[0] + hold[1]) / 2;
}
