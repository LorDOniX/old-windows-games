import { readStored, writeStored } from '../ui/storage';
import type { SaverOptions } from './saver';

export interface SaverSettings extends SaverOptions {
  id: string;
  /** Po kolika minutách nečinnosti se spořič spustí sám; 0 nikdy. */
  wait: number;
}

const KEY = 'savers.settings';

export const loadSettings = (): SaverSettings => ({
  id: 'windows',
  wait: 0,
  speed: 1,
  text: 'Ahoj!',
  clock: false,
  map: false,
  ...(readStored(KEY) as Partial<SaverSettings> | null),
});

export const saveSettings = (settings: SaverSettings): void => writeStored(KEY, settings);
