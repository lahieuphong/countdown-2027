import { describe, expect, it } from 'vitest';
import { placeAt } from '../../src/app/place';
import { SETTLE_SEC } from '../../src/engine/stage';
import { shots } from '../../src/scenes';
import { DURATION_SEC, SCENES } from '../../src/timeline/timeline';

const changes = shots.flatMap(({ startSec, enter }) => (enter ? [{ from: startSec - enter.before, to: startSec + enter.after }] : []));

describe('danh sách nhịp máy', () => {
  it('phủ kín phim, nối tiếp nhau, cảnh nào cũng có hình', () => {
    let cursor = 0;
    for (const shot of shots) {
      expect(shot.startSec).toBe(cursor);
      expect(shot.endSec).toBeGreaterThan(shot.startSec);
      cursor = shot.endSec;
    }
    expect(cursor).toBe(DURATION_SEC);
    for (const { startSec } of SCENES) expect(shots.some((shot) => shot.startSec === startSec)).toBe(true);
  });

  it('chuyển cảnh không chồng lên nhau và không chạm khoảng đọc số', () => {
    changes.slice(1).forEach(({ from }, i) => expect(from).toBeGreaterThanOrEqual(changes[i]?.to as number));
    for (const { id, holdSec } of SCENES) {
      for (const { from, to } of holdSec ? changes : []) {
        const [start, end] = holdSec as readonly [number, number];
        expect(to <= start || from >= end, `cảnh ${id} bị chuyển cảnh đè lên ở giây ${from}`).toBe(true);
      }
    }
  });

  it('cảnh kế tiếp được dựng khi đã chuyển cảnh xong, còn kịp trước lần chuyển sau', () => {
    for (const { startSec, enter } of shots) {
      expect(enter?.after ?? 0).toBeLessThan(SETTLE_SEC);
      const next = changes.find(({ from }) => from > startSec);
      if (next) expect(next.from - startSec).toBeGreaterThan(SETTLE_SEC + 0.5);
    }
  });

  it('giao thừa cắt thẳng; giao thừa và lời chúc cuối luôn được giữ sẵn', () => {
    const burst = shots.find(({ startSec }) => startSec === 84);
    expect(burst?.enter).toBeUndefined();
    expect(burst?.pinned).toBe(true);
    expect(shots.find(({ endSec }) => endSec === 84)?.pinned).toBe(true);
    expect(shots.at(-1)?.pinned).toBe(true);
  });
});

describe('nhãn địa danh', () => {
  it('ẩn ở hai đầu cảnh, hiện rõ trước chữ số rồi nhường chỗ khi số lên', () => {
    for (const { startSec, endSec, holdSec, label, title } of SCENES) {
      expect(placeAt(startSec).opacity).toBeLessThan(0.01);
      expect(placeAt(endSec - 1e-6).opacity).toBeLessThan(0.01);
      if (label === 'none' || !holdSec) continue;
      const before = Array.from({ length: 60 }, (_, i) => placeAt(startSec + ((holdSec[0] - startSec) * i) / 60).opacity);
      expect(Math.max(...before), `nhãn cảnh ${title} chưa kịp hiện rõ`).toBeGreaterThan(0.8);
      expect(placeAt(holdSec[0]).opacity).toBeCloseTo(0.75, 2);
    }
  });
});
