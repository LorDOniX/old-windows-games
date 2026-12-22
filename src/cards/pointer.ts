import type { CardId } from './cards';
import type { Point } from './cardTable';

export interface Hit<Pile> {
  pile: Pile;
  /** Index karty v balíčku, -1 pro prázdné místo. */
  index: number;
  /** Levý horní roh zasažené karty. */
  origin: Point;
}

export interface PointerTable<Pile> {
  toBoard(clientX: number, clientY: number): Point;
  hitTest(at: Point): Hit<Pile> | null;
  /** Balíčky seřazené podle toho, jak velkou plochou je tažená karta překrývá. */
  dropCandidates(origin: Point): Pile[];
  dragCards(cards: readonly CardId[], origin: Point): void;
  endDrag(): void;
}

export interface PointerActions<Pile> {
  /** Dá se teď hrát? Ne během animace a po konci hry. */
  ready(): boolean;
  /** Jakýkoli klik během závěrečné animace. */
  interrupt(): boolean;
  /** Stisk: vrátí karty, které jdou zvednout. Co má reagovat hned, se udělá tady. */
  press(hit: Hit<Pile>): CardId[];
  /** Kliknutí bez tažení. */
  tap?(hit: Hit<Pile>): void;
  /** Dvojklik na kartu; vrací, jestli se využil. */
  doubleTap(hit: Hit<Pile>, cards: readonly CardId[]): boolean;
  secondary(at: Point): void;
  canDrop(cards: readonly CardId[], to: Pile): boolean;
  move(from: Pile, index: number, to: Pile): void;
  /** Karty se vrátí tam, odkud byly zvednuté. */
  snapBack(): void;
}

interface Press<Pile> {
  pointerId: number;
  hit: Hit<Pile>;
  cards: CardId[];
  start: Point;
  moved: boolean;
}

const DRAG_THRESHOLD = 3;
const DOUBLE_CLICK_MS = 400;

/** Myš a dotyk nad herní plochou: klik, dvojklik, tažení a pravé tlačítko. */
export function setupPointer<Pile>(
  canvas: HTMLCanvasElement,
  table: PointerTable<Pile>,
  actions: PointerActions<Pile>,
): { cancel(): void } {
  let press: Press<Pile> | null = null;
  let lastTap: { card: CardId; time: number } | null = null;

  const originFor = (p: Press<Pile>, at: Point): Point => ({
    x: p.hit.origin.x + at.x - p.start.x,
    y: p.hit.origin.y + at.y - p.start.y,
  });

  const cancel = () => {
    if (!press) return;
    press = null;
    table.endDrag();
    actions.snapBack();
  };

  canvas.addEventListener('pointerdown', (e) => {
    if (actions.interrupt() || e.button !== 0 || press || !actions.ready()) return;
    const start = table.toBoard(e.clientX, e.clientY);
    const hit = table.hitTest(start);
    if (!hit) return;
    const cards = actions.press(hit);
    const card = cards[0];
    if (card === undefined) {
      lastTap = null;
    } else {
      const repeated = lastTap?.card === card && e.timeStamp - lastTap.time < DOUBLE_CLICK_MS;
      lastTap = repeated ? null : { card, time: e.timeStamp };
      if (repeated && actions.doubleTap(hit, cards)) return;
    }
    canvas.setPointerCapture(e.pointerId);
    press = { pointerId: e.pointerId, hit, cards, start, moved: false };
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!press || e.pointerId !== press.pointerId || press.cards.length === 0) return;
    const at = table.toBoard(e.clientX, e.clientY);
    if (!press.moved && Math.hypot(at.x - press.start.x, at.y - press.start.y) < DRAG_THRESHOLD) return;
    press.moved = true;
    lastTap = null;
    table.dragCards(press.cards, originFor(press, at));
  });

  canvas.addEventListener('pointerup', (e) => {
    if (!press || e.pointerId !== press.pointerId) return;
    const { hit, cards, moved } = press;
    if (!moved) {
      press = null;
      if (actions.ready()) actions.tap?.(hit);
      return;
    }
    const origin = originFor(press, table.toBoard(e.clientX, e.clientY));
    const target = actions.ready()
      ? table.dropCandidates(origin).find((pile) => actions.canDrop(cards, pile))
      : undefined;
    if (target === undefined) {
      cancel();
      return;
    }
    press = null;
    table.endDrag();
    actions.move(hit.pile, hit.index, target);
  });

  canvas.addEventListener('pointercancel', cancel);
  canvas.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    if (!press && actions.ready()) actions.secondary(table.toBoard(e.clientX, e.clientY));
  });
  return { cancel };
}
