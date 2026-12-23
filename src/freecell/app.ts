import icon from '../assets/freecell.svg';
import { loadCourtImages, type CourtImages } from '../cards/cardFaces';
import type { CardId } from '../cards/cards';
import { Cascade } from '../cards/cascade';
import { createFelt, keepFitted } from '../cards/felt';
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
import { askAfterLoss, askAfterWin, askGameNumber, askGiveUp, showHelp } from './dialogs';
import { FreeCell, MAX_GAME, dealGame, type FreeCellState, type PileRef } from './freecell';
import { bestTimes, stats } from './stats';

type Phase = 'playing' | 'celebrating' | 'stuck' | 'over';

const DEAL_STAGGER_MS = 12;
const COLLECT_STAGGER_MS = 90;

export class FreeCellApp {
  private game!: FreeCell;
  private number = 1;
  private phase: Phase = 'playing';
  private clock = new Stopwatch();
  /** Čas běží až od prvního tahu a teprve pak jde hru prohrát. */
  private started = false;
  private selected: PileRef | null = null;
  private readonly board: Board;
  private readonly cascade: Cascade;
  private readonly king: HTMLElement;
  private readonly pointer: { cancel(): void };
  private readonly status = el('span');
  readonly window: XpWindow;

  static async create(): Promise<FreeCellApp> {
    return new FreeCellApp(await loadCourtImages());
  }

  private constructor(courts: CourtImages) {
    const king = kingPortrait(courts);
    this.king = king;
    const { canvas, holder } = createFelt(king);
    const board = new Board(canvas, new CardTextures(courts, 'blue'));
    this.board = board;
    board.animated = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.cascade = new Cascade(board);
    this.window = new XpWindow({
      title: 'FreeCell',
      icon,
      size: windowSizeFor(DEFAULT_FELT_W, DEFAULT_FELT_H),
      content: [holder, el('footer', { className: 'status-bar' }, this.status)],
      onVisibility: () => this.updateClock(),
      onClose: () => {},
    });
    this.window.center();

    this.pointer = setupPointer<PileRef>(canvas, board, {
      ready: () => this.phase === 'playing' && !this.game.isWon,
      interrupt: () => this.interrupt(),
      press: ({ pile, index }) => this.game.pickUp(pile, index),
      tap: ({ pile }) => this.tap(pile),
      doubleTap: ({ pile, index }, cards) => {
        const to = cards.length === 1 ? this.game.shortcut(cards[0]!) : null;
        this.select(null);
        if (to) this.move(pile, index, to);
        return to !== null;
      },
      secondary: () => {},
      canDrop: (cards, to) => this.game.canDrop(cards, to),
      move: (from, index, to) => this.move(from, index, to),
      snapBack: () => board.sync(this.game, true),
    });
    // Král se dívá na tu stranu, kde je myš.
    canvas.addEventListener('pointermove', (e) => {
      king.classList.toggle('right', board.toBoard(e.clientX, e.clientY).x > board.width / 2);
    });
    canvas.addEventListener('pointerdown', (e) => {
      if (e.button === 2 && this.phase === 'playing') board.peek(board.cardAt(board.toBoard(e.clientX, e.clientY)));
    });
    addEventListener('pointerup', (e) => e.button === 2 && board.peek(null));

    this.buildMenus();
    this.bindKeys();
    keepFitted(board, holder);
    document.addEventListener('visibilitychange', () => this.updateClock());
    this.deal();
    requestAnimationFrame(this.frame);
  }

  deal(number = 1 + Math.floor(Math.random() * MAX_GAME), state: FreeCellState = dealGame(number)): void {
    this.cascade.cancel();
    this.pointer.cancel();
    this.number = number;
    this.game = new FreeCell(state);
    this.phase = 'playing';
    this.clock = new Stopwatch();
    this.started = false;
    this.king.hidden = false;
    this.select(null);
    this.board.gatherBelow();
    const delays = new Map<CardId, number>();
    for (let row = 0; row < 7; row++) {
      for (const column of state.columns) {
        const card = column[row];
        if (card !== undefined) delays.set(card, delays.size * DEAL_STAGGER_MS);
      }
    }
    this.board.sync(this.game, true, delays);
  }

  private readonly frame = (now: number): void => {
    requestAnimationFrame(this.frame);
    if (this.cascade.running) {
      this.cascade.frame(now);
      return;
    }
    this.board.frame(now);
    const text = `Hra č. ${this.number}   Zbývá karet: ${this.game.cardsLeft}   Čas: ${formatTime(this.clock.seconds)}`;
    if (this.status.textContent !== text) this.status.textContent = text;
    if (this.phase === 'playing' && this.game.isWon && !this.board.busy) this.celebrate();
  };

  /** První klik vybere sloupec nebo pole, druhý tam pošle tolik karet, kolik jde. */
  private tap(pile: PileRef): void {
    const from = this.selected;
    if (!from) {
      this.select(pile);
      return;
    }
    this.select(null);
    if (from.kind === pile.kind && from.index === pile.index) return;
    const index = this.game.bestRun(from, pile);
    if (index >= 0) this.move(from, index, pile);
    else this.select(pile);
  }

  private select(pile: PileRef | null): void {
    const cards = pile && pile.kind !== 'home' ? this.game.pickUp(pile, this.lastIndex(pile)) : [];
    this.selected = cards.length > 0 ? pile : null;
    this.board.highlight(cards);
  }

  private lastIndex(pile: PileRef): number {
    return pile.kind === 'column' ? this.game.state.columns[pile.index]!.length - 1 : 0;
  }

  private move(from: PileRef, index: number, to: PileRef): void {
    this.select(null);
    if (this.game.move(from, index, to)) {
      const sent = this.game.autoPlay();
      this.started = true;
      this.updateClock();
      this.board.sync(this.game, true, new Map(sent.map((card, i) => [card, (i + 1) * COLLECT_STAGGER_MS])));
      if (!this.game.isWon && !this.game.hasMoves) void this.stuck();
    } else {
      this.board.sync(this.game, true);
    }
  }

  private async stuck(): Promise<void> {
    this.phase = 'stuck';
    this.updateClock();
    const next = await askAfterLoss();
    this.phase = 'playing';
    if (next === 'undo') {
      this.undo();
      return;
    }
    stats.record('freecell.stats', false);
    if (next === 'again') this.deal(this.number);
    else this.deal();
  }

  private celebrate(): void {
    this.phase = 'celebrating';
    this.king.hidden = true;
    this.updateClock();
    const { seconds } = this.clock;
    const place = bestTimes.record('all', seconds);
    stats.record('freecell.stats', true);
    this.cascade.start(this.game.state.home, async () => {
      this.phase = 'over';
      const finished = this.game;
      const again = await askAfterWin(seconds, place);
      if (this.game !== finished) return;
      if (again) this.deal();
      else this.board.invalidate();
    });
  }

  private get canUndo(): boolean {
    return this.phase === 'playing' && this.game.canUndo && !this.game.isWon;
  }

  private undo(): void {
    if (!this.canUndo) return;
    this.pointer.cancel();
    this.select(null);
    this.game.undo();
    this.updateClock();
    this.board.sync(this.game, true);
  }

  /** Rozehraná hra se vzdává jen po potvrzení. */
  private async replace(choose: () => number | undefined | Promise<number | null>): Promise<void> {
    if (this.interrupt()) return;
    const number = await choose();
    if (number === null) return;
    if (this.started && this.phase === 'playing' && !this.game.isWon) {
      if (!(await askGiveUp())) return;
      stats.record('freecell.stats', false);
    }
    this.deal(number);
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

  private buildMenus(): void {
    const calm = (open: () => unknown) => () => {
      if (!this.interrupt()) open();
    };
    buildMenuBar(this.window.menuBar, [
      {
        label: 'Hra',
        items: [
          { label: 'Nová hra', shortcut: 'F2', run: () => this.replace(() => undefined) },
          { label: 'Vybrat hru…', shortcut: 'F3', run: () => this.replace(() => askGameNumber(this.number)) },
          { label: 'Začít znovu', run: () => this.replace(() => this.number) },
          'separator',
          { label: 'Zpět', shortcut: 'Ctrl+Z', enabled: () => this.canUndo, run: () => this.undo() },
          'separator',
          { label: 'Statistika…', shortcut: 'F4', run: calm(() => stats.showDialog()) },
          { label: 'Nejlepší časy…', run: calm(() => bestTimes.showDialog()) },
          'separator',
          { label: 'Konec', run: () => this.window.hide() },
        ],
      },
      { label: 'Nápověda', items: [{ label: 'Pravidla a ovládání…', shortcut: 'F1', run: calm(showHelp) }] },
    ]);
  }

  private bindKeys(): void {
    addEventListener('keydown', (e) => {
      if (dialogOpen() || !this.window.active) return;
      if (e.key === 'F2') void this.replace(() => undefined);
      else if (this.cascade.running) {
        if (['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) return;
        this.cascade.stop();
        return;
      } else if (e.key === 'F3') void this.replace(() => askGameNumber(this.number));
      else if (e.key === 'F4' && !e.altKey) void stats.showDialog();
      else if (e.key === 'F1') void showHelp();
      else if (e.key === 'Escape') this.select(null);
      else if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z') this.undo();
      else return;
      e.preventDefault();
    });
  }
}

/** Portrét krále mezi volnými a cílovými poli: výřez z karty. */
function kingPortrait(courts: CourtImages): HTMLElement {
  const canvas = el('canvas', { className: 'fc-king', width: 128, height: 128 });
  const image = courts.get('king-hearts')!;
  const { naturalWidth: w, naturalHeight: h } = image;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, 128, 128);
  ctx.drawImage(image, w * 0.24, h * 0.04, w * 0.52, w * 0.52, 0, 0, 128, 128);
  canvas.setAttribute('aria-hidden', 'true');
  return canvas;
}
