import { clamp, lerp } from '../timeline/easing';
import { Track } from '../timeline/keyframes';
import type { Lens, Pose } from './filmCamera';
import type { View } from './view';

type Keys = readonly (readonly [time: number, value: number])[];
export type PoseKeys = Partial<Record<keyof Pose, Keys>>;

const DEFAULTS: Pose = { cx: 0.5, cy: 0.5, span: 0.9, x: 0, y: 0, forward: 0, roll: 0 };
const NAMES = Object.keys(DEFAULTS) as (keyof Pose)[];
/** Phần chuyển động còn lại khi người xem yêu cầu giảm chuyển động. */
const CALM = 0.3;
const MARGIN = 0.012;

/** Khung ảnh được phép nhìn tới, gồm cả phần trời kéo thêm phía trên. */
export interface Frame {
  readonly lens: Lens;
  readonly wall: number;
  readonly skyExtend: number;
}

/** Đường máy của một cảnh, có bản riêng cho khung dọc. */
export class CameraPath {
  private readonly wide: Partial<Record<keyof Pose, Track>>;
  private readonly tall: Partial<Record<keyof Pose, Track>>;
  private readonly result: Pose = { ...DEFAULTS };
  private readonly rest: Pose = { ...DEFAULTS };

  /**
   * `restSec` là giây có bố cục chuẩn, dùng làm gốc khi giảm chuyển động. Màn hình siêu rộng không đủ
   * chỗ cho cả chiều cao; `skyShare` là phần hụt lấy từ phía trời, lớn hơn 0,5 để giữ chân địa danh.
   */
  constructor(
    wide: PoseKeys,
    tall: PoseKeys,
    readonly restSec: number,
    private readonly skyShare = 0.5,
  ) {
    this.wide = toTracks(wide);
    this.tall = { ...this.wide, ...toTracks(tall) };
  }

  at(t: number, view: View, frame: Frame): Pose {
    this.evaluate(t, view, this.result);
    if (view.calm) {
      this.evaluate(this.restSec, view, this.rest);
      for (const name of NAMES) this.result[name] = lerp(this.rest[name], this.result[name], CALM);
    }
    return fit(this.result, view, frame, this.skyShare);
  }

  private evaluate(t: number, view: View, target: Pose): void {
    const tracks = view.portrait ? this.tall : this.wide;
    for (const name of NAMES) target[name] = tracks[name]?.at(t) ?? DEFAULTS[name];
  }
}

function toTracks(keys: PoseKeys): Partial<Record<keyof Pose, Track>> {
  return Object.fromEntries(Object.entries(keys).map(([name, list]) => [name, new Track(list)]));
}

/**
 * Giữ cửa sổ nhìn nằm trọn trong ảnh ở mọi tỉ lệ màn hình, kể cả khi máy đã dời chỗ.
 * Giới hạn suy ra từ phép chiếu ngược của mép ảnh trên mặt sàn và bức vách.
 */
function fit(pose: Pose, view: View, { lens, wall, skyExtend }: Frame, skyShare: number): Pose {
  const { aspect, height: k, horizon, eye } = lens;
  const reach = 1 - MARGIN - horizon;
  const denominator = eye - reach * pose.forward * k;
  const bottom = denominator > 0 ? Math.min(1 - MARGIN, horizon + (reach * (eye + pose.y)) / denominator) : 1 - MARGIN;
  const toWall = wall - pose.forward;
  const edge = MARGIN - skyExtend;
  // Máy nâng cao hoặc tiến tới thì mép trên của ảnh trôi vào khung, nên phải hạ giới hạn theo.
  const top = Math.max(edge, horizon - ((horizon - edge) * wall - pose.y / k) / toWall);
  pose.span = Math.min(pose.span, bottom - top);

  for (let pass = 0; pass < 2; pass += 1) {
    const low = Math.min(pose.cy + pose.span / 2, bottom);
    const nearest = low > horizon ? Math.min((eye + pose.y) / ((low - horizon) * k), toWall) : toWall;
    let left = 0;
    let right = 1;
    for (const s of [nearest, toWall]) {
      const shift = pose.x / (aspect * k);
      const room = (0.5 - MARGIN) * (s + pose.forward);
      left = Math.max(left, 0.5 + (-room - shift) / s);
      right = Math.min(right, 0.5 + (room - shift) / s);
    }
    const span = Math.min(pose.span, ((right - left) * aspect) / view.aspect);
    pose.cy += (skyShare - 0.5) * (pose.span - span);
    pose.span = span;
    const halfWidth = (pose.span * view.aspect) / aspect / 2;
    pose.cx = clamp(pose.cx, left + halfWidth, right - halfWidth);
    pose.cy = clamp(pose.cy, top + pose.span / 2, bottom - pose.span / 2);
  }
  return pose;
}
