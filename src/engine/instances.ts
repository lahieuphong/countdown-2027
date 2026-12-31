import { InstancedBufferAttribute, InstancedBufferGeometry, type BufferGeometry } from 'three';
import type { Random } from './random';

export interface AttributeSpec {
  readonly size: 1 | 2 | 3 | 4;
  readonly array: Float32Array;
}

/** Thuộc tính riêng của từng bản, khóa là tên biến trong shader. */
export type Attributes = Readonly<Record<string, AttributeSpec>>;

const GLSL_TYPES = { 1: 'float', 2: 'vec2', 3: 'vec3', 4: 'vec4' } as const;

/** Nhân bản một hình gốc trong một lệnh vẽ, thay cho một Mesh mỗi hạt. */
export function instanced(base: BufferGeometry, count: number, attributes: Attributes): InstancedBufferGeometry {
  const geometry = new InstancedBufferGeometry();
  geometry.setIndex(base.index);
  geometry.setAttribute('position', base.getAttribute('position'));
  for (const [name, { size, array }] of Object.entries(attributes)) geometry.setAttribute(name, new InstancedBufferAttribute(array, size));
  geometry.instanceCount = count;
  return geometry;
}

/** Phần khai báo GLSL khớp với các thuộc tính riêng. */
export const declare = (attributes: Attributes): string =>
  Object.entries(attributes)
    .map(([name, { size }]) => `in ${GLSL_TYPES[size]} ${name};`)
    .join('\n');

/** Mỗi tên nhận bốn số ngẫu nhiên riêng cho từng bản. */
export function seeded(random: Random, count: number, ...names: string[]): Record<string, AttributeSpec> {
  return Object.fromEntries(names.map((name) => [name, { size: 4, array: random.seeds(count) }]));
}
