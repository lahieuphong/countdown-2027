import { SHOW } from '../config.ts';
import { clamp, lerp } from '../timeline/easing.ts';
import { sceneById } from '../timeline/timeline.ts';
import type { Clip } from './playhead';

/**
 * cover: bìa lịch; leaf: một ngày trong tháng 12; board: tấm bìa lưng sau tờ cuối;
 * sky: pháo hoa trọn màn hình; card: thiệp chúc.
 */
export type PanelKind = 'cover' | 'leaf' | 'board' | 'sky' | 'card';

export interface Panel {
  /** Tên trong địa chỉ trang, ví dụ lich.html#ha-long. */
  readonly id: string;
  readonly kind: PanelKind;
  readonly title: string;
  readonly text: string;
  /** Đoạn phim chạy trong khung ảnh, rồi dừng ở giây cuối đoạn. */
  readonly film: Clip;
  /** Tên trong credits.json của các ảnh nền, để ghi nguồn ngay trên tờ. */
  readonly photos?: readonly string[];
  /** Màu của cảnh, làm nền tạm cho khung ảnh khi chưa có hình. */
  readonly tone: string;
  /** Số ngày còn lại tới năm mới, chỉ có ở tờ lịch. */
  readonly daysLeft?: number;
}

type Words = Pick<Panel, 'id' | 'text' | 'photos' | 'tone'>;

/** Đầu cảnh phim còn đang hòa với cảnh trước, nên bỏ qua chừng này giây. */
const LEAD_SEC = 0.5;
/** Chữ số phải thành hình trong chừng này giây thật, trước khi người xem muốn cuộn tiếp. */
const LEAF_SEC = 3.2;
const CLOSING_SEC = sceneById('closing').startSec;

/** Tờ lịch chạy từ đầu cảnh tới lúc chữ số đã thành hình và còn đứng yên. */
function digitPanel(sceneId: string, kind: 'leaf' | 'board', words: Words): Panel {
  const { title, startSec, holdSec, digit } = sceneById(sceneId);
  if (!holdSec) throw new Error(`Cảnh "${sceneId}" không có chữ số`);
  const from = startSec + LEAD_SEC;
  const to = lerp(...holdSec, 0.4);
  return { kind, title, daysLeft: digit, film: { from, to, speed: clamp((to - from) / LEAF_SEC, 0.5, 2) }, ...words };
}

function skyPanel(sceneId: string, words: Words, from = sceneById(sceneId).startSec + LEAD_SEC): Panel {
  const { title, endSec } = sceneById(sceneId);
  return { kind: 'sky', title, film: { from, to: endSec - 0.6, speed: 1 }, ...words };
}

/** Các tờ của bản lịch, theo đúng thứ tự cuộn. */
export const PANELS: readonly Panel[] = [
  {
    id: 'bia',
    kind: 'cover',
    // Dấu cách không ngắt giữ “tờ lịch” và “cuối năm” khỏi bị tách làm hai dòng.
    title: 'Mười tờ\u00a0lịch cuối\u00a0năm',
    text: 'Cuộn chuột hoặc vuốt lên để xé từng tờ, từ 22 tháng 12 tới giao thừa.',
    film: { from: 2.6, to: 5.6, speed: 1 },
    tone: '#5b3430',
  },
  digitPanel('10', 'leaf', {
    id: 'mu-cang-chai',
    text: 'Cánh đào từ hai sườn núi bay về, tụ thành số 10 trên ruộng bậc thang.',
    photos: ['Ruộng bậc thang thung lũng Lìm Mông, Mù Cang Chải'],
    tone: '#6f8f4f',
  }),
  digitPanel('9', 'leaf', {
    id: 'ha-noi',
    text: 'Hai luồng sáng quấn quanh Tháp Rùa rồi viết số 9 lên trời chiều Hồ Gươm.',
    photos: ['Tháp Rùa, hồ Hoàn Kiếm'],
    tone: '#8a7fb0',
  }),
  digitPanel('8', 'leaf', {
    id: 'ha-long',
    text: 'Bụi vàng bốc lên từ những cánh buồm, chạy thành số 8 giữa vịnh.',
    photos: ['Thuyền buồm trên vịnh Hạ Long', 'Vịnh Hạ Long nhìn từ trên cao'],
    tone: '#4f8289',
  }),
  digitPanel('7', 'leaf', {
    id: 'hue',
    text: 'Hoa đăng rời mặt sông Hương, xếp thành số 7 bên thuyền rồng.',
    photos: ['Hoàng hôn trên sông Hương, Huế'],
    tone: '#7c4593',
  }),
  digitPanel('6', 'leaf', {
    id: 'da-nang',
    text: 'Rồng phun lửa trên cầu Rồng, ngọn lửa uốn thành số 6.',
    photos: ['Cầu Rồng và sông Hàn, Đà Nẵng', 'Đầu rồng cầu Rồng, Đà Nẵng'],
    tone: '#a86a1c',
  }),
  digitPanel('5', 'leaf', {
    id: 'hoi-an',
    text: 'Số 5 sáng trên trời sông Hoài, bên dưới là thuyền đèn của đêm phố cổ.',
    photos: ['Tiệm đèn lồng ở Hội An', 'Sông Hoài về đêm, Hội An'],
    tone: '#7a5a3c',
  }),
  digitPanel('4', 'leaf', {
    id: 'an-giang',
    text: 'Đom đóm rời bờ ruộng, đậu thành số 4 giữa hàng thốt nốt.',
    photos: ['Hàng thốt nốt ở An Giang'],
    tone: '#3f5f86',
  }),
  digitPanel('3', 'leaf', {
    id: 'can-tho',
    text: 'Ánh đèn ghe chảy thành số 3 trên mặt nước chợ nổi Cái Răng.',
    photos: ['Chợ nổi Cái Răng, Cần Thơ'],
    tone: '#35507f',
  }),
  digitPanel('2', 'leaf', {
    id: 'mui-ca-mau',
    text: 'Đèn trời dâng lên từ biển, xếp thành số 2 bên trăng.',
    photos: ['Biển và rừng đước ở mũi Cà Mau', 'Biểu tượng cánh buồm mũi Cà Mau'],
    tone: '#4a6f96',
  }),
  digitPanel('1', 'leaf', {
    id: 'tp-ho-chi-minh',
    text: 'Dòng sáng quấn quanh Landmark 81, dựng thành số 1 trên đỉnh tháp.',
    photos: ['Landmark 81 nhìn từ sông Sài Gòn'],
    tone: '#63307f',
  }),
  {
    ...digitPanel('zero', 'board', {
      id: 'giao-thua',
      text: 'Tờ cuối cùng xé rồi. Cuộn tiếp để mở năm mới.',
      tone: '#6d6578',
    }),
    title: `Hết lịch ${SHOW.year - 1}`,
  },
  skyPanel(
    'fw-hcm',
    {
      id: 'phao-hoa',
      text: 'Đúng 0 giờ, trống bừng sáng và pháo hoa nở trên sông Sài Gòn.',
      photos: ['TP. Hồ Chí Minh giờ xanh bên sông Sài Gòn'],
      tone: '#1b2442',
    },
    sceneById('burst').startSec,
  ),
  skyPanel('fw-ct', {
    id: 'phao-hoa-can-tho',
    text: 'Pháo quạt bắn dọc bờ, bóng cầu Cần Thơ run trên sông Hậu.',
    photos: ['Cầu Cần Thơ trên sông Hậu'],
    tone: '#2d2c33',
  }),
  skyPanel('fw-dt', {
    id: 'phao-hoa-dong-thap',
    text: 'Pháo hoa xếp cánh như một đóa sen, nở trên đầm sen thật.',
    photos: ['Đầm sen ở Đồng Tháp'],
    tone: '#2c2c40',
  }),
  skyPanel('fw-dl', {
    id: 'phao-hoa-da-lat',
    text: 'Pháo tím và bạc soi xuống hồ Xuân Hương.',
    photos: ['Hồ Xuân Hương và Đồi Cù về đêm, Đà Lạt'],
    tone: '#221c35',
  }),
  skyPanel('fw-dn', {
    id: 'phao-hoa-da-nang',
    text: 'Cầu Rồng phun lửa đón năm mới, hai bờ sông Hàn rực màu.',
    photos: ['Cầu Rồng về đêm, Đà Nẵng'],
    tone: '#2a1a2c',
  }),
  skyPanel('fw-hn', {
    id: 'phao-hoa-ha-noi',
    text: 'Chùm pháo lớn nhất đêm nở trên Hồ Gươm, phía sau Tháp Rùa.',
    photos: ['Tháp Rùa và cầu Thê Húc về đêm, Hà Nội'],
    tone: '#1d1a26',
  }),
  {
    id: 'chuc-mung-nam-moi',
    kind: 'card',
    title: `${SHOW.greeting} ${SHOW.year}`,
    text: '',
    film: { from: CLOSING_SEC - 0.9, to: CLOSING_SEC + 6.5, speed: 1.2 },
    tone: '#0c1722',
  },
];
