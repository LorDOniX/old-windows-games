import { CanvasTexture, NearestFilter, SRGBColorSpace } from 'three';

/* Všechna grafika min je pixelová a kreslí se tady, jeden texel = jeden pixel z Windows XP. */

export const CELL = 16;
export const DIGIT_W = 13;
export const DIGIT_H = 23;
export const FACE = 24;

const GRAY = '#c0c0c0';
const SHADOW = '#808080';
const LIGHT = '#ffffff';

type Ctx = CanvasRenderingContext2D;
type Dot = (x: number, y: number, color: string, w?: number, h?: number) => void;

export function pixelTexture(width: number, height: number, paint: (dot: Dot, ctx: Ctx) => void): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  paint((x, y, color, w = 1, h = 1) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  }, ctx);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.minFilter = texture.magFilter = NearestFilter;
  texture.generateMipmaps = false;
  return texture;
}

/** Plastický okraj: světlo zleva shora, stín zprava zdola; prohozením barev je okraj zapuštěný. */
function bevel(dot: Dot, x: number, y: number, w: number, h: number, size: number, sunken = false): void {
  const [topLeft, bottomRight] = sunken ? [SHADOW, LIGHT] : [LIGHT, SHADOW];
  for (let i = 0; i < size; i++) {
    dot(x + i, y + i, topLeft, w - 2 * i - 1, 1);
    dot(x + i, y + i, topLeft, 1, h - 2 * i - 1);
    dot(x + i + 1, y + h - 1 - i, bottomRight, w - 2 * i - 1, 1);
    dot(x + w - 1 - i, y + i + 1, bottomRight, 1, h - 2 * i - 1);
  }
}

function stamp(dot: Dot, rows: readonly string[], x: number, y: number, colors: Record<string, string>): void {
  rows.forEach((row, dy) => {
    [...row].forEach((key, dx) => {
      const color = colors[key];
      if (color) dot(x + dx, y + dy, color);
    });
  });
}

const NUMBERS: readonly { color: string; rows: readonly string[] }[] = [
  { color: '#0000ff', rows: ['....##...', '...###...', '..####...', '.#####...', '...###...', '...###...', '...###...', '...###...', '.#######.', '.#######.'] },
  { color: '#008000', rows: ['.#######.', '#########', '###...###', '......###', '....####.', '..#####..', '.####....', '####.....', '#########', '#########'] },
  { color: '#ff0000', rows: ['########.', '#########', '......###', '......###', '..######.', '..######.', '......###', '......###', '#########', '########.'] },
  { color: '#000080', rows: ['..###.###', '..###.###', '.###..###', '.###..###', '#########', '#########', '......###', '......###', '......###', '......###'] },
  { color: '#800000', rows: ['#########', '#########', '###......', '###......', '########.', '#########', '......###', '......###', '#########', '########.'] },
  { color: '#008080', rows: ['.#######.', '########.', '###......', '###......', '########.', '#########', '###...###', '###...###', '#########', '.#######.'] },
  { color: '#000000', rows: ['#########', '#########', '......###', '......###', '.....###.', '.....###.', '....###..', '....###..', '...###...', '...###...'] },
  { color: '#808080', rows: ['.#######.', '#########', '###...###', '###...###', '.#######.', '.#######.', '###...###', '###...###', '#########', '.#######.'] },
];

const FLAG = ['...rr...', '.rrrr...', 'rrrrr...', '.rrrr...', '...rr...', '....k...', '....k...', '..kkkk..', 'kkkkkkkk', 'kkkkkkkk'];
const QUESTION = ['.####.', '##..##', '##..##', '....##', '...##.', '..##..', '..##..', '......', '..##..', '..##..'];

function closed(dot: Dot): void {
  dot(0, 0, GRAY, CELL, CELL);
  bevel(dot, 0, 0, CELL, CELL, 2);
}

function pressed(dot: Dot, background = GRAY): void {
  dot(0, 0, background, CELL, CELL);
  dot(0, 0, SHADOW, CELL, 1);
  dot(0, 0, SHADOW, 1, CELL);
}

function mine(dot: Dot): void {
  dot(2, 8, '#000', 13, 1);
  dot(8, 2, '#000', 1, 13);
  for (const [x, y] of [[4, 4], [12, 4], [4, 12], [12, 12]] as const) dot(x, y, '#000');
  for (let y = 4; y <= 12; y++) {
    for (let x = 4; x <= 12; x++) if (Math.hypot(x - 8, y - 8) < 4.3) dot(x, y, '#000');
  }
  dot(6, 6, LIGHT, 2, 2);
}

function crossOut(dot: Dot): void {
  for (let i = 0; i < 13; i++) {
    dot(2 + Math.min(i, 12), 2 + i, '#f00', 2, 1);
    dot(13 - i, 2 + i, '#f00', 2, 1);
  }
}

export type Tile =
  | 'closed'
  | 'flag'
  | 'question'
  | 'questionPressed'
  | 'mine'
  | 'mineHit'
  | 'mineWrong'
  | `open${0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8}`;

export function tileTextures(): Map<Tile, CanvasTexture> {
  const tile = (paint: (dot: Dot) => void) => pixelTexture(CELL, CELL, paint);
  const tiles = new Map<Tile, CanvasTexture>([
    ['closed', tile(closed)],
    ['flag', tile((d) => (closed(d), stamp(d, FLAG, 4, 3, { r: '#f00', k: '#000' })))],
    ['question', tile((d) => (closed(d), stamp(d, QUESTION, 5, 3, { '#': '#000' })))],
    ['questionPressed', tile((d) => (pressed(d), stamp(d, QUESTION, 6, 4, { '#': '#000' })))],
    ['mine', tile((d) => (pressed(d), mine(d)))],
    ['mineHit', tile((d) => (pressed(d, '#f00'), mine(d)))],
    ['mineWrong', tile((d) => (pressed(d), mine(d), crossOut(d)))],
    ['open0', tile((d) => pressed(d))],
  ]);
  NUMBERS.forEach(({ color, rows }, i) => {
    tiles.set(`open${(i + 1) as 1}`, tile((d) => (pressed(d), stamp(d, rows, 4, 3, { '#': color }))));
  });
  return tiles;
}

/** Segmenty: horní, levý a pravý horní, prostřední, levý a pravý dolní, spodní. */
const SEGMENTS: Record<string, string> = {
  '0': 'abcefg', '1': 'cf', '2': 'acdeg', '3': 'acdfg', '4': 'bcdf',
  '5': 'abdfg', '6': 'abdefg', '7': 'acf', '8': 'abcdefg', '9': 'abcdfg', '-': 'd', ' ': '',
};

function segmentPixels(name: string): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < 3; i++) {
    // Každý segment má tři řady, směrem dovnitř číslice se zužují.
    if (name === 'a') for (let x = 2 + i; x <= 10 - i; x++) out.push([x, 1 + i]);
    if (name === 'g') for (let x = 2 + i; x <= 10 - i; x++) out.push([x, 21 - i]);
    if (name === 'd') for (let x = i === 1 ? 2 : 3; x <= (i === 1 ? 10 : 9); x++) out.push([x, 10 + i]);
    const upper = name === 'b' || name === 'c';
    if (upper || name === 'e' || name === 'f') {
      const x = name === 'b' || name === 'e' ? 1 + i : 11 - i;
      const [from, to] = upper ? [2 + i, 10 - i] : [12 + i, 20 - i];
      for (let y = from; y <= to; y++) out.push([x, y]);
    }
  }
  return out;
}

export function digitTextures(): Map<string, CanvasTexture> {
  return new Map(
    Object.entries(SEGMENTS).map(([char, lit]) => {
      const texture = pixelTexture(DIGIT_W, DIGIT_H, (dot) => {
        dot(0, 0, '#000', DIGIT_W, DIGIT_H);
        for (const name of 'abcdefg') {
          const on = lit.includes(name);
          for (const [x, y] of segmentPixels(name)) {
            if (on) dot(x, y, '#f00');
            else if ((x + y) % 2 === 0) dot(x, y, '#500000');
          }
        }
      });
      return [char, texture] as const;
    }),
  );
}

export type Face = 'smile' | 'smilePressed' | 'ooh' | 'dead' | 'cool';

function face(dot: Dot, kind: Face): void {
  const down = kind === 'smilePressed' ? 1 : 0;
  dot(0, 0, GRAY, FACE, FACE);
  if (down) {
    dot(0, 0, SHADOW, FACE, 1);
    dot(0, 0, SHADOW, 1, FACE);
  } else {
    bevel(dot, 0, 0, FACE, FACE, 2);
  }
  const at: Dot = (x, y, color, w, h) => dot(x + 3 + down, y + 3 + down, color, w, h);
  for (let y = 0; y <= 16; y++) {
    for (let x = 0; x <= 16; x++) {
      const r = Math.hypot(x - 8, y - 8);
      if (r < 8.6) at(x, y, r < 7.6 ? '#ffff00' : '#000');
    }
  }
  const smile = () => {
    for (const x of [4, 12]) at(x, 10, '#000');
    for (const x of [5, 11]) at(x, 11, '#000');
    at(6, 12, '#000', 5, 1);
  };
  switch (kind) {
    case 'smile':
    case 'smilePressed':
      at(5, 5, '#000', 2, 2);
      at(10, 5, '#000', 2, 2);
      smile();
      break;
    case 'ooh':
      at(4, 4, '#000', 3, 3);
      at(10, 4, '#000', 3, 3);
      at(5, 5, '#ffff00');
      at(11, 5, '#ffff00');
      at(7, 9, '#000', 3, 5);
      at(6, 10, '#000', 5, 3);
      at(7, 10, '#ffff00', 3, 3);
      break;
    case 'dead':
      for (const x of [4, 10]) {
        for (const [dx, dy] of [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]] as const) at(x + dx, 4 + dy, '#000');
      }
      at(6, 10, '#000', 5, 1);
      for (const x of [5, 11]) at(x, 11, '#000');
      for (const x of [4, 12]) at(x, 12, '#000');
      break;
    case 'cool':
      at(1, 5, '#000', 15, 1);
      at(3, 6, '#000', 5, 2);
      at(9, 6, '#000', 5, 2);
      at(4, 8, '#000', 3, 1);
      at(10, 8, '#000', 3, 1);
      smile();
      break;
  }
}

export function faceTextures(): Map<Face, CanvasTexture> {
  const kinds: Face[] = ['smile', 'smilePressed', 'ooh', 'dead', 'cool'];
  return new Map(kinds.map((kind) => [kind, pixelTexture(FACE, FACE, (dot) => face(dot, kind))]));
}

/** Šedý panel se zapuštěným záhlavím, rámečky počítadel a rámečkem pole. */
export function panelTexture(width: number, height: number, layout: PanelLayout): CanvasTexture {
  return pixelTexture(width, height, (dot) => {
    dot(0, 0, GRAY, width, height);
    dot(0, 0, LIGHT, width, 3);
    dot(0, 0, LIGHT, 3, height);
    bevel(dot, 9, 9, width - 14, 37, 2, true);
    bevel(dot, 9, 52, width - 14, height - 57, 3, true);
    for (const x of [layout.minesX, layout.timeX]) {
      bevel(dot, x - 1, layout.digitsY - 1, 3 * DIGIT_W + 2, DIGIT_H + 2, 1, true);
    }
    dot(layout.faceX - 1, layout.faceY - 1, SHADOW, FACE + 2, FACE + 2);
  });
}

export interface PanelLayout {
  minesX: number;
  timeX: number;
  digitsY: number;
  faceX: number;
  faceY: number;
}
