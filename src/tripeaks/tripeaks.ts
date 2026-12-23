import { rankOf, shuffledDeck, type CardId } from '../cards/cards';

/** Místa na třech vrcholech shora dolů: řada a vodorovná poloha v půlkách kroku. */
export const SPOTS: readonly { row: number; x: number }[] = [
  ...[3, 9, 15].map((x) => ({ row: 0, x })),
  ...[2, 4, 8, 10, 14, 16].map((x) => ({ row: 1, x })),
  ...[1, 3, 5, 7, 9, 11, 13, 15, 17].map((x) => ({ row: 2, x })),
  ...[0, 2, 4, 6, 8, 10, 12, 14, 16, 18].map((x) => ({ row: 3, x })),
];
const PEAKS = 3;

/** Které karty leží přes kterou. */
const COVERS = SPOTS.map(({ row, x }) =>
  SPOTS.flatMap((other, i) => (other.row === row + 1 && Math.abs(other.x - x) === 1 ? [i] : [])),
);

export const SCORE = { draw: -5, left: -5, peak: 15, lastPeak: 30 };

export interface TriPeaksState {
  spots: (CardId | null)[];
  stock: CardId[];
  waste: CardId[];
  /** Kolik karet za sebou se odebralo bez otočení balíčku. */
  streak: number;
  score: number;
}

const cloneState = (s: TriPeaksState): TriPeaksState => ({
  ...s,
  spots: [...s.spots],
  stock: [...s.stock],
  waste: [...s.waste],
});

export function dealTriPeaks(deck: readonly CardId[] = shuffledDeck()): TriPeaksState {
  const rest = deck.slice(SPOTS.length);
  return { spots: deck.slice(0, SPOTS.length), waste: [rest.pop()!], stock: rest, streak: 0, score: 0 };
}

/** Sousední hodnoty; král a eso jsou vedle sebe. */
export const adjacent = (a: CardId, b: CardId): boolean => [1, 12].includes(Math.abs(rankOf(a) - rankOf(b)));

/** Pravidla TriPeaks. Neví nic o vykreslování ani o čase. */
export class TriPeaks {
  state: TriPeaksState;
  private history: TriPeaksState[] = [];

  constructor(state: TriPeaksState) {
    this.state = cloneState(state);
  }

  get canUndo(): boolean {
    return this.history.length > 0;
  }

  get cardsLeft(): number {
    return this.state.spots.filter((card) => card !== null).length;
  }

  get isWon(): boolean {
    return this.cardsLeft === 0;
  }

  get isLost(): boolean {
    return !this.isWon && this.state.stock.length === 0 && this.playable().length === 0;
  }

  /** Skóre po odečtení karet, které zůstaly na stole. */
  get finalScore(): number {
    return this.state.score + this.cardsLeft * SCORE.left;
  }

  /** Kartu nic nezakrývá, takže leží lícem nahoru. */
  isOpen(spot: number): boolean {
    return COVERS[spot]!.every((i) => this.state.spots[i] === null);
  }

  /** Místa, ze kterých jde kartu právě odebrat. */
  playable(): number[] {
    return this.state.spots.flatMap((_, spot) => (this.canTake(spot) ? [spot] : []));
  }

  canTake(spot: number): boolean {
    const card = this.state.spots[spot];
    return card !== null && card !== undefined && this.isOpen(spot) && adjacent(card, this.state.waste.at(-1)!);
  }

  take(spot: number): boolean {
    if (!this.canTake(spot)) return false;
    this.history.push(cloneState(this.state));
    const { state } = this;
    state.waste.push(state.spots[spot]!);
    state.spots[spot] = null;
    state.score += ++state.streak;
    if (spot < PEAKS) {
      const last = state.spots.slice(0, PEAKS).every((card) => card === null);
      state.score += last ? SCORE.lastPeak : SCORE.peak;
    }
    return true;
  }

  draw(): boolean {
    if (this.state.stock.length === 0 || this.isWon) return false;
    this.history.push(cloneState(this.state));
    this.state.waste.push(this.state.stock.pop()!);
    this.state.streak = 0;
    this.state.score += SCORE.draw;
    return true;
  }

  undo(): boolean {
    const before = this.history.pop();
    if (!before) return false;
    this.state = before;
    return true;
  }
}
