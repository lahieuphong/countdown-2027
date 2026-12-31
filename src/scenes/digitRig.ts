import { Vector3 } from 'three';
import { seeded, type Attributes } from '../engine/instances';
import type { PhotoScene } from '../engine/photoScene';
import type { Random } from '../engine/random';
import { sampleDigits, type DigitLayout } from '../fx/digitPoints';
import { anchorFor, holdMiddle } from './anchors';

/** Uniform chung của mọi hiệu ứng tạo thành chữ số. */
export type DigitRig = {
  /** Tâm chữ số trong không gian cảnh. */
  readonly uOrigin: { readonly value: Vector3 };
  /** Chiều cao chữ số. */
  readonly uScale: { value: number };
  /** Vị trí máy quay, cập nhật theo từng khung hình. */
  readonly uCameraAt: { readonly value: Vector3 };
};

/** Neo chữ số của một cảnh vào không gian ảnh nền, khớp điểm neo màn hình ở giữa khoảng đọc rõ. */
export function digitRig(scene: PhotoScene, id: string, distance: number): DigitRig {
  const rig = { uOrigin: { value: new Vector3() }, uScale: { value: 1 }, uCameraAt: { value: scene.camera.position } };
  scene.onLayout((view) => {
    const { origin, height } = scene.placeDigit(holdMiddle(id), view, anchorFor(id, view), distance);
    rig.uOrigin.value.copy(origin);
    rig.uScale.value = height;
  });
  return rig;
}

/**
 * Điểm đích của các hạt trên nét số: `aPoint` gồm x, y, độ sâu và tiến độ dọc nét; `aRim` bằng 1
 * khi hạt thuộc đường viền. Kèm hai bộ số ngẫu nhiên để mỗi hạt có đường đi riêng.
 */
export function digitAttributes(text: string, count: number, random: Random, layout: DigitLayout & { readonly depth?: number }): Attributes {
  const { depth = 0.05 } = layout;
  const points = new Float32Array(count * 4);
  const rims = new Float32Array(count);
  sampleDigits(text, count, random, layout).forEach(({ x, y, u, rim }, i) => {
    points.set([x, y, random.range(-depth, depth), u], i * 4);
    rims[i] = Number(rim);
  });
  return { aPoint: { size: 4, array: points }, ...(layout.outline && { aRim: { size: 1, array: rims } }), ...seeded(random, count, 'aSeed', 'aSeedB') };
}
