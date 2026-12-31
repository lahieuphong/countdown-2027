import { Matrix4, PerspectiveCamera, Vector3 } from 'three';

/**
 * Ống kính của bức ảnh nền. Mọi lớp ảnh được chiếu lại từ đúng ống kính này, nên khi máy
 * quay đứng ở gốc, khung hình trùng khít với ảnh chụp.
 */
export interface Lens {
  /** Tỉ lệ rộng/cao của ảnh. */
  readonly aspect: number;
  /** Chiều cao mặt phẳng ảnh ở cự ly 1, bằng 2·tan(góc nhìn dọc / 2). */
  readonly height: number;
  /** Vị trí đường chân trời, 0 là mép trên, 1 là mép dưới. */
  readonly horizon: number;
  /** Độ cao máy so với mặt nước hoặc mặt đất. */
  readonly eye: number;
}

/** Trạng thái máy quay: cửa sổ nhìn trên ảnh và vị trí thật trong không gian. */
export interface Pose {
  /** Tâm cửa sổ theo tỉ lệ ảnh. */
  cx: number;
  cy: number;
  /** Chiều cao cửa sổ theo tỉ lệ ảnh. */
  span: number;
  /** Độ dời máy theo đơn vị thế giới: sang phải, lên cao, tiến tới. */
  x: number;
  y: number;
  forward: number;
  /** Nghiêng máy, radian. */
  roll: number;
}

const NEAR = 0.05;
const FAR = 5000;

const rollMatrix = new Matrix4();

export class FilmCamera extends PerspectiveCamera {
  /** Số đơn vị NDC theo chiều dọc của một vật cao 1 ở cự ly 1. */
  focal = 1;

  constructor() {
    super();
    this.matrixAutoUpdate = false;
  }

  frame(lens: Lens, pose: Readonly<Pose>, viewAspect: number): void {
    const half = pose.span / 2;
    const halfWidth = (half * viewAspect) / lens.aspect;
    const px = lens.aspect * lens.height * NEAR;
    const py = lens.height * NEAR;
    this.projectionMatrix.makePerspective(
      (pose.cx - halfWidth - 0.5) * px,
      (pose.cx + halfWidth - 0.5) * px,
      (lens.horizon - pose.cy + half) * py,
      (lens.horizon - pose.cy - half) * py,
      NEAR,
      FAR,
    );
    if (pose.roll !== 0) {
      const c = Math.cos(pose.roll);
      const s = Math.sin(pose.roll);
      rollMatrix.set(c, -s / viewAspect, 0, 0, s * viewAspect, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1);
      this.projectionMatrix.premultiply(rollMatrix);
    }
    this.projectionMatrixInverse.copy(this.projectionMatrix).invert();
    this.focal = 2 / (pose.span * lens.height);

    this.position.set(pose.x, lens.eye + pose.y, -pose.forward);
    this.matrix.makeTranslation(this.position);
    this.matrixWorld.copy(this.matrix);
    this.matrixWorldInverse.copy(this.matrixWorld).invert();
  }

  /** Điểm trong không gian nằm ở toạ độ màn hình (0..1, gốc trái trên) và cách máy `distance`. */
  pointAt(sx: number, sy: number, distance: number, target = new Vector3()): Vector3 {
    target.set(sx * 2 - 1, 1 - sy * 2, 0.5).applyMatrix4(this.projectionMatrixInverse);
    return target.multiplyScalar(-distance / target.z).add(this.position);
  }

  /** Chiều cao thế giới tương ứng một phần chiều cao màn hình ở cự ly cho trước. */
  heightAt(fraction: number, distance: number): number {
    return (fraction * 2 * distance) / this.focal;
  }
}
