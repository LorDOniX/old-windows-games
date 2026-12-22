import type { SaverFactory, SaverOptions } from './saver';

/** Zvláštní volba v seznamu: pokaždé se spustí jiný spořič. */
export const RANDOM = 'random';

export interface SaverInfo {
  id: string;
  label: string;
  /** Která nastavení kromě rychlosti spořič používá. */
  fields?: readonly (keyof SaverOptions)[];
  /** Kód se načte až při prvním spuštění. */
  load(): Promise<SaverFactory>;
}

/** Všechny systémové spořiče z Windows 95 a 98. */
export const SAVERS: readonly SaverInfo[] = [
  { id: 'maze', label: '3D bludiště', fields: ['map'], load: async () => (await import('./maze')).maze },
  { id: 'flowerbox', label: '3D květinová krabice', load: async () => (await import('./flowerbox')).flowerBox },
  { id: 'objects', label: '3D létající objekty', load: async () => (await import('./objects')).flyingObjects },
  { id: 'pipes', label: '3D potrubí', load: async () => (await import('./pipes')).pipes },
  { id: 'text3d', label: '3D text', fields: ['text', 'clock'], load: async () => (await import('./text3d')).text3d },
  { id: 'marquee', label: 'Běžící text', fields: ['text'], load: async () => (await import('./flat')).marquee },
  { id: 'curves', label: 'Křivky a barvy', load: async () => (await import('./flat')).curves },
  { id: 'windows', label: 'Létající okna', load: async () => (await import('./flat')).flyingWindows },
  { id: 'mystify', label: 'Mystifikace', load: async () => (await import('./flat')).mystify },
  { id: 'blank', label: 'Prázdná obrazovka', load: async () => (await import('./flat')).blank },
  { id: 'starfield', label: 'Průlet vesmírem', load: async () => (await import('./flat')).starfield },
];

export function findSaver(id: string): SaverInfo {
  const known = SAVERS.find((s) => s.id === id);
  if (known) return known;
  const lively = SAVERS.filter((s) => s.id !== 'blank');
  return lively[Math.floor(Math.random() * lively.length)]!;
}
