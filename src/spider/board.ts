import type { CardId } from '../cards/cards';
import { CardTable, insideCard, overlap, type Placement, type Point } from '../cards/cardTable';
import { CARD_H, CARD_W } from '../cards/metrics';
import type { Hit, PointerTable } from '../cards/pointer';
import type { CardTextures } from '../cards/textures';
import { CARDS, COLUMNS, faceOf, type Spider } from './spider';

/** Sloupec podle čísla, nebo balíček k rozdání. */
export type PileRef = number | 'stock';

const MARGIN = 8;
const FAN_DOWN = 6;
const FAN_UP = 21;
const PACK_STEP = 14;
const DONE_STEP = 17;

export const DEFAULT_FELT_W = 800;
export const DEFAULT_FELT_H = 540;

/** Rozložení Spideru: deset sloupců, vlevo dole hotové řady, vpravo dole balíčky k rozdání. */
export class Board extends CardTable implements PointerTable<PileRef> {
  private game: Spider | null = null;

  constructor(canvas: HTMLCanvasElement, textures: CardTextures) {
    super(canvas, textures, { width: 776, height: 500 }, Array.from({ length: CARDS }, (_, card) => faceOf(card, 1)));
    for (let i = 0; i < COLUMNS; i++) this.addSlot(textures.foundationSlot, () => this.slotAt(i));
  }

  sync(game: Spider, animate = false, delays?: ReadonlyMap<CardId, number>): void {
    if (this.game?.suits !== game.suits) this.setFaces(Array.from({ length: CARDS }, (_, card) => faceOf(card, game.suits)));
    this.game = game;
    this.arrange(animate, delays);
  }

  gatherAtStock(): void {
    this.gatherAt(this.packAt(0));
  }

  dragCards(cards: readonly CardId[], origin: Point): void {
    this.drag(cards, origin, FAN_UP);
  }

  hitTest(at: Point): Hit<PileRef> | null {
    if (!this.game) return null;
    const { columns, stock } = this.game.state;
    const top = this.topOf(stock);
    // Kliknout jde na kterýkoli zbývající balíček.
    const first = this.packAt(0);
    if (top && at.y >= top.y && at.y < top.y + CARD_H && at.x >= top.x && at.x < first.x + CARD_W) {
      return { pile: 'stock', index: stock.length - 1, origin: top };
    }
    for (const [i, { cards }] of columns.entries()) {
      for (let index = cards.length - 1; index >= 0; index--) {
        const origin = this.placeOf(cards[index]!);
        if (insideCard(at, origin)) return { pile: i, index, origin };
      }
    }
    return null;
  }

  dropCandidates(origin: Point): PileRef[] {
    return (this.game?.state.columns ?? [])
      .map(({ cards }, pile) => ({ pile, area: overlap(origin, this.topOf(cards) ?? this.slotAt(pile)) }))
      .filter(({ area }) => area > 0)
      .sort((a, b) => b.area - a.area)
      .map(({ pile }) => pile);
  }

  private slotAt(column: number): Point {
    return this.columnAt(column, COLUMNS, MARGIN);
  }

  private get bottom(): number {
    return this.height - CARD_H - MARGIN;
  }

  private packAt(pack: number): Point {
    return { x: this.width - MARGIN - CARD_W - pack * PACK_STEP, y: this.bottom };
  }

  protected layout(put: (card: CardId, placement: Placement) => void): void {
    if (!this.game) return;
    const { columns, stock, done } = this.game.state;
    done.forEach((run, i) => {
      const king = run[0]!;
      // Král leží navrchu, ostatní karty řady jsou schované pod ním.
      run.toReversed().forEach((card) => {
        put(card, { x: MARGIN + i * DONE_STEP, y: this.bottom, faceUp: true, coveredBy: card === king ? null : king });
      });
    });
    stock.forEach((card, i) => {
      const pack = Math.floor(i / COLUMNS);
      const top = stock[Math.min(stock.length, (pack + 1) * COLUMNS) - 1]!;
      put(card, { ...this.packAt(pack), faceUp: false, coveredBy: card === top ? null : top });
    });
    columns.forEach(({ cards, down }, i) => {
      const { x, y } = this.slotAt(i);
      const open = cards.length - 1 - down;
      const room = this.bottom - 10 - CARD_H - y - down * FAN_DOWN;
      const step = Math.min(FAN_UP, room / Math.max(1, open));
      cards.forEach((card, n) => {
        put(card, { x, y: y + Math.min(n, down) * FAN_DOWN + Math.max(0, n - down) * step, faceUp: n >= down });
      });
    });
  }
}
