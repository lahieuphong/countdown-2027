// Dựng ảnh nền từng cảnh: cắt khung, thu nhỏ, mặt nạ thủ công, ảnh dự phòng và thông số ống kính.
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { blurChannel, colorKey, exists, extendEdges, fromRaw, openCrop, originalFile } from '../lib/image.mjs';
import { masksDir, mediaDir, root } from '../lib/paths.mjs';

const plateFile = path.join(root, 'assets/plates.json');
const MASK_WIDTH = 1920;
const POSTER_WIDTH = 960;
const PREVIEW_WIDTH = 24;
/** Nửa bề rộng khe lớn nhất được khép trên đường chân trời, theo điểm ảnh của mặt nạ. */
const SEAM = 16;

export const readPlates = async () => JSON.parse(await readFile(plateFile, 'utf8')).plates;

const round = (value, digits = 4) => Number(value.toFixed(digits));

/** Mặt nạ vẽ tay trong SVG, khung 1000×1000 phủ kín ảnh. Đỏ và lục là hai lớp cắt, lam là mặt nước. */
async function buildMask(plate, photo) {
  const file = path.join(masksDir, `${plate.id}.svg`);
  if (!(await exists(file))) return null;
  const width = Math.min(MASK_WIDTH, photo.width);
  const height = Math.round((width * photo.height) / photo.width);
  const drawn = await sharp(await readFile(file), { density: 144 })
    .resize(width, height, { fit: 'fill' })
    .flatten({ background: '#000' })
    .raw()
    .toBuffer();
  const small = await fromRaw(photo).resize(width, height).raw().toBuffer();
  const channels = [];
  for (let c = 0; c < 3; c += 1) {
    const channel = new Uint8Array(width * height);
    for (let i = 0; i < channel.length; i += 1) channel[i] = drawn[i * 3 + c];
    const soft = await blurChannel(channel, width, height, plate.feather?.[c] ?? 1);
    const key = plate.keys?.[c];
    if (key?.measure === 'skyline') applySkyline(soft, await fromRaw({ data: small, width, height }).blur(0.8).raw().toBuffer(), width, height, key);
    else if (key) colorKey(soft, small, key);
    channels.push(soft);
  }
  const data = new Uint8Array(width * height * 3);
  for (let i = 0; i < width * height; i += 1) for (let c = 0; c < 3; c += 1) data[i * 3 + c] = channels[c][i];
  return { data, width, height };
}

/**
 * Loang từ mép trên xuống theo màu trời liền kề để tìm đúng đường mái nhà và ngọn cây.
 * Phần không phải trời trong vùng đã khoanh được giữ lại.
 */
function applySkyline(mask, photo, width, height, { tolerance }) {
  const size = width * height;
  const sky = new Uint8Array(size);
  const near = Float32Array.from(photo);
  const queue = new Int32Array(size);
  let tail = 0;
  for (let x = 0; x < width; x += 1) {
    sky[x] = 1;
    queue[tail++] = x;
  }
  for (let head = 0; head < tail; head += 1) {
    const from = queue[head];
    const x = from % width;
    for (const to of [x > 0 ? from - 1 : -1, x < width - 1 ? from + 1 : -1, from + width < size ? from + width : -1, from - width]) {
      if (to < 0 || sky[to]) continue;
      let far = 0;
      for (let c = 0; c < 3; c += 1) far = Math.max(far, Math.abs(photo[to * 3 + c] - near[from * 3 + c]));
      if (far > tolerance) continue;
      for (let c = 0; c < 3; c += 1) near[to * 3 + c] = near[from * 3 + c] * 0.97 + photo[to * 3 + c] * 0.03;
      sky[to] = 1;
      queue[tail++] = to;
    }
  }
  // Trời có thể loang vào mặt tường tối; từ đỉnh vật đầu tiên trở xuống đều là vật che.
  const solid = 3;
  const edge = new Int32Array(width).fill(height);
  for (let x = 0; x < width; x += 1) {
    let run = 0;
    for (let y = 0; y < height; y += 1) {
      run = sky[y * width + x] ? 0 : run + 1;
      if (run < solid) continue;
      edge[x] = y - solid + 1;
      break;
    }
  }
  // Khép các khe rò hẹp theo hàng ngang mà vẫn giữ cạnh đứng của tòa nhà.
  const closed = slide(slide(edge, SEAM, Math.min), SEAM, Math.max);
  for (let x = 0; x < width; x += 1) for (let y = 0; y < closed[x]; y += 1) mask[y * width + x] = 0;
}

const slide = (line, reach, pick) => line.map((_, x) => pick(...line.subarray(Math.max(x - reach, 0), x + reach + 1)));

function boundsOf({ data, width, height }, channel) {
  let [left, top, right, bottom] = [width, height, 0, 0];
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (data[(y * width + x) * 3 + channel] < 10) continue;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
  }
  if (right < left) throw new Error(`mặt nạ kênh ${channel} trống`);
  const pad = 6;
  return [
    round(Math.max(left - pad, 0) / width),
    round(Math.max(top - pad, 0) / height),
    round(Math.min(right + pad, width) / width),
    round(Math.min(bottom + pad, height) / height),
  ];
}

export async function buildPlate(plate) {
  const original = await originalFile(plate.source);
  if (!original) return null;
  const cropped = await openCrop(original, plate.crop ?? [0, 0, 1, 1], Math.max(...plate.widths), plate.denoise);
  const photo = plate.pad ? await extendEdges(cropped, plate.pad) : cropped;
  const files = [];
  for (const wanted of plate.widths) {
    const width = Math.min(wanted, photo.width);
    const name = `${plate.id}-${wanted}.webp`;
    const pipeline = fromRaw(photo);
    if (width < photo.width) pipeline.resize({ width, kernel: 'lanczos3' });
    await pipeline.webp({ quality: plate.quality ?? 80, effort: 5, smartSubsample: true }).toFile(path.join(mediaDir, name));
    files.push({ width, src: name });
  }
  const poster = `${plate.id}.jpg`;
  await fromRaw(photo).resize({ width: Math.min(POSTER_WIDTH, photo.width) }).jpeg({ quality: 74, mozjpeg: true }).toFile(path.join(mediaDir, poster));

  const aspect = photo.width / photo.height;
  const preview = { width: PREVIEW_WIDTH, height: Math.max(8, Math.round(PREVIEW_WIDTH / aspect)) };
  preview.data = (await fromRaw(photo).resize(preview.width, preview.height, { fit: 'fill' }).raw().toBuffer()).toString('base64');

  const mask = await buildMask(plate, photo);
  if (mask) await fromRaw(mask).webp({ lossless: true, effort: 5 }).toFile(path.join(mediaDir, `${plate.id}-mask.webp`));

  const height = 2 * Math.tan((plate.fov * Math.PI) / 360);
  const { horizon, eye } = plate;
  const distanceAt = (v) => eye / ((v - horizon) * height);
  return {
    id: plate.id,
    scenes: plate.scenes,
    files,
    poster,
    mask: mask ? `${plate.id}-mask.webp` : null,
    preview,
    lens: { aspect: round(aspect), height: round(height), horizon, eye },
    wall: round(plate.wall ?? distanceAt(plate.shore), 2),
    mirror: plate.mirror ?? false,
    skyTop: plate.skyTop ?? 0,
    skyExtend: plate.skyExtend ?? 0,
    clone: plate.clone ?? [0, 0],
    wide: plate.wide ?? false,
    cards: (plate.cards ?? []).map((card, channel) => ({
      channel,
      distance: round(card.distance ?? distanceAt(card.contact), 2),
      bounds: boundsOf(mask, channel),
    })),
    focus: plate.focus ?? [0.5, 0.5],
  };
}

export async function writePlates(results, file) {
  await writeFile(file, `${JSON.stringify(results, null, 1)}\n`);
}
