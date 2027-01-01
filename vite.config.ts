import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { firstLeafHtml, panelsHtml, railHtml } from './src/calendar/markup.ts';
import { SHOW } from './src/config.ts';

/** Những chỗ `{{tên}}` trong HTML được điền lúc build. */
const SLOTS: Record<string, () => string> = {
  greeting: () => SHOW.greeting,
  year: () => String(SHOW.year),
  panels: panelsHtml,
  rail: railHtml,
  firstLeaf: firstLeafHtml,
};

const fillSlots: Plugin = {
  name: 'fill-slots',
  transformIndexHtml: (html) => html.replace(/\{\{(\w+)\}\}/g, (slot, name: string) => SLOTS[name]?.() ?? slot),
};

export default defineConfig({
  base: './',
  plugins: [fillSlots],
  build: {
    target: 'es2022',
    // Vừa đủ để nhúng hai ảnh mờ của màn mở vào CSS, các tệp khác đều lớn hơn.
    assetsInlineLimit: 1024,
    rolldownOptions: { input: ['index.html', 'lich.html'] },
  },
  test: {
    include: ['tests/unit/**/*.test.ts'],
  },
});
