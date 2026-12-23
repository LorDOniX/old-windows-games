import icon from '../assets/tripeaks.svg';
import { askCardBack } from '../cards/backDialog';
import { loadCourtImages, type CourtImages } from '../cards/cardFaces';
import type { CardId } from '../cards/cards';
import { createFelt, keepFitted } from '../cards/felt';
import { windowSizeFor } from '../cards/metrics';
import { CardTextures } from '../cards/textures';
import { askYesNo, dialogOpen, openDialog } from '../ui/dialog';
import { el } from '../ui/dom';
import { Fireworks } from '../ui/fireworks';
import { buildMenuBar } from '../ui/menu';
import { Stats } from '../ui/stats';
import { readStored, writeStored } from '../ui/storage';
import { XpWindow } from '../ui/window';
import { Board, DEFAULT_FELT_H, DEFAULT_FELT_W } from './board';
import { SCORE, TriPeaks, dealTriPeaks, type TriPeaksState } from './tripeaks';

type Phase = 'playing' | 'celebrating' | 'over';

const DEAL_STAGGER_MS = 16;
const HINT_MS = 700;
const BACK_KEY = 'tripeaks.back';
const STATS_KEY = 'tripeaks.stats';

const stats = new Stats('Statistika TriPeaks', [{ key: STATS_KEY }], { best: true, total: true });

const signed = (score: number) => (score < 0 ? `−${-score}` : String(score));

export class TriPeaksApp {
  private back = String(readStored(BACK_KEY) ?? 'blue');
  private game!: TriPeaks;
  /** Začátek hry, aby šla hrát znovu. */
  private origin!: TriPeaksState;
  private phase: Phase = 'playing';
  private hintTimer = 0;
  /** Dosavadní součet ze všech her; čte se jen při změně, ne v každém snímku. */
  private total = 0;
  private readonly board: Board;
  private readonly fireworks = new Fireworks();
  private readonly status = el('span');
  readonly window: XpWindow;

  static async create(): Promise<TriPeaksApp> {
    return new TriPeaksApp(await loadCourtImages());
  }

  private constructor(courts: CourtImages) {
    const { canvas, holder } = createFelt(this.fireworks.canvas);
    const board = new Board(canvas, new CardTextures(courts, this.back));
    this.board = board;
    board.animated = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.window = new XpWindow({
      title: 'TriPeaks',
      icon,
      size: windowSizeFor(DEFAULT_FELT_W, DEFAULT_FELT_H),
      content: [holder, el('footer', { className: 'status-bar' }, this.status)],
      onVisibility: () => {},
      onClose: () => {},
    });
    this.window.center();

    const targetOf = (e: MouseEvent) => board.targetAt(board.toBoard(e.clientX, e.clientY));
    canvas.addEventListener('pointerdown', (e) => {
      if (this.interrupt() || e.button !== 0) return;
      const target = targetOf(e);
      if (target === 'stock') this.play((g) => g.draw());
      else if (target !== null) this.play((g) => g.take(target));
    });
    canvas.addEventListener('pointermove', (e) => {
      const target = this.phase === 'playing' ? targetOf(e) : null;
      canvas.style.cursor = target === 'stock' || (target !== null && this.game.canTake(target)) ? 'pointer' : '';
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    this.buildMenus();
    this.bindKeys();
    keepFitted(board, holder);
    this.deal();
    requestAnimationFrame(this.frame);
  }

  deal(state: TriPeaksState = dealTriPeaks()): void {
    this.fireworks.cancel();
    this.clearHint();
    this.game = new TriPeaks(state);
    this.origin = state;
    this.phase = 'playing';
    this.total = stats.read(STATS_KEY).totalScore;
    this.board.gatherAtStock();
    const delays = new Map<CardId, number>();
    for (const card of [...state.spots, ...state.waste]) if (card !== null) delays.set(card, delays.size * DEAL_STAGGER_MS);
    this.board.sync(this.game, true, delays);
  }

  private readonly frame = (now: number): void => {
    requestAnimationFrame(this.frame);
    this.board.frame(now);
    const { score, streak } = this.game.state;
    const text = `Série: ${streak}   Skóre: ${signed(score)}   Celkem: ${signed(this.total)}`;
    if (this.status.textContent !== text) this.status.textContent = text;
    if (this.phase !== 'playing' || this.board.busy) return;
    if (this.game.isWon) this.celebrate();
    else if (this.game.isLost && !dialogOpen()) void this.lose();
  };

  private play(action: (game: TriPeaks) => boolean): void {
    if (this.phase !== 'playing') return;
    this.clearHint();
    if (action(this.game)) this.board.sync(this.game, true);
  }

  private record(won: boolean): boolean {
    const record = stats.record(STATS_KEY, won, this.game.finalScore);
    this.total = stats.read(STATS_KEY).totalScore;
    return record;
  }

  private celebrate(): void {
    this.phase = 'celebrating';
    const { score } = this.game.state;
    const record = this.record(true);
    this.fireworks.start('Všechny tři!', async () => {
      this.phase = 'over';
      const finished = this.game;
      const body = [
        el('p', { className: 'big', textContent: `Skóre ${signed(score)}` }),
        el('p', { textContent: record ? 'Nové nejlepší skóre! Rozdat další hru?' : 'Všechny tři vrcholy jsou pryč. Rozdat další hru?' }),
      ];
      const answer = await openDialog('Vyhráváš!', body, [{ label: 'Ano', value: 'yes' }, { label: 'Ne', value: '' }]);
      if (this.game === finished && answer === 'yes') this.deal();
    });
  }

  private async lose(): Promise<void> {
    this.phase = 'over';
    const { cardsLeft, finalScore } = this.game;
    const answer = await openDialog(
      'Konec hry',
      [
        el('p', { className: 'big', textContent: `Skóre ${signed(finalScore)}` }),
        el('p', { textContent: `Nejde odebrat žádná karta a balíček je prázdný. Na stole zůstává karet: ${cardsLeft}, každá stojí 5 bodů.` }),
      ],
      [
        { label: 'Nová hra', value: 'new' },
        { label: 'Stejná hra', value: 'again' },
        { label: 'Vrátit tah', value: 'undo' },
      ],
    );
    this.phase = 'playing';
    if (answer !== 'new' && answer !== 'again') {
      this.undo();
      return;
    }
    this.record(false);
    this.deal(answer === 'again' ? this.origin : undefined);
  }

  /** Rozehraná hra se vzdává jen po potvrzení. */
  private async replace(state?: TriPeaksState): Promise<void> {
    if (this.interrupt()) return;
    if (this.phase === 'playing' && this.game.canUndo) {
      const { cardsLeft } = this.game;
      if (!(await askYesNo('TriPeaks', `Vzdát rozehranou hru? Zbylé karty (${cardsLeft}) stojí ${-cardsLeft * SCORE.left} bodů.`))) return;
      this.record(false);
    }
    this.deal(state);
  }

  private hint(): void {
    if (this.phase !== 'playing') return;
    this.clearHint();
    const { spots, stock } = this.game.state;
    const cards = this.game.playable().map((spot) => spots[spot]!);
    this.board.highlight(cards.length > 0 ? cards : stock.slice(-1));
    this.hintTimer = window.setTimeout(() => this.board.highlight([]), HINT_MS);
  }

  private clearHint(): void {
    clearTimeout(this.hintTimer);
    this.board.highlight([]);
  }

  private get canUndo(): boolean {
    return this.phase === 'playing' && this.game.canUndo && !this.game.isWon;
  }

  private undo(): void {
    if (!this.canUndo) return;
    this.clearHint();
    this.game.undo();
    this.board.sync(this.game, true);
  }

  private async chooseBack(): Promise<void> {
    const back = await askCardBack(this.back);
    if (!back) return;
    this.back = back;
    writeStored(BACK_KEY, back);
    this.board.textures.setBack(back);
    this.board.invalidate();
  }

  private async showStats(): Promise<void> {
    await stats.showDialog();
    this.total = stats.read(STATS_KEY).totalScore;
  }

  private interrupt(): boolean {
    if (!this.fireworks.running) return false;
    this.fireworks.stop();
    return true;
  }

  private buildMenus(): void {
    const calm = (open: () => unknown) => () => {
      if (!this.interrupt()) open();
    };
    const playing = () => this.phase === 'playing';
    buildMenuBar(this.window.menuBar, [
      {
        label: 'Hra',
        items: [
          { label: 'Nová hra', shortcut: 'F2', run: () => this.replace() },
          { label: 'Začít znovu', run: () => this.replace(this.origin) },
          'separator',
          { label: 'Zpět', shortcut: 'Ctrl+Z', enabled: () => this.canUndo, run: () => this.undo() },
          { label: 'Otočit kartu', shortcut: 'mezerník', enabled: playing, run: () => this.play((g) => g.draw()) },
          { label: 'Poradit tah', shortcut: 'M', enabled: playing, run: () => this.hint() },
          'separator',
          { label: 'Rub karet…', run: calm(() => this.chooseBack()) },
          { label: 'Statistika…', shortcut: 'F4', run: calm(() => this.showStats()) },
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
      // Mezerník na vybraném tlačítku nabídky patří nabídce.
      if (key === ' ' && (e.target as Element).closest('button')) return;
      if (e.key === 'F2') void this.replace();
      else if (this.interrupt()) return;
      else if (e.key === 'F4' && !e.altKey) void this.showStats();
      else if (e.key === 'F1') void showHelp();
      else if (mod && !e.shiftKey && key === 'z') this.undo();
      else if (key === ' ') this.play((g) => g.draw());
      else if (!mod && !e.altKey && key === 'm') this.hint();
      else return;
      e.preventDefault();
    });
  }
}

async function showHelp(): Promise<void> {
  const rules = [
    'Klikem odebereš odkrytou kartu, která je o jedna vyšší nebo nižší než otočená karta dole. Na barvě nezáleží a král sousedí s esem.',
    'Když žádná nesedí, otoč klikem na balíček nebo mezerníkem další kartu.',
    'První odebraná karta v sérii je za 1 bod, druhá za 2, třetí za 3 a tak dál. Otočení balíčku stojí 5 bodů a sérii ukončí.',
    'Za první dva vrcholy je po 15 bodech, za poslední 30. Každá karta, která na stole zůstane, stojí 5 bodů.',
    'Klávesa M zvýrazní karty, které jdou právě odebrat.',
  ];
  await openDialog(
    'Pravidla a ovládání',
    [
      el('p', { textContent: 'Cílem je odebrat všechny karty ze tří vrcholů.' }),
      el('ul', {}, ...rules.map((textContent) => el('li', { textContent }))),
      el('p', { textContent: 'Skóre se sčítá ze všech her, vynulovat ho jde ve statistice.' }),
    ],
    [{ label: 'OK', value: 'ok' }],
  );
}
