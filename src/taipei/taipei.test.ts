import { expect, test } from 'vitest';
import { LAYOUTS, type Spot } from './layouts';
import { FACES, FIRST, Taipei, kindOf, matches } from './taipei';

const seeded = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const row = (count: number): Spot[] => Array.from({ length: count }, (_, i) => ({ x: 2 * i, y: 0, layer: 0 }));

test.each(LAYOUTS)('$label má 144 kamenů, které se nepřekrývají a pod každým něco je', ({ spots }) => {
  expect(spots).toHaveLength(144);
  const near = (a: Spot, b: Spot) => Math.abs(a.x - b.x) < 2 && Math.abs(a.y - b.y) < 2;
  spots.forEach((spot, i) => {
    expect(spots.some((other, j) => j !== i && other.layer === spot.layer && near(spot, other))).toBe(false);
    const supported = spot.layer === 0 || spots.some((other) => other.layer === spot.layer - 1 && near(spot, other));
    expect(supported).toBe(true);
  });
});

/** Vyřeší hru prohledáváním s návratem, na malé pozice. */
function solve(game: Taipei): boolean {
  if (game.isWon) return true;
  return game.pairs().some(([a, b]) => {
    game.remove(a, b);
    if (solve(game)) return true;
    game.undo();
    return false;
  });
}

test.each(LAYOUTS)('$label jde rozdat pokaždé a s celou sadou', ({ spots }) => {
  for (let seed = 1; seed <= 25; seed++) {
    const { faces } = new Taipei(spots, undefined, seeded(seed));
    const counts = Array.from({ length: FACES }, (_, face) => faces.filter((f) => f === face).length);
    expect(counts).toEqual(counts.map((_, face) => (face < FIRST.flowers ? 4 : 1)));
  }
});

test('volný je krajní kámen, na kterém nic neleží', () => {
  const spots = [...row(3), { x: 1, y: 0, layer: 1 }];
  const game = new Taipei(spots, [0, 1, 0, 1]);
  expect([0, 1, 2, 3].map((i) => game.isFree(i))).toEqual([false, false, true, true]);
});

test('odebrat jde jen stejná dvojice, květiny a období libovolně mezi sebou', () => {
  expect(matches(5, 5)).toBe(true);
  expect(matches(5, 6)).toBe(false);
  expect(matches(FIRST.flowers, FIRST.flowers + 3)).toBe(true);
  expect(matches(FIRST.flowers, FIRST.seasons)).toBe(false);
  const game = new Taipei(row(4), [1, 2, 2, 1]);
  expect(game.remove(0, 0)).toBe(false);
  expect(game.remove(1, 2)).toBe(false);
  expect(game.remove(0, 3)).toBe(true);
  expect(game.remove(1, 2)).toBe(true);
  expect(game.isWon).toBe(true);
  game.undo();
  expect(game.left).toBe(2);
});

test('zamíchání zachová kameny, dá řešitelnou hru a jde vrátit', () => {
  const faces = [1, 2, 1, 3, 3, 2, 7, 7];
  const game = new Taipei(row(8), faces, seeded(3));
  expect(game.pairs()).toHaveLength(0);
  expect(game.reshuffle()).toBe(true);
  expect(game.faces.map(kindOf).sort()).toEqual([...faces].sort());
  const shuffled = [...game.faces];
  expect(solve(game)).toBe(true);
  while (game.left < 8) game.undo();
  expect(game.faces).toEqual(shuffled);
  game.undo();
  expect(game.faces).toEqual(faces);
});

test('dva kameny na sobě zamíchat nejdou', () => {
  const game = new Taipei([{ x: 0, y: 0, layer: 0 }, { x: 0, y: 0, layer: 1 }], [4, 4]);
  expect(game.reshuffle()).toBe(false);
});
