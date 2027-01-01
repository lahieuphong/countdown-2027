import { SHOW } from '../config.ts';
import credits from '../data/credits.json' with { type: 'json' };
import { PANELS, type Panel, type PanelKind } from './content.ts';
import { leafDate } from './dates.ts';

/*
 * HTML của bản lịch, dựng lúc build nên trang có sẵn đủ chữ trước khi JavaScript tải xong. Tệp này và những
 * tệp nó cần được nạp cùng vite.config.ts, nên lệnh import trong đó phải ghi đủ đuôi tệp như Node đòi hỏi.
 */

const PICTURE = '<div class="picture"><canvas width="0" aria-hidden="true"></canvas></div>';

const ARROW = '<svg class="cue" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20V4M5 11l7-7 7 7"/></svg>';

const escapeHtml = (text: string): string => text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

function sourceLine({ photos = [] }: Panel): string {
  const authors = photos.map((title) => {
    const credit = credits.find((item) => item.title === title);
    if (!credit) throw new Error(`Không có ảnh "${title}" trong credits.json`);
    return `<a href="${escapeHtml(credit.page)}" target="_blank" rel="noreferrer">${escapeHtml(credit.author)}</a> (${escapeHtml(credit.license)})`;
  });
  return `<p class="source">Ảnh: ${authors.join(', ')}</p>`;
}

function dateBlock(daysLeft: number): string {
  const { iso, day, month, year, weekday, lunarDay, lunarMonth, dayName, yearName } = leafDate(daysLeft);
  return `<time class="date" datetime="${iso}">
    <span class="date__month"><span>Tháng ${month}</span> <span>${year}</span></span>
    <span class="date__day">${day}</span>
    <span class="date__weekday">${weekday}</span>
    <span class="date__lunar">${lunarDay} tháng ${lunarMonth} âm lịch</span>
    <span class="date__lunar"><span>Ngày ${dayName},</span> <span>năm ${yearName}</span></span>
  </time>`;
}

const leaf = (look: string, text: string): string => `<article class="leaf leaf--${look}"><div class="leaf__paper">${PICTURE}${text}</div></article>`;

/** Phần bên trong của từng kiểu tờ. */
const INSIDE: Record<PanelKind, (panel: Panel) => string> = {
  cover: ({ id, title, text }) => leaf('board', `<div class="words"><h1 id="${id}-ten">${title}</h1><p>${text}</p>${ARROW}</div>`),
  leaf: (panel) => {
    const { id, title, text, daysLeft = 0 } = panel;
    return leaf(
      leafDate(daysLeft).ink,
      `<div class="day">${dateBlock(daysLeft)}<div class="place"><h2 id="${id}-ten">${title}</h2><p>${text}</p>
      <p class="place__left">Còn ${daysLeft} ngày nữa là sang năm ${SHOW.year}.</p>${sourceLine(panel)}</div></div>`,
    );
  },
  // Tường và tấm bìa lưng nằm dưới mọi tờ lịch, và cùng cuốn lên khi qua giao thừa.
  board: ({ id, title, text }) => `<div class="wall"></div>
    <header class="back"><p class="brand">Việt Nam ${SHOW.year - 1}</p><a href="./">Xem bản phim</a></header>
    <div class="stack"></div>
    ${leaf('board', `<div class="words"><h2 id="${id}-ten">${title}</h2><p>${text}</p>${ARROW}</div>`)}`,
  sky: (panel) => `${PICTURE}<div class="caption"><h2 id="${panel.id}-ten">${panel.title}</h2><p>${panel.text}</p>${sourceLine(panel)}</div>`,
  card: ({ id, title }) => `${PICTURE}<h2 class="visually-hidden" id="${id}-ten">${title}</h2>`,
};

export const panelsHtml = (): string =>
  PANELS.map((panel, index) => {
    const { id, kind, film, tone } = panel;
    const clip = (['from', 'to', 'speed'] as const).map((name) => `data-${name}="${film[name].toFixed(2)}"`);
    return `<section class="panel panel--${kind}" data-kind="${kind}" ${clip.join(' ')} style="--n: ${index}; --tone: ${tone}" aria-labelledby="${id}-ten">
  <span class="panel__mark" id="${id}"></span>
  <div class="sheet">${INSIDE[kind](panel)}</div>
</section>`;
  }).join('\n');

/** Ký hiệu trên thước của những tờ không có số ngày còn lại. */
const RAIL_MARK: Partial<Record<PanelKind, string>> = { cover: 'Bìa', sky: '•', card: String(SHOW.year) };

/** Thước bên phải: số ngày còn lại, rồi một chấm cho mỗi màn pháo và năm mới ở cuối. */
export const railHtml = (): string =>
  PANELS.map(({ id, kind, title, daysLeft }) => {
    const label = daysLeft ? `Còn ${daysLeft} ngày: ${title}` : title;
    return `<li><a href="#${id}" aria-label="${label}">${daysLeft ?? RAIL_MARK[kind]}</a></li>`;
  }).join('');

/** Tờ đầu tiên của cuốn lịch mới ở cuối trang. */
export const firstLeafHtml = (): string => dateBlock(0);
