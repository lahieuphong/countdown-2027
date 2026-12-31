import type { Scene } from 'three';
import type { AssetStore, TextureSlot } from './assets';
import type { FilmCamera } from './filmCamera';
import type { View } from './view';

/** Mức chất lượng hiện hành, tự hạ khi máy không kịp khung hình. */
export interface Quality {
  /** Phần hạt được vẽ, 0..1. Các hạt đã trộn thứ tự nên hình vẫn đủ nét khi giảm. */
  density: number;
  /** Số mẫu khử răng cưa. */
  samples: number;
  /** Số tầng quầng sáng. */
  bloomLevels: number;
  /** Giới hạn số điểm ảnh được vẽ. */
  maxPixels: number;
  /** Tỉ lệ kích thước lớp bóng nước. */
  reflectionScale: number;
}

export interface SceneContext {
  readonly assets: AssetStore;
  readonly quality: Readonly<Quality>;
}

/** Một cảnh phim. Mọi trạng thái hiển thị là hàm của giây t và khung nhìn. */
export interface FilmScene {
  readonly root: Scene;
  readonly camera: FilmCamera;
  readonly slots: readonly TextureSlot[];
  /** Có lớp hiệu ứng soi xuống mặt nước. */
  readonly reflective: boolean;
  /** Độ mạnh quầng sáng, mặc định 1. */
  readonly bloom?: number;
  update(t: number, view: View): void;
  dispose(): void;
}

export type SceneFactory = (context: SceneContext) => FilmScene;
