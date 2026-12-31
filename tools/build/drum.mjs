// Mặt trống: trường khoảng cách của hoa văn (giữ mép nét khi cận cảnh), màu gỉ từ hiện vật thật
// và hình chim Lạc cắt ra từ chính hoa văn đó.
import path from 'node:path';
import sharp from 'sharp';
import { bleed, blurChannel, clamp, fromRaw, openCrop, originalFile, rasterizeMask, sampleBilinear, sideBySide } from '../lib/image.mjs';
import { mediaDir } from '../lib/paths.mjs';

const RASTER = 4096;
const FIELD_SIZES = [2048, 1024];
/** Nửa dải khoảng cách được mã hóa, theo điểm ảnh của bản 2048. */
const FIELD_RANGE = 6;
const PATINA = 1024;

/** Biến đổi khoảng cách Euclid chính xác theo từng hàng (Felzenszwalb–Huttenlocher). */
function distanceLine(f, n, d, v, z) {
  let k = 0;
  v[0] = 0;
  z[0] = -Infinity;
  z[1] = Infinity;
  for (let q = 1; q < n; q += 1) {
    let s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    while (s <= z[k]) {
      k -= 1;
      s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    }
    k += 1;
    v[k] = q;
    z[k] = s;
    z[k + 1] = Infinity;
  }
  k = 0;
  for (let q = 0; q < n; q += 1) {
    while (z[k + 1] < q) k += 1;
    d[q] = (q - v[k]) ** 2 + f[v[k]];
  }
}

function distanceTo(inside, size) {
  const far = size * size * 2;
  const grid = new Float64Array(size * size);
  for (let i = 0; i < grid.length; i += 1) grid[i] = inside[i] ? 0 : far;
  const f = new Float64Array(size);
  const d = new Float64Array(size);
  const v = new Int32Array(size);
  const z = new Float64Array(size + 1);
  for (let x = 0; x < size; x += 1) {
    for (let y = 0; y < size; y += 1) f[y] = grid[y * size + x];
    distanceLine(f, size, d, v, z);
    for (let y = 0; y < size; y += 1) grid[y * size + x] = d[y];
  }
  for (let y = 0; y < size; y += 1) {
    f.set(grid.subarray(y * size, (y + 1) * size));
    distanceLine(f, size, d, v, z);
    grid.set(d, y * size);
  }
  return grid;
}

async function buildField(pattern) {
  const black = Uint8Array.from(pattern, (x) => (x < 128 ? 1 : 0));
  const white = Uint8Array.from(black, (x) => 1 - x);
  const toBlack = distanceTo(black, RASTER);
  const toWhite = distanceTo(white, RASTER);
  const scale = (RASTER / FIELD_SIZES[0]) * FIELD_RANGE;
  const field = new Uint8Array(RASTER * RASTER);
  for (let i = 0; i < field.length; i += 1) {
    field[i] = Math.round(clamp(0.5 + (Math.sqrt(toWhite[i]) - Math.sqrt(toBlack[i])) / (2 * scale)) * 255);
  }
  for (const size of FIELD_SIZES) {
    await sharp(Buffer.from(field), { raw: { width: RASTER, height: RASTER, channels: 1 }, limitInputPixels: 2e8 })
      .resize(size, size, { kernel: 'mitchell' })
      .webp({ quality: 90, effort: 5 })
      .toFile(path.join(mediaDir, `trong-hoa-van-${size}.webp`));
  }
}

/** Nắn mặt trống chụp nghiêng về hình tròn nhìn thẳng. Bốn điểm là giao của vành với hai trục qua tâm sao. */
async function buildPatina(file) {
  const photo = await openCrop(file, [0, 0, 1, 1], 2000);
  const { width, height } = photo;
  const center = [0.488, 0.345];
  const [left, right, top, bottom] = [0.094, 0.9, 0.071, 0.9];
  // Trên mỗi trục, phép chiếu có dạng u = (a·s + b) / (c·s + 1) với s chạy từ −1 tới 1.
  const axis = (low, middle, high) => {
    const c = (2 * middle - low - high) / (high - low);
    return { a: (high * (1 + c) - low * (1 - c)) / 2, b: middle, c };
  };
  const horizontal = axis(left, center[0], right);
  const vertical = axis(top, center[1], bottom);
  const color = new Uint8Array(PATINA * PATINA * 3);
  const texel = [0, 0, 0];
  for (let y = 0; y < PATINA; y += 1) {
    for (let x = 0; x < PATINA; x += 1) {
      const s = ((x + 0.5) / PATINA) * 2 - 1;
      const t = ((y + 0.5) / PATINA) * 2 - 1;
      const r = Math.hypot(s, t);
      const limit = r > 0.985 ? 0.985 / r : 1;
      const [px, py] = [s * limit, t * limit];
      const w = 1 + horizontal.c * px + vertical.c * py;
      const u = (horizontal.a * px + center[0] + center[0] * vertical.c * py) / w;
      const v = (vertical.a * py + center[1] + center[1] * horizontal.c * px) / w;
      sampleBilinear(photo, u * width, v * height, texel);
      for (let c = 0; c < 3; c += 1) color[(y * PATINA + x) * 3 + c] = texel[c];
    }
  }
  // Khử ánh đèn tủ kính bằng cách chia cho độ sáng tần số thấp, giữ lại mảng gỉ.
  const size = PATINA * PATINA;
  const luma = Uint8Array.from({ length: size }, (_, i) => 0.3 * color[i * 3] + 0.59 * color[i * 3 + 1] + 0.11 * color[i * 3 + 2]);
  const broad = await blurChannel(luma, PATINA, PATINA, 90);
  const even = Uint8Array.from(color, (value, i) => clamp((value * 118) / Math.max(broad[Math.floor(i / 3)], 20), 0, 255));
  await fromRaw({ data: even, width: PATINA, height: PATINA }).blur(1.4).webp({ quality: 82, effort: 5 }).toFile(path.join(mediaDir, 'trong-gi.webp'));
}

const BIRD = { width: 768, height: 384 };
/** Đường bao một chim Lạc trong hoa văn, đo trên bản 4096. Mỏ hướng về bên trái. */
const BIRD_OUTLINE =
  '2036,545 2180,524 2252,514 2300,470 2396,470 2404,410 2438,388 2478,440 2520,448 2626,526 2618,548 2662,602 2610,648 2496,574 2424,558 2420,618 2364,620 2362,576 2296,568 2264,580 2180,560 2036,566';

async function buildBird(pattern) {
  const mask = await rasterizeMask(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${RASTER} ${RASTER}"><polygon points="${BIRD_OUTLINE}" fill="#fff"/></svg>`, RASTER, RASTER);
  const ink = { data: Uint8Array.from(pattern, (x, i) => (mask[i] > 127 ? 255 - x : 0)), width: RASTER, height: RASTER, channels: 1 };
  const angle = Math.atan2(2349 - RASTER / 2, RASTER / 2 - 545);
  const scale = 660 / (BIRD.width * 0.94);
  const { width, height } = BIRD;
  const lines = new Uint8Array(width * height);
  const cell = [0];
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const dx = (x - width / 2) * scale;
      const dy = (y - height / 2) * scale;
      sampleBilinear(ink, 2349 + dx * Math.cos(angle) - dy * Math.sin(angle), 522 + dx * Math.sin(angle) + dy * Math.cos(angle), cell);
      lines[y * width + x] = cell[0];
    }
  }
  // Lấp khe giữa các nét để thân chim liền khối: nở rồi co lại bằng làm mờ và ngưỡng.
  const spread = Uint8Array.from(await blurChannel(lines, width, height, 5), (x) => (x > 26 ? 255 : 0));
  const solid = Uint8Array.from(await blurChannel(spread, width, height, 5), (x) => clamp((x - 188) * 8, 0, 255));
  const alpha = Uint8Array.from(solid, (x, i) => Math.max(x, lines[i]));
  const color = new Uint8Array(width * height * 3);
  for (let i = 0; i < lines.length; i += 1) color.fill(lines[i], i * 3, i * 3 + 3);
  await fromRaw(sideBySide(await bleed(color, alpha, width, height), alpha, width, height)).webp({ quality: 90, effort: 5 }).toFile(path.join(mediaDir, 'chim-lac.webp'));
}

export async function buildDrum() {
  const [svg, artifact] = await Promise.all([originalFile('trong-hoa-van'), originalFile('trong-hien-vat')]);
  if (!svg || !artifact) return false;
  const { width } = await sharp(svg).metadata();
  const pattern = await sharp(svg, { density: (72 * RASTER) / width, limitInputPixels: 1e9 })
    .resize(RASTER, RASTER, { fit: 'fill' })
    .flatten({ background: '#fff' })
    .toColourspace('b-w')
    .raw()
    .toBuffer();
  await Promise.all([buildField(pattern), buildPatina(artifact), buildBird(pattern)]);
  return true;
}
