import { ExtrudeGeometry, ShapeGeometry, ShapePath, type BufferGeometry, type Shape } from 'three';
import data from '../data/lettering.json';
import type { Random } from '../engine/random';

export type LineId = keyof typeof data;

/** Dựng lại đường viền chữ từ phông Lora đã xuất sẵn: tiếng Việt đủ dấu mà không cần tải phông vào WebGL. */
function outlines(id: LineId): Shape[] {
  return data[id].glyphs.flatMap((path) => {
    const shape = new ShapePath();
    for (const [, command, numbers] of path.matchAll(/([MLQCZ])([^MLQCZ]*)/g)) {
      const n = (numbers?.match(/-?[\d.]+/g) ?? []).map(Number) as [number, number, number, number, number, number];
      if (command === 'M') shape.moveTo(n[0], n[1]);
      else if (command === 'L') shape.lineTo(n[0], n[1]);
      else if (command === 'Q') shape.quadraticCurveTo(n[0], n[1], n[2], n[3]);
      else if (command === 'C') shape.bezierCurveTo(...n);
    }
    return shape.toShapes();
  });
}

/** Bề ngang dòng chữ khi cỡ chữ bằng 1. */
export const lineWidth = (id: LineId): number => data[id].width / data[id].units;

/** Chữ phẳng, gốc tọa độ ở giữa đường chân chữ, cỡ chữ bằng 1. */
export function flatLine(id: LineId): BufferGeometry {
  return normalize(new ShapeGeometry(outlines(id), 10), id);
}

/** Chữ khối vát cạnh, cùng hệ tọa độ với chữ phẳng. */
export function raisedLine(id: LineId, depth: number, bevel: number): BufferGeometry {
  const { units } = data[id];
  const geometry = new ExtrudeGeometry(outlines(id), {
    depth: depth * units,
    curveSegments: 14,
    bevelEnabled: true,
    bevelThickness: bevel * units,
    bevelSize: bevel * units * 0.62,
    bevelOffset: -bevel * units * 0.3,
    bevelSegments: 5,
  });
  return normalize(geometry, id);
}

function normalize(geometry: BufferGeometry, id: LineId): BufferGeometry {
  const { units, width } = data[id];
  return geometry.translate(-width / 2, 0, 0).scale(1 / units, 1 / units, 1 / units);
}

/** Rải điểm đều trên mặt chữ theo diện tích từng tam giác. */
export function scatterOn(geometry: BufferGeometry, count: number, random: Random): Float32Array {
  const position = geometry.getAttribute('position');
  const index = geometry.getIndex();
  if (!index) throw new Error('Chữ phẳng phải có chỉ số tam giác');
  const corner = (i: number): readonly [number, number] => [position.getX(index.getX(i)), position.getY(index.getX(i))];
  const total: number[] = [];
  let sum = 0;
  for (let i = 0; i < index.count; i += 3) {
    const [[ax, ay], [bx, by], [cx, cy]] = [corner(i), corner(i + 1), corner(i + 2)];
    sum += Math.abs((bx - ax) * (cy - ay) - (cx - ax) * (by - ay)) / 2;
    total.push(sum);
  }
  const points = new Float32Array(count * 2);
  for (let k = 0; k < count; k += 1) {
    const target = random.next() * sum;
    let low = 0;
    let high = total.length - 1;
    while (low < high) {
      const middle = (low + high) >> 1;
      if ((total[middle] as number) < target) low = middle + 1;
      else high = middle;
    }
    const [[ax, ay], [bx, by], [cx, cy]] = [corner(low * 3), corner(low * 3 + 1), corner(low * 3 + 2)];
    const r = Math.sqrt(random.next());
    const s = random.next();
    points[k * 2] = ax * (1 - r) + bx * r * (1 - s) + cx * r * s;
    points[k * 2 + 1] = ay * (1 - r) + by * r * (1 - s) + cy * r * s;
  }
  return points;
}
