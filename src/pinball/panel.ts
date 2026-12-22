import { el } from '../ui/dom';
import type { PinballGame } from './rules';

const MAX_DEPTH = 11_000;

/** Přístrojová deska vedle stolu: skóre, kulička, výprava a hloubkoměr. */
export class Panel {
  private readonly score = el('output', { className: 'pb-score' });
  private readonly best = el('span');
  private readonly ball = el('span');
  private readonly rank = el('span');
  private readonly others = el('div', { className: 'pb-players' });
  private readonly message = el('p', { className: 'pb-message' });
  private readonly mission = el('strong');
  private readonly goals = el('span');
  private readonly marker = el('i');
  private readonly depth = el('span');
  readonly element: HTMLElement;

  constructor() {
    this.message.setAttribute('aria-live', 'polite');
    const row = (label: string, value: HTMLElement) =>
      el('div', { className: 'pb-row' }, el('span', { textContent: label }), value);
    this.element = el(
      'aside',
      { className: 'pb-panel' },
      el('div', { className: 'pb-block' }, this.score, row('Nejlepší', this.best), row('Kulička', this.ball), row('Hodnost', this.rank), this.others),
      el('div', { className: 'pb-block pb-mission' }, this.mission, this.goals),
      this.message,
      el('div', { className: 'pb-gauge' }, el('div', { className: 'pb-scale' }, this.marker), this.depth),
    );
  }

  update(games: readonly PinballGame[], current: number, best: number): void {
    const game = games[current]!;
    const set = (node: HTMLElement, text: string) => {
      if (node.textContent !== text) node.textContent = text;
    };
    set(this.score, game.score.toLocaleString('cs-CZ'));
    set(this.best, Math.max(best, game.score).toLocaleString('cs-CZ'));
    set(this.ball, `${game.ball} ze 3${game.extraBalls > 0 ? ` + ${game.extraBalls}` : ''}`);
    set(this.rank, game.rank);
    const scores = games.map((g, i) => `${i === current ? '▸ ' : ''}Hráč ${i + 1}\t${g.score.toLocaleString('cs-CZ')}`);
    set(this.others, games.length > 1 ? scores.join('\n') : '');
    set(this.mission, game.remaining ? `Výprava: ${game.expedition.name}` : 'Bez výpravy');
    set(this.goals, game.goalText);
    set(this.message, game.message);
    set(this.depth, `${game.depth.toLocaleString('cs-CZ')} m`);
    this.marker.style.setProperty('--depth', String(game.depth / MAX_DEPTH));
  }
}
