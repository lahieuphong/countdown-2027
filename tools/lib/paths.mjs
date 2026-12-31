import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const catalogFile = path.join(root, 'assets/catalog.json');
export const lockFile = path.join(root, 'assets/sources.lock.json');
export const masksDir = path.join(root, 'assets/masks');
export const originalsDir = path.join(root, '.cache/originals');
export const mediaDir = path.join(root, 'public/media');
export const dataDir = path.join(root, 'src/data');

export const relative = (file) => path.relative(root, file).split(path.sep).join('/');
