import { BestTimes } from '../ui/bestTimes';
import { readStored, writeStored } from '../ui/storage';
import type { DrawCount } from './game/scoring';

export interface Settings {
  draw: DrawCount;
  timed: boolean;
  autoFlip: boolean;
  animations: boolean;
  back: string;
}

const SETTINGS_KEY = 'solitare.settings';

export function loadSettings(): Settings {
  const defaults: Settings = {
    draw: 1,
    timed: true,
    autoFlip: false,
    animations: !matchMedia('(prefers-reduced-motion: reduce)').matches,
    back: 'blue',
  };
  return { ...defaults, ...(readStored(SETTINGS_KEY) as Partial<Settings> | null) };
}

export const saveSettings = (settings: Settings): void => writeStored(SETTINGS_KEY, settings);

export const bestTimes = new BestTimes<DrawCount>(
  'solitare.bestTimes',
  [
    { key: 1, label: 'Po jedné kartě' },
    { key: 3, label: 'Po třech kartách' },
  ],
  true,
);
