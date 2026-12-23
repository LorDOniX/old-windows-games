import { openDialog } from './dialog';
import { el } from './dom';
import { readStored, writeStored } from './storage';

export interface Results {
  won: number;
  lost: number;
  /** Kladné číslo je série výher, záporné série proher. */
  streak: number;
  bestStreak: number;
  bestScore: number | null;
  totalScore: number;
}

const EMPTY: Results = { won: 0, lost: 0, streak: 0, bestStreak: 0, bestScore: null, totalScore: 0 };

/** Výhry, prohry a série jedné hry. Každá obtížnost má v úložišti vlastní klíč. */
export class Stats<Key extends string> {
  constructor(
    private readonly title: string,
    private readonly levels: readonly { key: Key; label?: string }[],
    private readonly scores: { best?: boolean; total?: boolean } = {},
  ) {}

  read(key: Key): Results {
    return { ...EMPTY, ...(readStored(key) as Partial<Results> | null) };
  }

  /** Zapíše výsledek a vrátí, jestli je skóre rekordní. */
  record(key: Key, won: boolean, score = 0): boolean {
    const results = this.read(key);
    const record = results.bestScore === null || score > results.bestScore;
    results[won ? 'won' : 'lost']++;
    results.streak = won ? Math.max(0, results.streak) + 1 : Math.min(0, results.streak) - 1;
    results.bestStreak = Math.max(results.bestStreak, results.streak);
    if (record) results.bestScore = score;
    results.totalScore += score;
    writeStored(key, results);
    return record;
  }

  async showDialog(): Promise<void> {
    const holder = el('div', { className: 'columns' });
    const render = () => holder.replaceChildren(...this.levels.map(({ key, label }) => this.table(key, label)));
    render();
    const reset = el('button', { type: 'button', className: 'xp-button', textContent: 'Vynulovat' });
    let armed = false;
    reset.addEventListener('click', () => {
      if (armed) {
        for (const { key } of this.levels) writeStored(key, EMPTY);
        render();
      }
      armed = !armed;
      reset.textContent = armed ? 'Opravdu?' : 'Vynulovat';
    });
    await openDialog(this.title, [holder], [{ label: 'OK', value: 'ok' }], [reset]);
  }

  private table(key: Key, label?: string): HTMLElement {
    const { won, lost, streak, bestStreak, bestScore, totalScore } = this.read(key);
    const played = won + lost;
    const rows: [string, string][] = [
      ['Vyhrané hry', String(won)],
      ['Prohrané hry', String(lost)],
      ['Úspěšnost', played ? `${Math.round((won / played) * 100)} %` : '–'],
      [streak < 0 ? 'Série proher' : 'Série výher', String(Math.abs(streak))],
      ['Nejdelší série výher', String(bestStreak)],
    ];
    if (this.scores.best) rows.push(['Nejlepší skóre', bestScore === null ? '–' : String(bestScore)]);
    if (this.scores.total) rows.push(['Skóre celkem', String(totalScore)]);
    return el(
      'div',
      { className: 'stats' },
      ...(label ? [el('strong', { textContent: label })] : []),
      ...rows.map(([name, value]) =>
        el('div', {}, el('span', { textContent: name }), el('strong', { textContent: value })),
      ),
    );
  }
}
