import { expect, test } from 'vitest';
import { CARDS, Spider, dealSpider, faceOf, type SpiderState, type Suits } from './spider';

/** Karta: číslo třináctky (0–7) a hodnota 1–13. */
const c = (set: number, rank: number) => set * 13 + rank - 1;
const run = (set: number, from: number, to: number) =>
  Array.from({ length: from - to + 1 }, (_, i) => c(set, from - i));
const game = (columns: number[][], extra: Partial<SpiderState> = {}, suits: Suits = 4) =>
  new Spider({
    suits,
    moves: 0,
    state: {
      columns: Array.from({ length: 10 }, (_, i) => ({ cards: columns[i] ?? [], down: 0 })),
      stock: [],
      done: [],
      ...extra,
    },
  });

test('rozdání má 54 karet ve sloupcích a 50 v balíčku', () => {
  const { columns, stock } = dealSpider();
  expect(columns.map(({ cards }) => cards.length)).toEqual([6, 6, 6, 6, 5, 5, 5, 5, 5, 5]);
  expect(columns.every(({ cards, down }) => down === cards.length - 1)).toBe(true);
  expect(new Set([...columns.flatMap(({ cards }) => cards), ...stock]).size).toBe(CARDS);
});

test('počet barev odpovídá obtížnosti a každá karta je osmkrát, čtyřikrát nebo dvakrát', () => {
  for (const suits of [1, 2, 4] as const) {
    const faces = Array.from({ length: CARDS }, (_, i) => faceOf(i, suits));
    expect(new Set(faces).size).toBe(13 * suits);
    expect(faces.filter((f) => f === faces[0]).length).toBe(8 / suits);
  }
});

test('zvednout jde jen řada jedné barvy, položit na jakoukoli', () => {
  const g = game([[c(0, 9), c(1, 8), c(1, 7)], [c(2, 9)]]);
  expect(g.pickUp(0, 0)).toEqual([]);
  expect(g.pickUp(0, 1)).toHaveLength(2);
  expect(g.move({ from: 0, index: 1, to: 1 })).toEqual([]);
  expect(g.state.columns[1]!.cards).toHaveLength(3);
  expect(g.score).toBe(499);
});

test('eso nejde položit na krále', () => {
  const g = game([[c(0, 1)], [c(1, 13)], [c(0, 13)]]);
  expect(g.canDrop([c(0, 1)], 1)).toBe(false);
  expect(g.canDrop([c(0, 13)], 0)).toBe(false);
  expect(g.pickUp(0, 0)).toHaveLength(1);
});

test('odkryje se karta pod přesunutou', () => {
  const g = game([[c(0, 3), c(0, 8)], [c(1, 9)]]);
  g.state.columns[0]!.down = 1;
  g.move({ from: 0, index: 1, to: 1 });
  expect(g.state.columns[0]).toEqual({ cards: [c(0, 3)], down: 0 });
});

test('celá řada odejde ze stolu a přidá sto bodů, zpět ji vrátí', () => {
  const g = game([[c(4, 5), ...run(0, 13, 2)], [c(0, 1)]]);
  expect(g.move({ from: 1, index: 0, to: 0 })).toEqual([run(0, 13, 1)]);
  expect(g.state.done).toHaveLength(1);
  expect(g.state.columns[0]!.cards).toEqual([c(4, 5)]);
  expect(g.score).toBe(599);
  g.undo();
  expect(g.state.done).toHaveLength(0);
  expect(g.score).toBe(498);
});

test('řada různých barev neodejde', () => {
  const g = game([[...run(0, 13, 7), ...run(1, 6, 2)], [c(1, 1)]]);
  expect(g.move({ from: 1, index: 0, to: 0 })).toEqual([]);
});

test('s prázdným sloupcem se nerozdává', () => {
  const stock = run(5, 10, 1);
  const g = game([[c(0, 9)]], { stock });
  expect(g.deal()).toBeNull();
  const full = game(Array.from({ length: 10 }, () => [c(0, 9)]), { stock });
  expect(full.deal()).toEqual([]);
  expect(full.state.columns.every(({ cards }) => cards.length === 2)).toBe(true);
  expect(full.state.stock).toHaveLength(0);
});

test('rada dá přednost stejné barvě a pozná, že tahy došly', () => {
  const g = game([[c(0, 8)], [c(1, 9)], [c(0, 9)]]);
  expect(g.hints()[0]).toEqual({ from: 0, index: 0, to: 2 });
  expect(g.bestTarget(0, 0)).toBe(2);
  expect(game(Array.from({ length: 10 }, () => [c(0, 9)])).hasMoves).toBe(false);
});

test('samohra s radami nikdy neztratí kartu', () => {
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let round = 0; round < 20; round++) {
    const g = new Spider({ suits: 1, moves: 0, state: dealSpider(random) });
    for (let i = 0; i < 300 && !g.isWon; i++) {
      const options = g.hints();
      const move = options[Math.floor(random() * Math.min(3, options.length))];
      if (move && random() < 0.9) expect(g.move(move)).not.toBeNull();
      else if (!g.deal() && !move) break;
      const { columns, stock, done } = g.state;
      expect(new Set([...columns.flatMap(({ cards }) => cards), ...stock, ...done.flat()]).size).toBe(CARDS);
    }
  }
});
