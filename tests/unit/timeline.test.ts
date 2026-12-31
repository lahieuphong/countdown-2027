import { describe, expect, it } from 'vitest';
import { clampShowTime, DURATION_SEC, MIDNIGHT_SEC, SCENES, sceneById, sceneIndexAt } from '../../src/timeline/timeline';

describe('dòng thời gian', () => {
  it('có 21 cảnh nối tiếp, dài đúng 134 giây', () => {
    expect(SCENES).toHaveLength(21);
    let cursor = 0;
    for (const scene of SCENES) {
      expect(scene.startSec).toBe(cursor);
      expect(scene.endSec).toBeGreaterThan(scene.startSec);
      cursor = scene.endSec;
    }
    expect(cursor).toBe(134);
    expect(DURATION_SEC).toBe(134);
  });

  it('đếm đủ 10 về 1 đúng thứ tự rồi tới vòng 0', () => {
    const digits = SCENES.flatMap((scene) => (scene.digit === undefined ? [] : [scene.digit]));
    expect(digits).toEqual([10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0]);
  });

  it('mỗi chữ số giữ trong cảnh của nó và còn khoảng nhìn địa danh trước, sau', () => {
    for (const scene of SCENES) {
      if (!scene.holdSec) continue;
      const [from, to] = scene.holdSec;
      expect(from).toBeGreaterThan(scene.startSec);
      expect(to).toBeGreaterThan(from);
      expect(to).toBeLessThan(scene.endSec);
    }
  });

  it('chọn cảnh theo khoảng [đầu, cuối)', () => {
    SCENES.forEach((scene, index) => {
      expect(sceneIndexAt(scene.startSec)).toBe(index);
      expect(sceneIndexAt(scene.endSec - 1e-6)).toBe(index);
    });
  });

  it('điểm bùng sáng mở đầu cảnh pháo đầu năm', () => {
    expect(MIDNIGHT_SEC).toBe(84);
    expect(sceneById('burst').startSec).toBe(MIDNIGHT_SEC);
    expect(sceneById('zero').endSec).toBe(MIDNIGHT_SEC);
  });

  it('giữ thiệp chúc khi hết phim và chặn giá trị ngoài khoảng', () => {
    expect(SCENES[sceneIndexAt(134)]?.id).toBe('closing');
    expect(SCENES[sceneIndexAt(9999)]?.id).toBe('closing');
    expect(sceneIndexAt(-5)).toBe(0);
    expect(clampShowTime(Number.NaN)).toBe(0);
  });
});
