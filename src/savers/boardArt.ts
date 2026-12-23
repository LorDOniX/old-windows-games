import type { CanvasTexture } from 'three';
import { TAU, between, pick } from './saver';
import { paint } from './textures';

const SIZE = 1024;
const STEP = 32;
const CELLS = SIZE / STEP;

export const BOARDS = {
  green: { base: '#0d5a34', trace: '#1c8a50', ink: '#dff5e4' },
  blue: { base: '#0c3a78', trace: '#2167ba', ink: '#e4efff' },
  black: { base: '#16181b', trace: '#3a4048', ink: '#e8e8e8' },
};

export interface Led {
  /** Poloha na dlaždici od 0 do 1. */
  u: number;
  v: number;
  color: number;
}

/** Deska plošných spojů, která na sebe ve všech směrech navazuje, a místa pro diody. */
export function boardTexture(board: keyof typeof BOARDS): { texture: CanvasTexture; leds: Led[] } {
  const { base, trace, ink } = BOARDS[board];
  const leds: Led[] = [];
  const texture = paint(SIZE, SIZE, (ctx) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, SIZE, SIZE);
    ctx.lineCap = ctx.lineJoin = 'round';
    const taken = new Set<number>();
    const at = (x: number, y: number) => ((y + CELLS) % CELLS) * CELLS + ((x + CELLS) % CELLS);
    const pads: [number, number][] = [];

    // Sběrnice přes celou dlaždici, končí ve stejné výšce, kde začala.
    for (const row of [5, 22]) {
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        let y = row + i;
        ctx.moveTo(0, y * STEP);
        for (const [from, by] of [[8, 1], [18, -1]] as const) {
          ctx.lineTo((from - i * by) * STEP, y * STEP);
          y += by * 3;
          ctx.lineTo((from - i * by + 3) * STEP, y * STEP);
        }
        ctx.lineTo(SIZE, y * STEP);
        ctx.strokeStyle = trace;
        ctx.lineWidth = 9;
        ctx.stroke();
      }
      for (let y = row - 1; y <= row + 7; y++) for (let x = 0; x < CELLS; x++) taken.add(at(x, y));
    }

    // Náhodné spoje: kráčejí po mřížce rovně a šikmo a nekříží se.
    const ways = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]] as const;
    for (let i = 0; i < 90; i++) {
      let [x, y] = [Math.floor(between(1, CELLS)), Math.floor(between(1, CELLS))];
      if (taken.has(at(x, y))) continue;
      let way = Math.floor(between(0, 8));
      const path: [number, number][] = [[x, y]];
      taken.add(at(x, y));
      for (let step = 0; step < 14; step++) {
        const next = [way, way + 1, way + 7].find((w) => {
          const [dx, dy] = ways[w % 8]!;
          return x + dx > 0 && y + dy > 0 && x + dx < CELLS && y + dy < CELLS && !taken.has(at(x + dx, y + dy));
        });
        if (next === undefined) break;
        way = Math.random() < 0.25 ? (next + 1) % 8 : next % 8;
        const [dx, dy] = ways[next % 8]!;
        [x, y] = [x + dx, y + dy];
        taken.add(at(x, y));
        path.push([x, y]);
      }
      if (path.length < 3) continue;
      ctx.beginPath();
      for (const [px, py] of path) ctx.lineTo(px * STEP, py * STEP);
      ctx.strokeStyle = trace;
      ctx.lineWidth = pick([7, 7, 10]);
      ctx.stroke();
      pads.push(path[0]!, path.at(-1)!);
    }
    for (const [x, y] of pads) {
      for (const [r, color] of [[11, '#d9b25a'], [5, '#1a1408']] as const) {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(x * STEP, y * STEP, r, 0, TAU);
        ctx.fill();
      }
    }

    // Patice a popisky.
    ctx.strokeStyle = ctx.fillStyle = ink;
    ctx.textBaseline = 'middle';
    ctx.font = "bold 22px 'Courier New', monospace";
    const sockets = [[96, 440, 7, 'IC4'], [560, 420, 9, 'IC7'], [330, 560, 5, 'IC2'], [700, 590, 6, 'IC9']] as const;
    for (const [x, y, pins, name] of sockets) {
      ctx.fillStyle = base;
      ctx.fillRect(x - 14, y - 16, pins * STEP + 28, 116);
      ctx.strokeStyle = ink;
      ctx.lineWidth = 3;
      ctx.strokeRect(x, y + 18, pins * STEP, 48);
      ctx.fillStyle = ink;
      ctx.fillText(name, x + 14, y + 42);
      for (let i = 0; i < pins * 2; i++) {
        const [px, py] = [x + 16 + (i % pins) * STEP, i < pins ? y : y + 84];
        for (const [r, color] of [[10, '#d9b25a'], [4.5, '#1a1408']] as const) {
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.arc(px, py, r, 0, TAU);
          ctx.fill();
        }
      }
    }
    for (const [x, y, color] of [[60, 60, 0xff3a2e], [420, 90, 0x52ff5e], [880, 470, 0xffb020], [250, 960, 0x52ff5e], [610, 975, 0xff3a2e]] as const) {
      ctx.fillStyle = base;
      ctx.fillRect(x - 26, y - 20, 104, 40);
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.5;
      ctx.strokeRect(x - 18, y - 14, 36, 28);
      ctx.fillStyle = ink;
      ctx.fillText(`D${leds.length + 1}`, x + 28, y + 1);
      leds.push({ u: x / SIZE, v: 1 - y / SIZE, color });
    }
  });
  return { texture, leds };
}

/** Popisek na pouzdro čipu. */
export const chipLabel = (lines: readonly string[]): CanvasTexture =>
  paint(256, 128, (ctx) => {
    ctx.fillStyle = '#24262b';
    ctx.fillRect(0, 0, 256, 128);
    ctx.fillStyle = '#c9ccd2';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = "bold 34px 'Courier New', monospace";
    lines.forEach((line, i) => ctx.fillText(line, 134, 44 + i * 42));
    ctx.fillStyle = '#111215';
    ctx.beginPath();
    ctx.arc(20, 64, 11, 0, TAU);
    ctx.fill();
  });

/** Barevné proužky odporu nebo potisk kondenzátoru po obvodu válce. */
export const bandTexture = (base: string, bands: readonly (readonly [at: number, width: number, color: string])[]) =>
  paint(32, 256, (ctx) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, 32, 256);
    for (const [at, width, color] of bands) {
      ctx.fillStyle = color;
      ctx.fillRect(0, at * 256, 32, width * 256);
    }
  });
