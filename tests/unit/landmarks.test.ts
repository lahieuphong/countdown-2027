import type { WebGLRenderer } from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { placeAt } from '../../src/app/place';
import { AssetStore } from '../../src/engine/assets';
import type { PhotoScene } from '../../src/engine/photoScene';
import type { CardSpec } from '../../src/engine/plate';
import type { ShotSpec } from '../../src/engine/stage';
import { createView } from '../../src/engine/view';
import { shots } from '../../src/scenes';
import { holdMiddle } from '../../src/scenes/anchors';

const SCREENS = [430 / 932, 430 / 739, 3 / 4, 1, 4 / 3, 16 / 10, 16 / 9, 932 / 430, 21 / 9];
const QUALITY = { density: 1, samples: 0, bloomLevels: 0, maxPixels: 1, reflectionScale: 1 };

function sceneAt(t: number): PhotoScene {
  const { create } = shots.find(({ startSec, endSec }) => t >= startSec && t < endSec) as ShotSpec;
  return create({ assets: new AssetStore({} as WebGLRenderer), quality: QUALITY }) as PhotoScene;
}

// Cỡ màn hình chỉ để chọn bản ảnh cần tải, không ảnh hưởng bố cục.
beforeAll(() => vi.stubGlobal('window', { innerWidth: 1920, innerHeight: 1080, devicePixelRatio: 1 }));

describe('địa danh trong khung hình', () => {
  it.each([
    ['10', 'dù lượn'],
    ['9', 'Tháp Rùa'],
    ['8', 'thuyền buồm'],
    ['7', 'thuyền rồng'],
  ])('số %s: %s không bị cắt đỉnh hay cắt chân ở mọi tỉ lệ màn hình', (id) => {
    const t = holdMiddle(id);
    const scene = sceneAt(t);
    const { spec } = scene.plate;
    const { bounds, distance } = spec.cards[0] as CardSpec;
    for (const aspect of SCREENS) {
      scene.update(t, createView(aspect * 1000, 1000));
      // Tọa độ chuẩn hóa: 1 là mép trên, −1 là mép dưới; cho phép hụt một chút phần nước sát chân.
      const [top, bottom] = [bounds[1], bounds[3]].map((v) => scene.plate.place(0.5, v, distance).project(scene.camera).y);
      expect(top, `tỉ lệ ${aspect.toFixed(2)}`).toBeLessThanOrEqual(1);
      expect(bottom, `tỉ lệ ${aspect.toFixed(2)}`).toBeGreaterThanOrEqual(-1.02);
    }
  });

  it('nhãn Mũi Cà Mau không đè lên biểu tượng con thuyền ở góc trái phía dưới', () => {
    expect(placeAt(holdMiddle('2')).corner).toBe('tl');
  });
});
