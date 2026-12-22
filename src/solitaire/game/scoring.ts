/** Standardní bodování z Windows Solitaire. */
export const SCORE = {
  toFoundation: 10,
  wasteToTableau: 5,
  turnOver: 5,
  fromFoundation: -15,
  /** Každých 10 vteřin časované hry. */
  timePenalty: -2,
  timePenaltyEvery: 10,
} as const;

export type DrawCount = 1 | 3;

/** Postih za otočení balíčku. `recycles` je počet otočení včetně právě provedeného. */
export function recyclePenalty(draw: DrawCount, recycles: number): number {
  if (draw === 1) return -100;
  return recycles >= 3 ? -20 : 0;
}

/** Bonus za dohrání: čím rychleji, tím víc. Pod 30 vteřin se podle originálu neuděluje. */
export function timeBonus(seconds: number): number {
  return seconds >= 30 ? Math.floor(700_000 / seconds) : 0;
}
