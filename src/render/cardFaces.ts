import { KING, QUEEN, JACK, isRed, rankOf, suitOf, type CardId, type Suit } from '../game/cards';
import { CARD_H, CARD_W } from './metrics';

/* Tvary znaků, hodnot i figur pocházejí ze sady Adriana Kennarda (CC0), viz README. */

const SUIT_PATHS: Record<Suit, string> = {
  spades:
    'M0-500c100 250 355 400 355 685a150 150 0 0 1-300 0 10 10 0 0 0-20 0c0 200 50 215 95 315h-260c45-100 95-115 95-315a10 10 0 0 0-20 0 150 150 0 0 1-300 0c0-285 255-435 355-685Z',
  hearts:
    'M0-300c0-100 100-200 200-200s200 100 200 250C400 0 0 400 0 500 0 400-400 0-400-250c0-150 100-250 200-250S0-400 0-300Z',
  diamonds:
    'M-400 0C-350 0 0-450 0-500 0-450 350 0 400 0 350 0 0 450 0 500 0 450-350 0-400 0Z',
  clubs:
    'M30 150c5 235 55 250 100 350h-260c45-100 95-115 100-350a10 10 0 0 0-20 0 210 210 0 1 1-74-201 10 10 0 0 0 14-14 230 230 0 1 1 220 0 10 10 0 0 0 14 14 210 210 0 1 1-74 201 10 10 0 0 0-20 0Z',
};

const RANK_PATHS: Record<number, string> = {
  1: 'M-270 460h160m-90-10L0-460l200 910m-90 10h160m-390-330h240',
  2: 'M-225-225c-20-40 25-235 225-235s225 135 225 235c0 200-450 385-450 685h450V300',
  3: 'M-250-320v-140h450L-110-80c10-10 60-40 110-40 200 0 250 120 250 270 0 200-80 310-280 310s-230-160-230-160',
  4: 'M50 460h200m-100 0v-920l-450 635v25h570',
  5: 'M170-460h-345l-35 345s10-85 210-85c100 0 255 120 255 320S180 460-20 460s-235-175-235-175',
  6: 'M-250 100a250 250 0 0 1 500 0v110a250 250 0 0 1-500 0v-420A250 250 0 0 1 0-460c150 0 180 60 200 85',
  7: 'M-265-320v-140h530C135-200-90 100-90 460',
  8: 'M-1-50a205 205 0 1 1 2 0h-2a255 255 0 1 0 2 0Z',
  9: 'M250-100a250 250 0 0 1-500 0v-110a250 250 0 0 1 500 0v420A250 250 0 0 1 0 460c-150 0-180-60-200-85',
  10: 'M-260 430v-860M-50 0v-310a150 150 0 0 1 300 0v620a150 150 0 0 1-300 0Z',
  11: 'M50-460h200m-100 0v710a100 100 0 0 1-400 0v-30',
  12: 'M-260 100c300 0 220 360 520 360M-175 0v-285a175 175 0 0 1 350 0v570a175 175 0 0 1-350 0Z',
  13: 'M-285-460h200m-100 0v920m-100 0h200M85-460h200m-100 20-355 595M85 460h200m-100-20L-10-70',
};

const COURT_NAMES: Record<number, string> = { [JACK]: 'jack', [QUEEN]: 'queen', [KING]: 'king' };

const courtUrls = import.meta.glob<string>('../assets/courts/*.svg', {
  eager: true,
  query: '?url',
  import: 'default',
});

export type CourtImages = Map<string, HTMLImageElement>;

export async function loadCourtImages(): Promise<CourtImages> {
  const entries = await Promise.all(
    Object.entries(courtUrls).map(async ([path, url]) => {
      const image = new Image();
      image.src = url;
      await image.decode();
      return [path.slice(path.lastIndexOf('/') + 1, -'.svg'.length), image] as const;
    }),
  );
  return new Map(entries);
}

const LEFT = 22.5;
const MID = 35.5;
const RIGHT = 48.5;
const TOP = 17;
const BOTTOM = CARD_H - TOP;
const row = (t: number) => TOP + (BOTTOM - TOP) * t;

const pair = (t: number): [number, number][] => [
  [LEFT, row(t)],
  [RIGHT, row(t)],
];

const PIPS: Record<number, [number, number][]> = {
  1: [[MID, row(0.5)]],
  2: [[MID, row(0)], [MID, row(1)]],
  3: [[MID, row(0)], [MID, row(0.5)], [MID, row(1)]],
  4: [...pair(0), ...pair(1)],
  5: [...pair(0), [MID, row(0.5)], ...pair(1)],
  6: [...pair(0), ...pair(0.5), ...pair(1)],
  7: [...pair(0), [MID, row(0.25)], ...pair(0.5), ...pair(1)],
  8: [...pair(0), [MID, row(0.25)], ...pair(0.5), [MID, row(0.75)], ...pair(1)],
  9: [...pair(0), ...pair(1 / 3), [MID, row(0.5)], ...pair(2 / 3), ...pair(1)],
  10: [...pair(0), [MID, row(1 / 6)], ...pair(1 / 3), ...pair(2 / 3), [MID, row(5 / 6)], ...pair(1)],
};

type Ctx = CanvasRenderingContext2D;

/** Připraví plátno karty: souřadnice 71 × 96, bílý podklad oříznutý zaoblenými rohy. */
export function withCardShape(ctx: Ctx, drawInside: () => void): void {
  const { width, height } = ctx.canvas;
  ctx.setTransform(width / CARD_W, 0, 0, height / CARD_H, 0, 0);
  ctx.clearRect(0, 0, CARD_W, CARD_H);
  const line = Math.max(0.75, CARD_W / width);
  ctx.beginPath();
  ctx.roundRect(line / 2, line / 2, CARD_W - line, CARD_H - line, 3.6);
  ctx.save();
  ctx.clip();
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, CARD_W, CARD_H);
  drawInside();
  ctx.restore();
  ctx.beginPath();
  ctx.roundRect(line / 2, line / 2, CARD_W - line, CARD_H - line, 3.6);
  ctx.strokeStyle = '#000';
  ctx.lineWidth = line;
  ctx.stroke();
}

function drawSuit(ctx: Ctx, suit: Suit, x: number, y: number, size: number, flipped = false): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 1000, size / 1000);
  if (flipped) ctx.rotate(Math.PI);
  ctx.fill(new Path2D(SUIT_PATHS[suit]));
  ctx.restore();
}

function drawIndex(ctx: Ctx, rank: number, suit: Suit): void {
  ctx.save();
  ctx.translate(7.6, 9.6);
  ctx.scale(0.0098, 0.0104);
  ctx.lineWidth = 135;
  ctx.lineCap = 'square';
  ctx.miterLimit = 1.5;
  ctx.stroke(new Path2D(RANK_PATHS[rank]));
  ctx.restore();
  drawSuit(ctx, suit, 7.6, 21.4, 8.6);
}

export function drawFace(ctx: Ctx, card: CardId, courts: CourtImages): void {
  const rank = rankOf(card);
  const suit = suitOf(card);
  withCardShape(ctx, () => {
    ctx.fillStyle = ctx.strokeStyle = isRed(card) ? '#f00000' : '#000';
    drawIndex(ctx, rank, suit);
    ctx.save();
    ctx.translate(CARD_W, CARD_H);
    ctx.rotate(Math.PI);
    drawIndex(ctx, rank, suit);
    ctx.restore();

    if (rank >= JACK) {
      const image = courts.get(`${COURT_NAMES[rank]}-${suit}`)!;
      ctx.drawImage(image, 13.5, 11.5, 44, 73);
      ctx.strokeStyle = '#2b2bd0';
      ctx.lineWidth = 0.6;
      ctx.strokeRect(13.5, 11.5, 44, 73);
      return;
    }
    const size = rank === 1 ? (suit === 'spades' ? 34 : 20) : 14;
    for (const [x, y] of PIPS[rank]!) drawSuit(ctx, suit, x, y, size, y > CARD_H / 2 + 1);
  });
}
