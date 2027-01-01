// Cắt vật thể khỏi ảnh thật theo đường bao vẽ tay, bám mép bằng khóa màu, xếp thành bảng ô.
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { bleed, blurChannel, colorKey, fromRaw, openCrop, originalFile, rasterizeMask, sideBySide } from '../lib/image.mjs';
import { dataDir, mediaDir, root } from '../lib/paths.mjs';

const listFile = path.join(root, 'assets/cutouts.json');
const dataFile = path.join(dataDir, 'cutouts.json');
const COLUMNS = 2;

const readCutouts = async () => JSON.parse(await readFile(listFile, 'utf8')).cutouts;

/** Vùng giữ lại của một ô, vẽ trong hệ phần nghìn của ảnh gốc. */
function outline({ box: [left, top, right, bottom], polygons = [], lines = [], ellipse }) {
  const shapes = [
    ...polygons.map((points) => `<polygon points="${points}"/>`),
    ...lines.map(({ points, width }) => `<polyline points="${points}" fill="none" stroke="#fff" stroke-width="${width}"/>`),
    ...(ellipse ? [`<ellipse cx="${ellipse[0]}" cy="${ellipse[1]}" rx="${ellipse[2]}" ry="${ellipse[3]}"/>`] : []),
  ];
  const view = `${left} ${top} ${right - left} ${bottom - top}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="none" viewBox="${view}" width="1000" height="1000" fill="#fff">${shapes.join('')}</svg>`;
}

async function buildCell(original, cutout, cell) {
  const photo = await openCrop(original, cell.box.map((x) => x / 1000), cutout.width ?? cutout.cell);
  const { width, height, data } = photo;
  const alpha = await blurChannel(await rasterizeMask(outline(cell), width, height), width, height, cutout.feather ?? 1);
  const key = cell.key ?? cutout.key;
  if (key) colorKey(alpha, data, key);
  return { color: await bleed(data, alpha, width, height), alpha, width, height };
}

/** Xếp các ô cùng cỡ thành bảng; mỗi vật nằm giữa ô của nó. */
function tile(cells) {
  const width = Math.max(...cells.map((cell) => cell.width));
  const height = Math.max(...cells.map((cell) => cell.height));
  const columns = Math.min(COLUMNS, cells.length);
  const rows = Math.ceil(cells.length / columns);
  const sheet = { width: width * columns, height: height * rows };
  const color = new Uint8Array(sheet.width * sheet.height * 3);
  const alpha = new Uint8Array(sheet.width * sheet.height);
  cells.forEach((cell, index) => {
    const x0 = (index % columns) * width + ((width - cell.width) >> 1);
    const y0 = Math.floor(index / columns) * height + ((height - cell.height) >> 1);
    for (let y = 0; y < cell.height; y += 1) {
      const at = (y0 + y) * sheet.width + x0;
      alpha.set(cell.alpha.subarray(y * cell.width, (y + 1) * cell.width), at);
      color.set(cell.color.subarray(y * cell.width * 3, (y + 1) * cell.width * 3), at * 3);
    }
  });
  return { ...sheet, color, alpha, columns, rows, aspect: width / height };
}

async function buildCutout(cutout) {
  const original = await originalFile(cutout.source);
  if (!original) return null;
  const cells = await Promise.all(cutout.cells.map((cell) => buildCell(original, cutout, cell)));
  const { width, height, color, alpha, columns, rows, aspect } = tile(cells);
  const src = `cat-${cutout.id}.webp`;
  await fromRaw(sideBySide(color, alpha, width, height))
    .webp({ quality: 86, effort: 5, smartSubsample: true })
    .toFile(path.join(mediaDir, src));
  return { src, aspect: Number(aspect.toFixed(4)), columns, rows };
}

export async function buildCutouts() {
  const result = JSON.parse(await readFile(dataFile, 'utf8').catch(() => '{}'));
  let complete = true;
  for (const cutout of await readCutouts()) {
    const built = await buildCutout(cutout);
    if (built) result[cutout.id] = built;
    else complete = false;
  }
  await writeFile(dataFile, `${JSON.stringify(result, null, 2)}\n`);
  return complete;
}
