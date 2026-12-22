import { isRed, rankOf, suitIndex, type CardId } from '../cards/cards';

export type PileRef =
  | { kind: 'cell'; index: number }
  | { kind: 'home'; index: number }
  | { kind: 'column'; index: number };

export interface FreeCellState {
  cells: (CardId | null)[];
  home: CardId[][];
  columns: CardId[][];
}

export const MAX_GAME = 1_000_000;

const cloneState = (s: FreeCellState): FreeCellState => ({
  cells: [...s.cells],
  home: s.home.map((pile) => [...pile]),
  columns: s.columns.map((column) => [...column]),
});

/**
 * Rozdá hru daného čísla stejně jako FreeCell ve Windows, takže čísla známých her sedí.
 * Generátor je běžný LCG z tehdejší knihovny C.
 */
export function dealGame(number: number): FreeCellState {
  let seed = number;
  const random = () => {
    // Součin se vejde do přesných celých čísel, protože seed je pod 2^31.
    seed = (seed * 214013 + 2531011) % 2 ** 31;
    return Math.floor(seed / 2 ** 16);
  };
  // Původní pořadí balíčku: hodnoty po čtveřicích kříže, káry, srdce, piky.
  const deck = Array.from({ length: 52 }, (_, i) => (i % 4) * 13 + Math.floor(i / 4));
  const columns: CardId[][] = Array.from({ length: 8 }, () => []);
  for (let dealt = 0; dealt < 52; dealt++) {
    const last = deck.length - 1;
    const pick = random() % deck.length;
    [deck[pick], deck[last]] = [deck[last]!, deck[pick]!];
    columns[dealt % 8]!.push(deck.pop()!);
  }
  return { cells: [null, null, null, null], home: [[], [], [], []], columns };
}

const fitsOn = (card: CardId, below: CardId): boolean =>
  isRed(card) !== isRed(below) && rankOf(card) === rankOf(below) - 1;

/** Pravidla FreeCellu. Neví nic o vykreslování ani o čase. */
export class FreeCell {
  state: FreeCellState;
  private history: FreeCellState[] = [];

  constructor(state: FreeCellState) {
    this.state = cloneState(state);
  }

  get canUndo(): boolean {
    return this.history.length > 0;
  }

  get isWon(): boolean {
    return this.state.home.every((pile) => pile.length === 13);
  }

  get cardsLeft(): number {
    return 52 - this.state.home.reduce((sum, pile) => sum + pile.length, 0);
  }

  /** Karty od pozice `index` dolů, když tvoří řadu střídavých barev; jinak nic. */
  pickUp(from: PileRef, index: number): CardId[] {
    if (from.kind === 'home') return [];
    if (from.kind === 'cell') {
      const card = this.state.cells[from.index];
      return card === null || card === undefined ? [] : [card];
    }
    const cards = this.state.columns[from.index]!.slice(Math.max(0, index));
    return cards.every((card, i) => i === 0 || fitsOn(card, cards[i - 1]!)) ? cards : [];
  }

  /** Kolik karet najednou jde přesunout přes volná pole a prázdné sloupce. */
  capacity(to: PileRef): number {
    const cells = this.state.cells.filter((c) => c === null).length;
    const target = to.kind === 'column' ? to.index : -1;
    const empty = this.state.columns.filter((c, i) => c.length === 0 && i !== target).length;
    return (cells + 1) * 2 ** empty;
  }

  canDrop(cards: readonly CardId[], to: PileRef): boolean {
    const card = cards[0];
    if (card === undefined) return false;
    switch (to.kind) {
      case 'cell':
        return cards.length === 1 && this.state.cells[to.index] === null;
      case 'home': {
        const pile = this.state.home[to.index]!;
        const top = pile.at(-1);
        if (cards.length !== 1 || rankOf(card) !== pile.length + 1) return false;
        return top === undefined || suitIndex(top) === suitIndex(card);
      }
      case 'column': {
        const top = this.state.columns[to.index]!.at(-1);
        return (top === undefined || fitsOn(card, top)) && cards.length <= this.capacity(to);
      }
    }
  }

  move(from: PileRef, index: number, to: PileRef): boolean {
    if (from.kind === to.kind && from.index === to.index) return false;
    const cards = this.pickUp(from, index);
    if (!this.canDrop(cards, to)) return false;
    this.history.push(cloneState(this.state));
    this.take(from, cards.length);
    if (to.kind === 'cell') this.state.cells[to.index] = cards[0]!;
    else if (to.kind === 'home') this.state.home[to.index]!.push(cards[0]!);
    else this.state.columns[to.index]!.push(...cards);
    return true;
  }

  /**
   * Odkud v zdrojovém sloupci zvednout karty, aby jich na cíl šlo co nejvíc.
   * Vrací -1, když nejde přesunout nic.
   */
  bestRun(from: PileRef, to: PileRef): number {
    if (from.kind !== 'column') return this.canDrop(this.pickUp(from, 0), to) ? 0 : -1;
    const { length } = this.state.columns[from.index]!;
    for (let index = 0; index < length; index++) {
      const cards = this.pickUp(from, index);
      if (cards.length > 0 && this.canDrop(cards, to)) return index;
    }
    return -1;
  }

  /** Pole, kam jde kartu odložit: nejdřív cíl, potom volné pole. */
  shortcut(card: CardId): PileRef | null {
    const home = this.homeFor(card);
    if (home >= 0) return { kind: 'home', index: home };
    const cell = this.state.cells.indexOf(null);
    return cell >= 0 ? { kind: 'cell', index: cell } : null;
  }

  /**
   * Pošle na cíl karty, které už nejsou k ničemu potřeba. Když jsou všechny sloupce seřazené,
   * je vyhráno a pošle všechno. Patří k předchozímu tahu, takže se vrací spolu s ním.
   */
  autoPlay(): CardId[] {
    const sent: CardId[] = [];
    for (let progress = true; progress; ) {
      progress = false;
      const everything = this.isSorted;
      for (const { pile, card } of this.tops()) {
        const home = this.homeFor(card);
        if (home < 0 || !(everything || this.isSafe(card))) continue;
        this.take(pile, 1);
        this.state.home[home]!.push(card);
        sent.push(card);
        progress = true;
      }
    }
    return sent;
  }

  /** Zbývá aspoň jeden tah? */
  get hasMoves(): boolean {
    const { cells, columns } = this.state;
    if (cells.includes(null) || columns.some((c) => c.length === 0)) return true;
    return this.tops().some(
      ({ card }) => this.homeFor(card) >= 0 || columns.some((column) => fitsOn(card, column.at(-1)!)),
    );
  }

  undo(): boolean {
    const before = this.history.pop();
    if (!before) return false;
    this.state = before;
    return true;
  }

  private get isSorted(): boolean {
    return this.state.columns.every((column) =>
      column.every((card, i) => i === 0 || rankOf(card) <= rankOf(column[i - 1]!)),
    );
  }

  /** Na kartu už nepůjde nic užitečného položit: obě opačné barvy jsou doma dost vysoko. */
  private isSafe(card: CardId): boolean {
    const rank = rankOf(card);
    if (rank <= 2) return true;
    const height = (suit: number) => this.state.home.find((pile) => pile.length && suitIndex(pile[0]!) === suit)?.length ?? 0;
    return [0, 1, 2, 3].filter((suit) => isRed(suit * 13) !== isRed(card)).every((suit) => height(suit) >= rank - 1);
  }

  private tops(): { pile: PileRef; card: CardId }[] {
    const { cells, columns } = this.state;
    return [
      ...cells.flatMap((card, index) => (card === null ? [] : [{ pile: { kind: 'cell', index } as const, card }])),
      ...columns.flatMap((column, index) =>
        column.length === 0 ? [] : [{ pile: { kind: 'column', index } as const, card: column.at(-1)! }],
      ),
    ];
  }

  private homeFor(card: CardId): number {
    return this.state.home.findIndex((_, index) => this.canDrop([card], { kind: 'home', index }));
  }

  private take(from: PileRef, count: number): void {
    if (from.kind === 'cell') this.state.cells[from.index] = null;
    else if (from.kind === 'column') this.state.columns[from.index]!.splice(-count, count);
  }
}
