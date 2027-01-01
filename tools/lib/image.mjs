// Xử lý ảnh thông thường trên dữ liệu điểm ảnh: cắt, nắn, mặt nạ, tách nền theo màu. Không dùng AI.
import { access, readdir } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { originalsDir } from './paths.mjs';

sharp.cache(false);

export const clamp = (x, low = 0, high = 1) => Math.min(Math.max(x, low), high);
export const smoothstep = (from, to, x) => {
  const t = clamp((x - from) / (to - from));
  return t * t * (3 - 2 * t);
};

export async function exists(file) {
  try {
    await access(file);
    return true;
  } catch {
    return false;
  }
}

/** Đường dẫn bản gốc theo mã nguồn, hoặc null khi chưa tải. */
export async function originalFile(id) {
  const names = await readdir(originalsDir).catch(() => []);
  const name = names.find((item) => item.startsWith(`${id}.`) && !item.endsWith('.part'));
  return name ? path.join(originalsDir, name) : null;
}

/**
 * Mở ảnh gốc đã xoay đúng chiều, cắt theo tỉ lệ [trái, trên, phải, dưới] và thu về bề ngang cho trước.
 * `denoise` là cỡ ô lọc trung vị, chỉ dùng cho ảnh trời mây nhiều hạt nhiễu.
 */
export async function openCrop(file, [left, top, right, bottom], width, denoise = 0) {
  const { info, data } = await sharp(file, { limitInputPixels: 2e8 })
    .rotate()
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const box = {
    left: Math.round(left * info.width),
    top: Math.round(top * info.height),
    width: Math.round((right - left) * info.width),
    height: Math.round((bottom - top) * info.height),
  };
  const pipeline = sharp(data, { raw: { width: info.width, height: info.height, channels: 3 } }).extract(box);
  if (width < box.width) pipeline.resize({ width, kernel: 'lanczos3' });
  if (denoise > 0) pipeline.median(denoise).blur(1.1);
  const result = await pipeline.raw().toBuffer({ resolveWithObject: true });
  return { data: result.data, width: result.info.width, height: result.info.height };
}

export const fromRaw = ({ data, width, height, channels = 3 }) =>
  sharp(Buffer.from(data.buffer, data.byteOffset, data.byteLength), { raw: { width, height, channels } });

/** Vẽ SVG thành một kênh xám 0..255. */
export async function rasterizeMask(svg, width, height) {
  const data = await sharp(Buffer.from(svg))
    .resize(width, height, { fit: 'fill' })
    .flatten({ background: '#000' })
    .toColourspace('b-w')
    .raw()
    .toBuffer();
  return new Uint8Array(data);
}

/** Vẽ một đa giác đặc thành một kênh xám; tọa độ đỉnh theo điểm ảnh của khung. */
export function rasterizePolygon(points, width, height) {
  const shape = `<polygon points="${points}" fill="#fff"/>`;
  return rasterizeMask(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}">${shape}</svg>`, width, height);
}

/** Làm mềm một kênh xám. */
export async function blurChannel(data, width, height, sigma) {
  if (sigma < 0.3) return data;
  const result = await sharp(Buffer.from(data), { raw: { width, height, channels: 1 } }).blur(sigma).toColourspace('b-w').raw().toBuffer();
  return new Uint8Array(result);
}

const MEASURES = {
  luma: [0.2126, 0.7152, 0.0722],
  red: [1, 0, 0],
  blue: [0, 0, 1],
  blueness: [-0.5, -0.5, 1],
  redness: [1, -0.5, -0.5],
  pinkness: [1, -1, 0],
};

/** Bám mép thật của vật thể theo độ sáng hoặc chênh lệch màu trong vùng đã khoanh. Khoảng ngược lấy phần tối. */
export function colorKey(alpha, photo, { measure, range: [from, to] }) {
  const [r, g, b] = MEASURES[measure];
  for (let i = 0; i < alpha.length; i += 1) {
    if (alpha[i] === 0) continue;
    alpha[i] = Math.round(alpha[i] * smoothstep(from, to, photo[i * 3] * r + photo[i * 3 + 1] * g + photo[i * 3 + 2] * b));
  }
}

/** Lấy mẫu song tuyến tính trên ảnh nhiều kênh, ghi vào `out`. */
export function sampleBilinear({ data, width, height, channels = 3 }, x, y, out) {
  const cx = clamp(x, 0, width - 1.001);
  const cy = clamp(y, 0, height - 1.001);
  const x0 = Math.floor(cx);
  const y0 = Math.floor(cy);
  const fx = cx - x0;
  const fy = cy - y0;
  const at = (y0 * width + x0) * channels;
  const down = width * channels;
  for (let c = 0; c < channels; c += 1) {
    const a = data[at + c] * (1 - fx) + data[at + channels + c] * fx;
    const b = data[at + down + c] * (1 - fx) + data[at + down + channels + c] * fx;
    out[c] = a * (1 - fy) + b * fy;
  }
  return out;
}

/**
 * Loang màu của vùng rõ ra vùng trong suốt để mép ảnh cắt không viền tối khi thu nhỏ.
 * `color` có 3 kênh, `alpha` một kênh, cùng kích thước.
 */
export async function bleed(color, alpha, width, height) {
  const result = Uint8Array.from(color);
  const size = width * height;
  const done = Uint8Array.from(alpha, (a) => (a > 235 ? 1 : 0));
  for (const sigma of [1.5, 4, 12, 36, 90]) {
    const spread = await blurChannel(Uint8Array.from(alpha, (a) => (a > 235 ? 255 : 0)), width, height, sigma);
    const tinted = await Promise.all(
      [0, 1, 2].map((c) => blurChannel(Uint8Array.from({ length: size }, (_, i) => (alpha[i] > 235 ? color[i * 3 + c] : 0)), width, height, sigma)),
    );
    for (let i = 0; i < size; i += 1) {
      if (done[i] || spread[i] < 14) continue;
      for (let c = 0; c < 3; c += 1) result[i * 3 + c] = Math.min(255, (tinted[c][i] * 255) / spread[i]);
      done[i] = 1;
    }
  }
  return result;
}

/** Ghép nửa trái là màu, nửa phải là độ phủ, tránh lỗi nén và lọc alpha giữa các trình duyệt. */
export function sideBySide(color, alpha, width, height) {
  const data = new Uint8Array(width * 2 * height * 3);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const from = y * width + x;
      const left = (y * width * 2 + x) * 3;
      const right = left + width * 3;
      for (let c = 0; c < 3; c += 1) {
        data[left + c] = color[from * 3 + c];
        data[right + c] = alpha[from];
      }
    }
  }
  return { data, width: width * 2, height, channels: 3 };
}

/**
 * Nới khung cho ảnh có nền trời tối trơn: kéo dài màu mép ảnh ra ngoài, càng xa càng mềm và tối.
 * `pad` là phần thêm ở bốn phía theo tỉ lệ cạnh ảnh.
 */
export async function extendEdges(photo, [left, top, right, bottom]) {
  const [l, r] = [left, right].map((x) => Math.round(x * photo.width));
  const [t, b] = [top, bottom].map((x) => Math.round(x * photo.height));
  const width = photo.width + l + r;
  const height = photo.height + t + b;
  const wide = await fromRaw(photo).extend({ left: l, right: r, top: t, bottom: b, extendWith: 'copy' }).raw().toBuffer();
  const soft = await fromRaw({ data: wide, width, height })
    .resize({ width: Math.round(width / 8) })
    .blur(14)
    .resize(width, height, { fit: 'fill' })
    .raw()
    .toBuffer();
  const data = new Uint8Array(wide.length);
  const reach = 0.3 * photo.height;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const outside = Math.max(l - x, x - (l + photo.width - 1), t - y, y - (t + photo.height - 1));
      const blend = smoothstep(-60, 60, outside);
      const dim = 1 - 0.55 * smoothstep(0, reach, outside);
      const at = (y * width + x) * 3;
      for (let c = 0; c < 3; c += 1) data[at + c] = (wide[at + c] * (1 - blend) + soft[at + c] * blend) * dim;
    }
  }
  return { data, width, height };
}
