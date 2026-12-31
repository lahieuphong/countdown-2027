// Rút đường viền chữ của lời chúc và con số năm từ font Lora, để dựng chữ nổi và rải hạt.
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import opentype from 'opentype.js';
import wawoff2 from 'wawoff2';
import { SHOW } from '../../src/config.ts';
import { dataDir, root } from '../lib/paths.mjs';

const FONT_DIR = path.join(root, 'node_modules/@fontsource/lora/files');
const UNITS = 1000;

async function openFont(style) {
  const subsets = ['latin', 'vietnamese', 'latin-ext'];
  return Promise.all(
    subsets.map(async (subset) => {
      const file = await wawoff2.decompress(await readFile(path.join(FONT_DIR, `lora-${subset}-${style}.woff2`)));
      return opentype.parse(Uint8Array.from(file).buffer);
    }),
  );
}

/** Mỗi chữ là một chuỗi lệnh SVG, gốc tọa độ ở chân dòng, trục y hướng lên. */
async function outline(text, style, spacing) {
  const fonts = await openFont(style);
  const glyphs = [];
  let x = 0;
  for (const symbol of text.normalize('NFC')) {
    const font = fonts.find((item) => item.charToGlyphIndex(symbol) > 0);
    if (!font) throw new Error(`Font Lora không có ký tự "${symbol}"`);
    const glyph = font.charToGlyph(symbol);
    const scale = UNITS / font.unitsPerEm;
    const commands = glyph.path.commands
      .map(({ type, ...points }) => {
        const at = (px, py) => `${Math.round(px * scale + x)} ${Math.round(py * scale)}`;
        if (type === 'Z') return 'Z';
        if (type === 'Q') return `Q${at(points.x1, points.y1)} ${at(points.x, points.y)}`;
        if (type === 'C') return `C${at(points.x1, points.y1)} ${at(points.x2, points.y2)} ${at(points.x, points.y)}`;
        return `${type}${at(points.x, points.y)}`;
      })
      .join('');
    if (commands) glyphs.push(commands);
    x += glyph.advanceWidth * scale + spacing;
  }
  return { text, width: Math.round(x - spacing), units: UNITS, glyphs };
}

export async function buildLettering() {
  const [greeting, year] = await Promise.all([outline(SHOW.greeting, '500-italic', 4), outline(String(SHOW.year), '700-normal', 12)]);
  await writeFile(path.join(dataDir, 'lettering.json'), `${JSON.stringify({ greeting, year }, null, 1)}\n`);
  return true;
}
