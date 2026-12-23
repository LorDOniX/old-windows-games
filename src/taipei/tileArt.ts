import { CanvasTexture, SRGBColorSpace } from 'three';
import { FACES, FIRST, type Face } from './taipei';

type Ctx = CanvasRenderingContext2D;

const W = 192;
const H = 256;
const TAU = Math.PI * 2;
const RED = '#c4232c';
const GREEN = '#16723a';
const BLUE = '#1c4c9c';
const HAN = "'Songti SC', 'STSong', 'SimSun', 'Noto Serif CJK SC', 'Noto Sans CJK SC', serif";

/** Kresby na kameny, průhledné všude kromě vlastní malby. */
export const tileTextures = (anisotropy: number): CanvasTexture[] =>
  Array.from({ length: FACES }, (_, face) => {
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    draw(canvas.getContext('2d')!, face);
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = anisotropy;
    return texture;
  });

function draw(ctx: Ctx, face: Face): void {
  if (face < FIRST.bamboo) dots(ctx, face + 1);
  else if (face < FIRST.characters) bamboo(ctx, face - FIRST.bamboo + 1);
  else if (face < FIRST.winds) character(ctx, face - FIRST.characters + 1);
  else if (face < FIRST.dragons) wind(ctx, face - FIRST.winds);
  else if (face < FIRST.flowers) dragon(ctx, face - FIRST.dragons);
  else if (face < FIRST.seasons) flower(ctx, face - FIRST.flowers);
  else season(ctx, face - FIRST.seasons);
}

/** Popisek v rohu pro ty, kdo znaky nečtou. */
function corner(ctx: Ctx, text: string, color: string): void {
  ctx.fillStyle = color;
  ctx.font = "bold 38px 'Trebuchet MS', Tahoma, sans-serif";
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(text, 12, 10);
}

function han(ctx: Ctx, text: string, y: number, size: number, color: string): void {
  ctx.fillStyle = color;
  ctx.font = `bold ${size}px ${HAN}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, W / 2, y);
}

function circle(ctx: Ctx, x: number, y: number, r: number, color: string): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
}

type Mark = readonly [x: number, y: number, color: string];

/** Kroužky s kvítkem uprostřed. */
function dots(ctx: Ctx, count: number): void {
  if (count === 1) {
    circle(ctx, 96, 128, 74, GREEN);
    circle(ctx, 96, 128, 62, '#f6efdc');
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      circle(ctx, 96 + Math.cos(a) * 49, 128 + Math.sin(a) * 49, 8.5, i % 2 ? RED : GREEN);
    }
    circle(ctx, 96, 128, 33, RED);
    circle(ctx, 96, 128, 24, '#f6efdc');
    petals(ctx, 96, 128, 17, 6, RED);
    circle(ctx, 96, 128, 6, GREEN);
    return;
  }
  const [l, c, r] = [48, 96, 144];
  const patterns: Record<number, Mark[]> = {
    2: [[c, 68, GREEN], [c, 188, BLUE]],
    3: [[l, 56, BLUE], [c, 128, RED], [r, 200, GREEN]],
    4: [[l, 68, BLUE], [r, 68, GREEN], [l, 188, GREEN], [r, 188, BLUE]],
    5: [[l, 56, BLUE], [r, 56, GREEN], [c, 128, RED], [l, 200, GREEN], [r, 200, BLUE]],
    6: [[l, 52, GREEN], [r, 52, GREEN], [l, 136, RED], [r, 136, RED], [l, 204, RED], [r, 204, RED]],
    7: [[42, 38, GREEN], [96, 62, GREEN], [150, 86, GREEN], [l, 150, RED], [r, 150, RED], [l, 214, RED], [r, 214, RED]],
    8: [40, 98, 157, 215].flatMap((y): Mark[] => [[l, y, BLUE], [r, y, BLUE]]),
    9: ([[48, GREEN], [128, RED], [208, BLUE]] as const).flatMap(([y, color]): Mark[] => [[40, y, color], [c, y, color], [152, y, color]]),
  };
  const radius = count <= 3 ? 36 : count <= 6 ? 31 : 26;
  for (const [x, y, color] of patterns[count]!) {
    circle(ctx, x, y, radius, color);
    circle(ctx, x, y, radius * 0.74, '#f6efdc');
    petals(ctx, x, y, radius * 0.52, 5, color);
    circle(ctx, x, y, radius * 0.17, '#f6efdc');
  }
}

function petals(ctx: Ctx, x: number, y: number, size: number, count: number, color: string): void {
  ctx.fillStyle = color;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * TAU - TAU / 4;
    ctx.beginPath();
    ctx.ellipse(x + Math.cos(a) * size * 0.58, y + Math.sin(a) * size * 0.58, size * 0.5, size * 0.36, a, 0, TAU);
    ctx.fill();
  }
}

/** Bambusové tyčky, místo jedničky je ptáček. */
function bamboo(ctx: Ctx, count: number): void {
  if (count === 1) {
    bird(ctx);
    return;
  }
  const [l, c, r] = [48, 96, 144];
  const three = (y: number, middle = GREEN): Mark[] => [[l, y, GREEN], [c, y, middle], [r, y, GREEN]];
  const patterns: Record<number, Mark[]> = {
    2: [[c, 72, GREEN], [c, 184, BLUE]],
    3: [[c, 72, GREEN], [l, 184, BLUE], [r, 184, BLUE]],
    4: [[l, 72, GREEN], [r, 72, BLUE], [l, 184, BLUE], [r, 184, GREEN]],
    5: [[l, 72, GREEN], [r, 72, BLUE], [c, 128, RED], [l, 184, BLUE], [r, 184, GREEN]],
    6: [...three(72), [l, 184, BLUE], [c, 184, BLUE], [r, 184, BLUE]],
    7: [[c, 46, RED], ...three(128), ...three(210)],
    8: [],
    9: [[l, 46, RED], [c, 46, BLUE], [r, 46, GREEN], [l, 128, RED], [c, 128, BLUE], [r, 128, GREEN], [l, 210, RED], [c, 210, BLUE], [r, 210, GREEN]],
  };
  const length = count >= 7 ? 70 : 92;
  for (const [x, y, color] of patterns[count]!) stick(ctx, x, y, length, color, 0);
  if (count !== 8) return;
  for (const [y, tilt, color] of [[72, 0.42, GREEN], [184, -0.42, BLUE]] as const) {
    for (const [x, angle] of [[28, 0], [73, tilt], [119, -tilt], [164, 0]] as const) stick(ctx, x, y, 92, color, angle);
  }
}

function stick(ctx: Ctx, x: number, y: number, length: number, color: string, angle: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = color;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.roundRect(-10, side < 0 ? -length / 2 : 2, 20, length / 2 - 2, 8);
    ctx.fill();
  }
  for (const at of [-length / 2 + 3, 0, length / 2 - 3]) {
    ctx.beginPath();
    ctx.roundRect(-14, at - 5, 28, 10, 5);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
  ctx.fillRect(-4, -length / 2 + 11, 4, length / 2 - 19);
  ctx.fillRect(-4, 8, 4, length / 2 - 19);
  ctx.restore();
}

function bird(ctx: Ctx): void {
  ctx.lineCap = 'round';
  // Ocas z dlouhých per s očky.
  for (const [i, color] of [GREEN, BLUE, GREEN, RED].entries()) {
    const [x, y] = [30 + i * 25, 224 - Math.abs(i - 1.2) * 9];
    ctx.strokeStyle = color;
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(92, 140);
    ctx.quadraticCurveTo(64 + i * 14, 180, x, y);
    ctx.stroke();
    circle(ctx, x, y, 12, color);
    circle(ctx, x, y, 5, '#f6efdc');
  }
  ctx.fillStyle = GREEN;
  ctx.beginPath();
  ctx.ellipse(104, 118, 33, 47, 0.5, 0, TAU);
  ctx.fill();
  ctx.fillStyle = BLUE;
  ctx.beginPath();
  ctx.ellipse(90, 122, 17, 36, 0.62, 0, TAU);
  ctx.fill();
  ctx.fillStyle = GREEN;
  ctx.beginPath();
  ctx.ellipse(132, 70, 15, 34, 0.25, 0, TAU);
  ctx.fill();
  circle(ctx, 139, 46, 21, GREEN);
  circle(ctx, 145, 42, 6.5, '#fff');
  circle(ctx, 146, 42, 3.5, '#111');
  ctx.fillStyle = RED;
  ctx.beginPath();
  ctx.moveTo(157, 40);
  ctx.lineTo(182, 50);
  ctx.lineTo(156, 56);
  ctx.fill();
  ctx.strokeStyle = RED;
  ctx.lineWidth = 5;
  for (const x of [118, 130, 142]) {
    ctx.beginPath();
    ctx.moveTo(135, 28);
    ctx.lineTo(x, 9);
    ctx.stroke();
  }
  for (const x of [112, 130]) {
    ctx.beginPath();
    ctx.moveTo(x, 156);
    ctx.lineTo(x + 6, 206);
    ctx.lineTo(x + 22, 210);
    ctx.stroke();
  }
}

function character(ctx: Ctx, value: number): void {
  han(ctx, '一二三四五六七八九'[value - 1]!, 78, 96, BLUE);
  han(ctx, '萬', 186, 108, RED);
  corner(ctx, String(value), '#444');
}

/** Písmeno v rohu je světová strana česky. */
function wind(ctx: Ctx, index: number): void {
  han(ctx, '東南西北'[index]!, 142, 146, '#1d2a44');
  corner(ctx, 'VJZS'[index]!, '#444');
}

function dragon(ctx: Ctx, index: number): void {
  if (index < 2) {
    han(ctx, '中發'[index]!, 132, 156, index ? GREEN : RED);
    return;
  }
  ctx.strokeStyle = BLUE;
  ctx.lineWidth = 13;
  ctx.beginPath();
  ctx.roundRect(26, 30, 140, 196, 14);
  ctx.stroke();
  ctx.lineWidth = 4;
  ctx.strokeRect(46, 50, 100, 156);
}

function leaf(ctx: Ctx, x: number, y: number, length: number, angle: number, color = GREEN): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(length * 0.5, -length * 0.36, length, 0);
  ctx.quadraticCurveTo(length * 0.5, length * 0.36, 0, 0);
  ctx.fill();
  ctx.restore();
}

/** Švestka, orchidej, chryzantéma a bambusový list. */
function flower(ctx: Ctx, index: number): void {
  corner(ctx, String(index + 1), RED);
  ctx.lineCap = 'round';
  ctx.strokeStyle = GREEN;
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(92, 236);
  ctx.quadraticCurveTo(112, 180, 98, 118);
  ctx.stroke();
  leaf(ctx, 100, 206, 66, -0.6);
  leaf(ctx, 98, 186, 62, -2.6);
  const heads = [
    { color: '#d8407e', count: 5, size: 58 },
    { color: '#8a4cc0', count: 3, size: 62 },
    { color: '#e6a11c', count: 14, size: 60 },
    { color: '#3f8fd0', count: 8, size: 56 },
  ];
  const { color, count, size } = heads[index]!;
  if (count === 14) {
    ctx.lineWidth = 11;
    ctx.strokeStyle = color;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * TAU;
      ctx.beginPath();
      ctx.moveTo(100, 96);
      ctx.lineTo(100 + Math.cos(a) * size, 96 + Math.sin(a) * size);
      ctx.stroke();
    }
  } else {
    petals(ctx, 100, 96, size, count, color);
  }
  circle(ctx, 100, 96, 17, '#ffe07a');
  circle(ctx, 100, 96, 8, '#a8590d');
}

/** Klíček, slunce, padající list a vločka. */
function season(ctx: Ctx, index: number): void {
  corner(ctx, String(index + 1), BLUE);
  ctx.lineCap = 'round';
  if (index === 0) {
    ctx.strokeStyle = GREEN;
    ctx.lineWidth = 11;
    ctx.beginPath();
    ctx.moveTo(96, 214);
    ctx.quadraticCurveTo(90, 170, 98, 122);
    ctx.stroke();
    leaf(ctx, 97, 134, 78, -0.75, '#3fa045');
    leaf(ctx, 97, 146, 78, -2.4, '#2b8a3c');
    ctx.fillStyle = '#7a4a22';
    ctx.beginPath();
    ctx.ellipse(96, 222, 56, 15, 0, 0, TAU);
    ctx.fill();
  } else if (index === 1) {
    ctx.strokeStyle = '#e8901a';
    ctx.lineWidth = 12;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      ctx.beginPath();
      ctx.moveTo(98 + Math.cos(a) * 58, 142 + Math.sin(a) * 58);
      ctx.lineTo(98 + Math.cos(a) * 78, 142 + Math.sin(a) * 78);
      ctx.stroke();
    }
    circle(ctx, 98, 142, 46, '#f3b61f');
    circle(ctx, 98, 142, 34, '#ffd84f');
  } else if (index === 2) {
    for (const [angle, length] of [[-1.57, 96], [-2.5, 78], [-0.64, 78], [2.75, 58], [0.39, 58]] as const) {
      leaf(ctx, 98, 150, length, angle, '#c9541b');
    }
    ctx.strokeStyle = '#8a3510';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(98, 126);
    ctx.lineTo(98, 184);
    ctx.quadraticCurveTo(96, 210, 80, 226);
    ctx.stroke();
  } else {
    ctx.strokeStyle = '#2f7fc4';
    ctx.lineWidth = 9;
    for (let i = 0; i < 6; i++) {
      ctx.save();
      ctx.translate(98, 142);
      ctx.rotate((i / 6) * TAU);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -78);
      for (const at of [-36, -58]) {
        ctx.moveTo(-17, at - 15);
        ctx.lineTo(0, at);
        ctx.lineTo(17, at - 15);
      }
      ctx.stroke();
      ctx.restore();
    }
  }
}
