/** Karta je jen číslo 0–51: barva * 13 + (hodnota - 1). */
export type CardId = number;

export const SUITS = ['clubs', 'diamonds', 'hearts', 'spades'] as const;
export type Suit = (typeof SUITS)[number];

export const ACE = 1;
export const JACK = 11;
export const QUEEN = 12;
export const KING = 13;

export const suitIndex = (card: CardId): number => Math.floor(card / 13);
export const suitOf = (card: CardId): Suit => SUITS[suitIndex(card)]!;
export const rankOf = (card: CardId): number => (card % 13) + 1;
export const isRed = (card: CardId): boolean => suitIndex(card) === 1 || suitIndex(card) === 2;

export function shuffledDeck(random: () => number = Math.random): CardId[] {
  const deck = Array.from({ length: 52 }, (_, i) => i);
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [deck[i], deck[j]] = [deck[j]!, deck[i]!];
  }
  return deck;
}
