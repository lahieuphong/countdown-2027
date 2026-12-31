import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { SHOW } from './src/config.ts';

/** Điền lời chúc và năm từ src/config.ts vào tiêu đề trang. */
const fillTitle: Plugin = {
  name: 'fill-title',
  transformIndexHtml: (html) => html.replaceAll('{{greeting}}', SHOW.greeting).replaceAll('{{year}}', String(SHOW.year)),
};

export default defineConfig({
  base: './',
  plugins: [fillTitle],
  build: {
    target: 'es2022',
    // Vừa đủ để nhúng hai ảnh mờ của màn mở vào CSS, các tệp khác đều lớn hơn.
    assetsInlineLimit: 1024,
  },
  test: {
    include: ['tests/unit/**/*.test.ts'],
  },
});
