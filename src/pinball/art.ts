import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three';
import { ARCH, BUMPERS, CENTER_X, DIVIDER_X, HOLE, LANE_POSTS, RAMP_DIR, TABLE_W } from './table';

/** Rozsah potisku v souřadnicích stolu. */
export const FIELD = { left: -0.2, right: TABLE_W + 0.2, bottom: -1.8, top: ARCH.y + ARCH.radius + 0.2 };
/** Pixelů na jednotku stolu; potisk zůstane ostrý i na Retina displeji. */
const PX = 190;

type Ctx = CanvasRenderingContext2D;
type Rgb = readonly [number, number, number];

/** Opakovatelná náhoda, aby stůl vypadal při každém spuštění stejně. */
function seeded(seed: number): () => number {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}

/** Potisk hrací desky: útes pod hladinou, chobotnice uprostřed a mořské dno u pálek. */
export function playfieldTexture(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round((FIELD.right - FIELD.left) * PX);
  canvas.height = Math.round((FIELD.top - FIELD.bottom) * PX);
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(PX, 0, 0, -PX, -FIELD.left * PX, FIELD.top * PX);
  ctx.lineCap = ctx.lineJoin = 'round';

  const water = ctx.createLinearGradient(0, FIELD.top, 0, FIELD.bottom);
  water.addColorStop(0, '#2cb6b4');
  water.addColorStop(0.25, '#1287a0');
  water.addColorStop(0.55, '#0c5080');
  water.addColorStop(0.8, '#0c2f5c');
  water.addColorStop(1, '#0a1a38');
  ctx.fillStyle = water;
  ctx.fillRect(FIELD.left, FIELD.bottom, FIELD.right - FIELD.left, FIELD.top - FIELD.bottom);

  caustics(ctx);
  sunbeams(ctx);
  distantReef(ctx);
  fishSchool(ctx);
  octopus(ctx, CENTER_X, 7.5);
  for (const [x, y, height, lean] of KELP) kelp(ctx, x, y, height, lean);
  seabed(ctx);
  bubbles(ctx);

  shooterLane(ctx);
  for (const b of BUMPERS) rosette(ctx, b.x, b.y, b.radius + 0.42, b.kind === 'jelly' ? '#ff8fb0' : '#c79bff');
  rosette(ctx, HOLE.x, HOLE.y, 0.95, '#ffcf73');
  for (let i = 0; i < 3; i++) arch(ctx, (LANE_POSTS[i]! + LANE_POSTS[i + 1]!) / 2, 16.6);

  for (let i = 0; i < 3; i++) {
    arrow(ctx, 0.62, 11.2 + i * 0.6, 0, 1, 0.3, '#8dffe6');
    arrow(ctx, 6.4 + i * 0.3, 8.62 + i * 0.52, RAMP_DIR.x, RAMP_DIR.y, 0.3, '#ffd678');
  }
  ribbon(ctx, 'PROUD', 1.22, 10.9, 0.27);
  ribbon(ctx, 'TUNEL', 7.35, 7.95, 0.27);
  ribbon(ctx, 'VRAK', HOLE.x - 0.1, 12.18, 0.27);
  ribbon(ctx, 'NÁSOBIČ', CENTER_X, 4.45, 0.22);
  vignette(ctx);

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 16;
  return texture;
}

/** Prosvícená síť na hladině: hrany mezi nejbližšími body, spočítané v malém a zvětšené. */
function caustics(ctx: Ctx): void {
  const [w, h] = [220, 480];
  const small = document.createElement('canvas');
  small.width = w;
  small.height = h;
  const sctx = small.getContext('2d')!;
  const image = sctx.createImageData(w, h);
  const random = seeded(7);
  const cell = 26;
  const columns = Math.ceil(w / cell) + 2;
  const rows = Math.ceil(h / cell) + 2;
  const points = Array.from({ length: columns * rows }, (_, i) => [
    ((i % columns) - 1 + random()) * cell,
    (Math.floor(i / columns) - 1 + random()) * cell,
  ] as const);
  for (let y = 0; y < h; y++) {
    const depth = 1 - y / h;
    for (let x = 0; x < w; x++) {
      const px = x + 5 * Math.sin(y / 17);
      const py = y + 5 * Math.sin(x / 13);
      let near = Infinity;
      let second = Infinity;
      const cx = Math.floor(px / cell) + 1;
      const cy = Math.floor(py / cell) + 1;
      for (let gy = cy - 1; gy <= cy + 1; gy++) {
        for (let gx = cx - 1; gx <= cx + 1; gx++) {
          const p = points[gy * columns + gx];
          if (!p) continue;
          const d = Math.hypot(p[0] - px, p[1] - py);
          if (d < near) [near, second] = [d, near];
          else if (d < second) second = d;
        }
      }
      const edge = Math.max(0, 1 - (second - near) / 5) ** 2;
      const i = (y * w + x) * 4;
      image.data.set([190, 255, 240, 255 * edge * 0.42 * depth ** 1.6], i);
    }
  }
  sctx.putImageData(image, 0, 0);
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.imageSmoothingQuality = 'high';
  // Obrázek je v pixelech shora dolů, stůl má y nahoru.
  ctx.translate(FIELD.left, FIELD.top);
  ctx.scale(1, -1);
  ctx.drawImage(small, 0, 0, FIELD.right - FIELD.left, FIELD.top - FIELD.bottom);
  ctx.restore();
}

function distantReef(ctx: Ctx): void {
  const random = seeded(21);
  for (const [color, base, height] of [
    ['rgba(20, 96, 128, 0.55)', 9.6, 1.7],
    ['rgba(13, 66, 104, 0.6)', 7.4, 1.5],
  ] as const) {
    for (const side of [-1, 1]) {
      ctx.beginPath();
      const edge = side < 0 ? FIELD.left : DIVIDER_X;
      ctx.moveTo(edge, 1);
      for (let i = 0; i <= 26; i++) {
        const t = i / 26;
        const reach = 2.7 * (1 - t) ** 0.8 * (0.8 + 0.35 * random());
        ctx.lineTo(edge - side * reach, 2 + t * (base + height * 0.5 - 2) + 0.2 * random());
      }
      ctx.lineTo(edge, base + height);
      ctx.fillStyle = color;
      ctx.fill();
    }
  }
}

function fishSchool(ctx: Ctx): void {
  const random = seeded(3);
  for (let i = 0; i < 74; i++) {
    const t = i / 74;
    const angle = Math.PI * (0.93 - t * 0.86);
    const spread = (random() - 0.5) * 1.5;
    const x = ARCH.x - 0.3 + Math.cos(angle) * (3.6 + spread);
    const y = 14.4 + Math.sin(angle) * (3.7 + spread * 0.8);
    fish(ctx, x, y, 0.13 + random() * 0.1, angle - Math.PI / 2 + (random() - 0.5) * 0.35, i % 6 === 0);
  }
  for (const [x, y, size, turn] of [[2.1, 8.6, 0.42, 0.25], [7.9, 6.2, 0.36, 2.9], [1.9, 14.4, 0.3, -0.4]] as const) {
    fish(ctx, x, y, size, turn, true);
  }
}

function fish(ctx: Ctx, x: number, y: number, size: number, turn: number, bright: boolean): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(turn);
  if (Math.cos(turn) < 0) ctx.scale(1, -1);
  const body = ctx.createLinearGradient(0, size * 0.5, 0, -size * 0.5);
  body.addColorStop(0, bright ? '#ff9d3f' : '#2c7f98');
  body.addColorStop(0.55, bright ? '#ffd36e' : '#8fe0de');
  body.addColorStop(1, bright ? '#fff3c9' : '#e6fffa');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(size, 0);
  ctx.quadraticCurveTo(size * 0.2, size * 0.72, -size * 0.75, 0.04 * size);
  ctx.lineTo(-size * 1.25, size * 0.45);
  ctx.quadraticCurveTo(-size, 0, -size * 1.25, -size * 0.45);
  ctx.lineTo(-size * 0.75, -0.04 * size);
  ctx.quadraticCurveTo(size * 0.2, -size * 0.72, size, 0);
  ctx.fill();
  if (size > 0.17) {
    ctx.strokeStyle = bright ? '#b34a14' : 'rgba(10, 60, 84, 0.7)';
    ctx.lineWidth = size * 0.07;
    for (const stripe of [0.32, -0.02, -0.34]) {
      ctx.beginPath();
      ctx.moveTo(stripe * size, size * 0.34);
      ctx.quadraticCurveTo((stripe - 0.16) * size, 0, stripe * size, -size * 0.34);
      ctx.stroke();
    }
  }
  ctx.fillStyle = '#04182c';
  ctx.beginPath();
  ctx.arc(size * 0.66, size * 0.12, size * 0.09, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Chobotnice: osm zatočených chapadel s přísavkami a hlava se skvrnami. */
function octopus(ctx: Ctx, x: number, y: number): void {
  ctx.save();
  ctx.translate(x, y);
  const arms: [number, number, number, number][] = [
    [-0.55, 3.5, 2.3, -2.7], [0.55, 3.5, 2.3, 2.7],
    [-0.4, 4.05, 2.7, -2.1], [0.4, 4.05, 2.7, 2.1],
    [-0.62, 2.95, 2, 2.6], [0.62, 2.95, 2, -2.6],
    [-0.18, 4.5, 2.5, 2.2], [0.18, 4.5, 2.5, -2.2],
  ];
  for (const [startX, startAngle, length, curl] of arms) {
    // Levá a pravá chapadla míří zrcadlově od těla.
    const heading = startX < 0 ? startAngle : Math.PI - startAngle;
    tentacle(ctx, startX, -0.35, heading, length, curl);
  }

  const skin = ctx.createRadialGradient(-0.3, 0.75, 0.1, 0, 0.3, 1.5);
  skin.addColorStop(0, '#ffb08a');
  skin.addColorStop(0.45, '#e8603f');
  skin.addColorStop(1, '#8b2136');
  ctx.fillStyle = skin;
  ctx.strokeStyle = '#4e1026';
  ctx.lineWidth = 0.05;
  ctx.beginPath();
  ctx.moveTo(-0.62, -0.6);
  ctx.bezierCurveTo(-0.9, -0.1, -1.15, 0.35, -0.95, 0.95);
  ctx.bezierCurveTo(-0.75, 1.6, 0.75, 1.6, 0.95, 0.95);
  ctx.bezierCurveTo(1.15, 0.35, 0.9, -0.1, 0.62, -0.6);
  ctx.quadraticCurveTo(0, -0.85, -0.62, -0.6);
  ctx.fill();
  ctx.stroke();

  const random = seeded(11);
  for (let i = 0; i < 34; i++) {
    const a = random() * Math.PI * 2;
    const r = Math.sqrt(random()) * 0.78;
    ctx.beginPath();
    ctx.ellipse(Math.cos(a) * r, 0.72 + Math.sin(a) * r * 0.75, 0.03 + random() * 0.07, 0.03 + random() * 0.05, a, 0, 7);
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255, 214, 160, 0.5)' : 'rgba(110, 20, 46, 0.35)';
    ctx.fill();
  }
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#5a1430';
    ctx.beginPath();
    ctx.ellipse(side * 0.45, -0.02, 0.27, 0.25, 0, 0, Math.PI * 2);
    ctx.fill();
    const eye = ctx.createRadialGradient(side * 0.45, 0.03, 0.02, side * 0.45, 0, 0.22);
    eye.addColorStop(0, '#fff6c2');
    eye.addColorStop(1, '#f2a92c');
    ctx.fillStyle = eye;
    ctx.beginPath();
    ctx.ellipse(side * 0.45, 0, 0.21, 0.19, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#12060f';
    ctx.fillRect(side * 0.45 - 0.14, -0.035, 0.28, 0.07);
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(side * 0.45 - 0.07, 0.09, 0.035, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function tentacle(ctx: Ctx, x: number, y: number, heading: number, length: number, curl: number): void {
  const steps = 70;
  const spine: { x: number; y: number; a: number; w: number }[] = [];
  let [px, py, angle] = [x, y, heading];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    spine.push({ x: px, y: py, a: angle, w: 0.25 * (1 - t) ** 0.8 + 0.025 });
    px += Math.cos(angle) * (length / steps);
    py += Math.sin(angle) * (length / steps);
    angle += (curl * (0.25 + 2.6 * t * t)) / steps;
  }
  const side = (offset: number) =>
    spine.map((p) => [p.x - Math.sin(p.a) * p.w * offset, p.y + Math.cos(p.a) * p.w * offset] as const);
  const fill = (from: number, to: number, color: string) => {
    ctx.beginPath();
    for (const [sx, sy] of side(from)) ctx.lineTo(sx, sy);
    for (const [sx, sy] of side(to).reverse()) ctx.lineTo(sx, sy);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  };
  const inner = curl > 0 ? 1 : -1;
  fill(-1.18, 1.18, '#4e1026');
  fill(-1, 1, '#c4442f');
  fill(-inner, -inner * 0.35, '#ee7c55');
  fill(inner, inner * 0.35, '#f7b48e');
  for (let i = 3; i < steps - 4; i += 4) {
    const p = spine[i]!;
    const [cx, cy] = [p.x - Math.sin(p.a) * p.w * 0.66 * inner, p.y + Math.cos(p.a) * p.w * 0.66 * inner];
    ctx.beginPath();
    ctx.arc(cx, cy, p.w * 0.26, 0, Math.PI * 2);
    ctx.fillStyle = '#ffe9d2';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx, cy, p.w * 0.12, 0, Math.PI * 2);
    ctx.fillStyle = '#b0503f';
    ctx.fill();
  }
}

const KELP: readonly (readonly [number, number, number, number])[] = [
  [0.3, 1.6, 5.2, 0.25], [1.35, 1.5, 4.1, -0.2], [1.75, 1.2, 2.7, 0.3],
  [9.1, 1.6, 4.8, -0.25], [8.1, 1.5, 4.2, 0.2], [7.6, 1.2, 2.6, -0.3],
];

function kelp(ctx: Ctx, x: number, y: number, height: number, lean: number): void {
  const at = (t: number) => ({ x: x + lean * t + 0.16 * Math.sin(t * 7 + x), y: y + height * t });
  for (let i = 1; i < 22; i++) {
    const t = i / 22;
    const p = at(t);
    const dir = i % 2 ? 1 : -1;
    const size = 0.42 * (1.1 - t * 0.6);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(dir > 0 ? 0.55 : Math.PI - 0.55);
    const leaf = ctx.createLinearGradient(0, 0, size, 0);
    leaf.addColorStop(0, '#1d6b4a');
    leaf.addColorStop(1, '#7fd077');
    ctx.fillStyle = leaf;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(size * 0.3, size * 0.32, size * 0.8, size * 0.2, size, 0);
    ctx.bezierCurveTo(size * 0.7, -size * 0.12, size * 0.3, -size * 0.18, 0, 0);
    ctx.fill();
    ctx.restore();
  }
  ctx.beginPath();
  for (let i = 0; i <= 40; i++) {
    const p = at(i / 40);
    ctx.lineTo(p.x, p.y);
  }
  ctx.strokeStyle = '#2f8a58';
  ctx.lineWidth = 0.055;
  ctx.stroke();
}

function seabed(ctx: Ctx): void {
  const random = seeded(5);
  const dune = (x: number, base: number, height: number) =>
    base + height * Math.sin(x * 0.67 + base * 2) + 0.1 * Math.sin(x * 3.1 + base);
  for (const [top, bottom, base, height] of [
    ['#3c6f86', '#123456', 2.35, 0.28],
    ['#b08d62', '#3f3f55', 1.65, 0.2],
  ] as const) {
    const sand = ctx.createLinearGradient(0, base + height, 0, base - 2.2);
    sand.addColorStop(0, top);
    sand.addColorStop(1, bottom);
    ctx.beginPath();
    ctx.moveTo(FIELD.left, FIELD.bottom);
    for (let x = FIELD.left; x <= DIVIDER_X + 0.05; x += 0.05) ctx.lineTo(x, dune(x, base, height));
    ctx.lineTo(DIVIDER_X, FIELD.bottom);
    ctx.fillStyle = sand;
    ctx.fill();
  }
  // Zrnka písku a vlnky.
  for (let i = 0; i < 1500; i++) {
    const x = random() * DIVIDER_X;
    const y = dune(x, 1.65, 0.2) - random() ** 1.5 * 1.6;
    ctx.fillStyle = random() < 0.5 ? 'rgba(255, 233, 186, 0.45)' : 'rgba(40, 28, 40, 0.35)';
    ctx.fillRect(x, y, 0.022, 0.022);
  }
  for (const [x, y, size, color] of [
    [0.55, 1.75, 1, '#e2586f'], [2.35, 1.6, 0.85, '#c04a86'], [3.35, 1.35, 0.6, '#f0a04b'],
    [8.75, 1.75, 1.05, '#f08a4b'], [7.05, 1.6, 0.85, '#e2586f'], [6.05, 1.35, 0.6, '#b06ad0'],
  ] as const) {
    coral(ctx, x, y, size, color);
  }
  for (const [x, y, r] of [[1.2, 1.5, 0.3], [1.65, 1.38, 0.2], [8, 1.5, 0.32], [7.6, 1.36, 0.18], [4.1, 1.12, 0.16]] as const) {
    stone(ctx, x, y, r);
  }
  starfish(ctx, 3.95, 1.55, 0.2, '#ff8d57');
  starfish(ctx, 5.75, 1.62, 0.16, '#ffc861');
}

function stone(ctx: Ctx, x: number, y: number, r: number): void {
  const shade = ctx.createRadialGradient(x - r * 0.3, y + r * 0.4, r * 0.1, x, y, r * 1.2);
  shade.addColorStop(0, '#9fc3c9');
  shade.addColorStop(1, '#2b4a5f');
  ctx.fillStyle = shade;
  ctx.beginPath();
  ctx.ellipse(x, y, r * 1.2, r * 0.8, 0.1, 0, Math.PI * 2);
  ctx.fill();
}

function starfish(ctx: Ctx, x: number, y: number, r: number, color: string): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(0.3);
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5;
    const d = i % 2 ? r * 0.42 : r;
    ctx.lineTo(Math.cos(a) * d, Math.sin(a) * d);
  }
  ctx.closePath();
  ctx.fillStyle = ctx.strokeStyle = color;
  ctx.lineWidth = r * 0.3;
  ctx.stroke();
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 245, 210, 0.8)';
  for (let i = 0; i < 5; i++) {
    for (const d of [0.35, 0.65, 0.95]) {
      const a = (i * Math.PI * 2) / 5;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * d * r, Math.sin(a) * d * r, r * 0.06, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function shooterLane(ctx: Ctx): void {
  const steel = ctx.createLinearGradient(DIVIDER_X, 0, TABLE_W, 0);
  steel.addColorStop(0, '#071527');
  steel.addColorStop(0.5, '#1c4560');
  steel.addColorStop(1, '#071527');
  ctx.fillStyle = steel;
  ctx.fillRect(DIVIDER_X, FIELD.bottom, TABLE_W - DIVIDER_X, 15.2 - FIELD.bottom);
  for (let y = 2.6; y < 13.2; y += 0.9) {
    const heat = (y - 2.6) / 10.6;
    arrow(ctx, 9.84, y, 0, 1, 0.17, mix([110, 230, 220], [255, 120, 70], heat));
  }
}

function mix(a: Rgb, b: Rgb, t: number): string {
  return `rgb(${a.map((v, i) => Math.round(v + (b[i]! - v) * t)).join(', ')})`;
}

/** Ozdobný kruh pod odrážečem nebo dírou. */
function rosette(ctx: Ctx, x: number, y: number, r: number, color: string): void {
  ctx.save();
  ctx.translate(x, y);
  const glow = ctx.createRadialGradient(0, 0, r * 0.5, 0, 0, r * 1.25);
  glow.addColorStop(0, 'rgba(3, 18, 38, 0.75)');
  glow.addColorStop(0.75, 'rgba(3, 18, 38, 0.45)');
  glow.addColorStop(1, 'rgba(3, 18, 38, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(-1.3 * r, -1.3 * r, 2.6 * r, 2.6 * r);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 0.035;
  for (const radius of [r, r * 0.9]) {
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.stroke();
  }
  const count = Math.round(r * 22);
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * r * 0.95, Math.sin(a) * r * 0.95, 0.024, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function arch(ctx: Ctx, x: number, y: number): void {
  ctx.fillStyle = 'rgba(3, 24, 44, 0.55)';
  ctx.strokeStyle = '#9ff5e6';
  ctx.lineWidth = 0.035;
  ctx.beginPath();
  ctx.moveTo(x - 0.38, y - 0.5);
  ctx.lineTo(x - 0.38, y + 0.2);
  ctx.arc(x, y + 0.2, 0.38, Math.PI, 0, true);
  ctx.lineTo(x + 0.38, y - 0.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

function vignette(ctx: Ctx): void {
  const shade = ctx.createRadialGradient(CENTER_X + 0.4, 10.5, 5, CENTER_X + 0.4, 10, 12.5);
  shade.addColorStop(0, 'rgba(2, 10, 26, 0)');
  shade.addColorStop(1, 'rgba(2, 10, 26, 0.6)');
  ctx.fillStyle = shade;
  ctx.fillRect(FIELD.left, FIELD.bottom, FIELD.right - FIELD.left, FIELD.top - FIELD.bottom);
}

/** Šipka s tmavým obrysem, ať je čitelná na jakémkoli podkladu. */
function arrow(ctx: Ctx, x: number, y: number, dx: number, dy: number, size: number, color: string): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.atan2(dy, dx) - Math.PI / 2);
  for (const [stroke, width] of [['rgba(3, 18, 38, 0.8)', 0.62], [color, 0.34]] as const) {
    ctx.beginPath();
    ctx.moveTo(-size, -size * 0.5);
    ctx.lineTo(0, size * 0.5);
    ctx.lineTo(size, -size * 0.5);
    ctx.strokeStyle = stroke;
    ctx.lineWidth = size * width;
    ctx.stroke();
  }
  ctx.restore();
}

function ribbon(ctx: Ctx, text: string, x: number, y: number, size: number): void {
  ctx.save();
  ctx.translate(x, y);
  // Text se kreslí v pixelech, zlomkové velikosti písma prohlížeče zaokrouhlují.
  ctx.scale(size / 100, -size / 100);
  ctx.font = 'bold 100px "Trebuchet MS", Tahoma, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const half = ctx.measureText(text).width / 2 + 40;
  ctx.beginPath();
  ctx.moveTo(-half - 40, -66);
  ctx.lineTo(half + 40, -66);
  ctx.lineTo(half, 0);
  ctx.lineTo(half + 40, 66);
  ctx.lineTo(-half - 40, 66);
  ctx.lineTo(-half, 0);
  ctx.closePath();
  ctx.fillStyle = '#0a2946';
  ctx.strokeStyle = '#e9b45c';
  ctx.lineWidth = 9;
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#fff1cf';
  ctx.fillText(text, 0, 6);
  ctx.restore();
}

/** Potisk krytu nad prakem: mušle s paprsky. */
export function shellTexture(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ffe0c2';
  ctx.fillRect(0, 0, 256, 256);
  ctx.translate(128, 236);
  for (let i = 12; i >= -12; i--) {
    const a = -Math.PI / 2 + (i / 12) * 1.4;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a - 0.06) * 300, Math.sin(a - 0.06) * 300);
    ctx.lineTo(Math.cos(a + 0.06) * 300, Math.sin(a + 0.06) * 300);
    ctx.fillStyle = i % 2 ? '#ff9d86' : '#ffe0c2';
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(0, 4, 24, 0, Math.PI * 2);
  ctx.fillStyle = '#e2586f';
  ctx.fill();
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** Písčité dno za obloukem stolu; souřadnice textury jsou přímo jednotky stolu. */
export function reefTexture(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#7fa9b8';
  ctx.fillRect(0, 0, 512, 512);
  const random = seeded(13);
  for (let i = 0; i < 9000; i++) {
    const tone = random();
    ctx.fillStyle = tone < 0.5 ? 'rgba(30, 62, 84, 0.35)' : 'rgba(214, 240, 236, 0.3)';
    const size = 1 + random() * 2.5;
    ctx.fillRect(random() * 512, random() * 512, size, size);
  }
  ctx.strokeStyle = 'rgba(24, 56, 80, 0.35)';
  ctx.lineWidth = 5;
  for (let y = 0; y < 512; y += 32) {
    ctx.beginPath();
    for (let x = 0; x <= 512; x += 8) ctx.lineTo(x, y + 16 + 7 * Math.sin((x / 512) * Math.PI * 6 + y));
    ctx.stroke();
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.repeat.set(0.25, 0.25);
  texture.anisotropy = 8;
  return texture;
}

/** Jemné rýhy kartáčovaného kovu pro drsnost povrchu. */
export function brushedTexture(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const random = seeded(9);
  for (let y = 0; y < 256; y++) {
    const tone = 120 + random() * 110;
    ctx.fillStyle = `rgb(${tone}, ${tone}, ${tone})`;
    ctx.fillRect(0, y, 256, 1);
  }
  const texture = new CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = RepeatWrapping;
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
  for (let i = 0; i < 90; i++) {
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
