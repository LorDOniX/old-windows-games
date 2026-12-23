import type { Fields } from './fields';
import { OPTIONS, type SaverId } from './options';
import type { Saver, SaverFactory } from './saver';

/** Zvláštní volba v seznamu: pokaždé se spustí jiný spořič. */
export const RANDOM = 'random';

export interface SaverInfo {
  id: SaverId;
  label: string;
  fields: Fields;
  /** Kód se načte až při prvním spuštění. Hodnoty odpovídají popisu ve `fields`. */
  load(): Promise<(canvas: HTMLCanvasElement, values: never) => Saver>;
}

const define = <K extends SaverId>(id: K, label: string, load: () => Promise<SaverFactory<K>>): SaverInfo => ({
  id,
  label,
  fields: OPTIONS[id],
  load,
});

/** Systémové spořiče z Windows 95 a 98 a vlastní verze několika tematických. */
export const SAVERS: readonly SaverInfo[] = [
  define('maze', '3D bludiště', async () => (await import('./maze')).maze),
  define('flowerbox', '3D květinová krabice', async () => (await import('./flowerbox')).flowerBox),
  define('objects', '3D létající objekty', async () => (await import('./objects')).flyingObjects),
  define('pipes', '3D potrubí', async () => (await import('./pipes')).pipes),
  define('text3d', '3D text', async () => (await import('./text3d')).text3d),
  define('marquee', 'Běžící text', async () => (await import('./flat')).marquee),
  define('lens', 'Čočka nad plochou', async () => (await import('./lens')).lens),
  define('blocks', 'Kostky z plochy', async () => (await import('./blocks')).blocks),
  define('curves', 'Křivky a barvy', async () => (await import('./flat')).curves),
  define('windows', 'Létající okna', async () => (await import('./flat')).flyingWindows),
  define('photos', 'Moje fotky', async () => (await import('./photos')).photos),
  define('mystify', 'Mystifikace', async () => (await import('./flat')).mystify),
  define('blank', 'Prázdná obrazovka', async () => (await import('./flat')).blank),
  define('starfield', 'Průlet vesmírem', async () => (await import('./flat')).starfield),
  define('circuit', 'Součástky v počítači', async () => (await import('./circuit')).circuit),
  define('house', 'Strašidelný dům', async () => (await import('./house')).house),
];

/** Do náhodného výběru nepatří prázdná obrazovka a fotky, dokud žádné nejsou. */
export function findSaver(id: string, hasPhotos: boolean): SaverInfo {
  const known = SAVERS.find((s) => s.id === id);
  if (known) return known;
  const lively = SAVERS.filter((s) => s.id !== 'blank' && (s.id !== 'photos' || hasPhotos));
  return lively[Math.floor(Math.random() * lively.length)]!;
}
