import type { MinesView } from './view';

export interface FieldActions {
  /** Dá se teď na políčka klikat? */
  playable(): boolean;
  isOpen(index: number): boolean;
  neighbours(index: number): number[];
  open(index: number): void;
  chord(index: number): void;
  mark(index: number): void;
  restart(): void;
  /** Co je právě zmáčknuté, jen pro vykreslení. */
  pressing(cells: ReadonlySet<number>, face: boolean): void;
}

type Gesture = 'open' | 'chord' | 'face' | null;

const LEFT = 1;
const RIGHT = 2;
const DOUBLE_CLICK_MS = 400;
const LONG_PRESS_MS = 400;
const NOTHING: ReadonlySet<number> = new Set();

/**
 * Myš jako ve Windows: levé odkrývá při puštění, pravé značí při stisku, obě naráz (nebo
 * prostřední, Shift + levé, dvojklik) odkryjí okolí čísla. Na dotyku značí dlouhé podržení.
 */
export function setupMinesPointer(view: MinesView, actions: FieldActions): void {
  const { canvas } = view;
  let gesture: Gesture = null;
  /** Tlačítka, jejichž puštění odkrytí okolí provede. */
  let chordButtons = 0;
  let lastClick: { index: number; time: number } | null = null;
  let longPress = 0;

  const cellAt = (e: PointerEvent): number | null => {
    const target = view.hitTest(e.clientX, e.clientY);
    return target?.kind === 'cell' ? target.index : null;
  };

  const showPressed = (e: PointerEvent) => {
    const index = cellAt(e);
    if (gesture === 'face') {
      actions.pressing(NOTHING, view.hitTest(e.clientX, e.clientY)?.kind === 'face');
    } else if (gesture === null || index === null) {
      actions.pressing(NOTHING, false);
    } else {
      actions.pressing(new Set(gesture === 'chord' ? [index, ...actions.neighbours(index)] : [index]), false);
    }
  };

  const end = () => {
    clearTimeout(longPress);
    gesture = null;
    actions.pressing(NOTHING, false);
  };

  canvas.addEventListener('pointerdown', (e) => {
    if (gesture !== null || !e.isPrimary) return;
    canvas.setPointerCapture(e.pointerId);
    const target = view.hitTest(e.clientX, e.clientY);
    if (target?.kind === 'face' && e.button === 0) {
      gesture = 'face';
      showPressed(e);
      return;
    }
    if (!actions.playable()) return;
    const index = cellAt(e);
    if (e.button === 2 || (e.button === 0 && e.ctrlKey)) {
      if (index !== null) actions.mark(index);
      return;
    }
    if (e.button === 1) {
      e.preventDefault();
      gesture = 'chord';
      chordButtons = 4;
    } else {
      const twice = index !== null && lastClick?.index === index && e.timeStamp - lastClick.time < DOUBLE_CLICK_MS;
      lastClick = index === null ? null : { index, time: e.timeStamp };
      gesture = e.shiftKey || (twice && actions.isOpen(index)) ? 'chord' : 'open';
      chordButtons = LEFT;
      if (e.pointerType === 'touch' && index !== null && gesture === 'open') {
        longPress = window.setTimeout(() => {
          end();
          actions.mark(index);
        }, LONG_PRESS_MS);
      }
    }
    showPressed(e);
  });

  // Stisk a puštění dalšího tlačítka hlásí prohlížeč jako pointermove.
  canvas.addEventListener('pointermove', (e) => {
    const both = (e.buttons & (LEFT | RIGHT)) === (LEFT | RIGHT);
    if (both && gesture !== 'chord' && gesture !== 'face' && actions.playable()) {
      gesture = 'chord';
      chordButtons = LEFT | RIGHT;
    } else if (gesture === null) {
      return;
    }
    if (gesture === 'chord' && (e.buttons & chordButtons) !== chordButtons) {
      finish(e);
      return;
    }
    if (longPress && cellAt(e) !== lastClick?.index) clearTimeout(longPress);
    showPressed(e);
  });

  const finish = (e: PointerEvent) => {
    const done = gesture;
    const index = cellAt(e);
    const onFace = view.hitTest(e.clientX, e.clientY)?.kind === 'face';
    end();
    if (done === 'face' && onFace) actions.restart();
    else if (done === 'open' && index !== null) actions.open(index);
    else if (done === 'chord' && index !== null) actions.chord(index);
  };

  canvas.addEventListener('pointerup', (e) => {
    if (gesture !== null) finish(e);
  });
  canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
}
