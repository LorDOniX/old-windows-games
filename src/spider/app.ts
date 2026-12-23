import icon from '../assets/spider.svg';
import { askCardBack } from '../cards/backDialog';
import { loadCourtImages, type CourtImages } from '../cards/cardFaces';
import type { CardId } from '../cards/cards';
import { createFelt, keepFitted } from '../cards/felt';
import { windowSizeFor } from '../cards/metrics';
import { setupPointer } from '../cards/pointer';
import { CardTextures } from '../cards/textures';
import { formatTime } from '../ui/bestTimes';
import { dialogOpen } from '../ui/dialog';
import { el } from '../ui/dom';
import { Fireworks } from '../ui/fireworks';
import { buildMenuBar } from '../ui/menu';
import { Stopwatch } from '../ui/stopwatch';
import { XpWindow } from '../ui/window';
import { Board, DEFAULT_FELT_H, DEFAULT_FELT_W, type PileRef } from './board';
import { askAfterLoss, askAfterWin, askGiveUp, askLevel, askReplaceSaved, showEmptyColumn, showHelp } from './dialogs';
import { levelLabel, loadGame, loadSettings, saveGame, saveSettings, stats, statsKey } from './settings';
import { COLUMNS, Spider, dealSpider, type SavedSpider, type Suits } from './spider';

type Phase = 'playing' | 'celebrating' | 'stuck' | 'over';

const DEAL_STAGGER_MS = 14;
const ROW_STAGGER_MS = 45;
const COLLECT_STAGGER_MS = 45;
const HINT_MS = 550;

export class SpiderApp {
  private settings = loadSettings();
  private game!: Spider;
  /** Začátek hry, aby šla hrát znovu. */
  private origin!: SavedSpider;
  private phase: Phase = 'playing';
  private clock = new Stopwatch();
  /** Čas běží až od prvního tahu a teprve pak jde hru prohrát. */
  private started = false;
  private hintIndex = 0;
  private hintTimer = 0;
  private readonly board: Board;
  private readonly fireworks = new Fireworks();
  private readonly pointer: { cancel(): void };
  private readonly score = el('button', { type: 'button', className: 'spider-score', title: 'Poradit tah (M)' });
  private readonly status = el('span');
  readonly window: XpWindow;

  static async create(): Promise<SpiderApp> {
    return new SpiderApp(await loadCourtImages());
  }

  private constructor(courts: CourtImages) {
    const { canvas, holder } = createFelt(this.score, this.fireworks.canvas);
    const board = new Board(canvas, new CardTextures(courts, this.settings.back));
    this.board = board;
    board.animated = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.window = new XpWindow({
      title: 'Spider',
      icon,
      size: windowSizeFor(DEFAULT_FELT_W, DEFAULT_FELT_H),
      content: [holder, el('footer', { className: 'status-bar' }, this.status)],
      onVisibility: () => this.updateClock(),
      onClose: () => {},
    });
    this.window.center();
    this.score.addEventListener('click', () => this.hint());

    this.pointer = setupPointer<PileRef>(canvas, board, {
      ready: () => this.phase === 'playing' && !this.game.isWon,
      interrupt: () => this.interrupt(),
      press: ({ pile, index }) => {
        this.clearHint();
        if (pile !== 'stock') return this.game.pickUp(pile, index);
        this.dealRow();
        return [];
      },
      doubleTap: ({ pile, index }) => {
        const to = pile === 'stock' ? null : this.game.bestTarget(pile, index);
        if (to === null || pile === 'stock') return false;
        this.move(pile, index, to);
        return true;
      },
      secondary: () => {},
      canDrop: (cards, to) => to !== 'stock' && this.game.canDrop(cards, to),
      move: (from, index, to) => this.move(from as number, index, to as number),
      snapBack: () => board.sync(this.game, true),
    });

    this.buildMenus();
    this.bindKeys();
    keepFitted(board, holder);
    document.addEventListener('visibilitychange', () => this.updateClock());
    this.deal();
    requestAnimationFrame(this.frame);
  }

  deal(saved: SavedSpider = { suits: this.settings.suits, state: dealSpider(), moves: 0 }): void {
    this.begin(saved);
    this.origin = saved;
    this.board.gatherAtStock();
    const delays = new Map<CardId, number>();
    for (let row = 0; row < 6; row++) {
      for (const { cards } of saved.state.columns) {
        const card = cards[row];
        if (card !== undefined) delays.set(card, delays.size * DEAL_STAGGER_MS);
      }
    }
    this.board.sync(this.game, true, delays);
  }

  private begin(saved: SavedSpider): void {
    this.fireworks.cancel();
    this.pointer.cancel();
    this.clearHint();
    this.game = new Spider(saved);
    this.phase = 'playing';
    this.clock = new Stopwatch();
    this.started = false;
  }

  private readonly frame = (now: number): void => {
    requestAnimationFrame(this.frame);
    this.board.frame(now);
    this.showScore();
    if (this.phase === 'playing' && this.game.isWon && !this.board.busy) this.celebrate();
  };

  private showScore(): void {
    const score = `Skóre: ${this.game.score}\nTahy: ${this.game.moves}`;
    if (this.score.textContent !== score) this.score.textContent = score;
    const packs = this.game.state.stock.length / COLUMNS;
    const text = `${levelLabel(this.game.suits)}   Zbývá rozdat: ${packs}×   Čas: ${formatTime(this.clock.seconds)}`;
    if (this.status.textContent !== text) this.status.textContent = text;
  }

  private move(from: number, index: number, to: number): void {
    const finished = this.game.move({ from, index, to });
    if (finished) this.afterMove(finished, new Map());
    else this.board.sync(this.game, true);
  }

  private dealRow(): void {
    if (this.phase !== 'playing' || this.game.state.stock.length === 0) return;
    const row = this.game.state.stock.slice(-COLUMNS).reverse();
    const finished = this.game.deal();
    if (finished) this.afterMove(finished, new Map(row.map((card, i) => [card, i * ROW_STAGGER_MS])));
    else void showEmptyColumn();
  }

  /** Hotová řada odlétá od esa po krále, až dojedou karty, které ji dokončily. */
  private afterMove(finished: CardId[][], delays: Map<CardId, number>): void {
    const start = Math.max(0, ...delays.values()) + (finished.length > 0 ? 260 : 0);
    finished.flatMap((run) => run.toReversed()).forEach((card, i) => delays.set(card, start + i * COLLECT_STAGGER_MS));
    this.started = true;
    this.clearHint();
    this.updateClock();
    this.board.sync(this.game, true, delays);
    if (!this.game.isWon && !this.game.hasMoves) void this.stuck();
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
    this.recordLoss();
    this.deal(next === 'again' ? this.origin : undefined);
  }

  private recordLoss(): void {
    stats.record(statsKey(this.game.suits), false, this.game.score);
  }

  private celebrate(): void {
    this.phase = 'celebrating';
    this.updateClock();
    const { score, suits } = this.game;
    const { seconds } = this.clock;
    const record = stats.record(statsKey(suits), true, score);
    this.fireworks.start('Vyhráváš!', async () => {
      this.phase = 'over';
      const finished = this.game;
      const again = await askAfterWin(score, seconds, record);
      if (this.game === finished && again) this.deal();
    });
  }

  /** Ukáže další z možných tahů: nejdřív karty, potom místo, kam patří. */
  private hint(): void {
    if (this.phase !== 'playing' || this.game.isWon) return;
    const hints = this.game.hints();
    const index = this.hintIndex;
    this.clearHint();
    const { stock, columns } = this.game.state;
    if (hints.length === 0) {
      this.flash(this.game.canDeal ? stock.slice(-1) : [], []);
      return;
    }
    const { from, index: at, to } = hints[index % hints.length]!;
    this.hintIndex = index + 1;
    this.flash(this.game.pickUp(from, at), columns[to]!.cards.slice(-1));
  }

  private flash(cards: readonly CardId[], target: readonly CardId[]): void {
    this.board.highlight(cards);
    this.hintTimer = window.setTimeout(() => {
      this.board.highlight(target);
      this.hintTimer = window.setTimeout(() => this.board.highlight([]), HINT_MS);
    }, HINT_MS);
  }

  private clearHint(): void {
    clearTimeout(this.hintTimer);
    this.hintIndex = 0;
    this.board.highlight([]);
  }

  private get canUndo(): boolean {
    return this.phase === 'playing' && this.game.canUndo && !this.game.isWon;
  }

  private undo(): void {
    if (!this.canUndo) return;
    this.pointer.cancel();
    this.clearHint();
    this.game.undo();
    this.updateClock();
    this.board.sync(this.game, true);
  }

  private get inProgress(): boolean {
    return this.started && this.phase === 'playing' && !this.game.isWon;
  }

  /** Rozehraná hra se vzdává jen po potvrzení. */
  private async replace(start: () => void): Promise<void> {
    if (this.interrupt()) return;
    if (this.inProgress) {
      if (!(await askGiveUp())) return;
      this.recordLoss();
    }
    start();
  }

  private async changeLevel(): Promise<void> {
    const suits: Suits | null = await askLevel(this.settings.suits);
    if (suits === null) return;
    await this.replace(() => {
      this.settings = { ...this.settings, suits };
      saveSettings(this.settings);
      this.deal();
    });
  }

  private async save(): Promise<void> {
    if (loadGame() && !(await askReplaceSaved())) return;
    saveGame({ ...this.game.saved, seconds: this.clock.seconds });
    // Uložená hra se nevzdává, dá se k ní vrátit.
    this.deal();
  }

  private open(): void {
    const saved = loadGame();
    if (!saved) return;
    this.begin(saved);
    this.origin = saved;
    this.clock = new Stopwatch(saved.seconds);
    this.started = true;
    this.updateClock();
    this.board.sync(this.game, true);
    saveGame(null);
  }

  private async chooseBack(): Promise<void> {
    const back = await askCardBack(this.settings.back);
    if (!back) return;
    this.settings = { ...this.settings, back };
    saveSettings(this.settings);
    this.board.textures.setBack(back);
    this.board.invalidate();
  }

  private interrupt(): boolean {
    if (!this.fireworks.running) return false;
    this.fireworks.stop();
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
    const playing = () => this.phase === 'playing' && !this.game.isWon;
    buildMenuBar(this.window.menuBar, [
      {
        label: 'Hra',
        items: [
          { label: 'Nová hra', shortcut: 'F2', run: () => this.replace(() => this.deal()) },
          { label: 'Začít znovu', run: () => this.replace(() => this.deal(this.origin)) },
          { label: 'Obtížnost…', shortcut: 'F3', run: calm(() => this.changeLevel()) },
          'separator',
          { label: 'Zpět', shortcut: 'Ctrl+Z', enabled: () => this.canUndo, run: () => this.undo() },
          { label: 'Rozdat další karty', shortcut: 'D', enabled: () => playing() && this.game.state.stock.length > 0, run: () => this.dealRow() },
          { label: 'Poradit tah', shortcut: 'M', enabled: playing, run: () => this.hint() },
          'separator',
          { label: 'Uložit hru', enabled: () => this.inProgress, run: () => this.save() },
          { label: 'Otevřít uloženou', enabled: () => loadGame() !== null, run: () => this.replace(() => this.open()) },
          'separator',
          { label: 'Rub karet…', run: calm(() => this.chooseBack()) },
          { label: 'Statistika…', shortcut: 'F4', run: calm(() => stats.showDialog()) },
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
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();
      if (['shift', 'control', 'alt', 'meta'].includes(key)) return;
      if (e.key === 'F2') void this.replace(() => this.deal());
      else if (this.interrupt()) return;
      else if (e.key === 'F3') void this.changeLevel();
      else if (e.key === 'F4' && !e.altKey) void stats.showDialog();
      else if (e.key === 'F1') void showHelp();
      else if (mod && !e.shiftKey && key === 'z') this.undo();
      else if (!mod && !e.altKey && key === 'd') this.dealRow();
      else if (!mod && !e.altKey && key === 'm') this.hint();
      else return;
      e.preventDefault();
    });
  }
}
