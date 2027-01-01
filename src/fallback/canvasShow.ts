import '@fontsource/lora/vietnamese-500.css';
import '@fontsource/lora/latin-500.css';
import type { Show } from '../app/show';
import { SHOW } from '../config';
import plates from '../data/plates.json';
import { mediaUrl } from '../engine/plateAssets';
import { Random } from '../engine/random';
import { createView, type View } from '../engine/view';
import { sampleDigits, type DigitPoint } from '../fx/digitPoints';
import { anchorFor } from '../scenes/anchors';
import { easeOutCubic, smoothRamp } from '../timeline/easing';
import { DURATION_SEC, MIDNIGHT_SEC, sceneIndexAt, SCENES, type SceneSpec } from '../timeline/timeline';
import { drumFace } from './drumFace';

const FADE_SEC = 0.5;
const GRAINS = 760;
const RAYS = 44;
const TAU = Math.PI * 2;
const DRUM_PATTERN = 'trong-hoa-van-1024.webp';

/** Màu hạt của chữ số và độ tối phủ lên ảnh, để ảnh ban ngày hợp với cảnh đêm. */
const LOOK: Record<string, { readonly color?: string; readonly shade: number }> = {
  intro: { shade: 0.45 },
  10: { color: '#ffd3e2', shade: 0.05 },
  9: { color: '#ffe9b8', shade: 0.35 },
  8: { color: '#ffe2a0', shade: 0.25 },
  7: { color: '#ff9d98', shade: 0.35 },
  6: { color: '#ffb35c', shade: 0 },
  5: { color: '#ffc4da', shade: 0 },
  4: { color: '#d5ffd9', shade: 0.72 },
  3: { color: '#ffffff', shade: 0.6 },
  2: { color: '#ffc06a', shade: 0.7 },
  1: { color: '#ffd9f2', shade: 0 },
  zero: { color: '#ffffff', shade: 0.7 },
  burst: { shade: 0.45 },
  'fw-hcm': { shade: 0.45 },
  'fw-ct': { shade: 0.72 },
  'fw-dt': { shade: 0.72 },
  map: { shade: 0.8 },
  closing: { shade: 0.8 },
};
const SHELL_COLORS = ['#ffd27a', '#ff8fb2', '#a9c6ff', '#fff4dd', '#c39bff', '#8ff0d0'] as const;

/** Mặt trống trên khung hình: tâm theo khung, bán kính theo cạnh ngắn, độ bẹt do nhìn nghiêng. */
interface DrumPose {
  readonly y: number;
  readonly radius: number;
  readonly tilt: number;
  readonly alpha: number;
}

/** Trống mở đầu phim, đứng thay cho bản đồ rồi lùi ra sau lời chúc. */
function drumPose({ id, startSec }: SceneSpec, t: number): DrumPose | null {
  const s = t - startSec;
  switch (id) {
    case 'intro':
      return { y: 0.6, radius: 1.5 - 0.74 * smoothRamp(0, 3, s), tilt: 0.62, alpha: smoothRamp(0, 1.2, s) * (1 - smoothRamp(6, 7.4, s)) };
    case 'map': {
      const grown = smoothRamp(0.8, 3.2, s);
      return { y: 0.5, radius: 0.4 * grown, tilt: 1, alpha: grown };
    }
    case 'closing': {
      const back = smoothRamp(0, 1.8, s);
      return { y: 0.5, radius: 0.4 + 0.16 * back, tilt: 1, alpha: 1 - 0.68 * back };
    }
    default:
      return null;
  }
}

interface Burst {
  readonly at: number;
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly color: string;
}

/** Một cảnh có thể dùng nhiều ảnh; ảnh khai báo sau cùng là ảnh có chữ số. */
const plateOf = (scene: SceneSpec): (typeof plates)[number] | undefined => plates.findLast(({ scenes }) => scenes.includes(scene.id));

/** Bản dự phòng khi máy không có WebGL2 hoặc card đồ họa: ảnh thật của từng cảnh, chữ số và pháo vẽ bằng Canvas 2D. */
export class CanvasShow implements Show {
  private readonly pen: CanvasRenderingContext2D;
  private readonly images = new Map<string, HTMLImageElement>();
  private readonly digits = new Map<string, readonly DigitPoint[]>();
  private readonly scatter = new Random(2027).seeds(GRAINS);
  private readonly bursts = planBursts();
  private drum: HTMLCanvasElement | null = null;
  /** Phông của lời chúc đã tải xong, hoặc tải hỏng và đành dùng phông có sẵn trong máy. */
  private lettered = false;
  private view: View = createView(16, 9);

  constructor(private readonly canvas: HTMLCanvasElement) {
    const pen = canvas.getContext('2d', { alpha: false });
    if (!pen) throw new Error('Trình duyệt không hỗ trợ Canvas');
    this.pen = pen;
    const settle = (): void => {
      this.lettered = true;
    };
    document.fonts.load('500 1px Lora', SHOW.greeting).then(settle, settle);
  }

  resize(cssWidth: number, cssHeight: number, pixelRatio: number, calm: boolean): void {
    const ratio = Math.min(pixelRatio, 1.5, 1920 / Math.max(cssWidth, cssHeight, 1));
    this.canvas.width = Math.max(1, Math.round(cssWidth * ratio));
    this.canvas.height = Math.max(1, Math.round(cssHeight * ratio));
    this.view = createView(this.canvas.width, this.canvas.height, calm);
  }

  prepare(t: number): boolean {
    const index = sceneIndexAt(t);
    for (const scene of SCENES.slice(index, index + 3)) this.poster(scene);
    return this.loadAt(t);
  }

  loadAt(t: number): boolean {
    const shown = this.poster(SCENES[sceneIndexAt(t)] as SceneSpec);
    return this.lettered && this.picture(DRUM_PATTERN).complete && (shown?.complete ?? true);
  }

  adapt(): void {}

  renderAt(t: number): void {
    const { pen, canvas } = this;
    const index = sceneIndexAt(t);
    const scene = SCENES[index] as SceneSpec;
    pen.globalAlpha = 1;
    pen.fillStyle = '#050807';
    pen.fillRect(0, 0, canvas.width, canvas.height);
    const entering = smoothRamp(scene.startSec, scene.startSec + FADE_SEC, t);
    const before = SCENES[index - 1];
    if (before && entering < 1) this.drawPhoto(before, t, 1);
    this.drawPhoto(scene, t, before ? entering : 1);
    this.drawDrum(drumPose(scene, t), t);
    pen.globalCompositeOperation = 'lighter';
    if (t >= MIDNIGHT_SEC) this.drawFireworks(t);
    pen.globalCompositeOperation = 'source-over';
    if (scene.holdSec) this.drawDigit(scene, t);
    if (scene.id === 'closing') this.drawGreeting(t - scene.startSec);
    pen.globalAlpha = 1;
  }

  private poster(scene: SceneSpec): HTMLImageElement | undefined {
    const plate = plateOf(scene);
    return plate && this.picture(plate.poster);
  }

  private picture(file: string): HTMLImageElement {
    let image = this.images.get(file);
    if (!image) {
      image = new Image();
      image.src = mediaUrl(file);
      // Giải mã từ lúc nạp trước để khung hình đầu của cảnh không phải chờ.
      image.decode().catch(() => undefined);
      this.images.set(file, image);
    }
    return image;
  }

  /** Ảnh phủ kín khung, tiến chậm về phía điểm nhìn chính. */
  private drawPhoto(scene: SceneSpec, t: number, alpha: number): void {
    const image = this.poster(scene);
    if (!image?.naturalWidth || alpha <= 0) return;
    const { pen, canvas, view } = this;
    const [fx, fy] = plateOf(scene)?.focus as [number, number];
    const progress = (t - scene.startSec) / (scene.endSec - scene.startSec);
    const scale = Math.max(canvas.width / image.naturalWidth, canvas.height / image.naturalHeight) * (view.calm ? 1.02 : 1.04 + 0.08 * progress);
    const width = image.naturalWidth * scale;
    const height = image.naturalHeight * scale;
    pen.globalAlpha = alpha;
    pen.drawImage(image, (canvas.width - width) * fx, (canvas.height - height) * fy, width, height);
    pen.globalAlpha = alpha * (LOOK[scene.id]?.shade ?? 0);
    pen.fillStyle = '#060c1e';
    pen.fillRect(0, 0, canvas.width, canvas.height);
  }

  private drawDrum(pose: DrumPose | null, t: number): void {
    if (!pose || pose.alpha <= 0) return;
    const { pen, canvas, view } = this;
    const pattern = this.picture(DRUM_PATTERN);
    if (!this.drum && pattern.complete && pattern.naturalWidth) this.drum = drumFace(pattern);
    if (!this.drum) return;
    const radius = pose.radius * Math.min(canvas.width, canvas.height);
    pen.save();
    pen.globalAlpha = pose.alpha;
    pen.translate(canvas.width / 2, pose.y * canvas.height);
    pen.scale(1, pose.tilt);
    if (!view.calm) pen.rotate(t * 0.02);
    pen.drawImage(this.drum, -radius, -radius, radius * 2, radius * 2);
    pen.restore();
  }

  private drawDigit(scene: SceneSpec, t: number): void {
    const { pen, canvas, view, scatter } = this;
    const [from, to] = scene.holdSec as readonly [number, number];
    const text = String(scene.digit ?? 0);
    let points = this.digits.get(text);
    if (!points) {
      points = sampleDigits(text, GRAINS, new Random(7), { halfWidth: 0.085, spacing: 0.17 });
      this.digits.set(text, points);
    }
    const [cx, cy, size] = anchorFor(scene.id, view);
    const height = size * canvas.height;
    const lead = Math.min(2, from - scene.startSec - 0.2);
    const leave = smoothRamp(to, scene.endSec, t);
    pen.fillStyle = LOOK[scene.id]?.color ?? '#ffffff';
    points.forEach(({ x, y }, i) => {
      const [a = 0, b = 0, c = 0, d = 0] = scatter.subarray(i * 4, i * 4 + 4);
      const arrive = easeOutCubic((t - from + lead * (1 - 0.4 * a)) / (lead * 0.6));
      const loose = (1 - arrive) * 1.6 + leave * leave * 1.8;
      const px = cx * canvas.width + (x + (b - 0.5) * loose + Math.sin(t * 1.6 + a * TAU) * 0.004) * height;
      const py = cy * canvas.height - (y + (c - 0.5) * loose - (1 - arrive) * 0.5 + Math.cos(t * 1.4 + b * TAU) * 0.004) * height;
      pen.globalAlpha = arrive * (1 - leave) * (0.6 + 0.4 * Math.sin(t * 5 + d * 40));
      pen.beginPath();
      pen.arc(px, py, height * (0.007 + 0.009 * d), 0, TAU);
      pen.fill();
    });
  }

  private drawFireworks(t: number): void {
    const { pen, canvas } = this;
    pen.lineCap = 'round';
    for (const { at, x, y, radius, color } of this.bursts) {
      const age = t - at;
      if (age <= 0 || age > 2.4) continue;
      const reach = easeOutCubic(age / 1.5) * radius * Math.min(canvas.width, canvas.height);
      const fall = age * age * 0.03 * canvas.height;
      pen.globalAlpha = Math.min(1, 1.6 * (1 - age / 2.4));
      pen.strokeStyle = color;
      pen.lineWidth = Math.max(1, canvas.height * 0.0022);
      pen.beginPath();
      for (let i = 0; i < RAYS; i += 1) {
        const angle = (i / RAYS) * TAU;
        const far = reach * (i % 2 ? 1 : 0.62);
        const near = far * Math.min(0.94, 0.45 + age * 0.4);
        pen.moveTo(x * canvas.width + Math.cos(angle) * near, y * canvas.height + Math.sin(angle) * near + fall);
        pen.lineTo(x * canvas.width + Math.cos(angle) * far, y * canvas.height + Math.sin(angle) * far + fall);
      }
      pen.stroke();
    }
  }

  private drawGreeting(age: number): void {
    const { pen, canvas, view } = this;
    const unit = view.portrait ? canvas.width / 9 : Math.min(canvas.height, (canvas.width * 9) / 16) / 8;
    const middle = canvas.height * (view.portrait ? 0.46 : 0.5);
    pen.textAlign = 'center';
    pen.shadowColor = 'rgb(0 0 0 / 0.7)';
    pen.shadowBlur = unit * 0.5;
    pen.globalAlpha = smoothRamp(0.6, 1.8, age);
    pen.fillStyle = '#f6eedc';
    pen.font = `500 ${unit * 0.78}px Lora, serif`;
    pen.fillText(SHOW.greeting, canvas.width / 2, middle);
    pen.globalAlpha = smoothRamp(1.6, 2.8, age);
    pen.fillStyle = '#e9c88a';
    pen.font = `500 ${unit * 2.3}px Lora, serif`;
    pen.fillText(String(SHOW.year), canvas.width / 2, middle + unit * 2.2);
    pen.shadowBlur = 0;
  }
}

/** Lịch pháo cố định cho từng giây, dày ở màn pháo và thưa dần ở phần kết. */
function planBursts(): readonly Burst[] {
  const random = new Random(84);
  const bursts: Burst[] = [];
  for (let at: number = MIDNIGHT_SEC; at < DURATION_SEC; at += at < 118 ? 0.42 : 1.3) {
    bursts.push({ at, x: random.range(0.1, 0.9), y: random.range(0.08, 0.38), radius: random.range(0.12, 0.26), color: random.pick(SHELL_COLORS) });
  }
  return bursts;
}
