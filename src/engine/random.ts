/** Bộ sinh số giả ngẫu nhiên có hạt giống cố định (mulberry32). */
export class Random {
  constructor(private state: number) {}

  /** Giá trị trong [0, 1). */
  next(): number {
    this.state = (this.state + 0x6d2b79f5) | 0;
    let x = Math.imul(this.state ^ (this.state >>> 15), 1 | this.state);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4_294_967_296;
  }

  range(from: number, to: number): number {
    return from + (to - from) * this.next();
  }

  /** Phân bố chuẩn, độ lệch 1. */
  normal(): number {
    return Math.sqrt(-2 * Math.log(1 - this.next())) * Math.cos(2 * Math.PI * this.next());
  }

  pick<T>(items: readonly T[]): T {
    return items[Math.floor(this.next() * items.length)] as T;
  }

  /** Trộn thứ tự ngay trong mảng. */
  shuffle<T>(items: T[]): T[] {
    for (let i = items.length - 1; i > 0; i -= 1) {
      const j = Math.floor(this.next() * (i + 1));
      [items[i], items[j]] = [items[j] as T, items[i] as T];
    }
    return items;
  }

  /** Bốn số ngẫu nhiên cho mỗi hạt. */
  seeds(count: number): Float32Array {
    return Float32Array.from({ length: count * 4 }, () => this.next());
  }
}
