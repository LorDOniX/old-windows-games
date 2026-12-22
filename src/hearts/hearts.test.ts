import { describe, expect, it } from 'vitest';
import type { CardId } from '../cards/cards';
import { chooseCard, choosePass } from './bot';
import { ALL_POINTS, Hearts, PLAYERS, QUEEN_OF_SPADES, TWO_OF_CLUBS, pointsOf, type Player } from './hearts';

const card = (name: string): CardId => 'CDHS'.indexOf(name[1]!) * 13 + 'A23456789TJQK'.indexOf(name[0]!);
const cards = (names: string) => names.split(' ').map(card);

function seeded(seed: number): () => number {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

/** Hra uprostřed kola s danými listy; na tahu je hráč 0. */
function midRound(hands: string[], broken = false): Hearts {
  const game = new Hearts(seeded(1));
  game.play(TWO_OF_CLUBS);
  while (game.trick.length < 4) game.play(game.legal()[0]!);
  game.collectTrick();
  game.hands = hands.map(cards);
  game.taken = [[], [], [], []];
  game.turn = 0;
  game.heartsBroken = broken;
  return game;
}

describe('pravidla', () => {
  it('rozdá každému 13 karet a začíná křížová dvojka', () => {
    const game = new Hearts(seeded(5));
    expect(new Set(game.hands.flat()).size).toBe(52);
    expect(game.legal()).toEqual([TWO_OF_CLUBS]);
  });

  it('předávání se střídá: doleva, doprava, naproti, nic', () => {
    const game = new Hearts(seeded(5));
    const offsets = [0, 1, 2, 3, 4].map(() => {
      const offset = game.passOffset;
      game.rounds.push([0, 0, 0, 0]);
      return offset;
    });
    expect(offsets).toEqual([1, 3, 2, 0, 1]);
  });

  it('předané karty dostane soused', () => {
    const game = new Hearts(seeded(5));
    const chosen = game.hands.map((hand) => hand.slice(0, 3));
    game.pass(chosen);
    expect(game.hands[1]).toEqual(expect.arrayContaining(chosen[0]!));
    expect(game.hands.every((h) => h.length === 13)).toBe(true);
    expect(game.hands[game.turn]).toContain(TWO_OF_CLUBS);
  });

  it('barva se musí přiznat', () => {
    const game = midRound(['5D', '6C 7D', '8D', '9D']);
    game.play(card('5D'));
    expect(game.refusal(card('6C'))).toBe('followSuit');
    expect(game.legal()).toEqual([card('7D')]);
  });

  it('srdce jde vynést až po prolomení', () => {
    expect(midRound(['5D 5H', '6D', '7D', '8D']).refusal(card('5H'))).toBe('heartsNotBroken');
    expect(midRound(['5D 5H', '6D', '7D', '8D'], true).refusal(card('5H'))).toBeNull();
    expect(midRound(['5H', '6D', '7D', '8D']).refusal(card('5H'))).toBeNull();
  });

  it('do prvního štychu nesmí body', () => {
    const game = new Hearts(seeded(5));
    game.hands = [cards('2C'), cards('5H 6D'), cards('QS 5H'), cards('3C')];
    game.turn = 0;
    game.play(TWO_OF_CLUBS);
    expect(game.legal()).toEqual([card('6D')]);
    game.play(card('6D'));
    expect(game.legal()).toHaveLength(2);
  });

  it('štych bere nejvyšší karta vynesené barvy, eso je nejvyšší', () => {
    const game = midRound(['KD', 'AD', 'QS', 'AH']);
    for (const name of ['KD', 'AD', 'QS', 'AH']) game.play(card(name));
    expect(game.collectTrick()).toBe(1);
    expect(game.finishRound()).toBeNull();
    expect(game.rounds.at(-1)).toEqual([0, 14, 0, 0]);
  });

  it('kdo sebere všechno, dá 26 bodů ostatním', () => {
    const game = new Hearts(seeded(5));
    game.taken = [[], [], Array.from({ length: 52 }, (_, i) => i), []];
    expect(game.finishRound()).toBe(2);
    expect(game.rounds.at(-1)).toEqual([26, 26, 0, 26]);
  });
});

describe('počítačoví hráči', () => {
  it('předají dámu bez krytí, ale s dlouhými piky si ji nechají', () => {
    expect(choosePass(cards('2C 5C 8C 3D 6D 9D JD 4H 6H 7H QS 5S 3S'))).toContain(QUEEN_OF_SPADES);
    expect(choosePass(cards('KC AC KD 3D 6D 9D 4H 6H QS 9S 5S 3S 2S'))).not.toContain(QUEEN_OF_SPADES);
  });

  it('dámu hodí pod krále nebo když nemají barvu', () => {
    const under = midRound(['KS', 'QS 2S', '3S', '4S']);
    under.play(card('KS'));
    expect(chooseCard(under)).toBe(QUEEN_OF_SPADES);
    const empty = midRound(['KD', 'QS AH', '3D', '4D']);
    empty.play(card('KD'));
    expect(chooseCard(empty)).toBe(QUEEN_OF_SPADES);
  });

  it('dohrají stovky kol podle pravidel a lépe než náhoda', () => {
    const random = seeded(77);
    let smart = 0;
    let naive = 0;
    for (let round = 0; round < 400; round++) {
      const game = new Hearts(random);
      const isNaive = (p: Player) => p === round % 4;
      game.pass(game.hands.map((hand, p) => (isNaive(p as Player) ? hand.slice(0, 3) : choosePass(hand))));
      while (!game.roundDone) {
        const legal = game.legal();
        game.play(isNaive(game.turn) ? legal[Math.floor(random() * legal.length)]! : chooseCard(game));
        if (game.trick.length === 4) game.collectTrick();
      }
      const points = PLAYERS.map((p) => game.taken[p]!.reduce((sum, c) => sum + pointsOf(c), 0));
      expect(points.reduce((a, b) => a + b)).toBe(ALL_POINTS);
      PLAYERS.forEach((p) => (isNaive(p) ? (naive += points[p]!) : (smart += points[p]! / 3)));
    }
    expect(smart).toBeLessThan(naive * 0.7);
  });
});
