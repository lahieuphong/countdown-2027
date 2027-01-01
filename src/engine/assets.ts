import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  NoColorSpace,
  RGBAFormat,
  SRGBColorSpace,
  Texture,
  type IUniform,
  type WebGLRenderer,
} from 'three';

export interface ImageSource {
  /** Các tệp xếp theo thứ tự ưu tiên; tệp sau là dự phòng của tệp trước. Rỗng là chỉ dùng giá trị nền. */
  readonly candidates: readonly string[];
  /** Ảnh màu cần giải mã sRGB, dữ liệu hình học và mặt nạ thì không. */
  readonly color: boolean;
  /** Ảnh vài chục điểm nằm sẵn trong mã, hiện ngay khi chưa tải xong. */
  readonly preview?: Preview;
  /** Giá trị nền khi không có preview. */
  readonly fill?: readonly [number, number, number, number];
}

export interface Preview {
  readonly width: number;
  readonly height: number;
  /** RGB 8 bit, base64. */
  readonly data: string;
}

/** Một texture có thể đổi nội dung mà vật liệu không cần biết. */
export interface TextureSlot {
  readonly uniform: IUniform<Texture>;
  readonly source: ImageSource;
}

interface Entry extends TextureSlot {
  readonly placeholder: Texture;
  loaded: Texture | null;
  loading: boolean;
  /** Còn cảnh nào cần không; tua nhanh qua thì ảnh đang chờ tải sẽ bị bỏ. */
  wanted: boolean;
  /** Sau một lần hỏng thì chờ tới mốc này mới thử lại. */
  retryAt: number;
}

const MAX_PARALLEL = 3;
const RETRY_MS = 15_000;
/** Quá chừng này mà tệp chưa về đủ thì coi như hỏng, để không giữ chỗ của các tệp khác. */
const TIMEOUT_MS = 30_000;

/** Tải, giữ và giải phóng texture. Mỗi tệp chỉ có một bản trong bộ nhớ đồ họa. */
export class AssetStore {
  private readonly entries = new Map<string, Entry>();
  private readonly queue: (() => void)[] = [];
  private active = 0;

  constructor(private readonly renderer: WebGLRenderer) {}

  slot(source: ImageSource): TextureSlot {
    const key = source.candidates[0] ?? `fill:${source.fill?.join()}`;
    let entry = this.entries.get(key);
    if (!entry) {
      const placeholder = createPlaceholder(source);
      entry = { source, placeholder, uniform: { value: placeholder }, loaded: null, loading: false, wanted: false, retryAt: 0 };
      this.entries.set(key, entry);
    }
    return entry;
  }

  /**
   * Đưa ảnh vào bộ nhớ đồ họa nếu chưa có. Lỗi tải giữ nguyên ảnh thu nhỏ. Trả về true khi không còn
   * gì phải chờ: ảnh đã có, hoặc đã hỏng và chưa tới lúc thử lại.
   */
  load(slot: TextureSlot): boolean {
    const entry = slot as Entry;
    entry.wanted = true;
    if (entry.loaded || entry.source.candidates.length === 0 || performance.now() < entry.retryAt) return true;
    if (entry.loading) return false;
    entry.loading = true;
    void this.fetchFirst(entry).finally(() => {
      entry.loading = false;
      if (entry.wanted && !entry.loaded) entry.retryAt = performance.now() + RETRY_MS;
    });
    return false;
  }

  release(slot: TextureSlot): void {
    const entry = slot as Entry;
    entry.wanted = false;
    if (!entry.loaded) return;
    entry.uniform.value = entry.placeholder;
    entry.loaded.dispose();
    (entry.loaded.image as ImageBitmap | null)?.close?.();
    entry.loaded = null;
  }

  /** Bỏ bản nằm trong bộ nhớ đồ họa nhưng giữ ảnh đã giải mã để nạp lại. */
  forget(): void {
    for (const { placeholder, loaded } of this.entries.values()) {
      placeholder.dispose();
      loaded?.dispose();
    }
  }

  private async fetchFirst(entry: Entry): Promise<void> {
    await this.acquire();
    try {
      for (const url of entry.source.candidates) {
        if (!entry.wanted) return;
        const bitmap = await decode(url);
        if (!bitmap) continue;
        if (!entry.wanted) {
          bitmap.close();
          return;
        }
        const texture = new Texture(bitmap);
        texture.flipY = false;
        texture.colorSpace = entry.source.color ? SRGBColorSpace : NoColorSpace;
        texture.minFilter = LinearMipmapLinearFilter;
        texture.magFilter = LinearFilter;
        texture.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
        texture.needsUpdate = true;
        // Nạp ngay để lúc vẽ khỏi khựng. Đang mất card đồ họa thì thôi, vì bản nạp lúc đó thuộc về ngữ cảnh cũ;
        // tới lúc vẽ lại Three.js sẽ tự nạp.
        if (!this.renderer.getContext().isContextLost()) this.renderer.initTexture(texture);
        entry.loaded = texture;
        entry.uniform.value = texture;
        return;
      }
    } finally {
      this.releaseTurn();
    }
  }

  private acquire(): Promise<void> {
    if (this.active < MAX_PARALLEL) {
      this.active += 1;
      return Promise.resolve();
    }
    return new Promise((resolve) => this.queue.push(resolve));
  }

  private releaseTurn(): void {
    const next = this.queue.shift();
    if (next) next();
    else this.active -= 1;
  }
}

async function decode(url: string): Promise<ImageBitmap | null> {
  const patience = new AbortController();
  const timer = setTimeout(() => patience.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(url, { signal: patience.signal });
    if (!response.ok) return null;
    return await createImageBitmap(await response.blob(), {
      colorSpaceConversion: 'none',
      premultiplyAlpha: 'none',
    });
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function createPlaceholder({ preview, fill = [0, 0, 0, 255], color }: ImageSource): Texture {
  let width = 1;
  let height = 1;
  let pixels = new Uint8Array(fill);
  if (preview) {
    ({ width, height } = preview);
    const rgb = Uint8Array.from(atob(preview.data), (c) => c.charCodeAt(0));
    pixels = new Uint8Array(width * height * 4).fill(255);
    for (let i = 0; i < width * height; i += 1) pixels.set(rgb.subarray(i * 3, i * 3 + 3), i * 4);
  }
  const texture = new DataTexture(pixels, width, height, RGBAFormat);
  texture.colorSpace = color ? SRGBColorSpace : NoColorSpace;
  texture.minFilter = LinearFilter;
  texture.magFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}
