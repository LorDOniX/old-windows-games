import icon from '../assets/solitaire.svg';
import { askCardBack } from '../cards/backDialog';
import { loadCourtImages } from '../cards/cardFaces';
import { shuffledDeck, type CardId } from '../cards/cards';
import { Cascade, fullFoundations } from '../cards/cascade';
import { windowSizeFor } from '../cards/metrics';
import { setupPointer } from '../cards/pointer';
import { CardTextures } from '../cards/textures';
import { formatTime } from '../ui/bestTimes';
import { dialogOpen } from '../ui/dialog';
import { el } from '../ui/dom';
import { buildMenuBar } from '../ui/menu';
import { Stopwatch } from '../ui/stopwatch';
import { XpWindow } from '../ui/window';
import { Board, DEFAULT_FELT_H, DEFAULT_FELT_W } from './board';
import { askDealAgain, askOptions, showHelp } from './dialogs';
import { Klondike, dealState, type KlondikeState } from './klondike';
import { SCORE } from './scoring';
import { bestTimes, loadSettings, saveSettings } from './settings';

type Phase = 'playing' | 'celebrating' | 'demo' | 'over';

const DEAL_STAGGER_MS = 14;
const COLLECT_STAGGER_MS = 90;

export class SolitaireApp {
  private settings = loadSettings();
  private game!: Klondike;
  private phase: Phase = 'playing';
  private clock = new Stopwatch();
  /** Čas běží až od prvního tahu. */
  private started = false;
  private penalties = 0;
  private readonly board: Board;
  private readonly cascade: Cascade;
  readonly window: XpWindow;
  private readonly pointer: { cancel(): void };
  private readonly status = el('span');

  static async create(): Promise<SolitaireApp> {
    const courts = await loadCourtImages();
    return new SolitaireApp(courts);
  }

  private constructor(courts: Awaited<ReturnType<typeof loadCourtImages>>) {
    const canvas = el('canvas', { className: 'felt' });
    canvas.setAttribute('aria-label', 'Herní plocha');
    const holder = el('div', { className: 'felt-holder' }, canvas);
    const board = new Board(canvas, new CardTextures(courts, this.settings.back));
    this.board = board;
    this.board.animated = this.settings.animations;
    this.cascade = new Cascade(board);

    this.window = new XpWindow({
      title: 'Solitaire',
      icon,
      size: windowSizeFor(DEFAULT_FELT_W, DEFAULT_FELT_H),
      content: [holder, el('footer', { className: 'status-bar' }, this.status)],
      onVisibility: () => this.updateClock(),
      onClose: () => this.deal(),
    });
    this.window.center();
    this.pointer = setupPointer(canvas, board, {
      ready: () => this.phase === 'playing' && !this.game.isWon,
      interrupt: () => this.interrupt(),
      press: ({ pile, index }) => {
        if (pile.kind === 'stock') {
          this.play((g) => g.drawFromStock());
          return [];
        }
        const cards = this.game.pickUp(pile, index);
        if (cards.length === 0 && pile.kind === 'tableau') this.play((g) => g.flip(pile.index));
        return cards;
      },
      doubleTap: ({ pile }, cards) => {
        if (cards.length !== 1) return false;
        this.play((g) => g.sendToFoundation(pile));
        return true;
      },
      secondary: () => this.collect(),
      canDrop: (cards, to) => this.game.canDrop(cards, to),
      move: (from, index, to) => this.play((g) => g.move(from, index, to)),
      snapBack: () => board.sync(this.game, true),
    });
    this.buildMenus();
    this.bindKeys();

    const fit = () => board.resize(holder.clientWidth, holder.clientHeight, devicePixelRatio);
    fit();
    new ResizeObserver(fit).observe(holder);
    addEventListener('resize', fit);
    document.addEventListener('visibilitychange', () => this.updateClock());

    this.deal();
    requestAnimationFrame(this.frame);
  }

  deal(state: KlondikeState = dealState(shuffledDeck())): void {
    this.cascade.cancel();
    this.pointer.cancel();
    this.game = new Klondike(state, { draw: this.settings.draw, autoFlip: this.settings.autoFlip });
    this.phase = 'playing';
    this.clock = new Stopwatch();
    this.started = false;
    this.penalties = 0;
    this.board.gatherAtStock();
    const delays = new Map<number, number>();
    for (let row = 0; row < 7; row++) {
      for (const column of state.tableau) {
        const card = column.cards[row];
        if (card !== undefined) delays.set(card, delays.size * DEAL_STAGGER_MS);
      }
    }
    this.board.sync(this.game, true, delays);
    this.showStatus();
  }

  private readonly frame = (now: number): void => {
    requestAnimationFrame(this.frame);
    if (this.cascade.running) {
      this.cascade.frame(now);
      return;
    }
    this.board.frame(now);
    this.applyTimePenalties();
    this.showStatus();
    // Efekt začne, až poslední karta dojede na místo.
    if (this.phase === 'playing' && this.game.isWon && !this.board.busy) this.celebrate();
  };

  private play(action: (game: Klondike) => unknown): void {
    if (this.phase !== 'playing' || !action(this.game)) {
      this.board.sync(this.game, true);
      return;
    }
    this.afterMove([]);
  }

  private collect(): void {
    const sent = this.game.collect();
    if (sent.length > 0) this.afterMove(sent);
  }

  /** `sent` jsou karty odeslané na cílová místa; poletí jedna po druhé. */
  private afterMove(sent: CardId[]): void {
    // Když jsou odkryté všechny karty, je vyhráno a zbytek se dohraje sám.
    sent.push(...this.game.autoFinish());
    this.started = true;
    this.updateClock();
    this.board.sync(this.game, true, new Map(sent.map((card, i) => [card, i * COLLECT_STAGGER_MS])));
  }

  private undo(): void {
    if (!this.canUndo) return;
    this.pointer.cancel();
    this.game.undo();
    this.board.sync(this.game, true);
  }

  private get canUndo(): boolean {
    return this.phase === 'playing' && this.game.canUndo && !this.game.isWon;
  }

  private celebrate(): void {
    this.phase = 'celebrating';
    const { timed, draw } = this.settings;
    const seconds = this.clock.seconds;
    const bonus = timed ? this.game.finish(seconds) : 0;
    const { score } = this.game;
    const place = timed ? bestTimes.record(draw, seconds, score) : null;
    this.showStatus();

    this.cascade.start(this.game.state.foundations, async () => {
      this.phase = 'over';
      const finished = this.game;
      const again = await askDealAgain({ seconds: timed ? seconds : null, score, bonus, place });
      if (this.game !== finished) return;
      if (again) this.deal();
      else this.board.invalidate();
    });
  }

  /** Přehraje závěrečný efekt a pak vrátí rozehranou hru tak, jak byla. */
  private demo(): void {
    if (this.phase !== 'playing' || this.game.isWon) return;
    this.pointer.cancel();
    this.phase = 'demo';
    this.updateClock();
    const foundations = fullFoundations(this.game.state.foundations);
    const empty = Array.from({ length: 7 }, () => ({ cards: [], down: 0 }));
    const finished = new Klondike(
      { stock: [], waste: [], wasteFan: 0, foundations, tableau: empty, recycles: 0 },
      this.game.options,
    );
    this.board.sync(finished);
    this.board.frame(performance.now());
    this.cascade.start(foundations, () => {
      this.phase = 'playing';
      this.board.sync(this.game);
      this.updateClock();
    });
  }

  private interrupt(): boolean {
    if (!this.cascade.running) return false;
    this.cascade.stop();
    return true;
  }

  private updateClock(): void {
    const paused = this.phase !== 'playing' || this.game.isWon || document.hidden || !this.window.visible;
    if (this.started && !paused) this.clock.start();
    else this.clock.pause();
  }

  private applyTimePenalties(): void {
    if (!this.settings.timed || this.phase !== 'playing' || this.game.isWon) return;
    const due = Math.floor(this.clock.seconds / SCORE.timePenaltyEvery);
    for (; this.penalties < due; this.penalties++) this.game.applyTimePenalty();
  }

  private showStatus(): void {
    const time = this.settings.timed ? `   Čas: ${formatTime(this.clock.seconds)}` : '';
    const text = `Skóre: ${this.game.score}${time}`;
    if (this.status.textContent !== text) this.status.textContent = text;
  }

  private async options(): Promise<void> {
    const next = await askOptions(this.settings);
    if (!next) return;
    const redeal = next.draw !== this.settings.draw || next.timed !== this.settings.timed;
    this.settings = next;
    saveSettings(next);
    this.board.animated = next.animations;
    this.game.options.autoFlip = next.autoFlip;
    if (redeal) this.deal();
  }

  private async chooseBack(): Promise<void> {
    const back = await askCardBack(this.settings.back);
    if (!back) return;
    this.settings = { ...this.settings, back };
    saveSettings(this.settings);
    this.board.textures.setBack(back);
    if (this.phase === 'playing') this.board.invalidate();
  }

  private buildMenus(): void {
    const playing = () => this.phase === 'playing';
    /** Dialogy se otevírají až po přerušení běžící animace. */
    const calm = (open: () => unknown) => () => {
      if (!this.interrupt()) open();
    };
    buildMenuBar(this.window.menuBar, [
      {
        label: 'Hra',
        items: [
          { label: 'Rozdat', shortcut: 'F2', run: () => this.deal() },
          'separator',
          { label: 'Zpět', shortcut: 'Ctrl+Z', enabled: () => this.canUndo, run: () => this.undo() },
          { label: 'Rub karet…', run: calm(() => this.chooseBack()) },
          { label: 'Možnosti…', run: calm(() => this.options()) },
          'separator',
          { label: 'Nejlepší časy…', run: calm(() => bestTimes.showDialog()) },
          'separator',
          {
            label: 'Konec',
            run: () => {
              this.window.hide();
              this.deal();
            },
          },
        ],
      },
      {
        label: 'Nápověda',
        items: [
          { label: 'Pravidla a ovládání…', shortcut: 'F1', run: calm(showHelp) },
          { label: 'Předvést závěrečný efekt', shortcut: 'Alt+Shift+2', enabled: playing, run: () => this.demo() },
        ],
      },
    ]);
  }

  private bindKeys(): void {
    addEventListener('keydown', (e) => {
      if (dialogOpen() || !this.window.active) return;
      const mod = e.ctrlKey || e.metaKey;
      if (e.key === 'F2') this.deal();
      else if (this.cascade.running) {
        if (['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) return;
        this.cascade.stop();
        return;
      } else if (e.key === 'F1') void showHelp();
      else if (mod && !e.shiftKey && e.key.toLowerCase() === 'z') this.undo();
      else if (e.altKey && e.shiftKey && e.code === 'Digit2') this.demo();
      else return;
      e.preventDefault();
    });
  }
}
