/** Đường chuyển động qua các mốc, liên tục cả vận tốc và không vọt quá mốc. */
export class Track {
  private readonly times: readonly number[];
  private readonly values: readonly number[];
  private readonly slopes: readonly number[];

  constructor(keys: readonly (readonly [time: number, value: number])[]) {
    if (keys.length === 0) throw new Error('Track cần ít nhất một mốc');
    this.times = keys.map(([time]) => time);
    this.values = keys.map(([, value]) => value);
    this.slopes = monotoneSlopes(this.times, this.values);
  }

  at(t: number): number {
    const { times, values, slopes } = this;
    const last = times.length - 1;
    const first = times[0] as number;
    if (t <= first) return values[0] as number;
    if (t >= (times[last] as number)) return values[last] as number;
    let i = 0;
    while (t >= (times[i + 1] as number)) i += 1;
    const t0 = times[i] as number;
    const h = (times[i + 1] as number) - t0;
    const s = (t - t0) / h;
    const s2 = s * s;
    const s3 = s2 * s;
    return (
      (2 * s3 - 3 * s2 + 1) * (values[i] as number) +
      (s3 - 2 * s2 + s) * h * (slopes[i] as number) +
      (-2 * s3 + 3 * s2) * (values[i + 1] as number) +
      (s3 - s2) * h * (slopes[i + 1] as number)
    );
  }
}

/** Độ dốc Fritsch–Carlson: giữ đơn điệu giữa các mốc, dừng êm ở hai đầu. */
function monotoneSlopes(times: readonly number[], values: readonly number[]): number[] {
  const n = times.length;
  const slopes = new Array<number>(n).fill(0);
  for (let i = 1; i < n - 1; i += 1) {
    const h0 = (times[i] as number) - (times[i - 1] as number);
    const h1 = (times[i + 1] as number) - (times[i] as number);
    const d0 = ((values[i] as number) - (values[i - 1] as number)) / h0;
    const d1 = ((values[i + 1] as number) - (values[i] as number)) / h1;
    if (d0 * d1 > 0) {
      const w0 = 2 * h1 + h0;
      const w1 = h1 + 2 * h0;
      slopes[i] = (w0 + w1) / (w0 / d0 + w1 / d1);
    }
  }
  return slopes;
}
