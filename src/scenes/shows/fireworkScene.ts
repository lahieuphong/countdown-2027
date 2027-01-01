import type { IUniform } from 'three';
import type { CameraPath } from '../../engine/cameraPath';
import { PhotoScene } from '../../engine/photoScene';
import type { Plate, WaterOptions } from '../../engine/plate';
import type { SceneContext } from '../../engine/scene';
import { createView, type View } from '../../engine/view';
import { Fireworks, type Shell, type Sky } from '../../fx/fireworks';
import { createSmoke } from '../../fx/smoke';
import { NIGHT } from '../night';

/** Một quả pháo nổ ở giây t, đặt theo tọa độ trên ảnh nền: u, v là tâm nổ, r là bán kính theo chiều cao ảnh. */
export type ShellSpot = Omit<Shell, 'at' | 'from' | 'radius' | 'burstSec'> & {
  readonly t: number;
  readonly u: number;
  readonly v: number;
  readonly r: number;
};

/** Đưa quả pháo từ tọa độ trên ảnh vào không gian của ảnh, ở cự ly cho trước. */
export const placeShell = ({ t, u, v, r, ...shell }: ShellSpot, plate: Plate, distance: number): Shell => ({
  ...shell,
  at: plate.place(u, v, distance),
  radius: r * plate.spec.lens.height * distance,
  burstSec: t,
});

export type ShellPlan = ShellSpot & {
  /** Nơi phóng trên ảnh; `null` là không vẽ đường phóng. Mặc định phóng từ chân trời ngay bên dưới. */
  readonly from?: readonly [number, number] | null;
  /** Cự ly theo bội số của bức vách phía sau. */
  readonly depth?: number;
};

export interface ShowOptions {
  readonly plate: string;
  readonly path: CameraPath;
  /** `vec3 grade(vec3 color, vec2 uv, vec3 mask)`; dùng được uFlash và các hàm ánh đêm. */
  readonly grade: string;
  readonly shells: readonly ShellPlan[];
  readonly water?: WaterOptions;
  readonly uniforms?: Record<string, IUniform>;
  readonly bloom?: number;
  readonly seed?: number;
}

/** Hệ số số tia so với kế hoạch, chỉnh chung cho mọi màn pháo. */
const DENSITY = 1.6;

/** Tỉ lệ màn hình đã dùng khi đặt pháo. */
const REFERENCE = createView(1600, 900);

/** Pháo vẽ sau lớp nền và trước các lớp cắt, nên luôn khuất sau nhà cửa và cây cối. */
const SMOKE_ORDER = 8;
const FIREWORK_ORDER = 10;

/** Cảnh pháo hoa trên ảnh thật: pháo, khói, ánh hắt xuống cảnh và bóng trên mặt nước. */
export function createFireworkScene(context: SceneContext, options: ShowOptions): PhotoScene {
  const flash = { value: { x: 0, y: 0, z: 0 } };
  const scene = new PhotoScene(context, {
    plate: options.plate,
    path: options.path,
    grade: `uniform vec3 uFlash;\n${NIGHT}\n${options.grade}`,
    uniforms: { ...options.uniforms, uFlash: flash },
    water: options.water,
    bloom: options.bloom ?? 1.1,
  });
  const { plate } = scene;
  const { horizon, eye } = plate.spec.lens;
  const shells = options.shells.map(({ from, depth = 1, ...spot }): Shell => {
    const distance = plate.spec.wall * depth;
    const [u, v] = from ?? [spot.u + (spot.u - 0.5) * 0.04, horizon];
    return {
      ...placeShell(spot, plate, distance),
      stars: Math.round(spot.stars * DENSITY),
      from: from === null ? undefined : plate.place(u, v, distance),
    };
  });
  const sky: Sky = { eye, scale: 1 };
  const fireworks = new Fireworks(shells, { order: FIREWORK_ORDER, reflected: (options.water?.reflect ?? 0) > 0, seed: options.seed, sky });
  flash.value = fireworks.flash.value;
  // Màn hình càng rộng thì càng ít trời, nên thu pháo theo phần trời còn thấy để không quả nào bị cắt thêm.
  scene.onLayout((view) => {
    sky.scale = Math.min(1, skyRoom(view) / skyRoom(REFERENCE));
  });
  return scene.add(createSmoke(shells, SMOKE_ORDER, sky), fireworks);

  function skyRoom(view: View): number {
    const { cy, span } = options.path.at(options.path.restSec, view, plate.spec);
    return horizon - (cy - span / 2);
  }
}
