import { describe, expect, it } from 'vitest';
import plates from '../../src/data/plates.json';
import { CameraPath } from '../../src/engine/cameraPath';
import type { Pose } from '../../src/engine/filmCamera';
import { Random } from '../../src/engine/random';
import { createView } from '../../src/engine/view';

type Plate = (typeof plates)[number];
const ASPECTS = [430 / 932, 0.75, 1, 4 / 3, 16 / 9, 932 / 430, 21 / 9, 32 / 9];

/** Tọa độ ảnh mà bốn góc màn hình nhìn thấy, theo đúng phép chiếu của lớp nền. */
function corners(pose: Pose, { lens, wall }: Plate, viewAspect: number): [number, number][] {
  const { aspect, height: k, horizon, eye } = lens;
  return [-0.5, 0.5].flatMap((sx) =>
    [-0.5, 0.5].map((sy): [number, number] => {
      const q = [pose.cx + (sx * pose.span * viewAspect) / aspect, pose.cy + sy * pose.span] as const;
      const [dx, dy] = [(q[0] - 0.5) * aspect * k, (horizon - q[1]) * k];
      const height = eye + pose.y;
      const s = Math.min(dy < 0 ? height / -dy : Infinity, wall - pose.forward);
      const depth = pose.forward + s;
      return [0.5 + (pose.x + dx * s) / (depth * k * aspect), horizon - (height + dy * s - eye) / (depth * k)];
    }),
  );
}

describe('khung nhìn của máy quay', () => {
  it.each(plates.map((plate) => [plate.id, plate] as const))('ảnh %s không bao giờ lộ mép ở mọi tỉ lệ màn hình', (_id, plate) => {
    const random = new Random(77);
    for (let round = 0; round < 60; round += 1) {
      const reach = plate.wall * 0.02;
      const still = (value: number): readonly [readonly [number, number]] => [[0, value]];
      const path = new CameraPath(
        {
          cx: still(random.range(-0.2, 1.2)),
          cy: still(random.range(-0.4, 1.2)),
          span: still(random.range(0.2, 1.6)),
          x: still(random.range(-reach, reach)),
          y: still(random.range(0, plate.lens.eye * 0.4)),
          forward: still(random.range(0, reach)),
        },
        {},
        0,
      );
      for (const aspect of ASPECTS) {
        const pose = path.at(0, createView(aspect * 1000, 1000), { ...plate });
        expect(pose.span).toBeGreaterThan(0);
        for (const [u, v] of corners(pose, plate, aspect)) {
          expect(u).toBeGreaterThanOrEqual(-0.004);
          expect(u).toBeLessThanOrEqual(1.004);
          expect(v).toBeGreaterThanOrEqual(-plate.skyExtend - 0.004);
          expect(v).toBeLessThanOrEqual(1.004);
        }
      }
    }
  });

  it('giảm chuyển động thu hẹp đường máy quanh bố cục chuẩn', () => {
    const plate = plates[0] as Plate;
    const path = new CameraPath({ cx: [[0, 0.4], [10, 0.6]], span: [[0, 0.5], [10, 0.5]] }, {}, 5);
    const at = (t: number, calm: boolean): number => path.at(t, createView(1600, 900, calm), { ...plate }).cx;
    const [full, calm] = [at(10, false) - at(0, false), at(10, true) - at(0, true)];
    expect(calm).toBeGreaterThan(0);
    expect(calm).toBeLessThan(full * 0.35);
  });
});
