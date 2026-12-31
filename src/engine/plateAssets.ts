import data from '../data/plates.json';
import type { AssetStore, Preview, TextureSlot } from './assets';
import type { PlateSpec } from './plate';

interface PlateRecord extends PlateSpec {
  readonly id: string;
  readonly files: readonly { readonly width: number; readonly src: string }[];
  readonly poster: string;
  readonly mask: string | null;
  readonly preview: Preview;
}

const PLATES = new Map((data as unknown as PlateRecord[]).map((plate) => [plate.id, plate]));

export const mediaUrl = (name: string): string => `${import.meta.env.BASE_URL}media/${name}`;

/** Bề ngang ảnh cần thiết cho màn hình này; máy nhỏ không tải bản lớn. */
const wantedWidth = (): number => Math.max(window.innerWidth, window.innerHeight) * Math.min(window.devicePixelRatio, 2);

export interface PlateAssets {
  readonly spec: PlateSpec;
  readonly photo: TextureSlot;
  readonly mask: TextureSlot;
}

export function plateAssets(assets: AssetStore, id: string): PlateAssets {
  const plate = PLATES.get(id);
  if (!plate) throw new Error(`Chưa có ảnh nền "${id}" trong plates.json`);
  const bySize = [...plate.files].sort((a, b) => a.width - b.width);
  const chosen = bySize.find((file) => file.width >= wantedWidth() * 0.85) ?? bySize.at(-1);
  const others = bySize.filter((file) => file !== chosen).reverse();
  const names = [chosen, ...others].flatMap((file) => (file ? [file.src] : []));
  return {
    spec: plate,
    photo: assets.slot({ candidates: [...names, plate.poster].map(mediaUrl), color: true, preview: plate.preview }),
    mask: assets.slot({ candidates: plate.mask ? [mediaUrl(plate.mask)] : [], color: false, fill: [0, 0, 0, 255] }),
  };
}
