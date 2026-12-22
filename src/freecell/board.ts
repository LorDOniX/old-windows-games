import type { CardId } from '../cards/cards';
import { CardTable, insideCard, overlap, type Placement, type Point } from '../cards/cardTable';
import { CARD_H, CARD_W } from '../cards/metrics';
import type { Hit, PointerTable } from '../cards/pointer';
import type { CardTextures } from '../cards/textures';
import type { FreeCell, PileRef } from './freecell';

const MARGIN = 6;
const SLOT_STEP = CARD_W + 2;
const COLUMN_TOP = MARGIN + CARD_H + 14;
const FAN = 18;

export const DEFAULT_FELT_W = 660;
export const DEFAULT_FELT_H = 450;

/** Rozložení FreeCellu: vlevo volná pole, vpravo cílová, pod nimi osm sloupců. */
export class Board extends CardTable implements PointerTable<PileRef> {
  private game: FreeCell | null = null;

  constructor(canvas: HTMLCanvasElement, textures: CardTextures) {
    super(canvas, textures, { width: 640, height: 430 });
    for (let i = 0; i < 4; i++) {
      this.addSlot(textures.foundationSlot, () => this.slotAt({ kind: 'cell', index: i }));
      this.addSlot(textures.foundationSlot, () => this.slotAt({ kind: 'home', index: i }));
    }
  }

  sync(game: FreeCell, animate = false, delays?: ReadonlyMap<CardId, number>): void {
    this.game = game;
    this.arrange(animate, delays);
  }

  /** Karty se rozdávají zespodu, balíček na stole není. */
  gatherBelow(): void {
    this.gatherAt({ x: (this.width - CARD_W) / 2, y: this.height });
  }

  dragCards(cards: readonly CardId[], origin: Point): void {
    this.drag(cards, origin, FAN);
  }

  cardAt(at: Point): CardId | null {
    const hit = this.hitTest(at);
    if (!hit || hit.index < 0 || !this.game) return null;
    return this.pile(hit.pile)[hit.index] ?? null;
  }

  hitTest(at: Point): Hit<PileRef> | null {
    if (!this.game) return null;
    for (const pile of this.allPiles()) {
      const cards = this.pile(pile);
      const slot = this.slotAt(pile);
      for (let index = cards.length - 1; index >= 0; index--) {
        const origin = this.placeOf(cards[index]!);
        if (insideCard(at, origin)) return { pile, index, origin };
      }
      // Pod krátkým sloupcem je pořád jeho místo, klik kamkoli do něj platí.
      const below = pile.kind === 'column' && at.y >= slot.y && at.x >= slot.x && at.x < slot.x + CARD_W;
      if (below || insideCard(at, slot)) {
        return { pile, index: cards.length - 1, origin: this.topOf(cards) ?? slot };
      }
    }
    return null;
  }

  dropCandidates(origin: Point): PileRef[] {
    return this.allPiles()
      .map((pile) => ({ pile, area: overlap(origin, this.topOf(this.pile(pile)) ?? this.slotAt(pile)) }))
      .filter(({ area }) => area > 0)
      .sort((a, b) => b.area - a.area)
      .map(({ pile }) => pile);
  }

  foundationTop(index: number, count: number): Point {
    const { x, y } = this.slotAt({ kind: 'home', index });
    const layer = Math.floor(Math.max(0, count - 1) / 4);
    return { x: x + layer, y: y + layer };
  }

  private allPiles(): PileRef[] {
    const kinds = [['cell', 4], ['home', 4], ['column', 8]] as const;
    return kinds.flatMap(([kind, count]) => Array.from({ length: count }, (_, index) => ({ kind, index })));
  }

  private pile({ kind, index }: PileRef): readonly CardId[] {
    if (!this.game) return [];
    const { cells, home, columns } = this.game.state;
    if (kind === 'cell') return cells[index] === null ? [] : [cells[index]!];
    return (kind === 'home' ? home : columns)[index]!;
  }

  private slotAt({ kind, index }: PileRef): Point {
    if (kind === 'column') return this.columnAt(index, 8, COLUMN_TOP);
    const x = kind === 'cell' ? MARGIN + index * SLOT_STEP : this.width - MARGIN - CARD_W - (3 - index) * SLOT_STEP;
    return { x, y: MARGIN };
  }

  protected layout(put: (card: CardId, placement: Placement) => void): void {
    for (const pile of this.allPiles()) {
      const cards = this.pile(pile);
      const at = this.slotAt(pile);
      if (pile.kind === 'home') {
        cards.forEach((card, i) => {
          const coveredBy = (i + 1) % 4 === 0 ? null : (cards[i + 4] ?? null);
          put(card, { ...this.foundationTop(pile.index, i + 1), faceUp: true, coveredBy });
        });
        continue;
      }
      const step = Math.min(FAN, (this.height - COLUMN_TOP - CARD_H - 4) / Math.max(1, cards.length - 1));
      cards.forEach((card, i) => put(card, { x: at.x, y: at.y + i * step, faceUp: true }));
    }
  }
}
