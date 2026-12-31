// Dựng tư liệu cho web từ bản gốc trong .cache/originals. Nguồn nào chưa tải thì giữ bản đã dựng.
//
//   node tools/build-assets.mjs              dựng tất cả
//   node tools/build-assets.mjs hoi-an drum  chỉ dựng những phần được nêu
import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { buildCredits } from './build/credits.mjs';
import { buildCutouts } from './build/cutouts.mjs';
import { buildDrum } from './build/drum.mjs';
import { buildLettering } from './build/lettering.mjs';
import { buildPetals } from './build/petals.mjs';
import { buildPlate, readPlates, writePlates } from './build/plates.mjs';
import { mapLimit } from './lib/net.mjs';
import { dataDir, mediaDir, relative } from './lib/paths.mjs';

const only = new Set(process.argv.slice(2));
const wants = (name) => only.size === 0 || only.has(name);

await mkdir(mediaDir, { recursive: true });
let missing = 0;
const report = (name, done) => {
  if (!done) missing += 1;
  console.log(done ? `  ${name}` : `! ${name}: chưa có bản gốc, giữ bản đã dựng`);
};

const plateData = path.join(dataDir, 'plates.json');
const previous = new Map(JSON.parse(await readFile(plateData, 'utf8').catch(() => '[]')).map((plate) => [plate.id, plate]));
const plates = await readPlates();
const built = await mapLimit(plates, 6, async (plate) => {
  if (!wants(plate.id)) return previous.get(plate.id) ?? null;
  try {
    const result = await buildPlate(plate);
    report(plate.id, result);
    return result ?? previous.get(plate.id) ?? null;
  } catch (error) {
    // Một ảnh hỏng không được làm mất kết quả của các ảnh còn lại.
    console.error(`! ${plate.id}: ${error.message}`);
    process.exitCode = 1;
    return previous.get(plate.id) ?? null;
  }
});
await writePlates(built.filter(Boolean), plateData);

const others = { credits: buildCredits, cutouts: buildCutouts, petals: buildPetals, drum: buildDrum, lettering: buildLettering };
for (const [name, build] of Object.entries(others)) if (wants(name)) report(name, await build());

console.log(`Đã ghi ${relative(mediaDir)} và ${relative(plateData)}`);
if (missing > 0) process.exitCode = 1;
