import { DEFAULT_FELT_H, DEFAULT_FELT_W } from '../render/metrics';
import { byId } from './dom';

export interface WindowEvents {
  onMinimize(): void;
  onRestore(): void;
  onClose(): void;
}

const CHROME_H = 78;
const NARROW = 700;

/** Okno ve stylu Luna: přetahování, maximalizace, minimalizace na ikonu na ploše. */
export function setupWindow(events: WindowEvents): { hide(): void } {
  const win = byId('window');
  const title = byId('title-bar');
  const maximize = byId<HTMLButtonElement>('btn-max');
  const icon = byId<HTMLButtonElement>('desktop-icon');

  const setMaximized = (on: boolean) => {
    win.classList.toggle('maximized', on);
    maximize.setAttribute('aria-label', on ? 'Obnovit z maximalizace' : 'Maximalizovat');
    maximize.title = on ? 'Obnovit' : 'Maximalizovat';
  };

  const scale = Math.max(
    1,
    Math.min((innerWidth * 0.86) / DEFAULT_FELT_W, (innerHeight * 0.86 - CHROME_H) / DEFAULT_FELT_H, 2.4),
  );
  const width = Math.round(DEFAULT_FELT_W * scale) + 8;
  const height = Math.round(DEFAULT_FELT_H * scale) + CHROME_H;
  win.style.width = `${width}px`;
  win.style.height = `${height}px`;

  const moveTo = (x: number, y: number) => {
    // Titulek musí zůstat na dosah, jinak by okno nešlo vrátit.
    win.style.left = `${Math.min(innerWidth - 80, Math.max(80 - win.offsetWidth, x))}px`;
    win.style.top = `${Math.min(innerHeight - 30, Math.max(0, y))}px`;
  };
  moveTo((innerWidth - width) / 2, Math.max(0, (innerHeight - height) / 2));
  setMaximized(innerWidth < NARROW || innerHeight < 480);

  title.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || win.classList.contains('maximized')) return;
    if ((e.target as Element).closest('button')) return;
    const dx = e.clientX - win.offsetLeft;
    const dy = e.clientY - win.offsetTop;
    title.setPointerCapture(e.pointerId);
    const move = (m: PointerEvent) => moveTo(m.clientX - dx, m.clientY - dy);
    title.addEventListener('pointermove', move);
    title.addEventListener('lostpointercapture', () => title.removeEventListener('pointermove', move), {
      once: true,
    });
  });
  title.addEventListener('dblclick', (e) => {
    if (!(e.target as Element).closest('button')) setMaximized(!win.classList.contains('maximized'));
  });
  addEventListener('resize', () => moveTo(win.offsetLeft, win.offsetTop));

  const hide = () => {
    win.hidden = true;
    icon.focus();
  };
  maximize.addEventListener('click', () => setMaximized(!win.classList.contains('maximized')));
  byId('btn-min').addEventListener('click', () => {
    hide();
    events.onMinimize();
  });
  byId('btn-close').addEventListener('click', () => {
    hide();
    events.onClose();
  });
  icon.addEventListener('click', () => {
    if (!win.hidden) return;
    win.hidden = false;
    events.onRestore();
  });
  return { hide };
}
