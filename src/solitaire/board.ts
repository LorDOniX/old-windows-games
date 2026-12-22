import type { CardId } from '../cards/cards';
import { CardTable, insideCard, overlap, type Placement, type Point } from '../cards/cardTable';
import { CARD_H } from '../cards/metrics';
import type { Hit, PointerTable } from '../cards/pointer';
import type { CardTextures } from '../cards/textures';
import type { Klondike, PileRef } from './klondike';

const MARGIN_TOP = 6;
const TABLEAU_TOP = MARGIN_TOP + CARD_H + 11;
const FAN_DOWN = 3;
const FAN_UP = 15;
const WASTE_FAN: Point = { x: 14, y: 1 };

/** Výchozí velikost plochy okna ve Windows XP. */
export const DEFAULT_FELT_W = 585;
export const DEFAULT_FELT_H = 412;

/** Rozložení Solitaire na plátně: balíček, odkládací balíček, cílová místa a sedm sloupců. */
export class Board extends CardTable implements PointerTable<PileRef> {
  private game: Klondike | null = null;

  constructor(canvas: HTMLCanvasElement, textures: CardTextures) {
    super(canvas, textures, { width: 540, height: 408 });
    this.addSlot(textures.recycleSlot, () => this.columnOrigin(0, MARGIN_TOP));
    for (let i = 0; i < 4; i++) this.addSlot(textures.foundationSlot, () => this.columnOrigin(3 + i, MARGIN_TOP));
  }

  sync(game: Klondike, animate = false, delays?: ReadonlyMap<CardId, number>): void {
    this.game = game;
    this.arrange(animate, delays);
  }

  gatherAtStock(): void {
    this.gatherAt(this.columnOrigin(0, MARGIN_TOP));
  }

  dragCards(cards: readonly CardId[], origin: Point): void {
    this.drag(cards, origin, FAN_UP);
  }

  hitTest(at: Point): Hit<PileRef> | null {
    if (!this.game) return null;
    const { state } = this.game;
    const inside = (p: Point) => insideCard(at, p);

    const stockAt = this.columnOrigin(0, MARGIN_TOP);
    const stockTop = this.topOf(state.stock) ?? stockAt;
    if (inside(stockAt) || inside(stockTop)) {
      return { pile: { kind: 'stock' }, index: state.stock.length - 1, origin: stockTop };
    }
    const waste = this.topOf(state.waste);
    if (waste && inside(waste)) {
      return { pile: { kind: 'waste' }, index: state.waste.length - 1, origin: waste };
    }
    for (let i = 0; i < 4; i++) {
      const pile = state.foundations[i]!;
      const origin = this.topOf(pile) ?? this.columnOrigin(3 + i, MARGIN_TOP);
      if (inside(origin)) {
        return { pile: { kind: 'foundation', index: i }, index: pile.length - 1, origin };
      }
    }
    for (let i = 0; i < 7; i++) {
      const { cards } = state.tableau[i]!;
      for (let index = cards.length - 1; index >= 0; index--) {
        const origin = this.placeOf(cards[index]!);
        if (inside(origin)) return { pile: { kind: 'tableau', index: i }, index, origin };
      }
    }
    return null;
  }

  dropCandidates(origin: Point): PileRef[] {
    if (!this.game) return [];
    const { state } = this.game;
    const candidates: { pile: PileRef; area: number }[] = [];
    const consider = (pile: PileRef, at: Point) => {
      const area = overlap(origin, at);
      if (area > 0) candidates.push({ pile, area });
    };
    for (let i = 0; i < 4; i++) {
      consider({ kind: 'foundation', index: i }, this.columnOrigin(3 + i, MARGIN_TOP));
    }
    for (let i = 0; i < 7; i++) {
      const top = this.topOf(state.tableau[i]!.cards);
      consider({ kind: 'tableau', index: i }, top ?? this.columnOrigin(i, TABLEAU_TOP));
    }
    return candidates.sort((a, b) => b.area - a.area).map((c) => c.pile);
  }

  foundationTop(index: number, count: number): Point {
    const { x, y } = this.columnOrigin(3 + index, MARGIN_TOP);
    const layer = Math.floor(Math.max(0, count - 1) / 4);
    return { x: x + layer * 2, y: y + layer };
  }

  private columnOrigin(column: number, y: number): Point {
    return this.columnAt(column, 7, y);
  }

  protected layout(put: (card: CardId, placement: Placement) => void): void {
    if (!this.game) return;
    const { stock, waste, wasteFan, foundations, tableau } = this.game.state;
    /** V balíčku na sobě stačí kreslit vršek a okraje, zbytek by jen ztmavil rohy. */
    const coveredBy = (pile: readonly CardId[], i: number, layer: number, shown = 4) =>
      (i + 1) % layer === 0 ? null : (pile[i + shown] ?? null);

    const stockAt = this.columnOrigin(0, MARGIN_TOP);
    stock.forEach((card, i) => {
      const layer = Math.floor(i / 10);
      put(card, {
        x: stockAt.x + layer * 2,
        y: stockAt.y + layer,
        faceUp: false,
        coveredBy: coveredBy(stock, i, 10),
      });
    });

    const wasteAt = this.columnOrigin(1, MARGIN_TOP);
    waste.forEach((card, i) => {
      const fanned = Math.max(0, i - (waste.length - wasteFan));
      const layer = Math.floor(Math.min(i, waste.length - wasteFan) / 10);
      put(card, {
        x: wasteAt.x + layer * 2 + fanned * WASTE_FAN.x,
        y: wasteAt.y + layer + fanned * WASTE_FAN.y,
        faceUp: true,
        coveredBy: coveredBy(waste, i, 10, 6),
      });
    });

    foundations.forEach((pile, f) => {
      pile.forEach((card, i) => {
        put(card, { ...this.foundationTop(f, i + 1), faceUp: true, coveredBy: coveredBy(pile, i, 4) });
      });
    });

    tableau.forEach(({ cards, down }, c) => {
      const at = this.columnOrigin(c, TABLEAU_TOP);
      const fanUp = cards.length - 1 - down;
      const room = this.height - TABLEAU_TOP - CARD_H - 3 - down * FAN_DOWN;
      const step = fanUp > 0 ? Math.min(FAN_UP, room / fanUp) : FAN_UP;
      cards.forEach((card, i) => {
        put(card, {
          x: at.x,
          y: at.y + Math.min(i, down) * FAN_DOWN + Math.max(0, i - down) * step,
          faceUp: i >= down,
        });
      });
    });
  }
}
