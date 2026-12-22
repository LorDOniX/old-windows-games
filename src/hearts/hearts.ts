import { ACE, QUEEN, rankOf, shuffledDeck, suitIndex, type CardId } from '../cards/cards';

/** Hráči po směru hodinových ručiček; 0 je člověk dole. */
export type Player = 0 | 1 | 2 | 3;
export const PLAYERS: readonly Player[] = [0, 1, 2, 3];

export const CLUBS = 0;
export const HEARTS = 2;
export const SPADES = 3;
export const TWO_OF_CLUBS = CLUBS * 13 + 1;
export const QUEEN_OF_SPADES = SPADES * 13 + QUEEN - 1;
export const PASS_COUNT = 3;
export const ALL_POINTS = 26;
const LIMIT = 100;

/** Eso je v Srdcích nejvyšší. */
export const strength = (card: CardId): number => (rankOf(card) === ACE ? 14 : rankOf(card));

export const pointsOf = (card: CardId): number =>
  card === QUEEN_OF_SPADES ? 13 : suitIndex(card) === HEARTS ? 1 : 0;

/** O kolik míst po směru se předává: doleva, doprava, naproti, nepředává se. */
const PASS_OFFSETS = [1, 3, 2, 0] as const;

export interface Played {
  player: Player;
  card: CardId;
}

export type Refusal = 'twoOfClubs' | 'followSuit' | 'firstTrick' | 'heartsNotBroken';

const next = (player: Player, by = 1): Player => ((player + by) % 4) as Player;

const SUIT_ORDER = [0, 1, 3, 2];
const byHandOrder = (a: CardId, b: CardId): number =>
  SUIT_ORDER[suitIndex(a)]! - SUIT_ORDER[suitIndex(b)]! || strength(a) - strength(b);

/** Pravidla Srdcí: jedna hra o více kolech do sta bodů. Kdo co zahraje, rozhoduje volající. */
export class Hearts {
  hands: CardId[][] = [];
  trick: Played[] = [];
  /** Karty, které kdo v tomhle kole sebral. */
  taken: CardId[][] = [];
  /** Body za každé odehrané kolo. */
  readonly rounds: number[][] = [];
  turn: Player = 0;
  heartsBroken = false;
  private tricksPlayed = 0;

  constructor(private readonly random: () => number = Math.random) {
    this.deal(shuffledDeck(random));
  }

  get totals(): number[] {
    return PLAYERS.map((p) => this.rounds.reduce((sum, round) => sum + round[p]!, 0));
  }

  get isOver(): boolean {
    return this.totals.some((t) => t >= LIMIT);
  }

  get winners(): Player[] {
    const best = Math.min(...this.totals);
    return PLAYERS.filter((p) => this.totals[p] === best);
  }

  get passOffset(): 0 | 1 | 2 | 3 {
    return PASS_OFFSETS[this.rounds.length % 4]!;
  }

  get roundDone(): boolean {
    return this.trick.length === 0 && this.hands.every((h) => h.length === 0);
  }

  deal(deck: readonly CardId[]): void {
    this.hands = PLAYERS.map((p) => deck.filter((_, i) => i % 4 === p).sort(byHandOrder));
    this.taken = PLAYERS.map(() => []);
    this.trick = [];
    this.heartsBroken = false;
    this.tricksPlayed = 0;
    this.findLeader();
  }

  nextRound(): void {
    this.deal(shuffledDeck(this.random));
  }

  /** Všichni předají naráz; `chosen[p]` jsou karty, které dává hráč `p`. */
  pass(chosen: readonly (readonly CardId[])[]): void {
    const kept = PLAYERS.map((p) => this.hands[p]!.filter((card) => !chosen[p]!.includes(card)));
    for (const p of PLAYERS) kept[next(p, this.passOffset)]!.push(...chosen[p]!);
    this.hands = kept.map((hand) => hand.sort(byHandOrder));
    this.findLeader();
  }

  /** Proč hráč na tahu kartu zahrát nesmí, nebo null, když smí. */
  refusal(card: CardId): Refusal | null {
    const hand = this.hands[this.turn]!;
    const lead = this.trick[0]?.card;
    const first = this.tricksPlayed === 0;
    if (lead === undefined) {
      if (first) return card === TWO_OF_CLUBS ? null : 'twoOfClubs';
      const onlyHearts = hand.every((c) => suitIndex(c) === HEARTS);
      return suitIndex(card) === HEARTS && !this.heartsBroken && !onlyHearts ? 'heartsNotBroken' : null;
    }
    if (suitIndex(card) !== suitIndex(lead)) {
      if (hand.some((c) => suitIndex(c) === suitIndex(lead))) return 'followSuit';
      if (first && pointsOf(card) > 0 && hand.some((c) => pointsOf(c) === 0)) return 'firstTrick';
    }
    return null;
  }

  legal(): CardId[] {
    return this.hands[this.turn]!.filter((card) => this.refusal(card) === null);
  }

  play(card: CardId): void {
    const hand = this.hands[this.turn]!;
    if (!hand.includes(card) || this.refusal(card) !== null || this.trick.length === 4) {
      throw new Error(`Kartu ${card} teď nejde zahrát.`);
    }
    hand.splice(hand.indexOf(card), 1);
    this.trick.push({ player: this.turn, card });
    if (suitIndex(card) === HEARTS) this.heartsBroken = true;
    this.turn = next(this.turn);
  }

  /** Kdo zatím štych bere. */
  get trickWinner(): Played | null {
    const lead = this.trick[0];
    if (!lead) return null;
    return this.trick
      .filter((t) => suitIndex(t.card) === suitIndex(lead.card))
      .reduce((best, t) => (strength(t.card) > strength(best.card) ? t : best));
  }

  /** Uklidí hotový štych k vítězi, ten vynáší dál. */
  collectTrick(): Player {
    const { player } = this.trickWinner!;
    this.taken[player]!.push(...this.trick.map((t) => t.card));
    this.trick = [];
    this.tricksPlayed++;
    this.turn = player;
    return player;
  }

  /** Zapíše body za kolo. Vrací hráče, který sebral všechno a dal tak 26 bodů ostatním. */
  finishRound(): Player | null {
    const points = this.taken.map((cards) => cards.reduce((sum, card) => sum + pointsOf(card), 0));
    const moon = PLAYERS.find((p) => points[p] === ALL_POINTS) ?? null;
    this.rounds.push(moon === null ? points : points.map((_, p) => (p === moon ? 0 : ALL_POINTS)));
    return moon;
  }

  private findLeader(): void {
    this.turn = PLAYERS.find((p) => this.hands[p]!.includes(TWO_OF_CLUBS))!;
  }
}
