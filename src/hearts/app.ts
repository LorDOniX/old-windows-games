import icon from '../assets/hearts.svg';
import { askCardBack } from '../cards/backDialog';
import { loadCourtImages, type CourtImages } from '../cards/cardFaces';
import type { CardId } from '../cards/cards';
import { Cascade, fullFoundations } from '../cards/cascade';
import { createFelt, keepFitted } from '../cards/felt';
import { windowSizeFor } from '../cards/metrics';
import { CardTextures } from '../cards/textures';
import { dialogOpen } from '../ui/dialog';
import { el } from '../ui/dom';
import { buildMenuBar } from '../ui/menu';
import { XpWindow } from '../ui/window';
import { Board, DEFAULT_FELT_H, DEFAULT_FELT_W } from './board';
import { choosePass, chooseCard } from './bot';
import { askNames, askNewGame, showHelp, showRoundEnd, showScore } from './dialogs';
import { Hearts, PASS_COUNT, PLAYERS, type Refusal } from './hearts';
import { loadSettings, saveSettings } from './settings';

const DEAL_STAGGER_MS = 12;
const THINK_MS = 420;
const LOOK_MS = 900;
const COLLECT_MS = 280;

const DIRECTIONS = ['', 'doleva', 'naproti', 'doprava'];
const REFUSALS: Record<Refusal, string> = {
  twoOfClubs: 'První se vynáší křížová dvojka.',
  followSuit: 'Musíš přiznat barvu.',
  firstTrick: 'V prvním štychu nejde hodit srdce ani pikovou dámu.',
  heartsNotBroken: 'Srdce zatím nejde vynést, nikdo je ještě neodhodil.',
};

export class HeartsApp {
  private settings = loadSettings();
  private game!: Hearts;
  private selected: CardId[] = [];
  private onCard: ((card: CardId) => void) | null = null;
  private timer: { left: number; done: () => void } | null = null;
  private lastTime = 0;
  private readonly board: Board;
  private readonly cascade: Cascade;
  private readonly labels = PLAYERS.map((p) => el('span', { className: `hearts-name p${p}` }));
  private readonly action = el('button', { type: 'button', className: 'xp-button hearts-action', hidden: true });
  private readonly status = el('span');
  readonly window: XpWindow;

  static async create(): Promise<HeartsApp> {
    return new HeartsApp(await loadCourtImages());
  }

  private constructor(courts: CourtImages) {
    const { canvas, holder } = createFelt(...this.labels, this.action);
    this.board = new Board(canvas, new CardTextures(courts, this.settings.back));
    this.board.animated = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.cascade = new Cascade(this.board);
    this.window = new XpWindow({
      title: 'Srdce',
      icon,
      size: windowSizeFor(DEFAULT_FELT_W, DEFAULT_FELT_H),
      content: [holder, el('footer', { className: 'status-bar left' }, this.status)],
      onVisibility: () => {},
      onClose: () => {},
    });
    this.window.center();
    canvas.addEventListener('pointerdown', (e) => {
      if (this.interrupt() || e.button !== 0) return;
      const card = this.board.cardAt(this.board.toBoard(e.clientX, e.clientY));
      if (card !== null) this.onCard?.(card);
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    this.buildMenus();
    this.bindKeys();
    keepFitted(this.board, holder);
    this.newGame();
    requestAnimationFrame(this.frame);
  }

  newGame(): void {
    this.cascade.cancel();
    this.game = new Hearts();
    void this.playGame(this.game);
  }

  private readonly frame = (now: number): void => {
    requestAnimationFrame(this.frame);
    const passed = now - this.lastTime;
    this.lastTime = now;
    if (this.cascade.running) {
      this.cascade.frame(now);
      return;
    }
    this.board.frame(now);
    // Ve schovaném okně a za otevřeným dialogem soupeři čekají.
    if (!this.timer || !this.window.visible || dialogOpen()) return;
    this.timer.left -= Math.min(passed, 100);
    if (this.timer.left > 0) return;
    const { done } = this.timer;
    this.timer = null;
    done();
  };

  /** Celá hra od prvního rozdání. Skončí i tehdy, když ji nahradí nová. */
  private async playGame(game: Hearts): Promise<void> {
    const stale = () => this.game !== game;
    for (;;) {
      this.dealOut();
      await this.wait(52 * DEAL_STAGGER_MS + 300);
      if (stale()) return;
      await this.passCards();
      if (stale()) return;
      while (!game.roundDone) {
        await this.playCard();
        if (stale()) return;
        if (game.trick.length < 4) continue;
        await this.wait(LOOK_MS);
        if (stale()) return;
        game.collectTrick();
        this.sync();
        await this.wait(COLLECT_MS);
        if (stale()) return;
      }
      const moon = game.finishRound();
      this.showNames();
      this.say('');
      if (game.isOver) break;
      await showRoundEnd(game, this.settings.names, moon);
      if (stale()) return;
      game.nextRound();
    }
    if (game.winners.includes(0)) await this.celebrate();
    if (stale()) return;
    const again = await askNewGame(game, this.settings.names);
    if (!stale() && again) this.newGame();
  }

  private dealOut(): void {
    this.onCard = null;
    this.selected = [];
    this.action.hidden = true;
    this.showNames();
    this.say('Rozdává se…');
    this.board.gatherInMiddle();
    const delays = new Map<CardId, number>();
    for (let i = 0; i < 13; i++) {
      for (const hand of this.game.hands) delays.set(hand[i]!, delays.size * DEAL_STAGGER_MS);
    }
    this.board.sync(this.game, true, [], delays);
  }

  private async passCards(): Promise<void> {
    const { game } = this;
    if (game.passOffset === 0) return;
    const direction = DIRECTIONS[game.passOffset]!;
    this.say(`Vyber ${PASS_COUNT} karty, které předáš ${direction}.`);
    this.onCard = (card) => {
      if (this.selected.includes(card)) this.selected = this.selected.filter((c) => c !== card);
      else if (this.selected.length < PASS_COUNT) this.selected.push(card);
      this.action.disabled = this.selected.length !== PASS_COUNT;
      this.sync();
    };
    await this.waitForAction(`Předat ${direction}`, true);
    if (this.game !== game) return;
    this.onCard = null;

    const before = new Set(game.hands[0]!);
    const mine = this.selected;
    game.pass(game.hands.map((hand, p) => (p === 0 ? mine : choosePass(hand))));
    this.selected = game.hands[0]!.filter((card) => !before.has(card));
    this.sync();
    this.say('Vysunuté karty jsou nové.');
    await this.waitForAction('OK', false);
    if (this.game !== game) return;
    this.selected = [];
    this.sync();
  }

  private async playCard(): Promise<void> {
    const { game } = this;
    if (game.turn !== 0) {
      this.say(`Na řadě: ${this.settings.names[game.turn]}`);
      await this.wait(THINK_MS);
      if (this.game !== game) return;
      game.play(chooseCard(game));
    } else {
      this.say(game.trick.length === 0 ? 'Vynášíš.' : 'Jsi na řadě.');
      const card = await new Promise<CardId>((resolve) => {
        this.onCard = (choice) => {
          const refusal = game.refusal(choice);
          if (refusal) this.say(REFUSALS[refusal]);
          else resolve(choice);
        };
      });
      if (this.game !== game) return;
      this.onCard = null;
      game.play(card);
    }
    this.sync();
  }

  /** Vyhraná hra končí stejně jako Solitaire: karty poskáčou ze stolu. */
  private async celebrate(): Promise<void> {
    const { game } = this;
    this.labels.forEach((label) => (label.hidden = true));
    const piles = fullFoundations([[], [], [], []]);
    this.board.showFinale(piles);
    await this.wait(700);
    if (this.game !== game) return;
    await new Promise<void>((resolve) => this.cascade.start(piles, resolve));
    this.board.invalidate();
  }

  private sync(): void {
    this.board.sync(this.game, true, this.selected);
  }

  private wait(ms: number): Promise<void> {
    return new Promise((done) => {
      this.timer = { left: ms, done };
    });
  }

  private waitForAction(label: string, disabled: boolean): Promise<void> {
    Object.assign(this.action, { textContent: label, disabled, hidden: false });
    return new Promise((resolve) => {
      this.action.onclick = () => {
        this.action.hidden = true;
        resolve();
      };
    });
  }

  private say(text: string): void {
    this.status.textContent = text;
  }

  private showNames(): void {
    const { totals } = this.game;
    this.labels.forEach((label, p) => {
      label.hidden = false;
      label.textContent = `${this.settings.names[p]} · ${totals[p]}`;
    });
  }

  private interrupt(): boolean {
    if (!this.cascade.running) return false;
    this.cascade.stop();
    return true;
  }

  private async chooseBack(): Promise<void> {
    const back = await askCardBack(this.settings.back);
    if (!back) return;
    this.settings = { ...this.settings, back };
    saveSettings(this.settings);
    this.board.textures.setBack(back);
    this.board.invalidate();
  }

  private async rename(): Promise<void> {
    const names = await askNames(this.settings.names);
    if (!names) return;
    this.settings = { ...this.settings, names };
    saveSettings(this.settings);
    this.showNames();
  }

  private buildMenus(): void {
    const calm = (open: () => unknown) => () => {
      if (!this.interrupt()) open();
    };
    buildMenuBar(this.window.menuBar, [
      {
        label: 'Hra',
        items: [
          { label: 'Nová hra', shortcut: 'F2', run: () => this.newGame() },
          { label: 'Skóre…', shortcut: 'F9', run: calm(() => showScore(this.game, this.settings.names)) },
          'separator',
          { label: 'Jména hráčů…', run: calm(() => this.rename()) },
          { label: 'Rub karet…', run: calm(() => this.chooseBack()) },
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
      if (e.key === 'F2') this.newGame();
      else if (this.cascade.running) {
        if (['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) return;
        this.cascade.stop();
        return;
      } else if (e.key === 'F9') void showScore(this.game, this.settings.names);
      else if (e.key === 'F1') void showHelp();
      else return;
      e.preventDefault();
    });
  }
}
