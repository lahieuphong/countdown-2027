import { smoothRamp } from '../timeline/easing';

/** Bán kính ngôi sao giữa mặt trống; hoa văn trong vòng này được lưu âm bản. */
const STAR = 0.2835;

/** Dựng mặt trống đồng từ tệp hoa văn: nét nổi sáng màu, ánh sáng xiên từ phía trên bên trái. */
export function drumFace(pattern: HTMLImageElement): HTMLCanvasElement {
  const size = pattern.naturalWidth;
  const face = document.createElement('canvas');
  face.width = size;
  face.height = size;
  const pen = face.getContext('2d') as CanvasRenderingContext2D;
  pen.drawImage(pattern, 0, 0);
  const picture = pen.getImageData(0, 0, size, size);
  const { data } = picture;
  const relief = Float32Array.from({ length: size * size }, (_, i) => (data[i * 4] as number) / 255);
  const at = (i: number): number => relief[i] ?? 0;
  relief.forEach((value, i) => {
    const r = Math.hypot((i % size) + 0.5 - size / 2, Math.floor(i / size) + 0.5 - size / 2) / (size / 2);
    const side = r < STAR ? -1 : 1;
    const raised = smoothRamp(0.3, 0.72, (value - 0.5) * side + 0.5);
    const lit = 1 + (at(i + 1) - at(i - 1) + at(i + size) - at(i - size)) * side * 0.9;
    const warm = r < STAR ? Math.exp(-r * 5) : 0;
    data[i * 4] = (26 + (124 + 90 * warm) * raised) * lit;
    data[i * 4 + 1] = (44 + (124 + 50 * warm) * raised) * lit;
    data[i * 4 + 2] = (40 + 104 * raised) * lit;
    data[i * 4 + 3] = 255 * (1 - smoothRamp(0.99, 1, r));
  });
  pen.putImageData(picture, 0, 0);
  return face;
}
