/**
 * Stůl Hlubina. Souřadnice: x doprava, y od hráče nahoru po stole, vše v jednotkách stolu
 * (kulička má poloměr 0,27). Stejná data používá fyzika i vykreslení.
 */
export interface Vec {
  x: number;
  y: number;
}

export type TargetId = `left${0 | 1 | 2}` | `right${0 | 1 | 2}`;
export type LaneId = `lane${0 | 1 | 2}`;

export type TableEvent =
  | { type: 'bumper'; index: number }
  | { type: 'sling'; index: number }
  | { type: 'target'; id: TargetId }
  | { type: 'lane'; id: LaneId }
  | { type: 'inlane' }
  | { type: 'outlane' }
  | { type: 'kickback'; index: number }
  | { type: 'orbit'; up: boolean }
  | { type: 'ramp' }
  | { type: 'hole' }
  | { type: 'launched' }
  | { type: 'drain' };

export interface Wall {
  a: Vec;
  b: Vec;
  radius: number;
  bounce: number;
  /** Rychlost, kterou stěna kuličku aktivně odpálí. */
  kick?: number;
  event?: TableEvent;
  /** Propouští zdola; blokuje jen ze strany, kam míří normála. */
  oneWay?: Vec;
  /** Vzhled: obyčejná stěna, terč, guma praku, nebo nic (kreslí se zvlášť). */
  look: 'wall' | 'target' | 'rubber' | 'gate' | 'none';
}

export interface Bumper extends Vec {
  radius: number;
  /** Medúza je velký nárazník, ježek malý a slabší. */
  kind: 'jelly' | 'urchin';
  kick: number;
}

export interface Sensor extends Vec {
  radius: number;
  event: TableEvent;
}

export interface FlipperSpec {
  pivot: Vec;
  /** 1 pro levou, -1 pro pravou. */
  side: 1 | -1;
}

export const BALL_R = 0.27;
export const TABLE_W = 10.2;
export const DIVIDER_X = 9.4;
/** Osa hrací části bez odpalovací dráhy. */
export const CENTER_X = DIVIDER_X / 2;
export const ARCH = { x: TABLE_W / 2, y: 15, radius: TABLE_W / 2 };
export const LANE_FLOOR = 1;
export const DRAIN_Y = -0.9;
export const PLUNGER: Vec = { x: (DIVIDER_X + 0.08 + TABLE_W) / 2, y: LANE_FLOOR + BALL_R + 0.08 };

export const FLIPPER = { length: 1.6, baseRadius: 0.22, tipRadius: 0.14, rest: -0.5, up: 0.52 };
export const FLIPPERS: readonly FlipperSpec[] = [
  { pivot: { x: 2.75, y: 2.6 }, side: 1 },
  { pivot: { x: DIVIDER_X - 2.75, y: 2.6 }, side: -1 },
];

export const BUMPERS: readonly Bumper[] = [
  { x: 3.3, y: 12.7, radius: 0.62, kind: 'jelly', kick: 13 },
  { x: 5.9, y: 13.1, radius: 0.62, kind: 'jelly', kick: 13 },
  { x: 4.7, y: 10.8, radius: 0.62, kind: 'jelly', kick: 13 },
  { x: 4.55, y: 14.75, radius: 0.34, kind: 'urchin', kick: 9 },
  { x: 2.85, y: 10.1, radius: 0.34, kind: 'urchin', kick: 9 },
];

export const HOLE = { x: 7.9, y: 13.3, radius: 0.42 };

const mirror = (p: Vec): Vec => ({ x: DIVIDER_X - p.x, y: p.y });
const v = (x: number, y: number): Vec => ({ x, y });

const walls: Wall[] = [];

function wall(points: Vec[], options: Partial<Wall> = {}): void {
  for (let i = 1; i < points.length; i++) {
    walls.push({ a: points[i - 1]!, b: points[i]!, radius: 0.08, bounce: 0.35, look: 'wall', ...options });
  }
}

// Obvod a přepážka odpalovací dráhy.
wall([v(-0.08, ARCH.y), v(-0.08, -1.6)]);
wall([v(TABLE_W + 0.08, ARCH.y), v(TABLE_W + 0.08, -1.6)]);
wall([v(DIVIDER_X, 13.6), v(DIVIDER_X, -1.6)]);
wall([v(DIVIDER_X, LANE_FLOOR), v(TABLE_W, LANE_FLOOR)], { bounce: 0.1, look: 'none' });
wall([v(DIVIDER_X, 13.6), v(TABLE_W + 0.08, 14.7)], {
  radius: 0.04,
  oneWay: v(-0.81, 0.59),
  look: 'gate',
});

// Levý proud: úzká dráha podél levé stěny až do oblouku.
wall([v(1.3, 11.7), v(1.3, 14.7), v(1.75, 16.2)]);

// Horní průjezdy.
export const LANE_POSTS = [2.95, 4.15, 5.35, 6.55];
for (const x of LANE_POSTS) wall([v(x, 16.2), v(x, 17)], { radius: 0.1 });

// Vracečky, vnější dráhy a praky, obojí zrcadlově.
const guide = [v(0.74, 6.2), v(0.74, 4), v(2.62, 2.8)];
export const SLING: readonly [Vec, Vec, Vec] = [v(1.8, 6), v(1.8, 4.4), v(3.05, 3.55)];
for (const [index, side] of [(p: Vec) => p, mirror].entries()) {
  wall(guide.map(side));
  const [top, corner, bottom] = SLING.map(side) as [Vec, Vec, Vec];
  wall([top, corner, bottom], { look: 'none' });
  wall([top, bottom], { kick: 11, event: { type: 'sling', index }, look: 'rubber' });
}

// Řady terčů na levé stěně a na přepážce.
export const TARGET_LENGTH = 0.76;
function targetBank(face: number, base: number, from: number, side: 'left' | 'right'): void {
  const top = from + 3 * 0.9;
  wall([v(base, from - 0.3), v(face, from), v(face, top), v(base, top + 0.4)]);
  for (const i of [0, 1, 2] as const) {
    const y = from + 0.07 + i * 0.9;
    const x = face + (side === 'left' ? 0.08 : -0.08);
    wall([v(x, y), v(x, y + TARGET_LENGTH)], {
      radius: 0.07,
      bounce: 0.5,
      event: { type: 'target', id: `${side}${i}` },
      look: 'target',
    });
  }
}
targetBank(0.35, 0, 7.9, 'left');
targetBank(DIVIDER_X - 0.35, DIVIDER_X, 6.7, 'right');

// Ústí rampy; za ním kulička jede po kolejích.
const MOUTH: Vec = v(7.15, 9.9);
export const RAMP_DIR: Vec = v(0.5, 0.866);
const across = v(RAMP_DIR.y, -RAMP_DIR.x);
const mouthPoint = (side: number, along: number): Vec =>
  v(MOUTH.x + across.x * side + RAMP_DIR.x * along, MOUTH.y + across.y * side + RAMP_DIR.y * along);
wall([mouthPoint(-0.55, 0), mouthPoint(-0.5, 1.3), mouthPoint(0.5, 1.3), mouthPoint(0.55, 0)]);

export const RAMP_ENTRY = { ...mouthPoint(0, 0.45), radius: 0.4 };
export const RAMP_PATH: readonly (readonly [number, number, number])[] = [
  [RAMP_ENTRY.x, RAMP_ENTRY.y, 0],
  [7.95, 11.3, 0.45],
  [8.75, 12.9, 1.15],
  [8.6, 15, 1.5],
  [6.9, 16.9, 1.55],
  [4.4, 17.3, 1.5],
  [2.1, 16, 1.4],
  [0.9, 13.4, 1.25],
  [0.8, 10, 0.95],
  [1.25, 7.3, 0.4],
  [1.33, 6.3, 0],
];

/** Katapulty na dně krajních drah: jednou za kuličku ji vystřelí zpátky. */
export const KICKBACKS: readonly Vec[] = [v(0.36, 2.9), v(DIVIDER_X - 0.36, 2.9)];

export const WALLS: readonly Wall[] = walls;

export const SENSORS: readonly Sensor[] = [
  ...([0, 1, 2] as const).map(
    (i): Sensor => ({
      x: (LANE_POSTS[i]! + LANE_POSTS[i + 1]!) / 2,
      y: 16.6,
      radius: 0.42,
      event: { type: 'lane', id: `lane${i}` },
    }),
  ),
  { x: 1.33, y: 5.1, radius: 0.35, event: { type: 'inlane' } },
  { x: DIVIDER_X - 1.33, y: 5.1, radius: 0.35, event: { type: 'inlane' } },
  { x: 0.4, y: 4.6, radius: 0.35, event: { type: 'outlane' } },
  { x: DIVIDER_X - 0.4, y: 4.6, radius: 0.35, event: { type: 'outlane' } },
  { x: 0.6, y: 13, radius: 0.5, event: { type: 'orbit', up: false } },
];
