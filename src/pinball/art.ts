import { CanvasTexture, SRGBColorSpace } from 'three';
import { ARCH, BUMPERS, CENTER_X, DIVIDER_X, HOLE, LANE_POSTS, RAMP_DIR, TABLE_W } from './table';

/** Rozsah potisku v souřadnicích stolu. */
export const FIELD = { left: -0.2, right: TABLE_W + 0.2, bottom: -1.8, top: ARCH.y + ARCH.radius + 0.2 };
const PX = 100;

type Ctx = CanvasRenderingContext2D;

/** Potisk hrací desky: mořský příkop s vrstevnicemi, světlem shora a šipkami k cílům. */
export function playfieldTexture(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = (FIELD.right - FIELD.left) * PX;
  canvas.height = (FIELD.top - FIELD.bottom) * PX;
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(PX, 0, 0, -PX, -FIELD.left * PX, FIELD.top * PX);

  const water = ctx.createLinearGradient(0, FIELD.top, 0, FIELD.bottom);
  water.addColorStop(0, '#1fa3a8');
  water.addColorStop(0.35, '#0f6f8a');
  water.addColorStop(0.7, '#0b3c62');
  water.addColorStop(1, '#0a1c3a');
  ctx.fillStyle = water;
  ctx.fillRect(FIELD.left, FIELD.bottom, FIELD.right - FIELD.left, FIELD.top - FIELD.bottom);

  sunbeams(ctx);
  contours(ctx);
  seabed(ctx);
  bubbles(ctx);

  // Odpalovací dráha.
  ctx.fillStyle = 'rgba(4, 16, 34, 0.55)';
  ctx.fillRect(DIVIDER_X, FIELD.bottom, TABLE_W - DIVIDER_X, 15.2 - FIELD.bottom);
  for (let y = 3; y < 13; y += 1.6) chevron(ctx, 9.84, y, 0, 1, 0.22, 'rgba(255, 196, 92, 0.55)');

  for (const b of BUMPERS) halo(ctx, b.x, b.y, 1.05, '255, 122, 156');
  halo(ctx, HOLE.x, HOLE.y, 0.95, '255, 205, 110');
  for (let i = 0; i < 3; i++) halo(ctx, (LANE_POSTS[i]! + LANE_POSTS[i + 1]!) / 2, 16.6, 0.5, '150, 240, 230');

  for (let i = 0; i < 3; i++) {
    chevron(ctx, 0.62, 11.2 + i * 0.55, 0, 1, 0.3, 'rgba(160, 255, 235, 0.75)');
    chevron(ctx, 6.4 + i * 0.27, 8.6 + i * 0.47, RAMP_DIR.x, RAMP_DIR.y, 0.3, 'rgba(255, 214, 120, 0.85)');
  }
  label(ctx, 'PROUD', 1.0, 10.95, 0.34);
  label(ctx, 'TUNEL', 6.0, 8.05, 0.36);
  label(ctx, 'VRAK', HOLE.x, 12.45, 0.34);
  compass(ctx, CENTER_X, 6.9, 1.35);

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** Název stolu na krytu pod pálkami. */
export function titleTexture(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 960;
  canvas.height = 240;
  const ctx = canvas.getContext('2d')!;
  const gold = ctx.createLinearGradient(0, 50, 0, 190);
  gold.addColorStop(0, '#fff0c4');
  gold.addColorStop(0.55, '#f0b04e');
  gold.addColorStop(1, '#a9621f');
  ctx.font = 'bold 150px "Trebuchet MS", Tahoma, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 14;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#04101f';
  ctx.strokeText('HLUBINA', 480, 124, 900);
  ctx.fillStyle = gold;
  ctx.fillText('HLUBINA', 480, 124, 900);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function sunbeams(ctx: Ctx): void {
  for (const [x, spread, alpha] of [[2.2, 1.1, 0.16], [4.4, 0.7, 0.2], [6.3, 1.4, 0.13], [8.6, 0.8, 0.12]] as const) {
    const beam = ctx.createLinearGradient(0, 20, 0, 7);
    beam.addColorStop(0, `rgba(214, 255, 240, ${alpha})`);
    beam.addColorStop(1, 'rgba(214, 255, 240, 0)');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(x, 20.5);
    ctx.lineTo(x + spread * 0.5, 20.5);
    ctx.lineTo(x - 1.5 + spread * 1.6, 7);
    ctx.lineTo(x - 1.5 - spread * 0.6, 7);
    ctx.fill();
  }
}

/** Hloubkové vrstevnice jako na námořní mapě. */
function contours(ctx: Ctx): void {
  for (let ring = 0; ring < 11; ring++) {
    ctx.beginPath();
    for (let a = 0; a <= 120; a++) {
      const t = (a / 120) * Math.PI * 2;
      const wobble = 1 + 0.12 * Math.sin(3 * t + ring * 0.35) + 0.07 * Math.sin(5 * t - ring * 0.6);
      const r = (0.9 + ring * 0.72) * wobble;
      ctx.lineTo(CENTER_X + Math.cos(t) * r * 0.82, 6.9 + Math.sin(t) * r * 1.12);
    }
    ctx.closePath();
    ctx.strokeStyle = `rgba(140, 226, 232, ${ring % 3 === 0 ? 0.26 : 0.13})`;
    ctx.lineWidth = ring % 3 === 0 ? 0.045 : 0.025;
    ctx.stroke();
  }
}

function seabed(ctx: Ctx): void {
  const ridges: [string, number, number][] = [
    ['rgba(10, 34, 62, 0.75)', 3.2, 0.7],
    ['rgba(7, 22, 46, 0.9)', 1.9, 0.55],
  ];
  for (const [color, base, height] of ridges) {
    ctx.beginPath();
    ctx.moveTo(FIELD.left, FIELD.bottom);
    for (let x = FIELD.left; x <= DIVIDER_X; x += 0.1) {
      ctx.lineTo(x, base + height * Math.sin(x * 1.3 + base) + 0.25 * Math.sin(x * 4.1));
    }
    ctx.lineTo(DIVIDER_X, FIELD.bottom);
    ctx.fillStyle = color;
    ctx.fill();
  }
  for (const [x, y, size, color] of [
    [1.25, 2.3, 1.1, '#e2586f'],
    [8.1, 2.4, 1.2, '#f08a4b'],
    [2.2, 1.1, 0.8, '#c04a86'],
    [7.2, 1, 0.8, '#e2586f'],
  ] as const) {
    coral(ctx, x, y, size, color);
  }
}

function coral(ctx: Ctx, x: number, y: number, size: number, color: string): void {
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  const branch = (bx: number, by: number, angle: number, length: number, depth: number) => {
    const ex = bx + Math.cos(angle) * length;
    const ey = by + Math.sin(angle) * length;
    ctx.lineWidth = 0.05 * depth * size;
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.lineTo(ex, ey);
    ctx.stroke();
    if (depth > 1) for (const turn of [-0.5, 0.08, 0.55]) branch(ex, ey, angle + turn, length * 0.68, depth - 1);
  };
  branch(x, y, Math.PI / 2, 0.42 * size, 4);
}

function bubbles(ctx: Ctx): void {
  for (let i = 0; i < 60; i++) {
    const x = (i * 3.77) % 9.2;
    const y = 3 + ((i * 5.31) % 16);
    const r = 0.04 + ((i * 7) % 5) * 0.022;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(214, 255, 250, 0.35)';
    ctx.lineWidth = 0.02;
    ctx.stroke();
  }
}

function compass(ctx: Ctx, x: number, y: number, r: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = 'rgba(255, 227, 166, 0.75)';
  ctx.lineWidth = 0.05;
  for (const radius of [r, r * 0.86]) {
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (let i = 0; i < 8; i++) {
    const long = i % 2 === 0;
    ctx.save();
    ctx.rotate((i * Math.PI) / 4);
    ctx.beginPath();
    ctx.moveTo(0, long ? r * 0.8 : r * 0.5);
    ctx.lineTo(0.17, 0.17);
    ctx.lineTo(0, 0);
    ctx.fillStyle = long ? '#ffcf73' : '#7fd8d4';
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(0, long ? r * 0.8 : r * 0.5);
    ctx.lineTo(-0.17, 0.17);
    ctx.lineTo(0, 0);
    ctx.fillStyle = long ? '#c98a35' : '#3a8f98';
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

function halo(ctx: Ctx, x: number, y: number, r: number, rgb: string): void {
  const glow = ctx.createRadialGradient(x, y, r * 0.3, x, y, r);
  glow.addColorStop(0, `rgba(${rgb}, 0.55)`);
  glow.addColorStop(1, `rgba(${rgb}, 0)`);
  ctx.fillStyle = glow;
  ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
}

function chevron(ctx: Ctx, x: number, y: number, dx: number, dy: number, size: number, color: string): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.atan2(dy, dx) - Math.PI / 2);
  ctx.beginPath();
  ctx.moveTo(-size, -size * 0.5);
  ctx.lineTo(0, size * 0.5);
  ctx.lineTo(size, -size * 0.5);
  ctx.strokeStyle = color;
  ctx.lineWidth = size * 0.38;
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.restore();
}

function label(ctx: Ctx, text: string, x: number, y: number, size: number, color = '#eafcf7'): void {
  ctx.save();
  ctx.translate(x, y);
  // Text se kreslí v pixelech, zlomkové velikosti písma prohlížeče zaokrouhlují.
  ctx.scale(size / 100, -size / 100);
  ctx.font = 'bold 100px "Trebuchet MS", Tahoma, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(text, 0, 0);
  ctx.restore();
}
