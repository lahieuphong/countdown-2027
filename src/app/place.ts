import { smoothRamp } from '../timeline/easing';
import { sceneIndexAt, SCENES, type LabelPlacement } from '../timeline/timeline';

export interface PlaceLabel {
  readonly text: string;
  readonly corner: Exclude<LabelPlacement, 'none'>;
  readonly opacity: number;
}

const NOWHERE: PlaceLabel = { text: '', corner: 'bl', opacity: 0 };

/** Góc khác với bộ mẫu: ở Mũi Cà Mau, biểu tượng con thuyền đứng ngay góc trái phía dưới. */
const CORNERS: Partial<Record<string, PlaceLabel['corner']>> = { 2: 'tl' };

/** Nhãn địa danh tại giây t: hiện sau khi vào cảnh, nhạt bớt khi chữ số lên hình. */
export function placeAt(t: number): PlaceLabel {
  const scene = SCENES[sceneIndexAt(t)];
  if (!scene || scene.label === 'none') return NOWHERE;
  const { id, startSec, endSec, holdSec, label, title } = scene;
  const lead = Math.min(0.9, (endSec - startSec) * 0.18);
  const shown = smoothRamp(startSec + lead, startSec + lead * 2, t) * (1 - smoothRamp(endSec - lead * 1.4, endSec - lead * 0.6, t));
  const yielding = holdSec ? 0.25 * smoothRamp(holdSec[0] - 0.8, holdSec[0], t) : 0;
  return { text: title, corner: CORNERS[id] ?? label, opacity: shown * (1 - yielding) };
}
