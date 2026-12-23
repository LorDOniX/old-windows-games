import { Stats } from '../ui/stats';
import { readStored, writeStored } from '../ui/storage';
import type { SavedSpider, Suits } from './spider';

export const LEVELS: readonly { suits: Suits; label: string; note: string }[] = [
  { suits: 1, label: 'Snadná', note: 'jedna barva' },
  { suits: 2, label: 'Střední', note: 'dvě barvy' },
  { suits: 4, label: 'Těžká', note: 'čtyři barvy' },
];

export const levelLabel = (suits: Suits): string => LEVELS.find((l) => l.suits === suits)!.label;

export interface Settings {
  suits: Suits;
  back: string;
}

export interface SavedGame extends SavedSpider {
  seconds: number;
}

const SETTINGS_KEY = 'spider.settings';
const SAVED_KEY = 'spider.saved';

export const statsKey = (suits: Suits) => `spider.stats.${suits}` as const;

export const stats = new Stats(
  'Statistika Spideru',
  LEVELS.map(({ suits, label }) => ({ key: statsKey(suits), label })),
  { best: true },
);

export const loadSettings = (): Settings => ({
  suits: 1,
  back: 'blue',
  ...(readStored(SETTINGS_KEY) as Partial<Settings> | null),
});
export const saveSettings = (settings: Settings): void => writeStored(SETTINGS_KEY, settings);

export const loadGame = (): SavedGame | null => readStored(SAVED_KEY) as SavedGame | null;
export const saveGame = (game: SavedGame | null): void => writeStored(SAVED_KEY, game);
