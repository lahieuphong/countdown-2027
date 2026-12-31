import { Texture, Vector2 } from 'three';

const black = new Texture();

/**
 * Uniform dùng chung cho mọi vật liệu trong một khung hình. Sân khấu là nơi duy nhất ghi
 * giá trị, nên mỗi cảnh chỉ cần tham chiếu tới cùng một đối tượng.
 */
export const shared = {
  /** Giây của phim. */
  uTime: { value: 0 },
  /** 1 khi vẽ thật, −1 khi vẽ ảnh soi qua mặt nước y = 0. */
  uMirror: { value: 1 },
  /** Kích thước đích vẽ theo điểm ảnh. */
  uResolution: { value: new Vector2(1, 1) },
  /** Hiệu ứng soi gương của khung hiện tại. */
  uReflect: { value: black },
};

/** Lớp chứa hiệu ứng có bóng nước. */
export const REFLECTED_LAYER = 1;
