import type { CardId } from '../game/cards';
import type { Klondike, PileRef } from '../game/klondike';
import type { Board, Hit, Point } from '../render/board';

export interface TableActions {
  /** Vrací hru, se kterou se dá hrát, nebo null, když hra čeká (animace, konec hry). */
  game(): Klondike | null;
  /** Jakýkoli klik během závěrečné animace. */
  interrupt(): boolean;
  drawFromStock(): void;
  flip(column: number): void;
  move(from: PileRef, index: number, to: PileRef): void;
  sendToFoundation(from: PileRef): void;
  collect(): void;
  /** Karty se vrátí tam, odkud byly zvednuté. */
  snapBack(): void;
}

interface Drag {
  pointerId: number;
  hit: Hit;
  cards: CardId[];
  start: Point;
  moved: boolean;
}

const DRAG_THRESHOLD = 3;
const DOUBLE_CLICK_MS = 400;

/** Myš a dotyk nad herní plochou. */
export function setupPointer(canvas: HTMLCanvasElement, board: Board, actions: TableActions): { cancel(): void } {
  let drag: Drag | null = null;
  let lastTap: { card: CardId; time: number } | null = null;

  const originFor = (d: Drag, at: Point): Point => ({
    x: d.hit.origin.x + at.x - d.start.x,
    y: d.hit.origin.y + at.y - d.start.y,
  });

  const cancel = () => {
    if (!drag) return;
    drag = null;
    board.endDrag();
    actions.snapBack();
  };

  canvas.addEventListener('pointerdown', (e) => {
    if (actions.interrupt() || e.button !== 0 || drag) return;
    const game = actions.game();
    if (!game) return;
    const start = board.toBoard(e.clientX, e.clientY);
    const hit = board.hitTest(start);
    if (!hit) return;

    if (hit.pile.kind === 'stock') {
      lastTap = null;
      actions.drawFromStock();
      return;
    }
    const cards = game.pickUp(hit.pile, hit.index);
    if (cards.length === 0) {
      lastTap = null;
      if (hit.pile.kind === 'tableau') actions.flip(hit.pile.index);
      return;
    }
    const card = cards[0]!;
    if (lastTap?.card === card && e.timeStamp - lastTap.time < DOUBLE_CLICK_MS) {
      lastTap = null;
      if (cards.length === 1) {
        actions.sendToFoundation(hit.pile);
        return;
      }
    }
    lastTap = { card, time: e.timeStamp };
    canvas.setPointerCapture(e.pointerId);
    drag = { pointerId: e.pointerId, hit, cards, start, moved: false };
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.pointerId) return;
    const at = board.toBoard(e.clientX, e.clientY);
    if (!drag.moved && Math.hypot(at.x - drag.start.x, at.y - drag.start.y) < DRAG_THRESHOLD) return;
    drag.moved = true;
    lastTap = null;
    board.drag(drag.cards, originFor(drag, at));
  });

  canvas.addEventListener('pointerup', (e) => {
    if (!drag || e.pointerId !== drag.pointerId) return;
    const { hit, cards, moved } = drag;
    const origin = originFor(drag, board.toBoard(e.clientX, e.clientY));
    const target = moved
      ? board.dropCandidates(origin).find((pile) => actions.game()?.canDrop(cards, pile))
      : undefined;
    if (!target) {
      cancel();
      return;
    }
    drag = null;
    board.endDrag();
    actions.move(hit.pile, hit.index, target);
  });

  canvas.addEventListener('pointercancel', cancel);
  canvas.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    if (!drag && actions.game()) actions.collect();
  });
  return { cancel };
}
