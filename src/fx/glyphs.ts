/** Đường tâm của các chữ số trong ô cao 1, gốc ở góc trái dưới, trục y hướng lên. */
const PATHS: Record<string, string> = {
  0: 'E .32 .5 .3 .5',
  1: 'M .02 .74 L .22 1 L .22 0 M .02 0 L .42 0',
  2: 'M .03 .72 C .04 .92 .16 1 .32 1 C .5 1 .61 .88 .61 .72 C .61 .53 .47 .42 .31 .28 C .18 .17 .07 .08 .02 0 L .64 0',
  3: 'M .04 .81 C .07 .94 .17 1 .31 1 C .47 1 .58 .9 .58 .76 C .58 .61 .46 .53 .25 .53 C .5 .53 .63 .42 .63 .27 C .63 .1 .49 0 .31 0 C .15 0 .04 .08 .01 .22',
  4: 'M .47 0 L .47 1 L 0 .3 L .66 .3',
  5: 'M .57 1 L .13 1 L .09 .56 C .15 .62 .22 .64 .31 .64 C .5 .64 .62 .51 .62 .33 C .62 .13 .48 0 .29 0 C .15 0 .05 .06 0 .17',
  6: 'M .5 1 C .25 .86 .03 .6 .03 .32 C .03 .12 .15 0 .32 0 C .5 0 .62 .13 .62 .31 C .62 .5 .5 .61 .33 .61 C .17 .61 .05 .5 .03 .32',
  7: 'M 0 1 L .62 1 C .42 .68 .28 .36 .22 0',
  8: 'E .32 .77 .235 .23 E .32 .27 .3 .27',
  9: 'M .15 0 C .4 .14 .62 .4 .62 .68 C .62 .88 .5 1 .33 1 C .15 1 .03 .87 .03 .69 C .03 .5 .15 .39 .32 .39 C .48 .39 .6 .5 .62 .68',
};

export interface GlyphPoint {
  readonly x: number;
  readonly y: number;
  /** Pháp tuyến đơn vị, bên trái hướng bút. */
  readonly nx: number;
  readonly ny: number;
}

/** Điểm trên viền, kèm tiến độ của chỗ gần nhất trên nét. */
export interface OutlinePoint {
  readonly x: number;
  readonly y: number;
  readonly u: number;
}

type Point = readonly [number, number];
interface Stroke {
  readonly points: Point[];
  readonly lengths: number[];
}

const STEPS = 48;
/** Khoảng cách hai điểm liền nhau trên đường viền. */
const OUTLINE_STEP = 0.004;
/** Đổi hướng gấp hơn mức này (radian) là góc nhọn, viền phải bo quanh. */
const SHARP = 0.3;
/** Hằng số nối cung elip bằng đường Bézier bậc ba. */
const KAPPA = 0.5523;

function cubic(a: Point, b: Point, c: Point, d: Point, out: Point[]): void {
  for (let i = 1; i <= STEPS; i += 1) {
    const t = i / STEPS;
    const s = 1 - t;
    const at = (k: 0 | 1): number => s ** 3 * a[k] + 3 * s * s * t * b[k] + 3 * s * t * t * c[k] + t ** 3 * d[k];
    out.push([at(0), at(1)]);
  }
}

function parse(path: string): Point[][] {
  const tokens = path.split(' ');
  const strokes: Point[][] = [];
  let pen: Point = [0, 0];
  let i = 0;
  const number = (): number => Number(tokens[(i += 1)]);
  const point = (): Point => [number(), number()];
  for (; i < tokens.length; i += 1) {
    const current = strokes.at(-1) ?? [];
    switch (tokens[i]) {
      case 'M':
        pen = point();
        strokes.push([pen]);
        break;
      case 'L':
        pen = point();
        current.push(pen);
        break;
      case 'C': {
        const b = point();
        const c = point();
        const d = point();
        cubic(pen, b, c, d, current);
        pen = d;
        break;
      }
      case 'E': {
        const [cx, cy] = point();
        const [rx, ry] = point();
        const top: Point = [cx, cy + ry];
        const right: Point = [cx + rx, cy];
        const bottom: Point = [cx, cy - ry];
        const left: Point = [cx - rx, cy];
        const ring: Point[] = [top];
        cubic(top, [cx + rx * KAPPA, cy + ry], [cx + rx, cy + ry * KAPPA], right, ring);
        cubic(right, [cx + rx, cy - ry * KAPPA], [cx + rx * KAPPA, cy - ry], bottom, ring);
        cubic(bottom, [cx - rx * KAPPA, cy - ry], [cx - rx, cy - ry * KAPPA], left, ring);
        cubic(left, [cx - rx, cy + ry * KAPPA], [cx - rx * KAPPA, cy + ry], top, ring);
        strokes.push(ring);
        break;
      }
      default:
        throw new Error(`Lệnh vẽ không hợp lệ: ${tokens[i]}`);
    }
  }
  return strokes;
}

function isCorner(before: Point | undefined, at: Point, after: Point | undefined): boolean {
  if (!before || !after) return true;
  const turn = Math.atan2(after[1] - at[1], after[0] - at[0]) - Math.atan2(at[1] - before[1], at[0] - before[0]);
  return Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))) > SHARP;
}

export class Glyph {
  /** Bề ngang của nét, theo chiều cao 1. */
  readonly width: number;
  /** Tổng độ dài các nét. */
  readonly length: number;
  private readonly strokes: Stroke[];
  /** Mọi đoạn thẳng của nét, mỗi đoạn bốn số: gốc và véc-tơ. */
  private readonly segments: Float64Array;

  constructor(symbol: string) {
    const path = PATHS[symbol];
    if (!path) throw new Error(`Chưa có nét cho "${symbol}"`);
    let offset = 0;
    this.strokes = parse(path).map((points) => {
      const lengths = [offset];
      for (let i = 1; i < points.length; i += 1) {
        const [ax, ay] = points[i - 1] as Point;
        const [bx, by] = points[i] as Point;
        offset += Math.hypot(bx - ax, by - ay);
        lengths.push(offset);
      }
      return { points, lengths };
    });
    this.length = offset;
    this.width = Math.max(...this.strokes.flatMap(({ points }) => points.map(([x]) => x)));
    this.segments = Float64Array.from(
      this.strokes.flatMap(({ points }) =>
        points.slice(1).flatMap(([x, y], i) => {
          const [ax, ay] = points[i] as Point;
          return [ax, ay, x - ax, y - ay];
        }),
      ),
    );
  }

  /** Viền khép kín luôn cách nét đúng `distance`: góc ngoài và đầu nét bo tròn, chỗ hai nét chồng nhau thì nhập làm một. */
  outline(distance: number): OutlinePoint[] {
    const rim: OutlinePoint[] = [];
    const add = (x: number, y: number, u: number): void => {
      if (!this.touches(x, y, distance - 1e-3)) rim.push({ x, y, u });
    };
    const steps = Math.ceil(this.length / OUTLINE_STEP);
    for (let i = 0; i <= steps; i += 1) {
      const { x, y, nx, ny } = this.at(i / steps);
      for (const side of [-distance, distance]) add(x + nx * side, y + ny * side, i / steps);
    }
    const around = Math.ceil((2 * Math.PI * distance) / OUTLINE_STEP);
    for (const { points, lengths } of this.strokes) {
      points.forEach(([x, y], i) => {
        if (!isCorner(points[i - 1], [x, y], points[i + 1])) return;
        for (let k = 0; k < around; k += 1) {
          const angle = (k / around) * 2 * Math.PI;
          add(x + Math.cos(angle) * distance, y + Math.sin(angle) * distance, (lengths[i] as number) / this.length);
        }
      });
    }
    return rim;
  }

  /** Điểm có sát nét hơn `reach` không. Được gọi hàng nghìn lần trong một khung hình nên soát trên mảng số phẳng. */
  private touches(x: number, y: number, reach: number): boolean {
    const { segments } = this;
    for (let i = 0; i < segments.length; i += 4) {
      const px = x - (segments[i] as number);
      const py = y - (segments[i + 1] as number);
      const dx = segments[i + 2] as number;
      const dy = segments[i + 3] as number;
      const f = Math.min(Math.max((px * dx + py * dy) / (dx * dx + dy * dy || 1), 0), 1);
      const ex = px - dx * f;
      const ey = py - dy * f;
      if (ex * ex + ey * ey <= reach * reach) return true;
    }
    return false;
  }

  /** Điểm trên nét theo tiến độ 0..1, chia đều theo độ dài. */
  at(u: number): GlyphPoint {
    const target = Math.min(Math.max(u, 0), 1) * this.length;
    const found = this.strokes.findIndex(({ lengths }) => target <= (lengths.at(-1) as number));
    const { points, lengths } = this.strokes.at(found) as Stroke;
    let low = 0;
    let high = lengths.length - 1;
    while (high - low > 1) {
      const middle = (low + high) >> 1;
      if ((lengths[middle] as number) < target) low = middle;
      else high = middle;
    }
    const [ax, ay] = points[low] as Point;
    const [bx, by] = points[high] as Point;
    const from = lengths[low] as number;
    const span = (lengths[high] as number) - from || 1;
    const f = Math.min(Math.max((target - from) / span, 0), 1);
    const size = Math.hypot(bx - ax, by - ay) || 1;
    return {
      x: ax + (bx - ax) * f,
      y: ay + (by - ay) * f,
      nx: -(by - ay) / size,
      ny: (bx - ax) / size,
    };
  }
}
