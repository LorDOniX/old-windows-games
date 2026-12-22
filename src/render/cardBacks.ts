import { withCardShape } from './cardFaces';
import { CARD_H, CARD_W } from './metrics';

type Ctx = CanvasRenderingContext2D;

export interface CardBack {
  id: string;
  name: string;
  draw(ctx: Ctx): void;
}

const INSET = 3.5;

/** Bílý rámeček a uvnitř barevné pole, jako mají skoro všechny ruby z XP. */
function panel(ctx: Ctx, fill: string | CanvasGradient, paint: () => void): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(INSET, INSET, CARD_W - 2 * INSET, CARD_H - 2 * INSET);
  ctx.clip();
  ctx.fillStyle = fill;
  ctx.fillRect(0, 0, CARD_W, CARD_H);
  paint();
  ctx.restore();
}

function weave(ctx: Ctx, dark: string, light: string): void {
  panel(ctx, dark, () => {
    ctx.strokeStyle = light;
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    for (let d = -CARD_H; d < CARD_W + CARD_H; d += 4) {
      ctx.moveTo(d, 0);
      ctx.lineTo(d + CARD_H, CARD_H);
      ctx.moveTo(d, 0);
      ctx.lineTo(d - CARD_H, CARD_H);
    }
    ctx.stroke();
    ctx.fillStyle = '#fff';
    for (let y = 0, r = 0; y < CARD_H; y += 4, r++) {
      for (let x = (r % 2) * 4; x < CARD_W; x += 8) ctx.fillRect(x - 0.6, y - 0.6, 1.2, 1.2);
    }
  });
}

function scales(ctx: Ctx): void {
  panel(ctx, '#0b6a74', () => {
    const r = 6;
    for (let y = CARD_H + r, n = 0; y > -r; y -= r * 0.75, n++) {
      for (let x = n % 2 ? 0 : r; x < CARD_W + r; x += r * 2) {
        ['#0b6a74', '#39a7a6', '#0b6a74', '#9adfd2'].forEach((color, i) => {
          ctx.beginPath();
          ctx.arc(x, y, r - i * 1.5, 0, Math.PI * 2);
          ctx.fillStyle = color;
          ctx.fill();
        });
      }
    }
  });
}

function vines(ctx: Ctx): void {
  panel(ctx, '#10233f', () => {
    const leaf = (x: number, y: number, angle: number, color: string) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(3, -3.4, 8, 0);
      ctx.quadraticCurveTo(3, 3.4, 0, 0);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.restore();
    };
    for (let col = 0; col < 4; col++) {
      const baseX = 9.5 + col * 17.3;
      const sway = (y: number) => baseX + Math.sin(y / 9 + col * 1.6) * 4;
      ctx.beginPath();
      for (let y = 0; y <= CARD_H; y += 2) ctx.lineTo(sway(y), y);
      ctx.strokeStyle = '#4c8b3b';
      ctx.lineWidth = 1;
      ctx.stroke();
      for (let y = 4, i = 0; y < CARD_H; y += 6.5, i++) {
        const right = i % 2 === 0;
        leaf(sway(y), y, right ? -0.5 : Math.PI + 0.5, right ? '#7cc45a' : '#58a346');
        if (i % 4 === 1) {
          ctx.beginPath();
          ctx.arc(sway(y) + 4, y + 2, 1.7, 0, Math.PI * 2);
          ctx.fillStyle = '#e4574d';
          ctx.fill();
        }
      }
    }
  });
}

function castle(ctx: Ctx): void {
  const sky = ctx.createLinearGradient(0, 0, 0, CARD_H);
  sky.addColorStop(0, '#120f3a');
  sky.addColorStop(1, '#4b3d8f');
  panel(ctx, sky, () => {
    ctx.fillStyle = '#fff';
    for (let i = 0; i < 26; i++) {
      const s = i % 5 === 0 ? 1 : 0.6;
      ctx.fillRect(5 + ((i * 37) % 61), 6 + ((i * 23) % 42), s, s);
    }
    ctx.beginPath();
    ctx.arc(51, 20, 8, 0, Math.PI * 2);
    ctx.fillStyle = '#f8edb0';
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(0, 78);
    ctx.quadraticCurveTo(36, 58, CARD_W, 76);
    ctx.lineTo(CARD_W, CARD_H);
    ctx.lineTo(0, CARD_H);
    ctx.fillStyle = '#18133a';
    ctx.fill();

    const tower = (x: number, top: number, w: number, roof: number) => {
      ctx.fillStyle = '#0c0920';
      ctx.fillRect(x, top, w, 72 - top);
      ctx.beginPath();
      ctx.moveTo(x - 1.5, top);
      ctx.lineTo(x + w / 2, top - roof);
      ctx.lineTo(x + w + 1.5, top);
      ctx.fillStyle = '#7a2140';
      ctx.fill();
    };
    tower(17, 46, 8, 12);
    tower(45, 48, 8, 11);
    tower(29, 36, 12, 16);
    ctx.fillStyle = '#0c0920';
    ctx.fillRect(17, 56, 36, 16);
    for (let x = 17; x < 53; x += 4) ctx.fillRect(x, 53.5, 2, 3);
    ctx.fillStyle = '#ffd34d';
    for (const [x, y] of [[20, 50], [33.8, 42], [48, 52], [26, 61], [43, 61]] as const) {
      ctx.fillRect(x, y, 2.2, 3.6);
    }
    ctx.beginPath();
    ctx.arc(35, 67, 3, Math.PI, 0);
    ctx.lineTo(38, 72);
    ctx.lineTo(32, 72);
    ctx.fill();
  });
}

function island(ctx: Ctx): void {
  const sky = ctx.createLinearGradient(0, 0, 0, 60);
  sky.addColorStop(0, '#2f78d0');
  sky.addColorStop(0.6, '#f7b267');
  sky.addColorStop(1, '#f4845f');
  panel(ctx, sky, () => {
    ctx.beginPath();
    ctx.arc(24, 55, 11, 0, Math.PI * 2);
    ctx.fillStyle = '#fff1a8';
    ctx.fill();
    ctx.fillStyle = '#11698e';
    ctx.fillRect(0, 56, CARD_W, 40);
    ctx.fillStyle = '#ffe08a';
    for (let i = 0; i < 6; i++) ctx.fillRect(24 - (9 - i), 58.5 + i * 3, 2 * (9 - i), 0.9);

    ctx.beginPath();
    ctx.ellipse(48, 88, 30, 13, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#f2d492';
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(48, 80);
    ctx.quadraticCurveTo(53, 58, 45, 37);
    ctx.strokeStyle = '#5b3a1e';
    ctx.lineWidth = 2.8;
    ctx.stroke();

    ctx.fillStyle = '#14532d';
    for (const [dx, dy] of [[-19, 5], [-15, -8], [-2, -14], [13, -9], [17, 5], [8, 14], [-9, 14]] as const) {
      ctx.beginPath();
      ctx.moveTo(45, 37);
      ctx.quadraticCurveTo(45 + dx * 0.5, 31 + dy * 0.4, 45 + dx, 38 + dy);
      ctx.quadraticCurveTo(45 + dx * 0.4, 37 + dy * 0.5, 45, 39);
      ctx.fill();
    }
  });
}

export const CARD_BACKS: readonly CardBack[] = [
  { id: 'blue', name: 'Modré pletivo', draw: (c) => weave(c, '#0a24a8', '#6f8cf5') },
  { id: 'red', name: 'Červené pletivo', draw: (c) => weave(c, '#a80a18', '#f58a86') },
  { id: 'scales', name: 'Šupiny', draw: scales },
  { id: 'vines', name: 'Popínavky', draw: vines },
  { id: 'castle', name: 'Hrad', draw: castle },
  { id: 'island', name: 'Ostrov', draw: island },
];

export function drawBack(ctx: Ctx, id: string): void {
  const back = CARD_BACKS.find((b) => b.id === id) ?? CARD_BACKS[0]!;
  withCardShape(ctx, () => back.draw(ctx));
}
