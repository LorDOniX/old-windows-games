import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three';
import { TAU, between } from './saver';

type Ctx = CanvasRenderingContext2D;

function paint(width: number, height: number, draw: (ctx: Ctx) => void): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d')!);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
}

function speckle(ctx: Ctx, size: number, count: number, strength: number): void {
  for (let i = 0; i < count; i++) {
    ctx.fillStyle = Math.random() < 0.5 ? `rgba(0, 0, 0, ${strength})` : `rgba(255, 255, 255, ${strength})`;
    ctx.fillRect(between(0, size), between(0, size), 2, 2);
  }
}

export const brickTexture = () =>
  paint(256, 256, (ctx) => {
    ctx.fillStyle = '#b9aea2';
    ctx.fillRect(0, 0, 256, 256);
    for (let row = 0; row < 8; row++) {
      for (let column = -1; column < 4; column++) {
        ctx.fillStyle = `hsl(${between(6, 16)} ${between(48, 62)}% ${between(33, 44)}%)`;
        // Levá a pravá půlka přetékající cihly musí mít stejnou barvu, jinak je vidět šev.
        const x = column * 64 + (row % 2) * 32;
        ctx.fillRect(x + 2, row * 32 + 2, 60, 28);
        if (x < 0) ctx.fillRect(x + 258, row * 32 + 2, 60, 28);
        if (column === 3 && row % 2) continue;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
        ctx.fillRect(x + 2, row * 32 + 2, 60, 3);
      }
    }
    speckle(ctx, 256, 2600, 0.07);
  });

export const floorTexture = () =>
  paint(256, 256, (ctx) => {
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = `hsl(32 ${between(42, 52)}% ${between(36, 46)}%)`;
      ctx.fillRect(0, i * 64, 256, 64);
      ctx.strokeStyle = 'rgba(70, 38, 10, 0.3)';
      ctx.lineWidth = 1.5;
      for (let line = 0; line < 6; line++) {
        const y = i * 64 + 6 + line * 10;
        ctx.beginPath();
        for (let x = 0; x <= 256; x += 16) ctx.lineTo(x, y + 2.5 * Math.sin((x / 256) * TAU + line * 1.7 + i));
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(40, 20, 4, 0.75)';
      ctx.fillRect(0, i * 64, 256, 2);
      ctx.fillRect((i * 97) % 256, i * 64, 2, 64);
    }
  });

export const ceilingTexture = () =>
  paint(256, 256, (ctx) => {
    ctx.fillStyle = '#d3d2c8';
    ctx.fillRect(0, 0, 256, 256);
    speckle(ctx, 256, 3000, 0.12);
    ctx.strokeStyle = '#8f8d82';
    ctx.lineWidth = 5;
    ctx.strokeRect(0, 0, 256, 256);
  });

/** Obraz na zdi: Juliova množina v rámu. */
export const pictureTexture = () =>
  paint(192, 192, (ctx) => {
    const image = ctx.createImageData(192, 192);
    for (let i = 0; i < 192 * 192; i++) {
      let x = ((i % 192) / 96 - 1) * 1.5;
      let y = (Math.floor(i / 192) / 96 - 1) * 1.5;
      let n = 0;
      for (; n < 60 && x * x + y * y < 4; n++) [x, y] = [x * x - y * y - 0.79, 2 * x * y + 0.15];
      const t = n / 60;
      image.data.set([255 * Math.min(1, t * 2.2), 255 * t ** 1.4, 90 + 160 * Math.sin(t * Math.PI), 255], i * 4);
    }
    ctx.putImageData(image, 0, 0);
    ctx.strokeStyle = '#c99a3b';
    ctx.lineWidth = 16;
    ctx.strokeRect(0, 0, 192, 192);
  });

export const smileyTexture = () =>
  paint(256, 256, (ctx) => {
    const skin = ctx.createRadialGradient(100, 90, 10, 128, 128, 120);
    skin.addColorStop(0, '#fff7a8');
    skin.addColorStop(1, '#f2b705');
    ctx.fillStyle = skin;
    ctx.strokeStyle = '#3a2600';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(128, 128, 118, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#3a2600';
    for (const x of [90, 166]) {
      ctx.beginPath();
      ctx.ellipse(x, 100, 13, 23, 0, 0, TAU);
      ctx.fill();
    }
    ctx.lineWidth = 11;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(128, 130, 68, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  });

export const startTexture = () =>
  paint(256, 96, (ctx) => {
    ctx.fillStyle = '#2f9e2f';
    ctx.strokeStyle = '#e9ffe0';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.roundRect(6, 6, 244, 84, 24);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = "italic bold 52px 'Trebuchet MS', Tahoma, sans-serif";
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('start', 128, 48);
  });

/** Krysa z profilu, čumákem doprava. */
export const ratTexture = () =>
  paint(256, 128, (ctx) => {
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#d99a9a';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(66, 100);
    ctx.bezierCurveTo(30, 112, 34, 60, 6, 78);
    ctx.stroke();
    ctx.fillStyle = '#8c8790';
    ctx.beginPath();
    ctx.moveTo(56, 112);
    ctx.bezierCurveTo(44, 46, 120, 34, 164, 58);
    ctx.bezierCurveTo(196, 52, 232, 78, 246, 98);
    ctx.bezierCurveTo(238, 112, 200, 114, 176, 112);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#b8b3bd';
    ctx.beginPath();
    ctx.ellipse(120, 106, 52, 12, 0, 0, TAU);
    ctx.fill();
    for (const [x, y, r, color] of [
      [176, 52, 19, '#8c8790'], [177, 53, 12, '#e8aeb4'], [212, 80, 5.5, '#160d14'], [214, 78, 1.8, '#fff'], [246, 97, 6, '#e58a94'],
    ] as const) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.fill();
    }
    ctx.strokeStyle = '#e8aeb4';
    ctx.lineWidth = 8;
    for (const x of [84, 104, 168, 188]) {
      ctx.beginPath();
      ctx.moveTo(x, 112);
      ctx.lineTo(x + 7, 121);
      ctx.stroke();
    }
    ctx.strokeStyle = '#e9e4ec';
    ctx.lineWidth = 1.6;
    for (const y of [82, 92, 102]) {
      ctx.beginPath();
      ctx.moveTo(234, 96);
      ctx.lineTo(206, y + 6);
      ctx.stroke();
    }
  });
