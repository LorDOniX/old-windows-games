import type { DrawCount } from './game/scoring';

export interface Settings {
  draw: DrawCount;
  timed: boolean;
  autoFlip: boolean;
  animations: boolean;
  back: string;
}

export interface BestTime {
  seconds: number;
  score: number;
  /** ISO datum dohrání. */
  date: string;
}

export type BestTimes = Record<DrawCount, BestTime[]>;

const SETTINGS_KEY = 'solitare.settings';
const TIMES_KEY = 'solitare.bestTimes';
const MAX_TIMES = 10;

function read(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Úložiště může být zakázané nebo plné, hra funguje i bez něj.
  }
}

export function loadSettings(): Settings {
  const defaults: Settings = {
    draw: 1,
    timed: true,
    autoFlip: false,
    animations: !matchMedia('(prefers-reduced-motion: reduce)').matches,
    back: 'blue',
  };
  return { ...defaults, ...(read(SETTINGS_KEY) as Partial<Settings> | null) };
}

export const saveSettings = (settings: Settings): void => write(SETTINGS_KEY, settings);

export function loadBestTimes(): BestTimes {
  return { 1: [], 3: [], ...(read(TIMES_KEY) as Partial<BestTimes> | null) };
}

/** Uloží výsledek a vrátí jeho pořadí od 1, nebo null, když se do tabulky nevešel. */
export function recordTime(draw: DrawCount, entry: BestTime): number | null {
  const times = loadBestTimes();
  const list = [...times[draw], entry].sort((a, b) => a.seconds - b.seconds || b.score - a.score);
  times[draw] = list.slice(0, MAX_TIMES);
  write(TIMES_KEY, times);
  const place = times[draw].indexOf(entry);
  return place < 0 ? null : place + 1;
}

export const clearBestTimes = (): void => write(TIMES_KEY, { 1: [], 3: [] });

export function formatTime(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(seconds % 60).padStart(2, '0')}`;
}
