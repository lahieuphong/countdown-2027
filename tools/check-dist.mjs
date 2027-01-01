// Soát bản build trước khi phát hành: không lẫn bộ mẫu, tư liệu thô, bí mật hay đường dẫn ngoài.
//
//   node tools/check-dist.mjs
import { readdir, readFile, stat } from 'node:fs/promises';
import { homedir } from 'node:os';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { root } from './lib/paths.mjs';

const dist = path.join(root, 'dist');
const ALLOWED = new Set(['.html', '.js', '.css', '.svg', '.webp', '.jpg', '.woff2', '.woff']);
const FORBIDDEN_NAMES = [/frame/i, /reference/i, /_starter/i, /countdown/i, /\.env/i, /token|secret|credential/i];
const FORBIDDEN_TEXT = [/glpat-[\w-]{10,}/, /gh[pousr]_\w{20,}/, /-----BEGIN [A-Z ]*PRIVATE KEY-----/, /AKIA[0-9A-Z]{16}/];
/** Thư mục của máy đang dựng, viết theo mọi kiểu gạch chéo. */
const LOCAL_PATHS = [root, homedir()]
  .flatMap((folder) => [folder, folder.replaceAll('\\', '/'), folder.replaceAll('\\', '\\\\')])
  .map((folder) => folder.toLowerCase());
/** Địa chỉ ngoài chỉ được là liên kết ghi nguồn hoặc không gian tên XML. */
const LINK_HOSTS = new Set(['commons.wikimedia.org', 'creativecommons.org', 'www.w3.org', 'jcgt.org', 'threejs.org', 'github.com']);
const MAX_FILE = 3 * 1024 * 1024;

const problems = [];
const sizes = new Map();
const entries = await readdir(dist, { recursive: true, withFileTypes: true });
const files = entries.filter((entry) => entry.isFile()).map((entry) => path.join(entry.parentPath, entry.name));

for (const file of files) {
  const name = path.relative(dist, file).split(path.sep).join('/');
  const extension = path.extname(file).toLowerCase();
  const { size } = await stat(file);
  sizes.set(name, size);
  if (!ALLOWED.has(extension)) problems.push(`${name}: loại tệp không dùng trong ứng dụng`);
  if (FORBIDDEN_NAMES.some((pattern) => pattern.test(name))) problems.push(`${name}: tên giống tệp mẫu hoặc tệp riêng`);
  if (size > MAX_FILE) problems.push(`${name}: ${(size / 1_048_576).toFixed(1)} MB, có thể là bản gốc chưa thu nhỏ`);
  if (!['.html', '.js', '.css', '.svg'].includes(extension)) continue;
  const text = await readFile(file, 'utf8');
  for (const pattern of FORBIDDEN_TEXT) if (pattern.test(text)) problems.push(`${name}: có chuỗi khớp ${pattern}`);
  if (LOCAL_PATHS.some((folder) => text.toLowerCase().includes(folder))) problems.push(`${name}: có đường dẫn của máy đang dựng`);
  for (const [, host] of text.matchAll(/https?:\/\/([\w.-]+)/g)) if (!LINK_HOSTS.has(host)) problems.push(`${name}: có địa chỉ ngoài ${host}`);
}

const sum = (numbers) => numbers.reduce((total, number) => total + number, 0);
const megabytes = (names) => (sum(names.map((name) => sizes.get(name))) / 1_048_576).toFixed(2);
const code = [...sizes.keys()].filter((name) => /\.(js|css|html)$/.test(name));
const zipped = await Promise.all(code.map(async (name) => gzipSync(await readFile(path.join(dist, name))).length));
const zippedKb = (sum(zipped) / 1024).toFixed(0);
console.log(`${files.length} tệp, ${megabytes([...sizes.keys()])} MB; mã nguồn ${megabytes(code)} MB, nén gzip ${zippedKb} KB`);
if (problems.length > 0) {
  console.error([...new Set(problems)].map((line) => `! ${line}`).join('\n'));
  process.exitCode = 1;
} else {
  console.log('Bản build sạch: không có bộ mẫu, tư liệu thô, khóa bí mật hay địa chỉ tải ngoài.');
}
