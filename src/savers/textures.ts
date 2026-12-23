import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three';
import { TAU, between } from './saver';

type Ctx = CanvasRenderingContext2D;

export function paint(width: number, height: number, draw: (ctx: Ctx) => void): CanvasTexture {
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

const brick = () =>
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

const planks = () =>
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

const plaster = () =>
  paint(256, 256, (ctx) => {
    ctx.fillStyle = '#d3d2c8';
    ctx.fillRect(0, 0, 256, 256);
    speckle(ctx, 256, 3000, 0.12);
    ctx.strokeStyle = '#8f8d82';
    ctx.lineWidth = 5;
    ctx.strokeRect(0, 0, 256, 256);
  });

/** Kameny různých velikostí ve spárách; navazují přes okraje. */
const stone = () =>
  paint(256, 256, (ctx) => {
    ctx.fillStyle = '#4d4b47';
    ctx.fillRect(0, 0, 256, 256);
    for (let row = 0; row < 4; row++) {
      const edges = [0, between(55, 80), between(120, 145), between(185, 205), 256];
      const shift = row * 45;
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = `hsl(${between(30, 45)} ${between(4, 10)}% ${between(46, 62)}%)`;
        for (const wrap of [0, -256]) {
          const x = edges[i]! + shift + wrap;
          ctx.beginPath();
          ctx.roundRect(x + 3, row * 64 + 3, edges[i + 1]! - edges[i]! - 6, 58, 11);
          ctx.fill();
        }
      }
    }
    speckle(ctx, 256, 5200, 0.09);
  });

const tiles = () =>
  paint(256, 256, (ctx) => {
    for (let i = 0; i < 4; i++) {
      const [x, y] = [(i % 2) * 128, Math.floor(i / 2) * 128];
      ctx.fillStyle = i === 0 || i === 3 ? '#e9e4d6' : '#7d3b34';
      ctx.fillRect(x, y, 128, 128);
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.lineWidth = 3;
      ctx.strokeRect(x, y, 128, 128);
    }
    speckle(ctx, 256, 1500, 0.05);
  });

const hedge = () =>
  paint(256, 256, (ctx) => {
    ctx.fillStyle = '#1d4a17';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 1500; i++) {
      const [x, y, angle] = [between(0, 256), between(0, 256), between(0, TAU)];
      ctx.fillStyle = `hsl(${between(95, 125)} ${between(38, 60)}% ${between(18, 40)}%)`;
      // Listy u kraje se kreslí i na protější straně, aby nebyl vidět šev.
      for (const [dx, dy] of [[0, 0], [x < 128 ? 256 : -256, 0], [0, y < 128 ? 256 : -256]] as const) {
        ctx.beginPath();
        ctx.ellipse(x + dx, y + dy, 8, 4, angle, 0, TAU);
        ctx.fill();
      }
    }
  });

const sky = () =>
  paint(256, 256, (ctx) => {
    ctx.fillStyle = '#6fb1ee';
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
    for (const [x, y] of [[70, 80], [180, 180]] as const) {
      for (let i = 0; i < 26; i++) {
        ctx.beginPath();
        ctx.arc(x + between(-42, 42), y + between(-13, 13), between(9, 24), 0, TAU);
        ctx.fill();
      }
    }
  });

const MATERIALS = { brick, planks, plaster, stone, tiles, hedge, sky };

/** Textura podle názvu, nebo z vlastního obrázku; ten se natáhne na čtverec. */
export function materialTexture(choice: keyof typeof MATERIALS | HTMLCanvasElement): CanvasTexture {
  if (typeof choice === 'string') return MATERIALS[choice]();
  return paint(512, 512, (ctx) => ctx.drawImage(choice, 0, 0, 512, 512));
}

/** Světlé vzory na trubky, barvu dodá materiál. */
export const stripesTexture = () =>
  paint(128, 128, (ctx) => {
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = '#777';
    for (const x of [-128, -64, 0, 64]) {
      ctx.beginPath();
      ctx.moveTo(x, 128);
      ctx.lineTo(x + 32, 128);
      ctx.lineTo(x + 160, 0);
      ctx.lineTo(x + 128, 0);
      ctx.fill();
    }
  });

export const scalesTexture = () =>
  paint(256, 256, (ctx) => {
    ctx.fillStyle = '#555';
    ctx.fillRect(0, 0, 256, 256);
    for (let row = 8; row >= -1; row--) {
      for (let column = -1; column <= 4; column++) {
        const [x, y] = [column * 64 + (((row % 2) + 2) % 2) * 32 + 32, row * 32];
        const shade = ctx.createRadialGradient(x, y - 6, 2, x, y, 38);
        shade.addColorStop(0, '#fff');
        shade.addColorStop(0.75, '#bbb');
        shade.addColorStop(1, '#444');
        ctx.fillStyle = shade;
        ctx.beginPath();
        ctx.arc(x, y, 37, 0, TAU);
        ctx.fill();
      }
    }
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
