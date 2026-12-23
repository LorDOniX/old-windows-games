import { KING, rankOf, type CardId } from '../cards/cards';

export type Suits = 1 | 2 | 4;

/** Které barvy se hrají na jednotlivých obtížnostech: piky, k nim srdce, nebo všechny. */
const SUIT_SETS: Record<Suits, readonly number[]> = { 1: [3], 2: [3, 2], 4: [3, 2, 0, 1] };

export const COLUMNS = 10;
export const CARDS = 104;
const RUN = 13;
const START_SCORE = 500;
const RUN_SCORE = 100;

export interface Column {
  cards: CardId[];
  /** Kolik karet odspodu je zakrytých. */
  down: number;
}

export interface SpiderState {
  columns: Column[];
  /** Zbytek balíčku, rozdává se od konce po deseti. */
  stock: CardId[];
  /** Hotové řady, každá od krále po eso. */
  done: CardId[][];
}

/** Celá rozehraná hra, jak se ukládá. */
export interface SavedSpider {
  suits: Suits;
  state: SpiderState;
  moves: number;
}

export interface SpiderMove {
  from: number;
  index: number;
  to: number;
}

const cloneState = (s: SpiderState): SpiderState => ({
  columns: s.columns.map(({ cards, down }) => ({ cards: [...cards], down })),
  stock: [...s.stock],
  done: s.done.map((run) => [...run]),
});

export function dealSpider(random: () => number = Math.random): SpiderState {
  const deck = Array.from({ length: CARDS }, (_, i) => i);
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [deck[i], deck[j]] = [deck[j]!, deck[i]!];
  }
  const columns = Array.from({ length: COLUMNS }, (_, i): Column => {
    const count = i < 4 ? 6 : 5;
    return { cards: deck.splice(-count), down: count - 1 };
  });
  return { columns, stock: deck, done: [] };
}

/** Karty jsou 0–103 po třináctkách; jakou má třináctka barvu, záleží na obtížnosti. */
export const faceOf = (card: CardId, suits: Suits): CardId => {
  const set = SUIT_SETS[suits];
  return set[Math.floor(card / 13) % set.length]! * 13 + (card % 13);
};

/** Pravidla Spideru. Neví nic o vykreslování ani o čase. */
export class Spider {
  state: SpiderState;
  /** Tahy včetně vrácených, protože i ty stojí bod. */
  moves: number;
  readonly suits: Suits;
  private history: SpiderState[] = [];

  constructor({ suits, state, moves }: SavedSpider) {
    this.suits = suits;
    this.state = cloneState(state);
    this.moves = moves;
  }

  get score(): number {
    return START_SCORE - this.moves + this.state.done.length * RUN_SCORE;
  }

  get canUndo(): boolean {
    return this.history.length > 0;
  }

  get isWon(): boolean {
    return this.state.done.length === CARDS / RUN;
  }

  get saved(): SavedSpider {
    return { suits: this.suits, state: cloneState(this.state), moves: this.moves };
  }

  /** Karty od pozice `index` dolů, když jdou po sobě v jedné barvě; jinak nic. */
  pickUp(column: number, index: number): CardId[] {
    const { cards, down } = this.state.columns[column]!;
    if (index < down) return [];
    const picked = cards.slice(index);
    return picked.every((card, i) => i === 0 || this.follows(card, picked[i - 1]!)) ? picked : [];
  }

  canDrop(cards: readonly CardId[], to: number): boolean {
    if (cards.length === 0) return false;
    const top = this.state.columns[to]!.cards.at(-1);
    return top === undefined || rankOf(top) === rankOf(cards[0]!) + 1;
  }

  /** Přesune karty a vrátí hotové řady, které tím ze stolu odešly; null, když tah nejde. */
  move({ from, index, to }: SpiderMove): CardId[][] | null {
    const cards = this.pickUp(from, index);
    if (from === to || !this.canDrop(cards, to)) return null;
    this.remember();
    this.moves++;
    const source = this.state.columns[from]!;
    source.cards.splice(index);
    this.uncover(source);
    this.state.columns[to]!.cards.push(...cards);
    return this.collect();
  }

  /** Rozdat jde jen tehdy, když není žádný sloupec prázdný. */
  get canDeal(): boolean {
    return this.state.stock.length > 0 && !this.hasEmptyColumn;
  }

  get hasEmptyColumn(): boolean {
    return this.state.columns.some(({ cards }) => cards.length === 0);
  }

  deal(): CardId[][] | null {
    if (!this.canDeal) return null;
    this.remember();
    for (const { cards } of this.state.columns) cards.push(this.state.stock.pop()!);
    return this.collect();
  }

  undo(): boolean {
    const before = this.history.pop();
    if (!before) return false;
    this.state = before;
    this.moves++;
    return true;
  }

  /** Smysluplné tahy, nejlepší první. */
  hints(): SpiderMove[] {
    const found: { move: SpiderMove; value: number }[] = [];
    this.state.columns.forEach(({ cards, down }, from) => {
      if (cards.length === 0) return;
      let index = cards.length - 1;
      while (index > down && this.follows(cards[index]!, cards[index - 1]!)) index--;
      const card = cards[index]!;
      const above = index > down ? cards[index - 1]! : null;
      // Karta už leží na správné hodnotě, přesun má cenu jen na stejnou barvu.
      const settled = above !== null && rankOf(above) === rankOf(card) + 1;
      const uncovers = index === down;
      this.state.columns.forEach(({ cards: target }, to) => {
        const top = target.at(-1);
        if (to === from || !this.canDrop([card], to)) return;
        if (top === undefined) {
          if (index > 0) found.push({ move: { from, index, to }, value: uncovers ? 1 : 0 });
          return;
        }
        const joins = this.follows(card, top);
        if (settled && !joins) return;
        const value = (joins ? 4 : 2) + (uncovers ? 1 : 0) + (cards.length - index) / 100;
        found.push({ move: { from, index, to }, value });
      });
    });
    return found.sort((a, b) => b.value - a.value).map(({ move }) => move);
  }

  /** Kam karty poslat po dvojkliku. */
  bestTarget(from: number, index: number): number | null {
    const cards = this.pickUp(from, index);
    if (cards.length === 0) return null;
    const targets = this.state.columns.map((_, to) => to).filter((to) => to !== from && this.canDrop(cards, to));
    const rate = (to: number) => {
      const top = this.state.columns[to]!.cards.at(-1);
      return top === undefined ? 0 : this.follows(cards[0]!, top) ? 2 : 1;
    };
    return targets.sort((a, b) => rate(b) - rate(a))[0] ?? null;
  }

  /** Zbývá aspoň jeden povolený tah? */
  get hasMoves(): boolean {
    if (this.canDeal || this.hasEmptyColumn) return true;
    return this.state.columns.some(({ cards, down }, from) =>
      cards.some(
        (_, index) =>
          index >= down &&
          this.state.columns.some((_, to) => to !== from && this.canDrop(this.pickUp(from, index), to)),
      ),
    );
  }

  private follows(card: CardId, on: CardId): boolean {
    const [a, b] = [faceOf(card, this.suits), faceOf(on, this.suits)];
    return b === a + 1 && rankOf(card) !== KING;
  }

  private remember(): void {
    this.history.push(cloneState(this.state));
  }

  private uncover(column: Column): void {
    if (column.cards.length > 0) column.down = Math.min(column.down, column.cards.length - 1);
  }

  /** Odebere ze sloupců celé řady od krále po eso v jedné barvě. */
  private collect(): CardId[][] {
    const finished: CardId[][] = [];
    for (const [i, column] of this.state.columns.entries()) {
      const start = column.cards.length - RUN;
      if (start < column.down || this.pickUp(i, start).length !== RUN) continue;
      finished.push(column.cards.splice(start));
      this.uncover(column);
    }
    this.state.done.push(...finished);
    return finished;
  }
}
