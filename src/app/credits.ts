import credits from '../data/credits.json';
import { setIcon } from './icons';

/** Hộp “Nguồn tư liệu”, dùng chung cho bản phim và bản lịch. */
export function createCredits(): HTMLDialogElement {
  const dialog = document.createElement('dialog');
  dialog.className = 'credits';
  dialog.id = 'credits';
  dialog.setAttribute('aria-labelledby', 'credits-title');
  dialog.innerHTML = `
    <header class="credits__header">
      <h2 id="credits-title">Nguồn tư liệu</h2>
      <button class="icon-button" type="button" aria-label="Đóng"></button>
    </header>
    <p>Ảnh thuộc về các tác giả dưới đây, được dùng theo giấy phép ghi kèm và đã qua chỉnh sửa. Chữ số, pháo hoa, ánh sáng và chuyển động máy quay được lập trình.</p>
    <ul class="credits__list"></ul>`;
  const [close] = dialog.getElementsByTagName('button');
  const [list] = dialog.getElementsByTagName('ul');
  if (close) setIcon(close, 'close');
  list?.append(...credits.map(creditItem));
  dialog.addEventListener('click', ({ target }) => {
    if (target === dialog || (target as Element).closest('button')) dialog.close();
  });
  document.body.append(dialog);
  return dialog;
}

function creditItem({ title, author, license, licenseUrl, page, changes }: (typeof credits)[number]): HTMLLIElement {
  const item = document.createElement('li');
  const note = document.createElement('small');
  note.append(link(licenseUrl, license), ` · ${changes}`);
  item.append(link(page, title), ` — ${author}`, note);
  return item;
}

function link(href: string, text: string): HTMLAnchorElement {
  const anchor = document.createElement('a');
  anchor.href = href;
  anchor.textContent = text;
  anchor.target = '_blank';
  anchor.rel = 'noreferrer';
  return anchor;
}
