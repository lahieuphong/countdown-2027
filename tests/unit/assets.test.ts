import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import credits from '../../src/data/credits.json';
import cutouts from '../../src/data/cutouts.json';
import plates from '../../src/data/plates.json';
import { SCENES } from '../../src/timeline/timeline';

const root = path.resolve(import.meta.dirname, '../..');
const read = <T>(file: string): T => JSON.parse(readFileSync(path.join(root, file), 'utf8')) as T;
interface Source {
  readonly id: string;
  readonly title: string;
  readonly license: string;
  readonly scenes: readonly string[];
}
interface Lock {
  readonly title: string;
  readonly author: string;
  readonly license: string;
  readonly page: string;
}
const catalog = read<{ items: Source[] }>('assets/catalog.json').items;
const lock = read<Record<string, Lock>>('assets/sources.lock.json');
const media = new Set(readdirSync(path.join(root, 'public/media')));
const FREE = /^(Public domain|CC0|CC BY(-SA)? \d\.\d)/;

describe('tư liệu', () => {
  it('mọi tệp được nhắc tới đều có, và không có tệp thừa', () => {
    const used = new Set([
      ...plates.flatMap(({ files, poster, mask }) => [...files.map(({ src }) => src), poster, ...(mask ? [mask] : [])]),
      ...Object.values(cutouts).map(({ src }) => src),
      ...['canh-dao.webp', 'chim-lac.webp', 'trong-gi.webp', 'trong-hoa-van-1024.webp', 'trong-hoa-van-2048.webp'],
    ]);
    expect([...used].filter((name) => !media.has(name))).toEqual([]);
    expect([...media].filter((name) => !used.has(name))).toEqual([]);
  });

  it('cảnh nào cũng có ảnh nền và có nguồn', () => {
    for (const { id } of SCENES) {
      expect(plates.some(({ scenes }) => scenes.includes(id)), `cảnh ${id} thiếu ảnh nền`).toBe(true);
      expect(catalog.some(({ scenes }) => scenes.includes(id)), `cảnh ${id} thiếu nguồn`).toBe(true);
    }
  });

  it('nguồn nào cũng ghi tác giả, trang gốc và giấy phép tự do', () => {
    expect(Object.keys(lock).sort()).toEqual(catalog.map(({ id }) => id).sort());
    for (const { id, title, license } of catalog) {
      const source = lock[id] as Lock;
      expect(source.title).toBe(title);
      expect(source.license).toBe(license);
      expect(license).toMatch(FREE);
      expect(source.author.length).toBeGreaterThan(1);
      expect(credits.some(({ page }) => page === source.page), `${id} chưa có trong hộp nguồn tư liệu`).toBe(true);
    }
    expect(credits).toHaveLength(catalog.length);
  });
});
