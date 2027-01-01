/** Tờ dưới được tính là đang xem khi mốc của nó còn cách mép trên chừng này phần màn hình. */
const ARRIVAL = 0.6;
/** Số tờ trước và sau tờ đang xem phải có sẵn, để cuộn tới là thấy ngay. */
const BEHIND = 1;
const AHEAD = 2;

/** Theo dõi thanh cuộn: tờ nào đang được xem, tờ nào còn ở xa nên chưa cần vẽ. */
export class Reel {
  readonly panels: readonly HTMLElement[];
  private readonly marks: readonly HTMLElement[];
  private readonly links: readonly Element[];
  private readonly board: number;
  private current = -1;
  /** Quãng cuộn từ tờ đầu tới tờ cuối, và phần đã cuộn qua của quãng đó. */
  private span: number;
  private passed = 0;

  constructor(
    private readonly reel: HTMLElement,
    private readonly rail: HTMLElement,
  ) {
    this.panels = [...reel.querySelectorAll<HTMLElement>('.panel')];
    this.marks = [...reel.querySelectorAll<HTMLElement>('.panel__mark')];
    this.links = [...rail.querySelectorAll('a')];
    this.board = this.panels.findIndex((panel) => panel.dataset.kind === 'board');
    this.span = this.measure();
    for (const type of ['scroll', 'resize']) window.addEventListener(type, () => this.sync(), { passive: true });
    reel.addEventListener('focusin', ({ target }) => this.follow(target as Element));
    this.sync();
  }

  /** Thứ tự của tờ đang xem. */
  get live(): number {
    return this.current;
  }

  isFar(index: number): boolean {
    return index < this.current - BEHIND || index > this.current + AHEAD;
  }

  /** Các tờ cách nhau theo chiều cao màn hình, nên kéo cửa sổ hoặc xoay máy thì phải cuộn lại mới còn ở đúng tờ. */
  private keepPlace(): void {
    const span = this.measure();
    const top = this.passed * span;
    if (span !== this.span) window.scrollTo({ top, behavior: 'instant' });
    // Trình duyệt làm tròn vị trí cuộn. Chỉ ghi lại khi lệch hơn thế, để kéo cửa sổ hồi lâu cũng không trôi dần.
    else if (Math.abs(window.scrollY - top) > 1) this.passed = window.scrollY / span;
    this.span = span;
  }

  private measure(): number {
    return (this.marks.at(-1) as HTMLElement).offsetTop;
  }

  private sync(): void {
    this.keepPlace();
    const edge = window.innerHeight * ARRIVAL;
    const live = Math.max(0, this.marks.findLastIndex((mark) => mark.getBoundingClientRect().top < edge));
    if (live === this.current) return;
    this.links[this.current]?.removeAttribute('aria-current');
    this.links[live]?.setAttribute('aria-current', 'true');
    this.rail.dataset.kind = this.panels[live]?.dataset.kind;
    // Càng xé, tường càng tối về đêm và xấp lịch càng mỏng.
    this.reel.style.setProperty('--torn', String(Math.min(live / this.board, 1)));
    this.current = live;
    this.panels.forEach((panel, i) => {
      // Tường nhà và bìa lưng nằm trong tờ "hết lịch" nhưng lộ ra từ đầu.
      const backdrop = i === this.board && live < i;
      panel.toggleAttribute('data-far', this.isFar(i) && !backdrop);
    });
  }

  /** Các tờ nằm chồng lên nhau nên trình duyệt không tự cuộn khi phím Tab đi vào tờ bên dưới. */
  private follow(target: Element): void {
    const index = this.panels.findIndex((panel) => panel.contains(target));
    if (index !== this.current && !target.closest('.back')) this.marks[index]?.scrollIntoView();
  }
}
