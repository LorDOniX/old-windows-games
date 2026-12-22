import { BestTimes } from '../ui/bestTimes';
import { readStored, writeStored } from '../ui/storage';
import type { Level } from './minefield';

export type LevelName = 'beginner' | 'intermediate' | 'expert';

export const LEVELS: readonly { key: LevelName; label: string; level: Level }[] = [
  { key: 'beginner', label: 'Začátečník', level: { width: 9, height: 9, mines: 10 } },
  { key: 'intermediate', label: 'Pokročilý', level: { width: 16, height: 16, mines: 40 } },
  { key: 'expert', label: 'Expert', level: { width: 30, height: 16, mines: 99 } },
];

export interface MinesSettings {
  level: LevelName | 'custom';
  custom: Level;
  questions: boolean;
}

const SETTINGS_KEY = 'miny.settings';

export function loadSettings(): MinesSettings {
  const defaults: MinesSettings = {
    level: 'beginner',
    custom: { width: 20, height: 16, mines: 50 },
    questions: true,
  };
  return { ...defaults, ...(readStored(SETTINGS_KEY) as Partial<MinesSettings> | null) };
}

export const saveSettings = (settings: MinesSettings): void => writeStored(SETTINGS_KEY, settings);

export const levelOf = (settings: MinesSettings): Level =>
  LEVELS.find((l) => l.key === settings.level)?.level ?? settings.custom;

/** Meze vlastního pole jsou stejné jako ve Windows XP. */
export function clampLevel({ width, height, mines }: Level): Level {
  const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, Math.round(n) || min));
  const w = clamp(width, 9, 30);
  const h = clamp(height, 9, 24);
  return { width: w, height: h, mines: clamp(mines, 10, (w - 1) * (h - 1)) };
}

export const bestTimes = new BestTimes<LevelName>('miny.bestTimes', LEVELS, false);
