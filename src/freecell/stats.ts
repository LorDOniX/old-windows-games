import { BestTimes } from '../ui/bestTimes';
import { openDialog } from '../ui/dialog';
import { el } from '../ui/dom';
import { readStored, writeStored } from '../ui/storage';

interface Stats {
  won: number;
  lost: number;
  /** Kladné číslo je série výher, záporné série proher. */
  streak: number;
  bestStreak: number;
}

const KEY = 'freecell.stats';
const EMPTY: Stats = { won: 0, lost: 0, streak: 0, bestStreak: 0 };

export const bestTimes = new BestTimes<'all'>('freecell.bestTimes', [{ key: 'all', label: 'Všechny hry' }], false);

const load = (): Stats => ({ ...EMPTY, ...(readStored(KEY) as Partial<Stats> | null) });

export function recordResult(won: boolean): void {
  const stats = load();
  stats[won ? 'won' : 'lost']++;
  stats.streak = won ? Math.max(0, stats.streak) + 1 : Math.min(0, stats.streak) - 1;
  stats.bestStreak = Math.max(stats.bestStreak, stats.streak);
  writeStored(KEY, stats);
}

export async function showStats(): Promise<void> {
  const holder = el('div', { className: 'stats' });
  const render = () => {
    const { won, lost, streak, bestStreak } = load();
    const played = won + lost;
    const rows: [string, string][] = [
      ['Vyhrané hry', String(won)],
      ['Prohrané hry', String(lost)],
      ['Úspěšnost', played ? `${Math.round((won / played) * 100)} %` : '–'],
      [streak < 0 ? 'Série proher' : 'Série výher', String(Math.abs(streak))],
      ['Nejdelší série výher', String(bestStreak)],
    ];
    holder.replaceChildren(
      ...rows.map(([label, value]) =>
        el('div', {}, el('span', { textContent: label }), el('strong', { textContent: value })),
      ),
    );
  };
  render();
  const reset = el('button', { type: 'button', className: 'xp-button', textContent: 'Vynulovat' });
  reset.addEventListener('click', () => {
    writeStored(KEY, EMPTY);
    render();
  });
  await openDialog('Statistika FreeCell', [holder], [{ label: 'OK', value: 'ok' }], [reset]);
}
