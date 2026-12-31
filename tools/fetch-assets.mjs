// Tải tư liệu gốc từ Wikimedia Commons theo assets/catalog.json.
//
//   node tools/fetch-assets.mjs            tải những tệp còn thiếu
//   node tools/fetch-assets.mjs hue mai    chỉ tải các mã được nêu
//
// Ảnh rộng hơn 3840 điểm được lấy ở bản 3840 do chính Commons cung cấp để giảm tải cho máy chủ.
// Tệp tải về nằm trong .cache/originals và không đưa vào Git. Thông tin tác giả, giấy phép,
// kích thước và mã băm được khóa trong assets/sources.lock.json.
import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { mapLimit, request } from './lib/net.mjs';
import { catalogFile, lockFile, originalsDir, relative } from './lib/paths.mjs';

const API = 'https://commons.wikimedia.org/w/api.php';
const CONCURRENCY = 2;
const TITLES_PER_CALL = 50;
const MAX_WIDTH = 3840;

const EXTENSIONS = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/svg+xml': 'svg',
  'image/webp': 'webp',
  'image/tiff': 'tif',
  'video/webm': 'webm',
  'application/ogg': 'ogv',
  'video/ogg': 'ogv',
};

const SIGNATURES = {
  jpg: (b) => b[0] === 0xff && b[1] === 0xd8,
  png: (b) => b.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47])),
  webp: (b) => b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP',
  tif: (b) => ['II', 'MM'].includes(b.subarray(0, 2).toString()),
  svg: (b) => /<svg[\s>]/i.test(b.subarray(0, 4_096).toString('utf8')),
  webm: (b) => b.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3])),
  ogv: (b) => b.subarray(0, 4).toString() === 'OggS',
};

const plain = (html = '') => html.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const hash = (algorithm, buffer) => createHash(algorithm).update(buffer).digest('hex');
const readJson = async (file, fallback) => {
  try {
    return JSON.parse(await readFile(file, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT' && fallback !== undefined) return fallback;
    throw error;
  }
};

/** Tra thông tin tệp theo đúng tên trên Commons, không suy đoán đường dẫn. */
async function lookup(titles) {
  const found = new Map();
  for (let i = 0; i < titles.length; i += TITLES_PER_CALL) {
    const query = new URLSearchParams({
      action: 'query',
      format: 'json',
      formatversion: '2',
      redirects: '1',
      titles: titles.slice(i, i + TITLES_PER_CALL).join('|'),
      prop: 'imageinfo',
      iiprop: 'url|size|mime|sha1|extmetadata',
      iiurlwidth: String(MAX_WIDTH),
      iiextmetadatafilter: 'LicenseShortName|LicenseUrl|Artist|Credit|UsageTerms',
    });
    const body = await (await request(`${API}?${query}`)).json();
    if (body.error) throw new Error(`Commons: ${body.error.code} ${body.error.info}`);
    const alias = new Map();
    for (const { from, to } of [...(body.query.normalized ?? []), ...(body.query.redirects ?? [])]) alias.set(to, from);
    for (const page of body.query.pages) {
      if (page.imageinfo) found.set(alias.get(page.title) ?? page.title, page.imageinfo[0]);
    }
  }
  return found;
}

function describe(item, info) {
  const meta = info.extmetadata ?? {};
  const license = plain(meta.LicenseShortName?.value) || plain(meta.UsageTerms?.value);
  const reduced = info.mime === 'image/jpeg' && info.width > MAX_WIDTH && info.thumbwidth === MAX_WIDTH;
  return {
    title: item.title,
    author: item.author ?? plain(meta.Artist?.value),
    license,
    licenseUrl: meta.LicenseUrl?.value ?? info.descriptionurl,
    page: info.descriptionurl,
    mime: info.mime,
    width: info.width,
    height: info.height,
    sha1: info.sha1,
    originalUrl: info.url,
    file: reduced
      ? { url: info.thumburl, width: info.thumbwidth, height: info.thumbheight }
      : { url: info.url, width: info.width, height: info.height, bytes: info.size },
  };
}

/** Kiểm tra tệp nhận được: đủ dung lượng, đúng loại, giải mã được, đúng kích thước và mã băm. */
async function verify(extension, buffer, { mime, sha1, file }) {
  if (file.bytes && buffer.length !== file.bytes) throw new Error(`thiếu dữ liệu ${buffer.length}/${file.bytes} byte`);
  if (file.bytes && hash('sha1', buffer) !== sha1) throw new Error('SHA-1 không khớp với Commons');
  if (file.sha256 && hash('sha256', buffer) !== file.sha256) throw new Error('SHA-256 không khớp với lần tải đã khóa');
  if (!SIGNATURES[extension]?.(buffer)) throw new Error(`nội dung không phải ${extension}`);
  if (mime.startsWith('image/') && extension !== 'svg') {
    const { width, height } = await sharp(buffer).metadata();
    if (width !== file.width || height !== file.height) throw new Error(`kích thước ${width}x${height} khác ${file.width}x${file.height}`);
  }
}

async function download(id, entry) {
  const extension = EXTENSIONS[entry.mime];
  if (!extension) throw new Error(`chưa hỗ trợ ${entry.mime}`);
  const target = path.join(originalsDir, `${id}.${extension}`);
  try {
    const existing = await readFile(target);
    if (entry.file.sha256 === hash('sha256', existing)) return 'đã có';
    if (entry.sha1 === hash('sha1', existing)) {
      const { originalUrl: url, width, height } = entry;
      entry.file = { url, width, height, sha256: hash('sha256', existing) };
      return 'đã có bản gốc';
    }
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  const response = await request(entry.file.url, { timeoutMs: 180_000 });
  const buffer = Buffer.from(await response.arrayBuffer());
  await verify(extension, buffer, entry);
  entry.file.sha256 = hash('sha256', buffer);
  await writeFile(`${target}.part`, buffer);
  await rename(`${target}.part`, target);
  return `${(buffer.length / 1_048_576).toFixed(1)} MB`;
}

const only = new Set(process.argv.slice(2));
const catalog = await readJson(catalogFile);
const lock = await readJson(lockFile, {});
const items = catalog.items.filter((item) => only.size === 0 || only.has(item.id));
await mkdir(originalsDir, { recursive: true });

const missing = items.filter((item) => lock[item.id]?.title !== item.title || !lock[item.id].file);
if (missing.length > 0) {
  const infos = await lookup(missing.map((item) => item.title));
  for (const item of missing) {
    const info = infos.get(item.title);
    if (!info) {
      console.warn(`! ${item.id}: Commons không có "${item.title}"`);
      continue;
    }
    lock[item.id] = describe(item, info);
  }
}

let failures = 0;
await mapLimit(items, CONCURRENCY, async (item) => {
  const entry = lock[item.id];
  if (!entry) {
    failures += 1;
    return;
  }
  if (entry.license !== item.license) {
    failures += 1;
    console.warn(`! ${item.id}: giấy phép trên Commons là "${entry.license}", danh mục ghi "${item.license}". Kiểm tra lại trước khi dùng.`);
    return;
  }
  try {
    const result = await download(item.id, entry);
    console.log(`  ${item.id}: ${entry.file.width}x${entry.file.height}, ${result}`);
  } catch (error) {
    failures += 1;
    console.warn(`! ${item.id}: ${error.message}. Các cảnh khác vẫn dùng được bản đã dựng sẵn.`);
  }
});

const known = new Set(catalog.items.map((item) => item.id));
const sorted = Object.fromEntries(Object.entries(lock).filter(([id]) => known.has(id)).sort(([a], [b]) => a.localeCompare(b)));
await writeFile(lockFile, `${JSON.stringify(sorted, null, 2)}\n`);
console.log(`${items.length - failures}/${items.length} nguồn sẵn sàng trong ${relative(originalsDir)}`);
if (failures > 0) process.exitCode = 1;
