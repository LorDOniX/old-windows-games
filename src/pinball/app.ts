import icon from '../assets/pinball.svg';
import { dialogOpen } from '../ui/dialog';
import { el } from '../ui/dom';
import { buildMenuBar } from '../ui/menu';
import { XpWindow } from '../ui/window';
import { askPlayAgain, showHelp } from './dialogs';
import { actionFor, askKeys, type Action } from './keys';
import { Panel } from './panel';
import { STEP, World } from './physics';
import { PinballGame } from './rules';
import {
  MAX_PLAYERS,
  bestScore,
  loadSettings,
  recordScore,
  saveSettings,
  showHighScores,
  type PinballSettings,
} from './settings';
import { Sound } from './sound';
import type { TableEvent } from './table';
import { PinballView } from './view';

const CHARGE_SECONDS = 1.1;
/** Delší výpadek snímků se nedohání, hra by poskočila. */
const MAX_FRAME = 0.05;
const NUDGE = 3.2;

export class PinballApp {
  readonly window: XpWindow;
  private world = new World();
  private settings = loadSettings();
  /** Každý hráč má vlastní partii, na stole je vždy jen jedna kulička. */
  private games: PinballGame[] = [];
  private current = 0;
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
    this.sound.enabled = this.settings.sound;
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
    this.view.setRetro(this.settings.lowRes);
    new ResizeObserver(() => {
      fit();
      this.draw(0);
    }).observe(holder);

    this.restart();
    requestAnimationFrame(this.frame);
  }

  restart(): void {
    this.games = Array.from(
      { length: this.settings.players },
      () => new PinballGame((moment) => this.sound.moment(moment)),
    );
    this.current = 0;
    this.world.resetBall();
    this.world.armKickbacks();
    this.charge = 0;
    this.userPaused = false;
  }

  private get game(): PinballGame {
    return this.games[this.current]!;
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
    this.sound.playMusic(!idle && this.settings.music);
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
    const next = this.game.handle(event);
    if (!next) return;
    if (next === 'next') {
      this.world.armKickbacks();
      if (!this.passTurn()) {
        void this.finish();
        return;
      }
    }
    this.world.resetBall();
  }

  /** Předá stůl dalšímu hráči, který ještě hraje. Vrací false, když už dohráli všichni. */
  private passTurn(): boolean {
    const count = this.games.length;
    for (let i = 1; i <= count; i++) {
      const index = (this.current + i) % count;
      if (this.games[index]!.over) continue;
      this.current = index;
      if (count > 1) this.game.message = `Hraje hráč ${index + 1}, kulička ${this.game.ball}`;
      return true;
    }
    return false;
  }

  private async finish(): Promise<void> {
    const { games } = this;
    this.releaseAll();
    const places = games.map((g) => recordScore(g.score, g.completed)).filter((p) => p !== null);
    this.best = bestScore();
    const again = await askPlayAgain(games, places.length ? Math.min(...places) : null);
    if (again && this.games === games) this.restart();
  }

  private draw(dt: number): void {
    this.view.draw(this.world, this.game, this.charge, this.clock, dt);
    this.panel.update(this.games, this.current, this.best);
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
      const action = actionFor(this.settings.keys, e.code);
      // Otevřená nabídka si šipky a mezerník nechává pro sebe.
      if (action && (e.target as Element).closest?.('.menu-bar')) return;
      if (action) {
        if (!e.repeat) this.press(e.code, action);
      } else if (e.key === 'F2') this.restart();
      else if (e.key === 'F3' || e.code === 'KeyP') this.togglePause();
      else if (e.key === 'F1') void showHelp(this.settings.keys);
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

  private change(settings: Partial<PinballSettings>): void {
    this.settings = { ...this.settings, ...settings };
    saveSettings(this.settings);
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
          ...Array.from({ length: MAX_PLAYERS }, (_, i) => ({
            label: i === 0 ? '1 hráč' : `${i + 1} hráči`,
            checked: () => this.settings.players === i + 1,
            run: () => {
              this.change({ players: i + 1 });
              this.restart();
            },
          })),
          'separator',
          {
            label: 'Zvuky',
            checked: () => this.settings.sound,
            run: () => {
              this.change({ sound: !this.settings.sound });
              this.sound.enabled = this.settings.sound;
            },
          },
          {
            label: 'Hudba',
            checked: () => this.settings.music,
            run: () => {
              this.change({ music: !this.settings.music });
              this.sound.unlock();
            },
          },
          {
            label: 'Dobová grafika',
            checked: () => this.settings.lowRes,
            run: () => {
              this.change({ lowRes: !this.settings.lowRes });
              this.view.setRetro(this.settings.lowRes);
            },
          },
          {
            label: 'Klávesy…',
            run: async () => {
              const keys = await askKeys(this.settings.keys);
              if (keys) this.change({ keys });
            },
          },
          'separator',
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
      { label: 'Nápověda', items: [{ label: 'Pravidla a ovládání…', shortcut: 'F1', run: () => void showHelp(this.settings.keys) }] },
    ]);
  }
}
