import { describe, expect, it } from 'vitest';
import { shuffledDeck } from '../cards/cards';
import { Klondike, type KlondikeState } from './klondike';
import { timeBonus } from './scoring';

const card = (suit: 'C' | 'D' | 'H' | 'S', rank: number) => 'CDHS'.indexOf(suit) * 13 + rank - 1;
const opts = { draw: 1, autoFlip: false } as const;

function board(partial: Partial<KlondikeState>): KlondikeState {
  const tableau = Array.from({ length: 7 }, (_, i) => partial.tableau?.[i] ?? { cards: [], down: 0 });
  return {
    stock: [],
    waste: [],
    wasteFan: 0,
    foundations: [[], [], [], []],
    recycles: 0,
    ...partial,
    tableau,
  };
}

const cardCount = (g: Klondike) =>
  new Set([
    ...g.state.stock,
    ...g.state.waste,
    ...g.state.foundations.flat(),
    ...g.state.tableau.flatMap((c) => c.cards),
  ]).size;

describe('rozdání', () => {
  it('rozdá 28 karet do sloupců a 24 nechá v balíčku', () => {
    const g = new Klondike(shuffledDeck(), opts);
    expect(g.state.tableau.map((c) => c.cards.length)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(g.state.tableau.map((c) => c.down)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(g.state.stock).toHaveLength(24);
    expect(cardCount(g)).toBe(52);
  });
});

describe('tahy', () => {
  it('na sloupec pustí jen opačnou barvu o jedna nižší', () => {
    const g = new Klondike(board({ tableau: [{ cards: [card('S', 8)], down: 0 }] }), opts);
    const to = { kind: 'tableau', index: 0 } as const;
    expect(g.canDrop([card('H', 7)], to)).toBe(true);
    expect(g.canDrop([card('C', 7)], to)).toBe(false);
    expect(g.canDrop([card('H', 6)], to)).toBe(false);
  });

  it('na prázdný sloupec pustí jen krále, na prázdný cíl jen eso', () => {
    const g = new Klondike(board({}), opts);
    expect(g.canDrop([card('S', 13)], { kind: 'tableau', index: 0 })).toBe(true);
    expect(g.canDrop([card('S', 12)], { kind: 'tableau', index: 0 })).toBe(false);
    expect(g.canDrop([card('S', 1)], { kind: 'foundation', index: 0 })).toBe(true);
    expect(g.canDrop([card('S', 2)], { kind: 'foundation', index: 0 })).toBe(false);
  });

  it('přesune celou řadu a zakrytou kartu nechá na kliknutí', () => {
    const g = new Klondike(
      board({
        tableau: [
          { cards: [card('D', 2), card('S', 8), card('H', 7)], down: 1 },
          { cards: [card('D', 9)], down: 0 },
        ],
      }),
      opts,
    );
    expect(g.move({ kind: 'tableau', index: 0 }, 0, { kind: 'tableau', index: 1 })).toBe(false);
    expect(g.move({ kind: 'tableau', index: 0 }, 1, { kind: 'tableau', index: 1 })).toBe(true);
    expect(g.state.tableau[1]!.cards).toHaveLength(3);
    expect(g.score).toBe(0);
    expect(g.state.tableau[0]!.down).toBe(1);
    expect(g.flip(0)).toBe(true);
    expect(g.score).toBe(5);
  });

  it('líže po třech a zbytek dobere', () => {
    const g = new Klondike(board({ stock: [1, 2, 3, 4] }), { draw: 3, autoFlip: false });
    g.drawFromStock();
    expect(g.state.waste).toEqual([4, 3, 2]);
    expect(g.state.wasteFan).toBe(3);
    g.drawFromStock();
    expect(g.state.waste).toEqual([4, 3, 2, 1]);
    expect(g.state.wasteFan).toBe(1);
    g.drawFromStock();
    expect(g.state.stock).toEqual([1, 2, 3, 4]);
  });

  it('collect pošle na cíl všechno, co jde', () => {
    const g = new Klondike(
      board({
        waste: [card('H', 2)],
        wasteFan: 1,
        tableau: [
          { cards: [card('H', 3), card('H', 1)], down: 0 },
          { cards: [card('S', 5)], down: 0 },
        ],
      }),
      opts,
    );
    expect(g.collect()).toEqual([card('H', 1), card('H', 2), card('H', 3)]);
    expect(g.score).toBe(30);
  });
});

describe('odkrytá hra', () => {
  /** Čtyři střídavé řady od krále po eso, tedy celý balíček lícem nahoru. */
  const runs = () =>
    (['HS', 'SH', 'DC', 'CD'] as const).map((suits) => ({
      cards: Array.from({ length: 13 }, (_, i) => card(suits[i % 2] as 'H', 13 - i)),
      down: 0,
    }));

  it('se dohraje sama a za každou kartu připíše 10', () => {
    const g = new Klondike(board({ tableau: runs() }), opts);
    expect(g.isRevealed).toBe(true);
    expect(new Set(g.autoFinish()).size).toBe(52);
    expect(g.isWon).toBe(true);
    expect(g.score).toBe(520);
  });

  it('dobere i karty zahrabané v odkládacím balíčku', () => {
    const g = new Klondike(
      board({ waste: runs().flatMap((c) => c.cards), wasteFan: 1 }),
      { draw: 3, autoFlip: false },
    );
    g.autoFinish();
    expect(g.isWon).toBe(true);
  });

  it('nezačne, dokud je něco zakryté', () => {
    const [first, ...rest] = runs();
    const hidden = new Klondike(board({ tableau: [{ ...first!, down: 1 }, ...rest] }), opts);
    expect(hidden.autoFinish()).toEqual([]);
    const last = first!.cards.pop()!;
    const stocked = new Klondike(board({ stock: [last], tableau: [first!, ...rest] }), opts);
    expect(stocked.autoFinish()).toEqual([]);
  });
});

describe('bodování', () => {
  it('odložená karta na sloupec +5, na cíl +10, z cíle -15', () => {
    const g = new Klondike(
      board({
        waste: [card('H', 1), card('H', 7)],
        wasteFan: 1,
        tableau: [{ cards: [card('S', 8)], down: 0 }, { cards: [card('S', 2)], down: 0 }],
      }),
      opts,
    );
    g.move({ kind: 'waste' }, 1, { kind: 'tableau', index: 0 });
    expect(g.score).toBe(5);
    g.sendToFoundation({ kind: 'waste' });
    expect(g.score).toBe(15);
    g.move({ kind: 'foundation', index: 0 }, 0, { kind: 'tableau', index: 1 });
    expect(g.score).toBe(0);
  });

  it('otočení balíčku: po jedné -100 hned, po třech -20 od třetího', () => {
    const recycleScores = (draw: 1 | 3) => {
      const g = new Klondike(board({ stock: [1] }), { draw, autoFlip: false });
      g.score = 500;
      return [1, 2, 3, 4].map(() => {
        g.drawFromStock();
        g.drawFromStock();
        return g.score;
      });
    };
    expect(recycleScores(1)).toEqual([400, 300, 200, 100]);
    expect(recycleScores(3)).toEqual([500, 500, 480, 460]);
  });

  it('bonus 700 000 / vteřiny, pod 30 vteřin nic', () => {
    expect(timeBonus(29)).toBe(0);
    expect(timeBonus(100)).toBe(7000);
  });
});

describe('zpět', () => {
  it('vrátí stav i body, ale ne postih za čas', () => {
    const g = new Klondike(board({ waste: [card('H', 1)], wasteFan: 1 }), opts);
    g.score = 50;
    g.sendToFoundation({ kind: 'waste' });
    g.applyTimePenalty();
    expect(g.score).toBe(58);
    expect(g.undo()).toBe(true);
    expect(g.score).toBe(48);
    expect(g.state.waste).toEqual([card('H', 1)]);
    expect(g.undo()).toBe(false);
  });

  it('nevrátí body, které se kvůli nule ani neodečetly', () => {
    const g = new Klondike(board({ waste: [3], wasteFan: 1 }), opts);
    g.drawFromStock();
    expect(g.score).toBe(0);
    g.undo();
    expect(g.score).toBe(0);
  });
});

it('náhodné partie nikdy neztratí kartu a undo je vrátí na začátek', () => {
  for (let round = 0; round < 50; round++) {
    const g = new Klondike(shuffledDeck(), { draw: round % 2 ? 1 : 3, autoFlip: true });
    const start = structuredClone(g.state);
    for (let i = 0; i < 150; i++) {
      if (Math.random() < 0.4) g.drawFromStock();
      else if (Math.random() < 0.3) g.collect();
      else {
        const from = Math.floor(Math.random() * 8);
        const source = from === 7 ? ({ kind: 'waste' } as const) : ({ kind: 'tableau', index: from } as const);
        const size = from === 7 ? g.state.waste.length : g.state.tableau[from]!.cards.length;
        const at = from === 7 ? size - 1 : Math.floor(Math.random() * size);
        for (let to = 0; to < 7; to++) if (g.move(source, at, { kind: 'tableau', index: to })) break;
      }
      expect(cardCount(g)).toBe(52);
      expect(g.score).toBeGreaterThanOrEqual(0);
    }
    while (g.undo());
    expect(g.state).toEqual(start);
  }
});
