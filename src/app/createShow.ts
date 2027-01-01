import type { Show } from './show';

/**
 * Thử trên canvas riêng, vì một canvas chỉ nhận một loại ngữ cảnh. WebGL2 giả lập bằng CPU chỉ vẽ nổi
 * vài hình mỗi giây, chậm hơn hẳn bản Canvas 2D, nên coi như không có. Phim cũng cần vẽ được vào ảnh
 * số thực, vì ánh pháo và quầng sáng vượt quá mức trắng.
 */
function supportsWebGL2(): boolean {
  const context = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true });
  if (!context) return false;
  const usable = ['EXT_color_buffer_float', 'EXT_color_buffer_half_float'].some((name) => context.getExtension(name));
  context.getExtension('WEBGL_lose_context')?.loseContext();
  return usable;
}

/** Bộ vẽ hợp với máy này. Cả hai bộ chỉ được tải khi cần. */
export async function createShow(canvas: HTMLCanvasElement): Promise<Show> {
  if (supportsWebGL2()) {
    const [{ Stage }, { shots }] = await Promise.all([import('../engine/stage'), import('../scenes')]);
    return new Stage(canvas, shots);
  }
  const { CanvasShow } = await import('../fallback/canvasShow');
  return new CanvasShow(canvas);
}
