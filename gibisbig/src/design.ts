import type { Design } from './scene.ts';

export const PALETTE: [string, string][] = [['#ff6a00', '#ffffff'], ['#ffc800', '#241037'], ['#ff2e7e', '#ffffff'], ['#00a99d', '#ffffff'], ['#6b3df5', '#ffc800'], ['#1769ff', '#ffffff'], ['#d4121f', '#ffffff'], ['#0f8a3c', '#ffffff'], ['#ffffff', '#ff6a00'], ['#241037', '#ffc800']];
export const DEFAULT_DESIGN: Design = { name: '', line: '', contact: '', bg: '#ff6a00', ink: '#ffffff', art: {} };

/** Phones get the small copy of every picture (made by scripts/small-art.py), about a third of the download. */
const SMALL = matchMedia('(max-width: 900px)').matches;
export const art = (name: string) => `${import.meta.env.BASE_URL}art/${SMALL ? 's/' : ''}${name}.webp`;
