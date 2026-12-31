import credits from '../data/credits.json';

/** Dựng danh sách nguồn khi người xem mở, không tốn công lúc phim chạy. */
export function renderCredits(list: HTMLElement): void {
  if (list.childElementCount > 0) return;
  for (const { title, author, license, licenseUrl, page, changes } of credits) {
    const item = document.createElement('li');
    item.append(link(page, title), ` — ${author}`);
    const note = document.createElement('small');
    note.append(link(licenseUrl, license), ` · ${changes}`);
    item.append(note);
    list.append(item);
  }
}

function link(href: string, text: string): HTMLAnchorElement {
  const anchor = document.createElement('a');
  anchor.href = href;
  anchor.textContent = text;
  anchor.target = '_blank';
  anchor.rel = 'noreferrer';
  return anchor;
}
