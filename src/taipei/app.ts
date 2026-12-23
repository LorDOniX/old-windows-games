import icon from '../assets/taipei.svg';
import { BestTimes, formatTime } from '../ui/bestTimes';
import { askYesNo, dialogOpen, openDialog } from '../ui/dialog';
import { el } from '../ui/dom';
import { Fireworks } from '../ui/fireworks';
import { buildMenuBar } from '../ui/menu';
import { Stopwatch } from '../ui/stopwatch';
import { readStored, writeStored } from '../ui/storage';
import { XpWindow } from '../ui/window';
import { FORTUNES } from './fortunes';
import { LAYOUTS, findLayout, type LayoutId } from './layouts';
import { Taipei, type Pair } from './taipei';
import { View } from './view';

type Phase = 'playing' | 'celebrating' | 'over';

interface Settings {
  layout: LayoutId;
  dimBlocked: boolean;
}

const SETTINGS_KEY = 'taipei.settings';
const HINT_MS = 1500;

const bestTimes = new BestTimes<LayoutId>(
  'taipei.bestTimes',
  LAYOUTS.map(({ id, label }) => ({ key: id, label })),
  false,
);

export class TaipeiApp {
  private settings: Settings = {
    layout: 'turtle',
    dimBlocked: false,
    ...(readStored(SETTINGS_KEY) as Partial<Settings> | null),
  };
  private game!: Taipei;
  private phase: Phase = 'playing';
  private clock = new Stopwatch();
  /** Čas běží až od prvního kliknutí na kámen. */
  private started = false;
  /** Zamíchaná hra se do nejlepších časů nepočítá. */
  private shuffled = false;
  private selected: number | null = null;
  private hintIndex = 0;
  private hintTimer = 0;
  /** Počet možných tahů; počítá se po tahu, ne v každém snímku. */
  private moves = 0;
  private readonly view: View;
  private readonly fireworks = new Fireworks();
  private readonly status = el('span');
  readonly window: XpWindow;

  constructor() {
    const canvas = el('canvas', { className: 'felt' });
    canvas.setAttribute('aria-label', 'Herní plocha');
    const holder = el('div', { className: 'felt-holder taipei' }, canvas, this.fireworks.canvas);
    this.view = new View(canvas);
    this.view.animated = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.view.dimBlocked = this.settings.dimBlocked;
    const scale = Math.min(1.5, (innerWidth * 0.86) / 860, (innerHeight * 0.86) / 640);
    this.window = new XpWindow({
      title: 'Taipei',
      icon,
      size: { width: Math.round(860 * scale), height: Math.round(640 * scale) },
      content: [holder, el('footer', { className: 'status-bar' }, this.status)],
      onVisibility: () => this.updateClock(),
      onClose: () => {},
    });
    this.window.center();

    canvas.addEventListener('pointerdown', (e) => {
      if (this.interrupt() || e.button !== 0 || this.phase !== 'playing') return;
      this.tap(this.view.tileAt(e.clientX, e.clientY));
    });
    canvas.addEventListener('pointermove', (e) => {
      const tile = this.phase === 'playing' && e.pointerType === 'mouse' ? this.view.tileAt(e.clientX, e.clientY) : null;
      canvas.style.cursor = tile !== null && this.game.isFree(tile) ? 'pointer' : '';
    });
    canvas.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      this.select(null);
    });

    this.buildMenus();
    this.bindKeys();
    const fit = () => this.view.resize(holder.clientWidth, holder.clientHeight, Math.min(2, devicePixelRatio));
    this.deal();
    fit();
    new ResizeObserver(fit).observe(holder);
    document.addEventListener('visibilitychange', () => this.updateClock());
    requestAnimationFrame(this.frame);
  }

  /** S lícemi z předchozí hry rozdá znovu tutéž. */
  deal(game: Taipei = new Taipei(findLayout(this.settings.layout).spots)): void {
    this.fireworks.cancel();
    this.game = game;
    this.phase = 'playing';
    this.clock = new Stopwatch();
    this.started = this.shuffled = false;
    this.selected = null;
    this.clearHint();
    this.view.deal(game);
    this.countMoves();
  }

  private readonly frame = (now: number): void => {
    requestAnimationFrame(this.frame);
    this.view.frame(now);
    const text = `${findLayout(this.settings.layout).label}   Zbývá: ${this.game.left}   Možné tahy: ${this.moves}   Čas: ${formatTime(this.clock.seconds)}`;
    if (this.status.textContent !== text) this.status.textContent = text;
    if (this.phase !== 'playing' || this.view.busy) return;
    if (this.game.isWon) this.celebrate();
    else if (this.moves === 0 && !dialogOpen()) void this.stuck();
  };

  private tap(tile: number | null): void {
    this.clearHint();
    if (tile === null) {
      this.select(null);
      return;
    }
    this.started = true;
    this.updateClock();
    if (!this.game.isFree(tile)) {
      this.view.refuse(tile);
      return;
    }
    const { selected } = this;
    if (selected !== null && this.game.remove(selected, tile)) {
      this.selected = null;
      this.view.removePair([selected, tile]);
      this.view.sync(this.game);
      this.countMoves();
      this.updateClock();
    } else {
      this.select(selected === tile ? null : tile);
    }
  }

  private select(tile: number | null): void {
    this.selected = tile;
    this.view.sync(this.game, { selected: tile });
  }

  private countMoves(): void {
    this.moves = this.game.pairs().length;
  }

  private hint(): void {
    if (!this.playing) return;
    const pairs = this.game.pairs();
    const index = this.hintIndex;
    this.clearHint();
    this.selected = null;
    const pair: Pair = pairs[index % pairs.length]!;
    this.hintIndex = index + 1;
    this.view.sync(this.game, { hint: pair });
    this.hintTimer = window.setTimeout(() => this.view.sync(this.game, { selected: this.selected }), HINT_MS);
  }

  private clearHint(): void {
    clearTimeout(this.hintTimer);
    this.hintIndex = 0;
  }

  private async stuck(): Promise<void> {
    this.phase = 'over';
    this.updateClock();
    const answer = await openDialog(
      'Konec tahů',
      [el('p', { textContent: `Nezbývá žádná volná dvojice. Na stole je ještě kamenů: ${this.game.left}.` })],
      [
        { label: 'Zamíchat zbylé', value: 'shuffle' },
        { label: 'Vrátit tah', value: 'undo' },
        { label: 'Nová hra', value: 'new' },
      ],
    );
    this.phase = 'playing';
    if (answer === 'new') this.deal();
    else if (answer === 'shuffle') await this.shuffle();
    else this.undo();
  }

  private async shuffle(): Promise<void> {
    if (!this.playing && this.moves > 0) return;
    if (this.game.reshuffle()) {
      this.shuffled = true;
      this.refresh();
      return;
    }
    await openDialog(
      'Taipei',
      [el('p', { textContent: 'Zbylé kameny leží tak, že je zamíchání nezachrání. Zkus vrátit pár tahů.' })],
      [{ label: 'OK', value: 'ok' }],
    );
  }

  private get playing(): boolean {
    return this.phase === 'playing' && !this.game.isWon && this.moves > 0;
  }

  private get canUndo(): boolean {
    return this.phase === 'playing' && this.game.canUndo && !this.game.isWon;
  }

  private undo(): void {
    if (!this.canUndo) return;
    this.view.settle();
    this.game.undo();
    this.refresh();
  }

  private refresh(): void {
    this.clearHint();
    this.select(null);
    this.countMoves();
    this.updateClock();
  }

  private celebrate(): void {
    this.phase = 'celebrating';
    this.updateClock();
    const { seconds } = this.clock;
    const place = this.shuffled ? null : bestTimes.record(this.settings.layout, seconds);
    this.fireworks.start('Uklizeno!', async () => {
      this.phase = 'over';
      const finished = this.game;
      const fortune = FORTUNES[Math.floor(Math.random() * FORTUNES.length)]!;
      const body = [
        el('p', { className: 'fortune', textContent: fortune }),
        el('p', { textContent: `Čas ${formatTime(seconds)}${place === null ? '' : place === 1 ? ', nový nejlepší!' : `, ${place}. nejlepší`}` }),
        el('p', { textContent: 'Rozdat další hru?' }),
      ];
      const answer = await openDialog('Koláček štěstí', body, [{ label: 'Ano', value: 'yes' }, { label: 'Ne', value: '' }]);
      if (this.game === finished && answer === 'yes') this.deal();
    });
  }

  /** Rozehraná hra se zahazuje jen po potvrzení. */
  private async replace(start: () => void): Promise<void> {
    if (this.interrupt()) return;
    if (this.canUndo && !(await askYesNo('Taipei', 'Zahodit rozehranou hru?'))) return;
    start();
  }

  private again(): void {
    // Vrácením všech tahů se obnoví i líce před případným zamícháním.
    while (this.game.undo());
    this.deal(new Taipei(this.game.spots, this.game.faces));
  }

  private saveSettings(next: Partial<Settings>): void {
    this.settings = { ...this.settings, ...next };
    writeStored(SETTINGS_KEY, this.settings);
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
    buildMenuBar(this.window.menuBar, [
      {
        label: 'Hra',
        items: [
          { label: 'Nová hra', shortcut: 'F2', run: () => this.replace(() => this.deal()) },
          { label: 'Začít znovu', run: () => this.replace(() => this.again()) },
          'separator',
          { label: 'Zpět', shortcut: 'Ctrl+Z', enabled: () => this.canUndo, run: () => this.undo() },
          { label: 'Poradit dvojici', shortcut: 'M', enabled: () => this.playing, run: () => this.hint() },
          { label: 'Zamíchat zbylé kameny', enabled: () => this.playing, run: () => this.shuffle() },
          'separator',
          {
            label: 'Ztmavit zablokované',
            checked: () => this.settings.dimBlocked,
            run: () => {
              this.saveSettings({ dimBlocked: !this.settings.dimBlocked });
              this.view.dimBlocked = this.settings.dimBlocked;
              this.view.sync(this.game, { selected: this.selected });
            },
          },
          { label: 'Nejlepší časy…', run: calm(() => bestTimes.showDialog()) },
          'separator',
          { label: 'Konec', run: () => this.window.hide() },
        ],
      },
      {
        label: 'Rozložení',
        items: LAYOUTS.map(({ id, label }) => ({
          label,
          checked: () => this.settings.layout === id,
          run: () =>
            this.replace(() => {
              this.saveSettings({ layout: id });
              this.deal();
            }),
        })),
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
      else if (e.key === 'F1') void showHelp();
      else if (e.key === 'Escape') this.select(null);
      else if (mod && !e.shiftKey && key === 'z') this.undo();
      else if (!mod && !e.altKey && key === 'm') this.hint();
      else return;
      e.preventDefault();
    });
  }
}

async function showHelp(): Promise<void> {
  const rules = [
    'Kámen je volný, když na něm nic neleží a aspoň zleva nebo zprava ho nic nesvírá.',
    'Klikni na dva stejné volné kameny a zmizí. Květiny (červené číslo) se párují libovolně mezi sebou, roční období (modré číslo) taky.',
    'Každá rozdaná hra má řešení, ale jde si ho i zavřít.',
    'Klávesa M ukáže volnou dvojici, Ctrl+Z vrací tahy. Když tahy dojdou, jde zbylé kameny zamíchat.',
    'Hra se zamíchanými kameny se do nejlepších časů nepočítá.',
  ];
  await openDialog(
    'Pravidla a ovládání',
    [
      el('p', { textContent: 'Cílem je odebrat po dvojicích všech 144 kamenů.' }),
      el('ul', {}, ...rules.map((textContent) => el('li', { textContent }))),
      el('p', { textContent: 'Písmena na kamenech s větry jsou světové strany: východ, jih, západ a sever.' }),
    ],
    [{ label: 'OK', value: 'ok' }],
  );
}
