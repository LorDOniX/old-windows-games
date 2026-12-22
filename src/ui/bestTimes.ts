import { openDialog } from './dialog';
import { el } from './dom';
import { readStored, writeStored } from './storage';

export interface BestTime {
  seconds: number;
  score?: number;
  /** ISO datum dohrání. */
  date: string;
}

const MAX_TIMES = 10;

export function formatTime(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(seconds % 60).padStart(2, '0')}`;
}

/** Tabulky nejlepších časů jedné hry, pro každou obtížnost zvlášť. */
export class BestTimes<Level extends string | number> {
  constructor(
    private readonly storageKey: string,
    private readonly levels: readonly { key: Level; label: string }[],
    private readonly withScore: boolean,
  ) {}

  /** Uloží výsledek a vrátí jeho pořadí od 1, nebo null, když se do tabulky nevešel. */
  record(level: Level, seconds: number, score?: number): number | null {
    const entry: BestTime = { seconds, date: new Date().toISOString(), ...(score !== undefined && { score }) };
    const list = [...this.list(level), entry]
      .sort((a, b) => a.seconds - b.seconds || (b.score ?? 0) - (a.score ?? 0))
      .slice(0, MAX_TIMES);
    writeStored(this.storageKey, { ...this.all(), [level]: list });
    const place = list.indexOf(entry);
    return place < 0 ? null : place + 1;
  }

  async showDialog(): Promise<void> {
    const holder = el('div', { className: 'columns times' });
    const render = () => holder.replaceChildren(...this.levels.map((l) => this.table(l.label, this.list(l.key))));
    render();
    const reset = el('button', { type: 'button', className: 'xp-button', textContent: 'Vynulovat' });
    let armed = false;
    reset.addEventListener('click', () => {
      if (armed) {
        writeStored(this.storageKey, {});
        render();
      }
      armed = !armed;
      reset.textContent = armed ? 'Opravdu?' : 'Vynulovat';
    });
    await openDialog('Nejlepší časy', [holder], [{ label: 'OK', value: 'ok' }], [reset]);
  }

  private all(): Partial<Record<Level, BestTime[]>> {
    return (readStored(this.storageKey) as Partial<Record<Level, BestTime[]>> | null) ?? {};
  }

  private list(level: Level): BestTime[] {
    return this.all()[level] ?? [];
  }

  private table(caption: string, times: readonly BestTime[]): HTMLElement {
    const headings = ['', 'Čas', ...(this.withScore ? ['Skóre'] : []), 'Datum'];
    const body = el('tbody');
    times.forEach((time, i) => {
      const cells = [
        `${i + 1}.`,
        formatTime(time.seconds),
        ...(this.withScore ? [String(time.score ?? 0)] : []),
        new Date(time.date).toLocaleDateString('cs-CZ'),
      ];
      body.append(el('tr', {}, ...cells.map((textContent) => el('td', { textContent }))));
    });
    if (times.length === 0) {
      const empty = el('td', { colSpan: headings.length, className: 'note', textContent: 'Zatím žádná dohraná hra.' });
      body.append(el('tr', {}, empty));
    }
    const head = el('tr', {}, ...headings.map((h) => el('th', { textContent: h, scope: 'col' })));
    return el('table', {}, el('caption', { textContent: caption }), el('thead', {}, head), body);
  }
}
