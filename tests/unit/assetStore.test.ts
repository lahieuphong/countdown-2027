import type { WebGLRenderer } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AssetStore } from '../../src/engine/assets';

const initTexture = vi.fn();
let cardLost = false;
const renderer = {
  initTexture,
  capabilities: { getMaxAnisotropy: () => 1 },
  getContext: () => ({ isContextLost: () => cardLost }),
} as unknown as WebGLRenderer;
/** Yêu cầu tải đang treo: gọi để trả lời thành công hoặc báo hỏng. */
let pending: Map<string, (ok: boolean) => void>;
const bitmap = { close: vi.fn() };

const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve));
const answer = async (url: string, ok = true): Promise<void> => {
  pending.get(url)?.(ok);
  pending.delete(url);
  await settle();
};
const asked = (): string[] => [...pending.keys()];
const photo = (store: AssetStore, ...candidates: string[]): ReturnType<AssetStore['slot']> => store.slot({ candidates, color: true });

beforeEach(() => {
  pending = new Map();
  cardLost = false;
  initTexture.mockClear();
  bitmap.close.mockClear();
  vi.stubGlobal('fetch', (url: string, { signal }: RequestInit) =>
    new Promise((resolve, reject) => {
      pending.set(url, (ok) => resolve({ ok, blob: () => Promise.resolve({}) }));
      signal?.addEventListener('abort', () => reject(new Error('quá giờ')));
    }));
  vi.stubGlobal('createImageBitmap', () => Promise.resolve(bitmap));
});
afterEach(() => vi.unstubAllGlobals());

describe('kho ảnh', () => {
  it('tải xong thì thay ảnh tạm, mỗi tệp chỉ tải một lần', async () => {
    const store = new AssetStore(renderer);
    const slot = photo(store, 'a');
    const placeholder = slot.uniform.value;
    expect(store.load(slot)).toBe(false);
    expect(store.load(slot)).toBe(false);
    await settle();
    expect(asked()).toEqual(['a']);
    await answer('a');
    expect(slot.uniform.value).not.toBe(placeholder);
    expect(initTexture).toHaveBeenCalledOnce();
    expect(store.load(slot)).toBe(true);
    await settle();
    expect(asked()).toEqual([]);
  });

  it('tệp đầu hỏng thì dùng tệp dự phòng', async () => {
    const store = new AssetStore(renderer);
    const slot = photo(store, 'lon', 'nho');
    const placeholder = slot.uniform.value;
    store.load(slot);
    await settle();
    await answer('lon', false);
    expect(asked()).toEqual(['nho']);
    await answer('nho');
    expect(slot.uniform.value).not.toBe(placeholder);
  });

  it('tệp treo quá lâu thì bỏ, chuyển sang tệp dự phòng', async () => {
    vi.useFakeTimers();
    try {
      const store = new AssetStore(renderer);
      store.load(photo(store, 'lon', 'nho'));
      await vi.advanceTimersByTimeAsync(29_000);
      expect(asked()).toEqual(['lon']);
      await vi.advanceTimersByTimeAsync(2_000);
      expect(asked()).toEqual(['lon', 'nho']);
    } finally {
      vi.useRealTimers();
    }
  });

  it('hỏng hết thì giữ ảnh tạm, chờ một lúc mới thử lại', async () => {
    const store = new AssetStore(renderer);
    const slot = photo(store, 'a');
    const placeholder = slot.uniform.value;
    const now = vi.spyOn(performance, 'now').mockReturnValue(1_000);
    store.load(slot);
    await settle();
    await answer('a', false);
    expect(store.load(slot)).toBe(true);
    await settle();
    expect(asked()).toEqual([]);
    expect(slot.uniform.value).toBe(placeholder);
    now.mockReturnValue(20_000);
    store.load(slot);
    await settle();
    expect(asked()).toEqual(['a']);
    now.mockRestore();
  });

  it('tua nhanh qua nhiều cảnh thì bỏ các ảnh còn xếp hàng', async () => {
    const store = new AssetStore(renderer);
    const passed = ['a', 'b', 'c', 'd', 'e'].map((name) => photo(store, name));
    for (const slot of passed) store.load(slot);
    await settle();
    expect(asked()).toEqual(['a', 'b', 'c']);
    for (const slot of passed) store.release(slot);
    store.load(photo(store, 'dich'));
    await answer('a');
    expect(asked()).toEqual(['b', 'c', 'dich']);
  });

  it('ảnh về tới khi cảnh đã rời đi thì không chiếm bộ nhớ, cần lại thì tải lại', async () => {
    const store = new AssetStore(renderer);
    const slot = photo(store, 'a');
    const placeholder = slot.uniform.value;
    store.load(slot);
    await settle();
    store.release(slot);
    await answer('a');
    expect(bitmap.close).toHaveBeenCalledOnce();
    expect(slot.uniform.value).toBe(placeholder);
    store.load(slot);
    await settle();
    expect(asked()).toEqual(['a']);
  });

  it('ảnh về đúng lúc mất card đồ họa thì vẫn được dùng, nhưng chưa nạp lên card', async () => {
    const store = new AssetStore(renderer);
    const slot = photo(store, 'a');
    const placeholder = slot.uniform.value;
    store.load(slot);
    await settle();
    cardLost = true;
    await answer('a');
    expect(slot.uniform.value).not.toBe(placeholder);
    expect(initTexture).not.toHaveBeenCalled();
  });
});
