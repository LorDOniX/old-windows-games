import { expect, test } from 'vitest';
import { SPOTS, TriPeaks, adjacent, dealTriPeaks, type TriPeaksState } from './tripeaks';

const FIVE = 4;
const SIX = 5;
const state = (spots: Record<number, number>, extra: Partial<TriPeaksState> = {}): TriPeaksState => ({
  spots: SPOTS.map((_, i) => spots[i] ?? null),
  stock: [],
  waste: [FIVE],
  streak: 0,
  score: 0,
  ...extra,
});

test('rozdání: 28 karet na vrcholech, jedna otočená a 23 v balíčku', () => {
  const game = new TriPeaks(dealTriPeaks());
  expect(game.cardsLeft).toBe(28);
  expect(game.state.stock).toHaveLength(23);
  expect(game.state.waste).toHaveLength(1);
  expect(new Set([...game.state.spots, ...game.state.stock, ...game.state.waste]).size).toBe(52);
  expect(SPOTS.map((_, i) => i).filter((i) => game.isOpen(i))).toEqual([18, 19, 20, 21, 22, 23, 24, 25, 26, 27]);
});

test('každá karta nad spodní řadou je zakrytá právě dvěma', () => {
  for (let spot = 0; spot < 18; spot++) {
    const covering = SPOTS.map((_, i) => i).filter((i) => !new TriPeaks(state({ [spot]: 1, [i]: 2 })).isOpen(spot));
    expect(covering).toHaveLength(2);
  }
});

test('sousední hodnoty na barvě nezávisí a král sousedí s esem', () => {
  expect(adjacent(FIVE, 13 + SIX)).toBe(true);
  expect(adjacent(0, 12)).toBe(true);
  expect(adjacent(0, 2)).toBe(false);
  expect(adjacent(3, 16)).toBe(false);
});

test('série zvyšuje body a balíček ji ukončí', () => {
  const game = new TriPeaks(state({ 18: SIX, 19: 6, 20: 7, 21: 21 }, { stock: [8, 6] }));
  expect([game.take(18), game.take(19), game.take(20)]).toEqual([true, true, true]);
  expect(game.state.score).toBe(1 + 2 + 3);
  expect(game.take(21)).toBe(true);
  expect(game.state.score).toBe(10);
  expect(game.draw()).toBe(false);
  game.undo();
  expect(game.draw()).toBe(true);
  expect(game.state).toMatchObject({ streak: 0, score: 1 });
});

test('za vrchol je 15 bodů, za poslední 30', () => {
  const game = new TriPeaks(state({ 0: SIX, 1: 6, 2: 7 }));
  for (const spot of [0, 1, 2]) game.take(spot);
  expect(game.isWon).toBe(true);
  expect(game.state.score).toBe(1 + 2 + 3 + 15 + 15 + 30);
});

test('prohra, když není co odebrat ani otočit; zbylé karty stojí body', () => {
  const game = new TriPeaks(state({ 18: 9, 19: 11 }, { score: 20 }));
  expect(game.isLost).toBe(true);
  expect(game.finalScore).toBe(10);
});

test('zakrytou ani nesousední kartu odebrat nejde', () => {
  const game = new TriPeaks(state({ 9: SIX, 18: SIX, 19: 9 }));
  expect(game.take(9)).toBe(false);
  expect(game.take(19)).toBe(false);
  expect(game.playable()).toEqual([18]);
});
