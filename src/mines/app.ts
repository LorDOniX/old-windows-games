import icon from '../assets/mines.svg';
import { dialogOpen } from '../ui/dialog';
import { el } from '../ui/dom';
import { buildMenuBar } from '../ui/menu';
import { Stopwatch } from '../ui/stopwatch';
import { XpWindow } from '../ui/window';
import { askCustomLevel, showHelp, showRecord } from './dialogs';
import { Minefield } from './minefield';
import { setupMinesPointer } from './pointer';
import { LEVELS, bestTimes, levelOf, loadSettings, saveSettings, type MinesSettings } from './settings';
import type { Face } from './sprites';
import { MinesView } from './view';

/** Titulek, nabídka a rámeček okna. */
const CHROME_H = 60;
const CHROME_W = 8;
const MAX_SECONDS = 999;

export class MinesApp {
  readonly window: XpWindow;
  private settings = loadSettings();
  private field = new Minefield(levelOf(this.settings));
  private clock = new Stopwatch();
  private pressedCells: ReadonlySet<number> = new Set();
  private facePressed = false;
  private readonly view: MinesView;

  constructor() {
    const canvas = el('canvas', { className: 'minefield' });
    canvas.setAttribute('aria-label', 'Minové pole');
    this.view = new MinesView(canvas);
    this.window = new XpWindow({
      title: 'Hledání min',
      icon,
      content: [canvas],
      onVisibility: () => this.updateClock(),
      onClose: () => this.restart(),
    });
    setupMinesPointer(this.view, {
      playable: () => !this.field.over,
      isOpen: (i) => this.field.cells[i]!.open,
      neighbours: (i) => this.field.neighbours(i),
      open: (i) => this.play((f) => f.open(i)),
      chord: (i) => this.play((f) => f.chord(i)),
      mark: (i) => this.play((f) => f.cycleMark(i, this.settings.questions)),
      restart: () => this.restart(),
      pressing: (cells, face) => {
        this.pressedCells = cells;
        this.facePressed = face;
        this.draw();
      },
    });
    this.buildMenus();
    addEventListener('keydown', (e) => {
      if (dialogOpen() || !this.window.active) return;
      if (e.key === 'F2') this.restart();
      else if (e.key === 'F1') void showHelp();
      else return;
      e.preventDefault();
    });
    addEventListener('resize', () => this.fit());
    document.addEventListener('visibilitychange', () => this.updateClock());
    setInterval(() => this.clock.running && this.draw(), 100);

    this.applyLevel();
    this.window.center();
  }

  restart(): void {
    this.field = new Minefield(levelOf(this.settings));
    this.clock = new Stopwatch();
    this.draw();
  }

  /** Jako v originálu skočí počítadlo na 1 hned při prvním odkrytí. */
  private get seconds(): number {
    return this.field.status === 'ready' ? 0 : Math.min(MAX_SECONDS, this.clock.seconds + 1);
  }

  private get face(): Face {
    if (this.facePressed) return 'smilePressed';
    if (this.field.status === 'won') return 'cool';
    if (this.field.status === 'lost') return 'dead';
    return this.pressedCells.size > 0 ? 'ooh' : 'smile';
  }

  private play(action: (field: Minefield) => boolean): void {
    if (!action(this.field)) return;
    this.updateClock();
    this.draw();
    if (this.field.status === 'won') this.celebrate();
  }

  private celebrate(): void {
    const level = LEVELS.find((l) => l.key === this.settings.level);
    if (!level) return;
    const { seconds } = this;
    if (bestTimes.record(level.key, seconds) === 1) void showRecord(level.label, seconds);
  }

  private updateClock(): void {
    if (this.field.status === 'playing' && !document.hidden && this.window.visible) this.clock.start();
    else this.clock.pause();
  }

  private draw(): void {
    this.view.draw(this.field, this.seconds, this.face, this.pressedCells);
  }

  private fit(): void {
    this.view.resize(innerWidth - CHROME_W, (innerHeight - CHROME_H) * 0.96, devicePixelRatio);
    this.draw();
  }

  private applyLevel(): void {
    this.view.setLevel(levelOf(this.settings));
    this.restart();
    this.fit();
    this.window.fitOnScreen();
  }

  private change(settings: Partial<MinesSettings>): void {
    this.settings = { ...this.settings, ...settings };
    saveSettings(this.settings);
  }

  private buildMenus(): void {
    buildMenuBar(this.window.menuBar, [
      {
        label: 'Hra',
        items: [
          { label: 'Nová', shortcut: 'F2', run: () => this.restart() },
          'separator',
          ...LEVELS.map(({ key, label }) => ({
            label,
            checked: () => this.settings.level === key,
            run: () => {
              this.change({ level: key });
              this.applyLevel();
            },
          })),
          {
            label: 'Vlastní…',
            checked: () => this.settings.level === 'custom',
            run: async () => {
              const custom = await askCustomLevel(levelOf(this.settings));
              if (!custom) return;
              this.change({ level: 'custom', custom });
              this.applyLevel();
            },
          },
          'separator',
          {
            label: 'Otazníky (?)',
            checked: () => this.settings.questions,
            run: () => this.change({ questions: !this.settings.questions }),
          },
          'separator',
          { label: 'Nejlepší časy…', run: () => void bestTimes.showDialog() },
          'separator',
          {
            label: 'Konec',
            run: () => {
              this.window.hide();
              this.restart();
            },
          },
        ],
      },
      { label: 'Nápověda', items: [{ label: 'Pravidla a ovládání…', shortcut: 'F1', run: () => void showHelp() }] },
    ]);
  }
}
