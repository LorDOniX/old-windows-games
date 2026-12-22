import icon from '../assets/pinball.svg';
import { dialogOpen } from '../ui/dialog';
import { el } from '../ui/dom';
import { buildMenuBar } from '../ui/menu';
import { XpWindow } from '../ui/window';
import { askPlayAgain, showHelp } from './dialogs';
import { Panel } from './panel';
import { STEP, World } from './physics';
import { PinballGame } from './rules';
import { bestScore, loadSound, recordScore, saveSound, showHighScores } from './settings';
import { Sound } from './sound';
import type { TableEvent } from './table';
import { PinballView } from './view';

const CHARGE_SECONDS = 1.1;
/** Delší výpadek snímků se nedohání, hra by poskočila. */
const MAX_FRAME = 0.05;
const NUDGE = 3.2;

type Action = 'left' | 'right' | 'plunger' | 'nudgeLeft' | 'nudgeRight' | 'nudgeUp';

/** Podle polohy klávesy, takže nezáleží na české nebo anglické klávesnici. */
const KEYS: Record<string, Action> = {
  KeyZ: 'left',
  ArrowLeft: 'left',
  Slash: 'right',
  ArrowRight: 'right',
  Space: 'plunger',
  ArrowDown: 'plunger',
  KeyX: 'nudgeLeft',
  Period: 'nudgeRight',
  ArrowUp: 'nudgeUp',
};

export class PinballApp {
  readonly window: XpWindow;
  private world = new World();
  private game!: PinballGame;
  private readonly view: PinballView;
  private readonly panel = new Panel();
  private readonly sound = new Sound();
  private readonly paused = el('div', { className: 'pb-paused', textContent: 'Pauza' });
  /** Co drží klávesy a prsty; pálka padá, až ji nedrží nic. */
  private readonly held = new Map<string, Action>();
  private userPaused = false;
  private charge = 0;
  private best = bestScore();
  private lastTime = performance.now();
  private pending = 0;
  private clock = 0;

  constructor() {
    this.sound.enabled = loadSound();
    const canvas = el('canvas', { className: 'pb-canvas' });
    canvas.setAttribute('aria-label', 'Pinballový stůl');
    this.view = new PinballView(canvas);
    const holder = el('div', { className: 'pb-holder' }, canvas, this.paused);
    const height = Math.min(innerHeight * 0.92, 980);
    this.window = new XpWindow({
      title: 'Hlubina – 3D pinball',
      icon,
      size: { width: Math.round(Math.min(innerWidth * 0.94, height * 0.98)), height: Math.round(height) },
      content: [el('div', { className: 'pb-body' }, holder, this.panel.element)],
      onVisibility: () => this.releaseAll(),
      onClose: () => this.restart(),
    });
    this.window.center();
    this.buildMenus();
    this.bindKeys();
    this.bindPointer(canvas);

    const fit = () => this.view.resize(holder.clientWidth, holder.clientHeight, devicePixelRatio);
    fit();
    new ResizeObserver(() => {
      fit();
      this.draw(0);
    }).observe(holder);

    this.restart();
    requestAnimationFrame(this.frame);
  }

  restart(): void {
    this.game = new PinballGame((moment) => this.sound.moment(moment));
    this.world.resetBall();
    this.charge = 0;
    this.userPaused = false;
  }

  private get running(): boolean {
    return !this.userPaused && !this.game.over && this.window.active && !dialogOpen() && !document.hidden;
  }

  private readonly frame = (now: number): void => {
    requestAnimationFrame(this.frame);
    const dt = Math.min(MAX_FRAME, (now - this.lastTime) / 1000);
    this.lastTime = now;
    if (!this.window.visible) return;
    const idle = !this.running;
    this.paused.hidden = !idle || this.game.over;
    if (!idle) this.advance(dt);
    this.draw(idle ? 0 : dt);
  };

  private advance(dt: number): void {
    const holds = (action: Action) => [...this.held.values()].includes(action);
    this.world.flippers.forEach((flipper, i) => {
      const pressed = holds(i === 0 ? 'left' : 'right') && !this.game.tilted;
      if (pressed !== flipper.pressed) {
        flipper.pressed = pressed;
        this.sound.flipper(pressed);
        if (pressed) this.game.rotateLanes(i === 0 ? -1 : 1);
      }
    });

    if (holds('plunger') && this.world.readyToLaunch) {
      this.charge = Math.min(1, this.charge + dt / CHARGE_SECONDS);
    } else if (this.charge > 0) {
      if (this.world.launch(this.charge)) this.sound.launch(this.charge);
      this.charge = 0;
    }

    this.clock += dt;
    this.game.tick(dt);
    this.pending += dt;
    while (this.pending >= STEP) {
      this.pending -= STEP;
      for (const event of this.world.step()) this.happen(event);
    }
  }

  private happen(event: TableEvent): void {
    if (event.type === 'bumper') this.view.flashBumper(event.index);
    else if (event.type === 'sling') this.view.flashSling(event.index);
    else if (event.type === 'target') this.view.flashTarget(event.id);
    if (!this.game.tilted) this.sound.event(event);
    if (this.game.handle(event) === 'serve') this.world.resetBall();
    else if (this.game.over) void this.finish();
  }

  private async finish(): Promise<void> {
    const { game } = this;
    this.releaseAll();
    const place = recordScore(game.score, game.completed);
    this.best = bestScore();
    const again = await askPlayAgain(game, place);
    if (again && this.game === game) this.restart();
  }

  private draw(dt: number): void {
    this.view.draw(this.world, this.game, this.charge, this.clock, dt);
    this.panel.update(this.game, this.best);
  }

  private press(source: string, action: Action): void {
    this.sound.unlock();
    if (!this.running) return;
    if (action === 'nudgeLeft') this.nudge(NUDGE, 1);
    else if (action === 'nudgeRight') this.nudge(-NUDGE, 1);
    else if (action === 'nudgeUp') this.nudge(0, NUDGE);
    else this.held.set(source, action);
  }

  private nudge(dx: number, dy: number): void {
    if (this.world.inLane || !this.game.nudge()) return;
    this.world.nudge(dx, dy);
    this.view.bump(dx, dy);
  }

  private releaseAll(): void {
    this.held.clear();
    this.charge = 0;
  }

  private togglePause(): void {
    this.userPaused = !this.userPaused;
    this.releaseAll();
  }

  private bindKeys(): void {
    addEventListener('keydown', (e) => {
      if (dialogOpen() || !this.window.active || e.ctrlKey || e.metaKey || e.altKey) return;
      const action = KEYS[e.code];
      // Otevřená nabídka si šipky a mezerník nechává pro sebe.
      if (action && (e.target as Element).closest?.('.menu-bar')) return;
      if (action) {
        if (!e.repeat) this.press(e.code, action);
      } else if (e.key === 'F2') this.restart();
      else if (e.key === 'F3' || e.code === 'KeyP') this.togglePause();
      else if (e.key === 'F1') void showHelp();
      else return;
      e.preventDefault();
    });
    addEventListener('keyup', (e) => this.held.delete(e.code));
    addEventListener('blur', () => this.releaseAll());
  }

  private bindPointer(canvas: HTMLCanvasElement): void {
    canvas.addEventListener('pointerdown', (e) => {
      canvas.setPointerCapture(e.pointerId);
      if (this.userPaused) this.togglePause();
      const rect = canvas.getBoundingClientRect();
      const side: Action = e.clientX < rect.left + rect.width / 2 ? 'left' : 'right';
      this.press(`pointer${e.pointerId}`, this.world.readyToLaunch ? 'plunger' : side);
    });
    for (const type of ['pointerup', 'pointercancel'] as const) {
      canvas.addEventListener(type, (e) => this.held.delete(`pointer${e.pointerId}`));
    }
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  private buildMenus(): void {
    buildMenuBar(this.window.menuBar, [
      {
        label: 'Hra',
        items: [
          { label: 'Nová hra', shortcut: 'F2', run: () => this.restart() },
          {
            label: 'Pauza',
            shortcut: 'P',
            enabled: () => !this.game.over,
            checked: () => this.userPaused,
            run: () => this.togglePause(),
          },
          'separator',
          {
            label: 'Zvuk',
            checked: () => this.sound.enabled,
            run: () => {
              this.sound.enabled = !this.sound.enabled;
              saveSound(this.sound.enabled);
              this.sound.unlock();
            },
          },
          { label: 'Nejlepší skóre…', run: () => void showHighScores() },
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
