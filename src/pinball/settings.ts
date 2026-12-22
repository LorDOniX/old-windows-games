import { el } from '../ui/dom';
import { openDialog } from '../ui/dialog';
import { dataTable } from '../ui/table';
import { readStored, writeStored } from '../ui/storage';
import { DEFAULT_KEYS, type KeyMap } from './keys';
import { RANKS } from './rules';

export interface HighScore {
  score: number;
  /** Počet splněných výprav, určuje hodnost. */
  completed: number;
  date: string;
}

export interface PinballSettings {
  sound: boolean;
  music: boolean;
  /** Nízké rozlišení a omezená paleta místo detailní grafiky. */
  lowRes: boolean;
  players: number;
  keys: KeyMap;
}

export const MAX_PLAYERS = 4;
const SETTINGS_KEY = 'pinball.settings';
const SCORES_KEY = 'pinball.highScores';
const MAX_SCORES = 10;

export function loadSettings(): PinballSettings {
  const defaults: PinballSettings = { sound: true, music: true, lowRes: false, players: 1, keys: DEFAULT_KEYS };
  const stored = readStored(SETTINGS_KEY) as Partial<PinballSettings> | null;
  return { ...defaults, ...stored, keys: { ...DEFAULT_KEYS, ...stored?.keys } };
}

export const saveSettings = (settings: PinballSettings): void => writeStored(SETTINGS_KEY, settings);

const loadScores = (): HighScore[] => (readStored(SCORES_KEY) as HighScore[] | null) ?? [];

export const bestScore = (): number => loadScores()[0]?.score ?? 0;

/** Uloží výsledek a vrátí jeho pořadí od 1, nebo null, když se do tabulky nevešel. */
export function recordScore(score: number, completed: number): number | null {
  if (score === 0) return null;
  const entry: HighScore = { score, completed, date: new Date().toISOString() };
  const list = [...loadScores(), entry].sort((a, b) => b.score - a.score).slice(0, MAX_SCORES);
  writeStored(SCORES_KEY, list);
  const place = list.indexOf(entry);
  return place < 0 ? null : place + 1;
}

export async function showHighScores(): Promise<void> {
  const rows = loadScores().map((s, i) => [
    `${i + 1}.`,
    s.score.toLocaleString('cs-CZ'),
    RANKS[Math.min(s.completed, RANKS.length - 1)]!,
    new Date(s.date).toLocaleDateString('cs-CZ'),
  ]);
  const table = dataTable('Deset nejlepších', ['', 'Skóre', 'Hodnost', 'Datum'], rows);
  await openDialog('Nejlepší skóre', [el('div', { className: 'columns times' }, table)], [{ label: 'OK', value: 'ok' }]);
}
