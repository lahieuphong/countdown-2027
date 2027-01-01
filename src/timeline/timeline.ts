import { SHOW } from '../config.ts';
import data from '../data/timeline.json' with { type: 'json' };
import { clamp } from './easing.ts';

export type LabelPlacement = 'none' | 'bl' | 'tl';

export interface SceneSpec {
  readonly id: string;
  readonly title: string;
  readonly startSec: number;
  readonly endSec: number;
  readonly label: LabelPlacement;
  /** Chữ số của chương, từ 10 xuống 0. */
  readonly digit?: number;
  /** Khoảng thời gian chữ số đọc rõ. */
  readonly holdSec?: readonly [number, number];
  /** [x tâm, y tâm, chiều cao] theo khung 16:9, gốc trái trên. */
  readonly anchor?: readonly [number, number, number];
}

export const DURATION_SEC: number = data.durationSec;
export const MIDNIGHT_SEC: number = data.midnightAtSec;
/** Cảnh cuối mang lời chúc và năm trong config.ts, nên đổi năm chỉ cần sửa một chỗ. */
export const SCENES: readonly SceneSpec[] = (data.scenes as unknown as readonly SceneSpec[]).map((scene) =>
  scene.id === 'closing' ? { ...scene, title: `${SHOW.greeting} ${SHOW.year}` } : scene,
);

/** Đưa thời gian về trong phim. Giá trị cuối giữ thiệp chúc. */
export function clampShowTime(t: number): number {
  if (Number.isNaN(t)) return 0;
  return clamp(t, 0, DURATION_SEC);
}

/** Cảnh chứa giây t theo khoảng [startSec, endSec). Hết phim vẫn ở cảnh cuối. */
export function sceneIndexAt(t: number): number {
  const time = clampShowTime(t);
  const index = SCENES.findIndex((scene) => time < scene.endSec);
  return index === -1 ? SCENES.length - 1 : index;
}

export function sceneById(id: string): SceneSpec {
  const scene = SCENES.find((item) => item.id === id);
  if (!scene) throw new Error(`Không có cảnh "${id}" trong timeline.json`);
  return scene;
}
