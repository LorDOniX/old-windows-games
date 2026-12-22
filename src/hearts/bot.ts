import { suitIndex, type CardId } from '../cards/cards';
import {
  ALL_POINTS,
  HEARTS,
  PASS_COUNT,
  PLAYERS,
  QUEEN_OF_SPADES,
  SPADES,
  pointsOf,
  strength,
  type Hearts,
} from './hearts';

const highest = (cards: readonly CardId[]): CardId => cards.reduce((a, b) => (strength(b) > strength(a) ? b : a));
const lowest = (cards: readonly CardId[]): CardId => cards.reduce((a, b) => (strength(b) < strength(a) ? b : a));
const best = (cards: readonly CardId[], score: (card: CardId) => number): CardId =>
  cards.reduce((a, b) => (score(b) > score(a) ? b : a));

/** Vybere tři karty k předání: nebezpečné piky, vysoké karty a zbytky krátkých barev. */
export function choosePass(hand: readonly CardId[]): CardId[] {
  const count = (suit: number) => hand.filter((c) => suitIndex(c) === suit).length;
  const danger = (card: CardId): number => {
    const suit = suitIndex(card);
    if (suit === SPADES) {
      // Dost malých piků dámu ohlídá, jinak musí pryč i s králem a esem.
      if (strength(card) < 12) return -10;
      if (count(SPADES) >= 5) return 0;
      return card === QUEEN_OF_SPADES ? 40 : 26;
    }
    return strength(card) + (suit === HEARTS ? 3 : 0) + (count(suit) <= 3 ? 5 : 0);
  };
  return [...hand].sort((a, b) => danger(b) - danger(a)).slice(0, PASS_COUNT);
}

/** Zahraje za hráče na tahu. Vidí jen vlastní karty a to, co už bylo zahráno. */
export function chooseCard(game: Hearts): CardId {
  const legal = game.legal();
  if (legal.length === 1) return legal[0]!;
  const hand = game.hands[game.turn]!;
  const seen = new Set([...hand, ...game.taken.flat(), ...game.trick.map((t) => t.card)]);
  const hidden = Array.from({ length: 52 }, (_, i) => i).filter((card) => !seen.has(card));
  const winner = game.trickWinner;
  if (!winner) return lead(legal, hidden);

  const suit = suitIndex(winner.card);
  if (suitIndex(legal[0]!) !== suit) return discard(legal, hidden);

  const last = game.trick.length === 3;
  const points = game.trick.reduce((sum, t) => sum + pointsOf(t.card), 0);
  const above = legal.filter((c) => strength(c) > strength(winner.card));
  const below = legal.filter((c) => strength(c) < strength(winner.card));
  const safeAbove = above.filter((c) => c !== QUEEN_OF_SPADES);

  if (last && points > 0 && points < 13 && threatensMoon(game) && safeAbove.length > 0) return lowest(safeAbove);
  if (below.includes(QUEEN_OF_SPADES)) return QUEEN_OF_SPADES;
  if (last && points === 0 && safeAbove.length > 0) return highest(safeAbove);
  if (below.length > 0) return highest(below);
  if (safeAbove.length === 0) return legal[0]!;
  return last ? highest(safeAbove) : lowest(safeAbove);
}

/** Někdo jiný zatím bere všechny body a mohl by sebrat všech 26. */
function threatensMoon(game: Hearts): boolean {
  const points = PLAYERS.map((p) => game.taken[p]!.reduce((sum, card) => sum + pointsOf(card), 0));
  const total = points.reduce((a, b) => a + b, 0);
  const holder = PLAYERS.find((p) => points[p] === total);
  return total >= 8 && total < ALL_POINTS && holder !== undefined && holder !== game.turn;
}

function lead(legal: readonly CardId[], hidden: readonly CardId[]): CardId {
  const queenOut = hidden.includes(QUEEN_OF_SPADES);
  return best(legal, (card) => {
    if (card === QUEEN_OF_SPADES) return -100;
    const suit = suitIndex(card);
    const rest = hidden.filter((c) => suitIndex(c) === suit);
    // Nikdo jiný už barvu nemá: štych by určitě zůstal a ostatní by na něj odhazovali body.
    if (rest.length === 0) return -40;
    const lower = rest.filter((c) => strength(c) < strength(card)).length;
    const risk = (lower / rest.length) * (suit === HEARTS ? 14 : 8 + 24 / rest.length);
    if (suit === SPADES && queenOut) return strength(card) > 12 ? -50 : 6 - risk / 2;
    return -risk;
  });
}

/** Nemá barvu, takže se zbaví toho nejhoršího. */
function discard(legal: readonly CardId[], hidden: readonly CardId[]): CardId {
  const queenOut = hidden.includes(QUEEN_OF_SPADES);
  return best(legal, (card) => {
    if (card === QUEEN_OF_SPADES) return 100;
    const suit = suitIndex(card);
    if (suit === SPADES && queenOut && strength(card) > 12) return 60 + strength(card);
    const mine = legal.filter((c) => suitIndex(c) === suit).length;
    return strength(card) * 2 + (suit === HEARTS ? 12 : 0) - mine;
  });
}
