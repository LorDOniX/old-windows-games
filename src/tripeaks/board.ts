import type { CardId } from '../cards/cards';
import { CardTable, insideCard, type Placement, type Point } from '../cards/cardTable';
import { CARD_H, CARD_W } from '../cards/metrics';
import type { CardTextures } from '../cards/textures';
import { SPOTS, type TriPeaks } from './tripeaks';

/** Místo na vrcholech podle čísla, nebo balíček. */
export type Target = number | 'stock';

const TOP = 12;
const ROW_STEP = 50;
const HALF_STEP = 38;
const STOCK_STEP = 10;
const STOCK_GAP = 26;
const STOCK_CARDS = 23;

export const DEFAULT_FELT_W = 790;
export const DEFAULT_FELT_H = 390;

/** Rozložení TriPeaks: tři vrcholy a pod nimi vějíř balíčku s otočenou kartou. */
export class Board extends CardTable {
  private game: TriPeaks | null = null;

  constructor(canvas: HTMLCanvasElement, textures: CardTextures) {
    super(canvas, textures, { width: 775, height: 375 });
  }

  sync(game: TriPeaks, animate = false, delays?: ReadonlyMap<CardId, number>): void {
    this.game = game;
    this.arrange(animate, delays);
  }

  gatherAtStock(): void {
    this.gatherAt(this.stockAt(0));
  }

  targetAt(at: Point): Target | null {
    if (!this.game) return null;
    const { spots, stock } = this.game.state;
    for (let spot = spots.length - 1; spot >= 0; spot--) {
      if (spots[spot] !== null && insideCard(at, this.spotAt(spot))) return spot;
    }
    return stock.some((_, i) => insideCard(at, this.stockAt(i))) ? 'stock' : null;
  }

  private spotAt(spot: number): Point {
    const { row, x } = SPOTS[spot]!;
    const left = (this.width - 18 * HALF_STEP - CARD_W) / 2;
    return { x: left + x * HALF_STEP, y: TOP + this.slack * 0.35 + row * ROW_STEP };
  }

  /** Volné místo navíc, když je okno vyšší, než karty potřebují. */
  private get slack(): number {
    return Math.max(0, this.height - 2 * TOP - 3 * ROW_STEP - 2 * CARD_H - 18);
  }

  private stockAt(index: number): Point {
    const row = (STOCK_CARDS - 1) * STOCK_STEP + 2 * CARD_W + STOCK_GAP;
    return { x: (this.width - row) / 2 + index * STOCK_STEP, y: this.height - TOP - CARD_H - this.slack * 0.35 };
  }

  protected layout(put: (card: CardId, placement: Placement) => void): void {
    if (!this.game) return;
    const { spots, stock, waste } = this.game.state;
    spots.forEach((card, spot) => {
      if (card !== null) put(card, { ...this.spotAt(spot), faceUp: this.game!.isOpen(spot) });
    });
    stock.forEach((card, i) => put(card, { ...this.stockAt(i), faceUp: false }));
    const { x, y } = this.stockAt(STOCK_CARDS - 1);
    waste.forEach((card, i) => {
      put(card, { x: x + CARD_W + STOCK_GAP, y, faceUp: true, coveredBy: waste[i + 1] ?? null });
    });
  }
}
