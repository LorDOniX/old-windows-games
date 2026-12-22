import type { CardId } from '../cards/cards';
import { CardTable, insideCard, type Placement, type Point } from '../cards/cardTable';
import { CARD_H, CARD_W } from '../cards/metrics';
import type { CardTextures } from '../cards/textures';
import { PLAYERS, type Hearts, type Player } from './hearts';

const EDGE = 8;
/** Místo na jméno mezi kartami a okrajem. */
const LABEL = 18;
const HAND_STEP = 23;
const SIDE_STEP = 14;
const TOP_STEP = 14;
const RAISE = 18;

export const DEFAULT_FELT_W = 600;
export const DEFAULT_FELT_H = 520;

/** Rozložení Srdcí: vlastní karty dole lícem nahoru, tři soupeři kolem stolu a štych uprostřed. */
export class Board extends CardTable {
  private game: Hearts | null = null;
  private raised: ReadonlySet<CardId> = new Set();
  private finale: readonly (readonly CardId[])[] | null = null;
  protected override moveMs = 230;

  constructor(canvas: HTMLCanvasElement, textures: CardTextures) {
    super(canvas, textures, { width: 560, height: 500 });
  }

  /** `raised` jsou karty vysunuté z vlastní ruky při předávání. */
  sync(game: Hearts, animate = false, raised: readonly CardId[] = [], delays?: ReadonlyMap<CardId, number>): void {
    this.game = game;
    this.raised = new Set(raised);
    this.finale = null;
    this.arrange(animate, delays);
  }

  /** Srovná všechny karty doprostřed na čtyři hromádky pro závěrečný efekt. */
  showFinale(piles: readonly (readonly CardId[])[]): void {
    this.finale = piles;
    this.arrange(true);
  }

  gatherInMiddle(): void {
    this.gatherAt({ x: (this.width - CARD_W) / 2, y: (this.height - CARD_H) / 2 });
  }

  /** Vlastní karta pod myší. */
  cardAt(at: Point): CardId | null {
    if (!this.game || this.finale) return null;
    return this.game.hands[0]!.findLast((card) => insideCard(at, this.placeOf(card))) ?? null;
  }

  foundationTop(index: number, count: number): Point {
    const { x } = this.columnAt(index, 4, 0);
    const layer = Math.floor(Math.max(0, count - 1) / 4);
    return { x: x + layer * 2, y: 40 + layer };
  }

  protected layout(put: (card: CardId, placement: Placement) => void): void {
    if (this.finale) {
      this.finale.forEach((pile, f) =>
        pile.forEach((card, i) => put(card, { ...this.foundationTop(f, i + 1), faceUp: true })),
      );
      return;
    }
    if (!this.game) return;
    const { hands, trick, taken } = this.game;
    for (const player of PLAYERS) {
      for (const card of taken[player]!) put(card, { ...this.beyond(player), faceUp: false, gone: true });
    }
    for (const player of PLAYERS) {
      const hand = hands[player]!;
      hand.forEach((card, i) => {
        const at = this.handAt(player, i, hand.length);
        const lift = player === 0 && this.raised.has(card) ? RAISE : 0;
        put(card, { x: at.x, y: at.y - lift, faceUp: player === 0 });
      });
    }
    for (const { player, card } of trick) put(card, { ...this.trickAt(player), faceUp: true });
  }

  private handAt(player: Player, i: number, count: number): Point {
    const centered = (size: number, card: number, step: number) => (size - card - (count - 1) * step) / 2 + i * step;
    switch (player) {
      case 0:
        return { x: centered(this.width, CARD_W, HAND_STEP), y: this.height - EDGE - CARD_H };
      case 1:
        return { x: EDGE, y: centered(this.height, CARD_H, SIDE_STEP) };
      case 2:
        return { x: centered(this.width, CARD_W, TOP_STEP), y: EDGE };
      case 3:
        return { x: this.width - EDGE - CARD_W, y: centered(this.height, CARD_H, SIDE_STEP) };
    }
  }

  private trickAt(player: Player): Point {
    const x = (this.width - CARD_W) / 2;
    const y = (this.height - CARD_H - LABEL) / 2;
    const offset = [[0, 46], [-62, 0], [0, -46], [62, 0]][player]!;
    return { x: x + offset[0]!, y: y + offset[1]! };
  }

  /** Kam odletí sebraný štych: za okraj stolu k hráči, který ho vzal. */
  private beyond(player: Player): Point {
    const x = (this.width - CARD_W) / 2;
    const y = (this.height - CARD_H) / 2;
    return [
      { x, y: this.height + 10 },
      { x: -CARD_W - 10, y },
      { x, y: -CARD_H - 10 },
      { x: this.width + 10, y },
    ][player]!;
  }
}
