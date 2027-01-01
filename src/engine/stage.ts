import { Color, LinearSRGBColorSpace, Texture, WebGLRenderer, type WebGLRenderTarget } from 'three';
import type { Show } from '../app/show';
import { AssetStore } from './assets';
import { Bloom, CompositePass, createTarget, TRANSITION_KIND, TransitionPass, type TransitionKind } from './post';
import type { FilmScene, Quality, SceneFactory } from './scene';
import { REFLECTED_LAYER, shared } from './shared';
import { createView, type View } from './view';

export interface Transition {
  readonly kind: TransitionKind;
  /** Số giây bắt đầu trước và kết thúc sau ranh giới hai cảnh. */
  readonly before: number;
  readonly after: number;
  readonly center?: readonly [number, number];
  /** Màu viền sáng của vòng mở. */
  readonly rim?: readonly [number, number, number];
}

export interface ShotSpec {
  /** Các cảnh liền nhau dùng chung một không gian thì chung khóa. */
  readonly key: string;
  readonly startSec: number;
  readonly endSec: number;
  readonly create: SceneFactory;
  /** Cách đi vào cảnh này từ cảnh trước. */
  readonly enter?: Transition;
  /** Dựng sẵn từ màn mở và giữ suốt phim, dành cho giao thừa và lời chúc. */
  readonly pinned?: boolean;
}

const HIGH: Quality = { density: 1, samples: 4, bloomLevels: 6, maxPixels: 2560 * 1440, reflectionScale: 0.5 };

/**
 * Các nấc hạ chất lượng, áp dụng lần lượt khi máy hụt nhịp. Hai nấc đầu khó nhận ra nên dùng để giữ
 * 60 hình/giây; khử răng cưa bỏ trước vì tốn nhất với card tích hợp. Hai nấc sau chỉ dành cho máy có
 * khung hình lâu hơn `slowerThan` mili giây, tức không nổi 30 hình/giây, nhờ vậy điện thoại bị ghìm ở
 * 30 hình/giây để tiết kiệm pin không mất nét vô ích.
 */
const STEPS: readonly (Partial<Quality> & { readonly slowerThan?: number })[] = [
  { samples: 0, maxPixels: 1920 * 1080 },
  { bloomLevels: 5, maxPixels: 1600 * 900 },
  { slowerThan: 36, density: 0.7, maxPixels: 1280 * 720, reflectionScale: 0.35 },
  { slowerThan: 36, density: 0.5, bloomLevels: 4, maxPixels: 960 * 540, reflectionScale: 0.25 },
];

const LOOK_AHEAD = 2;
/**
 * Lúc vừa sang cảnh là lúc máy bận nhất: vẽ hai cảnh cùng lúc, hoặc đúng khoảnh khắc giao thừa. Chờ qua
 * đoạn này mới dựng cảnh kế tiếp, nên số này phải dài hơn nửa sau của mọi phép chuyển cảnh.
 */
export const SETTLE_SEC = 0.6;
const RETIRE_MS = 3000;
/** Mỗi cảnh ghim được vẽ trước chừng này lần, hai lần liền nhau cách nhau ít nhất `WARM_MS`. */
const WARM_DRAWS = 4;
const WARM_MS = 300;
const BLACK = new Color(0, 0, 0);
const NOTHING = new Texture();

/** Bộ vẽ: dựng đúng một khung hình cho giây t bất kỳ. */
export class Stage implements Show {
  readonly renderer: WebGLRenderer;
  private readonly assets: AssetStore;
  private readonly quality: Quality = { ...HIGH };
  private readonly live = new Map<string, FilmScene>();
  /** Cảnh đã rời phim, đang chờ tới lúc xóa được an toàn. */
  private readonly retired = new Set<FilmScene>();
  /** Cảnh ghim đã dịch xong shader và số lần còn phải vẽ trước, xếp theo lượt. */
  private readonly warming = new Map<number, number>();
  private warmedMs = -Infinity;
  private readonly bloom = new Bloom();
  private readonly transition = new TransitionPass();
  private readonly composite = new CompositePass();
  private targets: Record<'a' | 'b' | 'mixed' | 'reflect' | 'draft', WebGLRenderTarget> | null = null;
  private view: View = createView(16, 9);
  private level = 0;
  private cssWidth = 16;
  private cssHeight = 9;
  private pixelRatio = 1;
  private calm = false;
  private prepared = -1;

  constructor(
    canvas: HTMLCanvasElement,
    private readonly shots: readonly ShotSpec[],
  ) {
    this.renderer = new WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
    // Hỏi lỗi shader buộc GPU phải chờ, nên chỉ bật khi phát triển.
    this.renderer.debug.checkShaderErrors = import.meta.env.DEV;
    this.renderer.autoClear = false;
    this.renderer.outputColorSpace = LinearSRGBColorSpace;
    this.renderer.setClearColor(BLACK, 1);
    this.assets = new AssetStore(this.renderer);
    // Shader này nặng mà tới lần chuyển cảnh đầu tiên mới dùng; để tới lúc đó mới dịch thì phim khựng.
    this.transition.pass.compile(this.renderer);
    canvas.addEventListener('webglcontextlost', () => this.forget());
  }

  resize(cssWidth: number, cssHeight: number, pixelRatio: number, calm: boolean): void {
    this.cssWidth = Math.max(1, cssWidth);
    this.cssHeight = Math.max(1, cssHeight);
    this.pixelRatio = Math.min(pixelRatio, 2);
    this.calm = calm;
    this.allocate();
  }

  /** Hạ nhiều nhất một nấc mỗi lần, vì cần đo lại nhịp sau từng nấc. */
  adapt(frameMs: number): void {
    const step = STEPS[this.level];
    if (!step) return;
    const { slowerThan = 0, ...change } = step;
    if (frameMs <= slowerThan) return;
    this.level += 1;
    Object.assign(this.quality, change);
    this.allocate();
  }

  private allocate(): void {
    const { maxPixels, samples, bloomLevels, reflectionScale } = this.quality;
    const wanted = this.cssWidth * this.cssHeight * this.pixelRatio ** 2;
    const ratio = this.pixelRatio * Math.min(1, Math.sqrt(maxPixels / wanted));
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(this.cssWidth, this.cssHeight, false);
    const { width, height } = this.renderer.domElement;
    this.view = createView(width, height, this.calm);
    this.freeTargets();
    this.targets = {
      a: createTarget(width, height, samples, true),
      b: createTarget(width, height, samples, true),
      mixed: createTarget(width, height),
      reflect: createTarget(width * reflectionScale, height * reflectionScale),
      draft: createTarget(16, 16, samples, true),
    };
    this.bloom.resize(width, height, bloomLevels);
    // Đổi mức khử răng cưa hoặc mất ngữ cảnh đồ họa thì trình điều khiển phải dịch lại từ đầu.
    for (const index of this.warming.keys()) this.warming.set(index, WARM_DRAWS);
  }

  /** Dựng khung hình tại giây t. Không phụ thuộc khung hình trước đó. */
  renderAt(t: number): void {
    const { targets, renderer } = this;
    if (!targets || this.lost) return;
    const index = this.shotAt(t);
    const change = this.transitionAt(t, index);
    let output: Texture;
    let glow: number;
    if (change) {
      const { from, to, progress, spec } = change;
      glow = this.draw(from, t, targets.a) * (1 - progress) + this.draw(to, t, targets.b) * progress;
      const { uniforms } = this.transition.pass;
      uniforms.uFrom.value = targets.a.texture;
      uniforms.uTo.value = targets.b.texture;
      uniforms.uProgress.value = progress;
      uniforms.uAspect.value = this.view.aspect;
      // Người xem cần giảm chuyển động chỉ thấy hai cảnh hòa vào nhau.
      uniforms.uKind.value = TRANSITION_KIND[this.view.calm ? 'melt' : spec.kind];
      const [cx, cy] = spec.center ?? [0.5, 0.5];
      uniforms.uCenter.value.set(cx, 1 - cy);
      const [x, y, z] = spec.rim ?? [0, 0, 0];
      uniforms.uRim.value = { x, y, z };
      this.transition.pass.render(renderer, targets.mixed);
      output = targets.mixed.texture;
    } else {
      glow = this.draw(index, t, targets.a);
      output = targets.a.texture;
    }
    const halo = this.bloom.render(renderer, output);
    const { uniforms } = this.composite.pass;
    uniforms.uScene.value = output;
    uniforms.uGlow.value = halo ?? NOTHING;
    uniforms.uBloom.value = halo ? 0.16 * glow : 0;
    uniforms.uSeed.value = Math.floor(t * 24) % 97;
    uniforms.uAspect.value = this.view.aspect;
    this.composite.pass.render(renderer, null);
  }

  /** Nạp trước cảnh hiện tại và các cảnh kế tiếp, giải phóng cảnh đã qua. Gọi được ở mọi khung hình. */
  prepare(t: number): boolean {
    if (this.lost) return false;
    const ready = this.loadAt(t);
    const index = this.shotAt(t);
    const settled = t - (this.shots[index] as ShotSpec).startSec > SETTLE_SEC;
    if (settled && index !== this.prepared) this.prepareAround(index);
    else if (settled) this.warmUp();
    return ready;
  }

  loadAt(t: number): boolean {
    if (this.lost) return false;
    const index = this.shotAt(t);
    const change = this.transitionAt(t, index);
    return this.load(...(change ? [change.from, change.to] : [index]));
  }

  /** Nạp ảnh của các cảnh này. Trả về true khi không còn gì phải chờ. */
  private load(...indexes: number[]): boolean {
    const slots = indexes.flatMap((index) => this.scene(index).slots);
    return slots.map((slot) => this.assets.load(slot)).every(Boolean);
  }

  /** Mỗi lần gọi chỉ dựng thêm một cảnh để không làm khựng khung hình. */
  private prepareAround(index: number): void {
    const wanted = new Set<string>();
    this.shots.forEach((shot, i) => {
      if (shot.pinned || (i >= index - 1 && i <= index + LOOK_AHEAD)) wanted.add(shot.key);
    });
    for (const [key, scene] of this.live) {
      if (wanted.has(key)) continue;
      const kept = new Set([...this.live].filter(([other]) => other !== key).flatMap(([, other]) => other.slots));
      for (const slot of scene.slots) if (!kept.has(slot)) this.assets.release(slot);
      this.live.delete(key);
      // Khi tua nhanh, shader của cảnh có thể còn đang dịch; xóa ngay sẽ khiến trình duyệt báo lỗi.
      this.retired.add(scene);
      window.setTimeout(() => this.retired.delete(scene) && scene.dispose(), RETIRE_MS);
    }
    const missing = this.shots.findIndex((shot, i) => i > index && wanted.has(shot.key) && !this.live.has(shot.key));
    if (missing === -1) this.prepared = index;
    else this.scene(missing);
    for (const scene of this.live.values()) for (const slot of scene.slots) this.assets.load(slot);
  }

  /**
   * Trình điều khiển đồ họa chỉ dịch xong shader sau vài lần vẽ với đủ ảnh, có lúc mất tới vài giây. Vì vậy
   * các cảnh ghim được vẽ trước vào ảnh nháp ngay từ màn mở, để đúng giao thừa không phải chờ.
   */
  private warmUp(): void {
    const now = performance.now();
    if (!this.targets || now - this.warmedMs < WARM_MS) return;
    const next = [...this.warming].find(([index, left]) => left > 0 && this.load(index));
    if (!next) return;
    const [index, left] = next;
    this.warmedMs = now;
    // Xuống cuối hàng, nhường lượt sau cho cảnh khác.
    this.warming.delete(index);
    this.warming.set(index, left - 1);
    this.draw(index, (this.shots[index] as ShotSpec).startSec, this.targets.draft, true);
  }

  /** Hệ điều hành có thể thu card đồ họa bất cứ lúc nào, ví dụ khi máy ngủ hoặc cập nhật trình điều khiển. */
  private get lost(): boolean {
    return this.renderer.getContext().isContextLost();
  }

  /**
   * Bỏ hết tay nắm cũ ngay khi mất ngữ cảnh, lúc lệnh xóa còn vô hại. Ảnh và hình học gốc vẫn ở
   * bộ nhớ máy nên Three.js tự nạp lại khi vẽ tiếp.
   */
  private forget(): void {
    for (const scene of [...this.live.values(), ...this.retired]) scene.dispose();
    this.retired.clear();
    this.assets.forget();
    this.allocate();
  }

  private shotAt(t: number): number {
    const found = this.shots.findIndex((shot) => t < shot.endSec);
    return found === -1 ? this.shots.length - 1 : found;
  }

  private transitionAt(t: number, index: number): { from: number; to: number; progress: number; spec: Transition } | null {
    for (const to of [index, index + 1]) {
      const shot = this.shots[to];
      const spec = shot?.enter;
      if (!shot || !spec || to === 0) continue;
      const progress = (t - shot.startSec + spec.before) / (spec.before + spec.after);
      if (progress > 0 && progress < 1) return { from: to - 1, to, progress, spec };
    }
    return null;
  }

  private scene(index: number): FilmScene {
    const shot = this.shots[index] as ShotSpec;
    let scene = this.live.get(shot.key);
    if (!scene) {
      scene = shot.create({ assets: this.assets, quality: this.quality });
      this.live.set(shot.key, scene);
      // Dịch shader từ sớm. Cảnh thường không dùng compileAsync, vì nó còn hỏi trạng thái sau khi cảnh đã bị giải phóng.
      if (shot.pinned) void this.renderer.compileAsync(scene.root, scene.camera).then(() => this.warming.set(index, WARM_DRAWS));
      else this.renderer.compile(scene.root, scene.camera);
    }
    return scene;
  }

  /** `whole` là vẽ cả những lớp chưa tới lúc hiện. */
  private draw(index: number, t: number, target: WebGLRenderTarget, whole = false): number {
    const { renderer, targets } = this;
    const scene = this.scene(index);
    shared.uTime.value = t;
    scene.update(t, this.view);
    if (whole) scene.root.traverse((object) => void (object.visible = true));
    if (scene.reflective && targets) {
      const { reflect } = targets;
      shared.uMirror.value = -1;
      shared.uReflect.value = NOTHING;
      shared.uResolution.value.set(reflect.width, reflect.height);
      scene.camera.layers.set(REFLECTED_LAYER);
      renderer.setRenderTarget(reflect);
      renderer.clear();
      renderer.render(scene.root, scene.camera);
      scene.camera.layers.set(0);
      shared.uReflect.value = reflect.texture;
    }
    shared.uMirror.value = 1;
    shared.uResolution.value.set(target.width, target.height);
    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.render(scene.root, scene.camera);
    return scene.bloom ?? 1;
  }

  private freeTargets(): void {
    if (!this.targets) return;
    for (const target of Object.values(this.targets)) target.dispose();
    this.targets = null;
  }
}
