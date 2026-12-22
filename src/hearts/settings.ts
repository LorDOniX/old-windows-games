import { readStored, writeStored } from '../ui/storage';

export interface HeartsSettings {
  /** Jména hráčů po směru hodinových ručiček, první je člověk. */
  names: string[];
  back: string;
}

const KEY = 'srdce.settings';
export const DEFAULT_NAMES = ['Ty', 'Alena', 'Bořek', 'Cyril'];

export const loadSettings = (): HeartsSettings => ({
  names: DEFAULT_NAMES,
  back: 'red',
  ...(readStored(KEY) as Partial<HeartsSettings> | null),
});

export const saveSettings = (settings: HeartsSettings): void => writeStored(KEY, settings);
