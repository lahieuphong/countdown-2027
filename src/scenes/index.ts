import type { SceneFactory } from '../engine/scene';
import type { ShotSpec, Transition } from '../engine/stage';
import { SCENES } from '../timeline/timeline';
import { createRings, createSails } from './bay';
import { createCape } from './cape';
import { createClosing } from './closing';
import { createBridge, createDragonFire } from './dragon';
import { createMarket } from './market';
import { createOldTown, createRiverside } from './oldTown';
import { createOpening } from './opening';
import { createPalms } from './palms';
import { createRiver } from './river';
import { createCity } from './shows/city';
import { createDragonShow } from './shows/dragonBridge';
import { createLakeShow } from './shows/lake';
import { createPondShow } from './shows/pond';
import { createRiverShow } from './shows/river';
import { createValleyShow } from './shows/valley';
import { createTerraces } from './terraces';
import { createTower } from './tower';
import { createTurtleTower } from './turtleTower';
import { createZero } from './zero';

interface Shot {
  readonly create: SceneFactory;
  /** Giây bắt đầu khi một cảnh có nhiều nhịp máy; nhịp đầu bắt đầu cùng cảnh. */
  readonly at?: number;
  /** Cảnh liền nhau dùng chung không gian. */
  readonly key?: string;
  readonly enter?: Transition;
  readonly pinned?: boolean;
}

const SHOTS: Record<string, readonly Shot[]> = {
  intro: [{ create: createOpening }],
  10: [{ create: createTerraces, enter: { kind: 'melt', before: 0.5, after: 0.45 } }],
  9: [{ create: createTurtleTower, enter: { kind: 'melt', before: 0.45, after: 0.45 } }],
  8: [
    { create: createSails, enter: { kind: 'melt', before: 0.45, after: 0.45 } },
    { create: createRings, at: 25.9, enter: { kind: 'tiltUp', before: 0.35, after: 0.4 } },
  ],
  7: [{ create: createRiver, enter: { kind: 'iris', before: 0.45, after: 0.5, center: [0.5, 0.6], rim: [0.85, 0.95, 1.05] } }],
  6: [
    { create: createBridge, enter: { kind: 'push', before: 0.45, after: 0.4 } },
    { create: createDragonFire, at: 42.55, enter: { kind: 'push', before: 0.3, after: 0.3, center: [0.35, 0.5] } },
  ],
  5: [
    { create: createOldTown, enter: { kind: 'melt', before: 0.4, after: 0.45 } },
    { create: createRiverside, at: 49.35, enter: { kind: 'melt', before: 0.4, after: 0.4 } },
  ],
  4: [{ create: createPalms, enter: { kind: 'tiltUp', before: 0.4, after: 0.45 } }],
  3: [{ create: createMarket, enter: { kind: 'tiltDown', before: 0.4, after: 0.45 } }],
  2: [{ create: createCape, enter: { kind: 'melt', before: 0.35, after: 0.45 } }],
  1: [{ create: createTower, enter: { kind: 'tiltUp', before: 0.3, after: 0.35 } }],
  zero: [{ create: createZero, enter: { kind: 'melt', before: 0.25, after: 0.25 }, pinned: true }],
  burst: [{ create: createCity, key: 'tp-hcm-song', pinned: true }],
  'fw-hcm': [{ create: createCity, key: 'tp-hcm-song', pinned: true }],
  'fw-ct': [{ create: createRiverShow, enter: { kind: 'tiltDown', before: 0.4, after: 0.45 } }],
  'fw-dt': [{ create: createPondShow, enter: { kind: 'melt', before: 0.4, after: 0.4 } }],
  'fw-dl': [{ create: createValleyShow, enter: { kind: 'tiltUp', before: 0.4, after: 0.45 } }],
  'fw-dn': [{ create: createDragonShow, enter: { kind: 'melt', before: 0.4, after: 0.4 } }],
  'fw-hn': [{ create: createLakeShow, enter: { kind: 'tiltDown', before: 0.4, after: 0.45 } }],
  map: [{ create: createClosing, key: 'loi-chuc', enter: { kind: 'tiltUp', before: 0.5, after: 0.55 }, pinned: true }],
  closing: [{ create: createClosing, key: 'loi-chuc', pinned: true }],
};

/** Danh sách nhịp máy theo đúng thứ tự và mốc thời gian trong timeline.json. */
export const shots: readonly ShotSpec[] = SCENES.flatMap(({ id, startSec, endSec }) => {
  const list = SHOTS[id];
  if (!list) throw new Error(`Cảnh "${id}" chưa có nhịp máy nào`);
  return list.map(({ create, at = startSec, key, enter, pinned }, index) => ({
    key: key ?? `${id}/${index}`,
    startSec: at,
    endSec: list[index + 1]?.at ?? endSec,
    create,
    enter,
    pinned,
  }));
});
