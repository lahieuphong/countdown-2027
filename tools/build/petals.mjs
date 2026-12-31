// Cắt từng cánh đào thật thành một bảng 2×2, cuống ở dưới, đầu cánh ở trên.
import path from 'node:path';
import { bleed, blurChannel, clamp, fromRaw, openCrop, originalFile, rasterizeMask, sampleBilinear, sideBySide, smoothstep } from '../lib/image.mjs';
import { mediaDir } from '../lib/paths.mjs';

const CELL = 384;
const WORK_WIDTH = 2400;

/** Đường bao cánh theo tỉ lệ ảnh `canh-dao-1`, điểm đầu là cuống cánh. */
const PETALS = [
  {
    base: [0.478, 0.405],
    tip: [0.275, 0.185],
    outline: '.478,.405 .425,.43 .345,.46 .312,.385 .278,.35 .245,.31 .236,.25 .252,.205 .244,.185 .256,.16 .30,.177 .315,.155 .36,.152 .374,.14 .402,.172 .432,.185 .472,.222 .498,.256 .498,.30 .492,.355',
  },
  {
    base: [0.522, 0.392],
    tip: [0.675, 0.15],
    outline: '.522,.392 .498,.34 .503,.28 .522,.24 .528,.19 .548,.148 .575,.127 .602,.162 .616,.14 .65,.13 .68,.142 .692,.146 .716,.14 .734,.163 .734,.222 .718,.302 .692,.34 .66,.36 .642,.348 .648,.325 .628,.33 .602,.372 .56,.394',
  },
  {
    base: [0.588, 0.468],
    tip: [0.81, 0.46],
    outline: '.588,.468 .606,.418 .642,.364 .692,.366 .716,.342 .756,.336 .787,.362 .804,.362 .804,.43 .788,.468 .802,.486 .82,.505 .803,.55 .762,.584 .712,.614 .668,.624 .652,.584 .612,.552 .598,.505',
  },
  {
    base: [0.468, 0.545],
    tip: [0.2, 0.655],
    outline: '.468,.545 .465,.495 .42,.462 .36,.446 .308,.46 .282,.485 .298,.499 .262,.502 .258,.517 .232,.517 .214,.545 .217,.60 .186,.65 .192,.684 .222,.692 .222,.712 .25,.703 .30,.698 .38,.704 .422,.698 .457,.664 .479,.622 .478,.60',
  },
];

const parse = (outline) => outline.split(' ').map((pair) => pair.split(',').map(Number));

export async function buildPetals() {
  const original = await originalFile('canh-dao-1');
  if (!original) return false;
  const photo = await openCrop(original, [0, 0, 1, 1], WORK_WIDTH);
  const { width, height } = photo;
  const size = CELL * 2;
  const color = new Uint8Array(size * size * 3);
  const alpha = new Uint8Array(size * size);
  const texel = [0, 0, 0];
  const cover = [0];

  for (const [index, { base, tip, outline }] of PETALS.entries()) {
    const points = parse(outline).map(([x, y]) => `${x * width},${y * height}`).join(' ');
    const drawn = await rasterizeMask(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}"><polygon points="${points}" fill="#fff"/></svg>`, width, height);
    const mask = { data: await blurChannel(drawn, width, height, 1.6), width, height, channels: 1 };
    const [bx, by] = [base[0] * width, base[1] * height];
    const [tx, ty] = [tip[0] * width, tip[1] * height];
    // Phép đồng dạng đưa trục cuống–đầu cánh về trục đứng của ô.
    const length = Math.hypot(tx - bx, ty - by);
    const [ux, uy] = [(tx - bx) / length, (ty - by) / length];
    const scale = length / (CELL * 0.84);
    const ox = (index % 2) * CELL;
    const oy = Math.floor(index / 2) * CELL;
    for (let y = 0; y < CELL; y += 1) {
      for (let x = 0; x < CELL; x += 1) {
        const along = (CELL * 0.95 - y) * scale;
        const side = (x - CELL / 2) * scale;
        const sx = bx + ux * along - uy * side;
        const sy = by + uy * along + ux * side;
        sampleBilinear(photo, sx, sy, texel);
        sampleBilinear(mask, sx, sy, cover);
        const pale = smoothstep(180, 205, Math.min(texel[0], texel[1], texel[2]));
        const pink = Math.max(smoothstep(12, 30, texel[0] - texel[1]), pale);
        const at = (oy + y) * size + ox + x;
        const inside = sx >= 0 && sy >= 0 && sx < width && sy < height;
        alpha[at] = inside ? Math.round(clamp(cover[0] * pink, 0, 255)) : 0;
        for (let c = 0; c < 3; c += 1) color[at * 3 + c] = Math.round(texel[c]);
      }
    }
  }
  const clean = await bleed(color, alpha, size, size);
  await fromRaw(sideBySide(clean, alpha, size, size)).webp({ quality: 88, effort: 5 }).toFile(path.join(mediaDir, 'canh-dao.webp'));
  return true;
}
