import { Scene, type Vector3, type IUniform, type Object3D } from 'three';
import type { TextureSlot } from './assets';
import type { CameraPath } from './cameraPath';
import { FilmCamera } from './filmCamera';
import { Plate, type WaterOptions } from './plate';
import { plateAssets } from './plateAssets';
import type { FilmScene, SceneContext } from './scene';
import type { View } from './view';

export interface Effect {
  readonly mesh: Object3D;
  /** Tư liệu hiệu ứng cần, được nạp cùng cảnh. */
  readonly slots?: readonly TextureSlot[];
  /** Chạy trước mỗi khung hình; `density` là phần hạt được vẽ theo mức chất lượng. */
  update?(camera: FilmCamera, density: number): void;
  dispose(): void;
}

export interface PhotoSceneOptions {
  readonly plate: string;
  readonly path: CameraPath;
  readonly grade?: string;
  readonly uniforms?: Record<string, IUniform>;
  readonly water?: WaterOptions;
  readonly bloom?: number;
}

export interface DigitPlacement {
  readonly origin: Vector3;
  readonly height: number;
}

/** Cảnh dựng trên một ảnh chụp thật, kèm các hiệu ứng đặt trong cùng không gian. */
export class PhotoScene implements FilmScene {
  readonly root = new Scene();
  readonly camera = new FilmCamera();
  readonly slots: TextureSlot[];
  readonly plate: Plate;
  readonly reflective: boolean;
  readonly bloom: number;
  /** Cập nhật ánh sáng và uniform theo thời gian, trước khi các hiệu ứng tự cập nhật theo đó. */
  onFrame: ((t: number, view: View) => void) | null = null;
  private readonly effects: Effect[] = [];
  private readonly layouts: ((view: View) => void)[] = [];
  private view: View | null = null;

  constructor(
    private readonly context: SceneContext,
    private readonly options: PhotoSceneOptions,
  ) {
    const { spec, photo, mask } = plateAssets(context.assets, options.plate);
    this.slots = [photo, mask];
    this.plate = new Plate({ spec, photo, mask, grade: options.grade, uniforms: options.uniforms, water: options.water }).addTo(this.root);
    this.reflective = (options.water?.reflect ?? 0) > 0;
    this.bloom = options.bloom ?? 1;
    this.root.matrixWorldAutoUpdate = false;
  }

  add(...effects: Effect[]): this {
    for (const effect of effects) {
      this.effects.push(effect);
      this.slots.push(...(effect.slots ?? []));
      this.root.add(effect.mesh);
    }
    return this;
  }

  /** Đăng ký việc tính lại vị trí neo mỗi khi tỉ lệ màn hình đổi, chạy theo thứ tự đăng ký. */
  onLayout(layout: (view: View) => void): void {
    this.layouts.push(layout);
  }

  /** Tâm và chiều cao chữ số trong không gian để khớp điểm neo màn hình tại giây `t`. */
  placeDigit(t: number, view: View, [x, y, height]: readonly [number, number, number], distance: number): DigitPlacement {
    this.pose(t, view);
    return { origin: this.camera.pointAt(x, y, distance), height: this.camera.heightAt(height, distance) };
  }

  /** Đặt máy theo đường máy tại giây `t`. */
  pose(t: number, view: View): void {
    const { spec } = this.plate;
    this.plate.frame(this.camera, this.options.path.at(t, view, spec), view.aspect);
  }

  update(t: number, view: View): void {
    if (this.view !== view) {
      this.view = view;
      for (const layout of this.layouts) layout(view);
    }
    this.pose(t, view);
    this.onFrame?.(t, view);
    for (const effect of this.effects) effect.update?.(this.camera, this.context.quality.density);
  }

  dispose(): void {
    this.plate.dispose();
    for (const effect of this.effects) effect.dispose();
  }
}
