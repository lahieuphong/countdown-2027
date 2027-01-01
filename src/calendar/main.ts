import '@fontsource/be-vietnam-pro/vietnamese-400.css';
import '@fontsource/be-vietnam-pro/vietnamese-500.css';
import '@fontsource/be-vietnam-pro/latin-400.css';
import '@fontsource/be-vietnam-pro/latin-500.css';
import '@fontsource/phudu/vietnamese-800.css';
import '@fontsource/phudu/latin-800.css';
import '../base.css';
import './calendar.css';
import { createShow } from '../app/createShow';
import { createCredits } from '../app/credits';
import { element } from '../app/element';
import { Projector } from './projector';
import { Reel } from './reel';

const credits = createCredits();
const openCredits = element('open-credits');
openCredits.addEventListener('click', () => credits.showModal());
openCredits.hidden = false;

const reel = new Reel(element('reel'), element('rail'));
const screen = document.createElement('canvas');
// Không tải được bộ vẽ thì trang vẫn cuộn và đọc được, chỉ thiếu hình trong khung ảnh.
createShow(screen).then((show) => new Projector(show, screen, reel).run(), console.error);
