import { dialogOpen } from '../ui/dialog';
import { el } from '../ui/dom';
import { setCovered } from '../ui/window';
import { findSaver } from './catalog';
import { playSaver } from './player';
import { hasPhotos, loadSettings, storedOptions, type SaverSettings } from './settings';

/** Drobné zachvění myši spořič neukončí. */
const MOVE_TOLERANCE = 12;
const GRACE_MS = 700;
const IDLE_EVENTS = ['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchstart'] as const;

let running = false;

/**
 * Pustí spořič přes celou obrazovku. Ukončí ho pohyb myši, klik nebo klávesa.
 * Bez předchozího kliknutí prohlížeč celou obrazovku nedovolí, pak spořič zakryje jen stránku.
 */
export function runSaver(settings: SaverSettings): Promise<void> {
  if (running) return Promise.resolve();
  running = true;
  const stage = el('div', { className: 'saver-stage' });
  // Modální dialog leží nad vším včetně ostatních dialogů a bere si klávesy.
  const dialog = el('dialog', { className: 'saver' }, stage);
  dialog.setAttribute('aria-label', 'Spořič obrazovky');
  document.body.append(dialog);
  dialog.showModal();
  setCovered(true);
  const info = findSaver(settings.id, hasPhotos(settings));
  const player = playSaver(stage, info, storedOptions(settings, info));
  const fullscreen = stage.requestFullscreen?.().then(() => true, () => false) ?? Promise.resolve(false);

  return new Promise((resolve) => {
    const listeners = new AbortController();
    const options = { capture: true, signal: listeners.signal };
    const startedAt = performance.now();
    let from: { x: number; y: number } | null = null;

    const end = () => {
      if (!running) return;
      running = false;
      player.stop();
      dialog.close();
      dialog.remove();
      setCovered(false);
      // Klik, který spořič ukončil, nesmí nic zmáčknout pod ním.
      setTimeout(() => listeners.abort(), 300);
      void fullscreen.then((on) => {
        if (on && document.fullscreenElement) void document.exitFullscreen();
      });
      resolve();
    };
    const swallow = (e: Event) => {
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    for (const type of ['pointerdown', 'keydown', 'wheel'] as const) {
      addEventListener(type, (e) => (swallow(e), end()), { ...options, passive: false });
    }
    for (const type of ['click', 'keyup', 'contextmenu', 'dblclick'] as const) addEventListener(type, swallow, options);
    addEventListener('pointermove', (e) => {
      if (performance.now() - startedAt < GRACE_MS) return;
      from ??= { x: e.screenX, y: e.screenY };
      if (Math.hypot(e.screenX - from.x, e.screenY - from.y) > MOVE_TOLERANCE) end();
    }, options);
    // Esc v režimu celé obrazovky stránka jako klávesu nedostane.
    document.addEventListener('fullscreenchange', () => !document.fullscreenElement && end(), options);
    dialog.addEventListener('cancel', end, options);
  });
}

/** Hlídá nečinnost a po nastavené době spustí spořič. */
export function watchIdle(): void {
  let lastActivity = Date.now();
  for (const type of IDLE_EVENTS) {
    addEventListener(type, () => (lastActivity = Date.now()), { capture: true, passive: true });
  }
  setInterval(() => {
    const settings = loadSettings();
    if (settings.wait === 0 || running || document.hidden) {
      if (running) lastActivity = Date.now();
      return;
    }
    if (Date.now() - lastActivity >= settings.wait * 60_000 && !dialogOpen()) void runSaver(settings);
  }, 5000);
}
