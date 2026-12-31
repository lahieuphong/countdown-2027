// Đọc reference/timeline.json (nằm trong dự án hoặc một thư mục con), kiểm tra và ghi
// bản rút gọn vào src/data/timeline.json. Bản rút gọn không chứa khung hình tham chiếu.
import { readdir, readFile, writeFile, access } from 'node:fs/promises';
import path from 'node:path';
import { dataDir, relative, root } from './lib/paths.mjs';

async function findTimeline() {
  const entries = await readdir(root, { withFileTypes: true });
  const parents = [root, ...entries.filter((e) => e.isDirectory() && e.name !== 'node_modules').map((e) => path.join(root, e.name))];
  for (const parent of parents) {
    const file = path.join(parent, 'reference', 'timeline.json');
    try {
      await access(file);
      return file;
    } catch {
      // Thử thư mục kế tiếp.
    }
  }
  throw new Error('Không thấy reference/timeline.json. Giải nén bộ mẫu vào thư mục dự án rồi chạy lại.');
}

function validate({ show, scenes }) {
  let cursor = 0;
  for (const scene of scenes) {
    if (scene.startSec !== cursor) throw new Error(`Cảnh "${scene.id}" không nối tiếp: ${scene.startSec} khác ${cursor}`);
    if (scene.endSec <= scene.startSec) throw new Error(`Cảnh "${scene.id}" có thời lượng không hợp lệ`);
    cursor = scene.endSec;
  }
  if (cursor !== show.durationSec) throw new Error(`Tổng thời lượng ${cursor} khác ${show.durationSec}`);
}

const file = await findTimeline();
const source = JSON.parse(await readFile(file, 'utf8'));
validate(source);

const output = {
  durationSec: source.show.durationSec,
  midnightAtSec: source.show.midnightAtSec,
  scenes: source.scenes.map(({ id, title, startSec, endSec, digit, holdSec, anchor, label }) => ({
    id,
    title,
    startSec,
    endSec,
    ...(digit === undefined ? {} : { digit, holdSec, anchor }),
    label,
  })),
};

await writeFile(path.join(dataDir, 'timeline.json'), `${JSON.stringify(output, null, 2)}\n`);
console.log(`Đã nhập ${output.scenes.length} cảnh từ ${relative(file)}`);
