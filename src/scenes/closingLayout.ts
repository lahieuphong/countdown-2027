import type { View } from '../engine/view';
import { lineWidth, type LineId } from '../fx/lettering';
import { smoothRamp } from '../timeline/easing';
import { Track } from '../timeline/keyframes';
import { sceneById } from '../timeline/timeline';

export const { startSec: START } = sceneById('map');
/** Trống nhường chỗ cho lời chúc. */
export const ASIDE = [125.4, 128] as const;

/** Điểm trên khung hình: 0 là mép trái hoặc mép trên, 1 là mép phải hoặc mép dưới. */
export interface Spot {
  readonly x: number;
  readonly y: number;
}

/** Một dòng chữ: điểm giữa chân dòng và bề ngang. */
interface Line extends Spot {
  readonly width: number;
}

/** Cành hoa: tâm và chiều cao. */
export interface BranchSpot extends Spot {
  readonly height: number;
}

/** Bản vẽ trong khung an toàn: x và bề ngang chữ theo bề ngang khung, y theo chiều cao, cỡ còn lại theo `unit`. */
interface Plan {
  /** Tỉ lệ rộng/cao lớn nhất của khung an toàn. Màn hình rộng hơn thì để trống hai bên. */
  readonly aspect: number;
  /** Cạnh chuẩn, theo bề ngang khung an toàn. */
  readonly unit: number;
  readonly drumX: Track;
  readonly drumY: Track;
  readonly drumRadius: Track;
  readonly greeting: Line;
  readonly year: Line;
  /** Nửa chiều cao của nền tối sau hai dòng chữ. */
  readonly shade: number;
  readonly apricot: BranchSpot;
  readonly peach: BranchSpot;
  /** Đàn chim: chỗ vào khung, điểm uốn và chỗ bay khuất. */
  readonly route: readonly [Spot, Spot, Spot];
}

const WIDE: Plan = {
  aspect: 16 / 9,
  unit: 9 / 16,
  drumX: new Track([[START, 0.5], [ASIDE[0], 0.5], [ASIDE[1], 0.735], [134, 0.74]]),
  drumY: new Track([[START, 0.5], [ASIDE[0], 0.5], [ASIDE[1], 0.52]]),
  drumRadius: new Track([[START, 0.3], [121.4, 0.38], [ASIDE[0], 0.43], [ASIDE[1], 0.575], [134, 0.585]]),
  greeting: { x: 0.256, y: 0.4, width: 0.43 },
  year: { x: 0.256, y: 0.705, width: 0.41 },
  shade: 0.46,
  apricot: { x: 0.125, y: 0.895, height: 0.33 },
  peach: { x: 0.905, y: 0.14, height: 0.5 },
  route: [{ x: 1.12, y: 0.62 }, { x: 0.72, y: -0.12 }, { x: 0.1, y: 0.16 }],
};

const TALL: Plan = {
  aspect: 0.58,
  unit: 1,
  drumX: new Track([[START, 0.5], [134, 0.5]]),
  drumY: new Track([[START, 0.47], [ASIDE[0], 0.46], [ASIDE[1], 0.31], [134, 0.31]]),
  drumRadius: new Track([[START, 0.36], [121.4, 0.43], [ASIDE[0], 0.46], [ASIDE[1], 0.54], [134, 0.55]]),
  greeting: { x: 0.5, y: 0.612, width: 0.86 },
  year: { x: 0.5, y: 0.758, width: 0.78 },
  shade: 0.24,
  apricot: { x: 0.24, y: 0.915, height: 0.42 },
  peach: { x: 0.84, y: 0.09, height: 0.62 },
  route: [{ x: 1.12, y: 0.62 }, { x: 0.7, y: -0.12 }, { x: 0.08, y: 0.16 }],
};

/** Dòng chữ đã vào chỗ, `em` là cỡ chữ. */
export interface PlacedLine extends Line {
  readonly em: number;
}

/** Chỗ đứng của từng phần ở một giây: x, y theo khung hình, mọi cỡ theo chiều cao khung hình. */
export interface ClosingLayout {
  readonly drum: Spot & { readonly radius: number };
  readonly greeting: PlacedLine;
  readonly year: PlacedLine;
  /** Tâm và nửa cạnh của nền tối sau hai dòng chữ. */
  readonly shade: Spot & { readonly width: number; readonly height: number };
  readonly apricot: BranchSpot;
  readonly peach: BranchSpot;
  readonly route: readonly Spot[];
  /** Cạnh chuẩn của bố cục. */
  readonly unit: number;
}

export function closingLayout(t: number, view: View): ClosingLayout {
  const plan = view.portrait ? TALL : WIDE;
  const safe = Math.min(1, plan.aspect / view.aspect);
  const width = view.aspect * safe;
  const unit = width * plan.unit;
  // Khung ngang hẹp hơn 16:9 thì chữ nhỏ lại, nên hai dòng cũng thu về giữa khung cho khỏi rời nhau.
  const shrink = view.portrait ? 1 : width / plan.aspect;
  const inFrame = <T extends Spot>(spot: T): T => ({ ...spot, x: 0.5 + (spot.x - 0.5) * safe });
  const branch = (spot: BranchSpot): BranchSpot => ({ ...spot, height: spot.height * unit });
  const line = (id: LineId): PlacedLine => {
    const { x, y, width: share } = inFrame(plan[id]);
    return { x, y: 0.5 + (y - 0.5) * shrink, width: share * width, em: (share * width) / lineWidth(id) };
  };

  const greeting = line('greeting');
  const year = line('year');
  // Chữ to theo bề ngang còn chỗ đứng tính theo chiều cao, nên ở khung dọc thấp phải nhấc dòng trên
  // và mặt trống lên, nếu không hai dòng chạm nhau. Chữ số cao 0,74 cỡ chữ; 0,6 là phần đuôi chữ g
  // thả xuống cộng khoảng thở.
  const lift = Math.max(0, greeting.y - year.y + 0.6 * greeting.em + 0.74 * year.em);
  const upper = { ...greeting, y: greeting.y - lift };
  const raise = lift * smoothRamp(ASIDE[0], ASIDE[1], t);
  return {
    drum: {
      ...inFrame({ x: plan.drumX.at(t), y: plan.drumY.at(t) - raise }),
      radius: plan.drumRadius.at(t) * unit * (1 - 3 * raise),
    },
    greeting: upper,
    year,
    shade: { x: upper.x, y: (upper.y + year.y) / 2 + 0.02, width: upper.width * 0.86, height: plan.shade * shrink + lift },
    apricot: branch(plan.apricot),
    peach: branch(plan.peach),
    route: plan.route.map(inFrame),
    unit,
  };
}
