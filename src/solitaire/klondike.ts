import { ACE, KING, isRed, rankOf, suitIndex, type CardId } from '../cards/cards';
import { SCORE, recyclePenalty, timeBonus, type DrawCount } from './scoring';

export type PileRef =
  | { kind: 'stock' }
  | { kind: 'waste' }
  | { kind: 'foundation'; index: number }
  | { kind: 'tableau'; index: number };

export interface Column {
  cards: CardId[];
  /** Kolik karet odspodu leží rubem nahoru. */
  down: number;
}

export interface KlondikeState {
  stock: CardId[];
  waste: CardId[];
  /** Kolik horních karet odkládacího balíčku je vějířovitě vidět. */
  wasteFan: number;
  foundations: CardId[][];
  tableau: Column[];
  recycles: number;
}

export interface KlondikeOptions {
  draw: DrawCount;
  autoFlip: boolean;
}

interface UndoEntry {
  state: KlondikeState;
  scoreDelta: number;
}

const cloneState = (s: KlondikeState): KlondikeState => ({
  stock: [...s.stock],
  waste: [...s.waste],
  wasteFan: s.wasteFan,
  foundations: s.foundations.map((f) => [...f]),
  tableau: s.tableau.map((c) => ({ cards: [...c.cards], down: c.down })),
  recycles: s.recycles,
});

export function dealState(deck: readonly CardId[]): KlondikeState {
  const cards = [...deck];
  const tableau: Column[] = Array.from({ length: 7 }, (_, i) => ({ cards: [], down: i }));
  for (let row = 0; row < 7; row++) {
    for (let col = row; col < 7; col++) tableau[col]!.cards.push(cards.pop()!);
  }
  return {
    stock: cards,
    waste: [],
    wasteFan: 0,
    foundations: [[], [], [], []],
    tableau,
    recycles: 0,
  };
}

/** Pravidla a bodování Klondiku. Neví nic o vykreslování ani o skutečném čase. */
export class Klondike {
  state: KlondikeState;
  score = 0;
  private history: UndoEntry[] = [];

  constructor(
    deckOrState: readonly CardId[] | KlondikeState,
    readonly options: KlondikeOptions,
  ) {
    this.state = 'stock' in deckOrState ? cloneState(deckOrState) : dealState(deckOrState);
  }

  get canUndo(): boolean {
    return this.history.length > 0;
  }

  get isWon(): boolean {
    return this.state.foundations.every((f) => f.length === 13);
  }

  /** Žádná karta už neleží rubem nahoru, takže hru nejde prohrát. */
  get isRevealed(): boolean {
    return this.state.stock.length === 0 && this.state.tableau.every((c) => c.down === 0);
  }

  /** Karty, které se zvednou při uchopení karty na pozici `index`; prázdné, když uchopit nejde. */
  pickUp(from: PileRef, index: number): CardId[] {
    const { waste, foundations, tableau } = this.state;
    switch (from.kind) {
      case 'stock':
        return [];
      case 'waste':
        return index >= 0 && index === waste.length - 1 ? [waste[index]!] : [];
      case 'foundation': {
        const pile = foundations[from.index]!;
        return index >= 0 && index === pile.length - 1 ? [pile[index]!] : [];
      }
      case 'tableau': {
        const column = tableau[from.index]!;
        return index >= column.down ? column.cards.slice(index) : [];
      }
    }
  }

  canDrop(cards: readonly CardId[], to: PileRef): boolean {
    const card = cards[0];
    if (card === undefined) return false;
    if (to.kind === 'foundation') {
      if (cards.length !== 1) return false;
      const top = this.state.foundations[to.index]!.at(-1);
      if (top === undefined) return rankOf(card) === ACE;
      return suitIndex(top) === suitIndex(card) && rankOf(card) === rankOf(top) + 1;
    }
    if (to.kind === 'tableau') {
      const column = this.state.tableau[to.index]!;
      const top = column.cards.at(-1);
      if (top === undefined) return rankOf(card) === KING;
      if (column.down === column.cards.length) return false;
      return isRed(top) !== isRed(card) && rankOf(card) === rankOf(top) - 1;
    }
    return false;
  }

  move(from: PileRef, index: number, to: PileRef): boolean {
    if (from.kind === to.kind && 'index' in from && 'index' in to && from.index === to.index) {
      return false;
    }
    const cards = this.pickUp(from, index);
    if (!this.canDrop(cards, to)) return false;

    this.commit(() => {
      let points = 0;
      this.take(from, cards.length);
      if (to.kind === 'foundation') {
        this.state.foundations[to.index]!.push(...cards);
        if (from.kind !== 'foundation') points += SCORE.toFoundation;
      } else if (to.kind === 'tableau') {
        this.state.tableau[to.index]!.cards.push(...cards);
        if (from.kind === 'waste') points += SCORE.wasteToTableau;
        if (from.kind === 'foundation') points += SCORE.fromFoundation;
      }
      if (from.kind === 'tableau' && this.options.autoFlip) points += this.turnOver(from.index);
      return points;
    });
    return true;
  }

  /** Kliknutí na balíček: lízne karty, nebo prázdný balíček otočí. */
  drawFromStock(): 'draw' | 'recycle' | null {
    const { stock, waste } = this.state;
    if (stock.length > 0) {
      this.commit(() => {
        const count = Math.min(this.options.draw, stock.length);
        for (let i = 0; i < count; i++) this.state.waste.push(this.state.stock.pop()!);
        this.state.wasteFan = count;
        return 0;
      });
      return 'draw';
    }
    if (waste.length === 0) return null;
    this.commit(() => {
      this.state.stock = this.state.waste.reverse();
      this.state.waste = [];
      this.state.wasteFan = 0;
      this.state.recycles++;
      return recyclePenalty(this.options.draw, this.state.recycles);
    });
    return 'recycle';
  }

  /** Otočí zakrytou vrchní kartu sloupce. */
  flip(columnIndex: number): boolean {
    const column = this.state.tableau[columnIndex]!;
    if (column.cards.length === 0 || column.down !== column.cards.length) return false;
    this.commit(() => this.turnOver(columnIndex));
    return true;
  }

  sendToFoundation(from: PileRef): boolean {
    if (from.kind !== 'waste' && from.kind !== 'tableau') return false;
    const index = this.size(from) - 1;
    const card = this.pickUp(from, index)[0];
    if (card === undefined) return false;
    const target = this.foundationFor(card);
    return target >= 0 && this.move(from, index, { kind: 'foundation', index: target });
  }

  /** Pošle na cílové balíčky vše, co jde. Vrací karty v pořadí, v jakém odešly. */
  collect(): CardId[] {
    const sources: PileRef[] = [
      { kind: 'waste' },
      ...this.state.tableau.map((_, index): PileRef => ({ kind: 'tableau', index })),
    ];
    const sent: CardId[] = [];
    for (let progress = true; progress; ) {
      progress = false;
      for (const source of sources) {
        const card = this.top(source);
        if (card !== undefined && this.sendToFoundation(source)) {
          sent.push(card);
          progress = true;
        }
      }
    }
    return sent;
  }

  /**
   * Dohraje odkrytou hru: všechny zbylé karty pošle na cílové balíčky, z odkládacího balíčku
   * i zprostřed. Vrací karty v pořadí, v jakém odešly.
   */
  autoFinish(): CardId[] {
    if (!this.isRevealed) return [];
    const { waste, foundations, tableau } = this.state;
    const sent: CardId[] = [];
    this.commit(() => {
      const piles = [waste, ...tableau.map((c) => c.cards)];
      for (let progress = true; progress; ) {
        progress = false;
        for (const pile of piles) {
          const at = pile.findLastIndex(
            (card, i) => (pile === waste || i === pile.length - 1) && this.foundationFor(card) >= 0,
          );
          if (at < 0) continue;
          const card = pile[at]!;
          pile.splice(at, 1);
          foundations[this.foundationFor(card)]!.push(card);
          sent.push(card);
          progress = true;
        }
      }
      this.state.wasteFan = 0;
      return sent.length * SCORE.toFoundation;
    });
    return sent;
  }

  undo(): boolean {
    const entry = this.history.pop();
    if (!entry) return false;
    this.state = entry.state;
    this.score = Math.max(0, this.score - entry.scoreDelta);
    return true;
  }

  applyTimePenalty(): void {
    this.addScore(SCORE.timePenalty);
  }

  /** Připíše bonus za čas a vrátí jeho výši. */
  finish(seconds: number): number {
    const bonus = timeBonus(seconds);
    this.addScore(bonus);
    this.history = [];
    return bonus;
  }

  /** Index cílového balíčku, na který karta právě patří, nebo -1. */
  private foundationFor(card: CardId): number {
    return this.state.foundations.findIndex((_, index) => this.canDrop([card], { kind: 'foundation', index }));
  }

  private top(pile: PileRef): CardId | undefined {
    if (pile.kind === 'waste') return this.state.waste.at(-1);
    if (pile.kind === 'tableau') return this.state.tableau[pile.index]!.cards.at(-1);
    return undefined;
  }

  private size(pile: PileRef): number {
    if (pile.kind === 'waste') return this.state.waste.length;
    if (pile.kind === 'tableau') return this.state.tableau[pile.index]!.cards.length;
    return 0;
  }

  private take(from: PileRef, count: number): void {
    if (from.kind === 'waste') {
      this.state.waste.pop();
      this.state.wasteFan = Math.max(1, this.state.wasteFan - 1);
    } else if (from.kind === 'foundation') {
      this.state.foundations[from.index]!.pop();
    } else if (from.kind === 'tableau') {
      this.state.tableau[from.index]!.cards.splice(-count, count);
    }
  }

  private turnOver(columnIndex: number): number {
    const column = this.state.tableau[columnIndex]!;
    if (column.down === 0 || column.down !== column.cards.length) return 0;
    column.down--;
    return SCORE.turnOver;
  }

  private commit(change: () => number): void {
    const before = cloneState(this.state);
    const scoreDelta = this.addScore(change());
    this.history.push({ state: before, scoreDelta });
  }

  /** Skóre nikdy neklesne pod nulu; vrací skutečně připsanou změnu. */
  private addScore(points: number): number {
    const before = this.score;
    this.score = Math.max(0, before + points);
    return this.score - before;
  }
}
