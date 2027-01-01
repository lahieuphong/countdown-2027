// Ghi nguồn tư liệu cho hộp "Nguồn tư liệu" trong ứng dụng và cho CREDITS.md, từ cùng một danh mục.
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { catalogFile, dataDir, lockFile, root } from '../lib/paths.mjs';

const readJson = async (file) => JSON.parse(await readFile(file, 'utf8'));

export async function buildCredits() {
  const [{ items }, lock, { scenes }] = await Promise.all([readJson(catalogFile), readJson(lockFile), readJson(path.join(dataDir, 'timeline.json'))]);
  const unknown = items.filter(({ id }) => !lock[id]);
  if (unknown.length > 0) throw new Error(`chưa có thông tin nguồn của ${unknown.map(({ id }) => id).join(', ')}`);
  const order = new Map(scenes.map(({ id }, index) => [id, index]));
  const label = (id) => {
    const { title, digit } = scenes[order.get(id)];
    if (digit !== undefined) return `${title} (số ${digit})`;
    return id.startsWith('fw-') ? `${title} (pháo hoa)` : title;
  };
  const credits = items.map(({ id, name, scenes: used, changes }) => {
    const { author, license, licenseUrl, page, width, height } = lock[id];
    return {
      name,
      author,
      license,
      licenseUrl: licenseUrl.replace(/^http:/, 'https:'),
      page,
      changes,
      size: `${width}×${height}`,
      scenes: used.map(label),
    };
  });

  const shown = credits.map(({ name, author, license, licenseUrl, page, changes }) => ({ title: name, author, license, licenseUrl, page, changes }));
  await writeFile(path.join(dataDir, 'credits.json'), `${JSON.stringify(shown, null, 1)}\n`);
  await writeFile(path.join(root, 'CREDITS.md'), markdown(credits));
  return true;
}

const row = ({ name, author, license, licenseUrl, page, changes, size, scenes }) =>
  `| [${name}](${page}) | ${author} | [${license}](${licenseUrl}) | ${size} | ${scenes.join(', ')} | ${changes} |`;

const markdown = (credits) => `# Nguồn tư liệu

<!-- Tệp này do \`pnpm assets:build credits\` sinh ra từ assets/catalog.json. Sửa danh mục rồi chạy lại lệnh. -->

Cảnh nền, hoa, trăng, đèn hoa đăng và tượng đài là ảnh chụp thật; hoa văn mặt trống là bản vẽ nét phạm vi công cộng. Tất cả do các tác giả dưới đây công bố trên Wikimedia Commons, không có tư liệu do AI tạo ra.
Các tệp trong \`public/media\` là bản đã chỉnh sửa. Bản chỉnh sửa từ nguồn CC BY-SA được phát hành lại theo đúng giấy phép CC BY-SA của nguồn đó.

| Tư liệu | Tác giả | Giấy phép | Ảnh gốc | Dùng ở cảnh | Đã chỉnh sửa |
| --- | --- | --- | --- | --- | --- |
${credits.map(row).join('\n')}

## Phông chữ

- [Be Vietnam Pro](https://github.com/bettergui/BeVietnamPro), [Lora](https://github.com/cyrealtype/Lora-Cyrillic) và [Phudu](https://github.com/duongtrtype/DTPhudu), giấy phép [SIL Open Font License 1.1](https://openfontlicense.org), đóng gói qua Fontsource.

## Phần do dự án tự lập trình

Chữ số, pháo hoa, lửa, đèn trời, khói, sao, chuyển động máy quay, chuyển cảnh và ánh sáng được tính bằng mã nguồn trong \`src/\`. Phim không có âm thanh.
`;
