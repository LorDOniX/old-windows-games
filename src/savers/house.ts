import { TAU, between, flatSaver, pick, type SaverFactory } from './saver';

type Ctx = CanvasRenderingContext2D;

/** Výška scény v jejích vlastních jednotkách, šířka se řídí obrazovkou. */
const HEIGHT = 900;
const GROUND = 770;
const WALL = '#2b2d45';
const WALL_DARK = '#212338';
const TRIM = '#454866';
const ROOF = '#171829';

interface Pane {
  x: number;
  y: number;
  w: number;
  h: number;
  arched: boolean;
  light: number;
  /** Kam světlo míří: 0 zhasnuto, 1 rozsvíceno. */
  target: number;
  nextChange: number;
  /** Co se občas mihne za oknem. */
  figure: 'person' | 'hand' | 'eyes' | null;
  figureStart: number;
}

/** Okna domu, souřadnice jsou od jeho středu. */
const PANES: readonly [x: number, y: number, w: number, h: number, arched: boolean][] = [
  [-255, 590, 62, 104, false], [-150, 590, 62, 104, false], [150, 590, 62, 104, false], [255, 590, 62, 104, false],
  [-255, 425, 58, 92, true], [-150, 425, 58, 92, true], [150, 425, 58, 92, true], [255, 425, 58, 92, true],
  [-205, 268, 50, 66, true], [205, 268, 50, 66, true],
  [0, 408, 78, 112, true], [0, 212, 56, 84, true],
];

/** Strašidelný dům v noci: rozsvěcí se okna, vrzají dveře, chodí kočka a létají netopýři. */
export const house: SaverFactory<'house'> = flatSaver((ctx, pixelWidth, pixelHeight, options) => {
  const scale = pixelHeight / HEIGHT;
  const width = pixelWidth / scale;
  const middle = width / 2;
  const moon = { x: middle + Math.min(430, width * 0.33), y: 165, r: 78 };
  const layer = (draw: (ctx: Ctx) => void) => {
    const canvas = document.createElement('canvas');
    canvas.width = pixelWidth;
    canvas.height = pixelHeight;
    const target = canvas.getContext('2d')!;
    target.scale(scale, scale);
    draw(target);
    return canvas;
  };
  const sky = layer((c) => drawSky(c, width, moon));
  const front = layer((c) => {
    drawHills(c, width);
    c.save();
    c.translate(middle, 0);
    drawHouse(c);
    c.restore();
    drawTree(c, middle - 445, GROUND + 25, 1.15, 7);
    drawTree(c, middle + 470, GROUND + 30, 0.95, 3);
    drawFence(c, width, middle);
  });
  const mist = layer((c) => drawMist(c, width));

  const clouds = Array.from({ length: 5 }, (_, i) => ({
    x: between(0, width),
    y: 70 + i * 48,
    speed: between(7, 16),
    puffs: Array.from({ length: 9 }, (_, p) => ({ dx: (p - 4) * 38, dy: between(-13, 13), r: between(24, 46) })),
  }));
  const panes: Pane[] = PANES.map(([x, y, w, h, arched]) => ({
    x, y, w, h, arched, light: 0, target: 0, nextChange: between(0.5, 22), figure: null, figureStart: 0,
  }));
  const bats = Array.from({ length: options.bats }, () => ({
    phase: between(0, TAU),
    reach: between(120, 520),
    height: between(110, 380),
    pace: between(0.25, 0.6) * pick([-1, 1]),
    size: between(9, 20),
  }));
  let door = 0;
  let nextDoor = between(5, 9);
  let doorStart = -1;
  let cat = { start: between(2, 5), direction: 1 };
  let ghost = { start: between(7, 14), x: 0 };
  let owlBlink = 3;
  let bolt = { start: between(8, 16), x: 0, path: [] as [number, number][] };

  const drawPane = (pane: Pane, dt: number, time: number) => {
    if (time > pane.nextChange) {
      pane.target = pane.target > 0 ? 0 : 1;
      pane.nextChange = time + (pane.target > 0 ? between(4, 12) : between(5, 18));
      if (pane.target > 0 && Math.random() < 0.55) {
        pane.figure = pick(['person', 'hand', 'eyes'] as const);
        pane.figureStart = time + between(1, 2.5);
      }
    }
    pane.light += (pane.target - pane.light) * Math.min(1, dt * 5);
    const { x, y, w, h } = pane;
    ctx.save();
    ctx.beginPath();
    windowPath(ctx, x, y, w, h, pane.arched);
    ctx.clip();
    ctx.fillStyle = '#0a0b16';
    ctx.fillRect(x - w, y - h, w * 2, h * 2);
    if (pane.light > 0.02) {
      const flicker = 0.86 + 0.14 * Math.sin(time * 11 + x) * Math.sin(time * 7.3 + y);
      ctx.globalAlpha = pane.light * flicker;
      const glow = ctx.createRadialGradient(x, y + h * 0.2, 4, x, y, h);
      glow.addColorStop(0, '#ffe08a');
      glow.addColorStop(1, '#c9661a');
      ctx.fillStyle = glow;
      ctx.fillRect(x - w, y - h, w * 2, h * 2);
      ctx.globalAlpha = 1;
    }
    if (pane.figure) {
      const t = (time - pane.figureStart) / 3.4;
      if (t > 1) pane.figure = null;
      else if (t > 0) drawFigure(ctx, pane, t);
    }
    ctx.restore();
    ctx.strokeStyle = TRIM;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x, y - h / 2);
    ctx.lineTo(x, y + h / 2);
    ctx.moveTo(x - w / 2, y);
    ctx.lineTo(x + w / 2, y);
    ctx.stroke();
    if (pane.light > 0.05) {
      ctx.globalCompositeOperation = 'lighter';
      const halo = ctx.createRadialGradient(x, y, w * 0.3, x, y, h * 1.25);
      halo.addColorStop(0, `rgba(255, 170, 60, ${0.2 * pane.light})`);
      halo.addColorStop(1, 'rgba(255, 150, 40, 0)');
      ctx.fillStyle = halo;
      ctx.fillRect(x - h * 1.3, y - h * 1.3, h * 2.6, h * 2.6);
      ctx.globalCompositeOperation = 'source-over';
    }
  };

  const drawDoor = (dt: number, time: number) => {
    if (doorStart < 0 && time > nextDoor) doorStart = time;
    const t = doorStart < 0 ? 0 : (time - doorStart) / 7;
    // Vrzavě se otevře, chvíli zůstane a pak se přibouchne.
    const target = t <= 0 || t > 0.8 ? 0 : Math.min(1, t / 0.45);
    door += (target - door) * Math.min(1, dt * (target < door ? 16 : 6));
    if (t > 1) {
      doorStart = -1;
      nextDoor = time + between(9, 18);
    }
    const [left, top, w, h] = [-37, 588, 74, 142];
    ctx.fillStyle = '#07070f';
    ctx.fillRect(left, top, w, h);
    if (door > 0.02) {
      ctx.fillStyle = `rgba(150, 255, 150, ${0.34 * door})`;
      ctx.fillRect(left, top, w, h);
      const blink = Math.sin(time * 2.1) > -0.93;
      if (door > 0.55 && blink) {
        ctx.fillStyle = '#ffec5c';
        for (const x of [-9, 11]) {
          ctx.beginPath();
          ctx.ellipse(x, top + 48, 5, 7, 0, 0, TAU);
          ctx.fill();
        }
      }
      ctx.globalCompositeOperation = 'lighter';
      const spill = ctx.createLinearGradient(0, top + h, 0, top + h + 85);
      spill.addColorStop(0, `rgba(110, 230, 110, ${0.3 * door})`);
      spill.addColorStop(1, 'rgba(110, 230, 110, 0)');
      ctx.fillStyle = spill;
      ctx.beginPath();
      ctx.moveTo(left, top + h);
      ctx.lineTo(left + w, top + h);
      ctx.lineTo(left + w + 45, top + h + 85);
      ctx.lineTo(left - 45, top + h + 85);
      ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
    }
    // Křídlo otočené v pantech vlevo se z průčelí zužuje a bližší hrana roste.
    const open = door * 1.25;
    const edge = left + w * Math.cos(open);
    const grown = 13 * Math.sin(open);
    ctx.fillStyle = '#4a2b20';
    ctx.beginPath();
    ctx.moveTo(left, top);
    ctx.lineTo(edge, top - grown);
    ctx.lineTo(edge, top + h + grown);
    ctx.lineTo(left, top + h);
    ctx.fill();
    ctx.strokeStyle = '#2d1811';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#d2a640';
    ctx.beginPath();
    ctx.arc(left + (edge - left) * 0.84, top + h * 0.54, 4, 0, TAU);
    ctx.fill();
  };

  const drawBolt = (time: number) => {
    const t = time - bolt.start;
    if (t < 0) return 0;
    if (bolt.path.length === 0) {
      let x = between(0.1, 0.9) * width;
      for (let y = 0; y < 560; y += 38) bolt.path.push([(x += between(-26, 26)), y]);
    }
    if (t > 1.3) {
      bolt = { start: time + between(12, 26), x: 0, path: [] };
      return 0;
    }
    // Jediné pozvolna hasnoucí zablesknutí, žádné rychlé blikání.
    const light = Math.exp(-t * 4.5) * Math.min(1, t * 14);
    ctx.fillStyle = `rgba(150, 165, 230, ${0.3 * light})`;
    ctx.fillRect(0, 0, width, HEIGHT);
    ctx.strokeStyle = `rgba(225, 230, 255, ${light})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (const [x, y] of bolt.path) ctx.lineTo(x, y);
    ctx.stroke();
    return light;
  };

  const drawCat = (time: number) => {
    const t = time - cat.start;
    if (t < 0) return;
    // Jde po plotě zleva doprava nebo zpátky, uprostřed cesty se na chvíli posadí.
    const pause = 4;
    const half = (width / 2 + 60) / 85;
    const walking = t < half || t > half + pause;
    const walked = t < half ? t : Math.max(half, t - pause);
    const x = cat.direction > 0 ? walked * 85 - 60 : width + 60 - walked * 85;
    ctx.save();
    ctx.translate(x + (cat.direction > 0 ? -1 : 1) * 120, 723);
    ctx.scale(cat.direction * 1.15, 1.15);
    if (walking) walkingCat(ctx, t);
    else sittingCat(ctx, t);
    ctx.restore();
    if (walked > half * 2 + 3) cat = { start: time + between(5, 12), direction: -cat.direction };
  };

  return (dt, time) => {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(sky, 0, 0);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    for (const cloud of clouds) {
      cloud.x += cloud.speed * dt;
      if (cloud.x > width + 240) cloud.x = -240;
      ctx.fillStyle = 'rgba(44, 48, 86, 0.34)';
      for (const { dx, dy, r } of cloud.puffs) {
        ctx.beginPath();
        ctx.ellipse(cloud.x + dx, cloud.y + dy, r * 1.5, r * 0.62, 0, 0, TAU);
        ctx.fill();
      }
    }
    const flash = options.storm ? drawBolt(time) : 0;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(front, 0, 0);
    ctx.setTransform(scale, 0, 0, scale, middle * scale, 0);
    for (const pane of panes) drawPane(pane, dt, time);
    drawDoor(dt, time);
    if (options.ghost) {
      const t = (time - ghost.start) / 11;
      if (t > 1) ghost = { start: time + between(10, 22), x: between(-240, 240) };
      else if (t > 0) drawGhost(ctx, ghost.x + 70 * Math.sin(t * 7), 330 - 250 * t, Math.sin(t * Math.PI), time);
    }
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    if (time > owlBlink + 0.22) owlBlink = time + between(2, 6);
    drawOwl(ctx, middle - 362, 485, time > owlBlink, Math.sin(time * 0.35) > 0.4);
    drawCat(time);
    for (const { phase, reach, height, pace, size } of bats) {
      const a = time * pace + phase;
      const y = height + Math.sin(a * 2.3) * 60;
      drawBat(ctx, middle + Math.cos(a) * reach + Math.sin(a * 3.1) * 40, y, size, Math.sin(time * 13 + phase * 5));
    }
    ctx.globalAlpha = 0.8;
    const shift = (time * 14) % width;
    for (const x of [-shift, width - shift]) ctx.drawImage(mist, x, 0, width, HEIGHT);
    ctx.globalAlpha = 1;
    if (flash > 0.01) {
      ctx.fillStyle = `rgba(170, 185, 255, ${0.1 * flash})`;
      ctx.fillRect(0, 0, width, HEIGHT);
    }
  };
});

function windowPath(ctx: Ctx, x: number, y: number, w: number, h: number, arched: boolean): void {
  if (arched) ctx.roundRect(x - w / 2, y - h / 2, w, h, [w / 2, w / 2, 0, 0]);
  else ctx.rect(x - w / 2, y - h / 2, w, h);
}

function drawSky(ctx: Ctx, width: number, moon: { x: number; y: number; r: number }): void {
  const night = ctx.createLinearGradient(0, 0, 0, HEIGHT);
  night.addColorStop(0, '#070818');
  night.addColorStop(0.6, '#1d1f47');
  night.addColorStop(1, '#453a63');
  ctx.fillStyle = night;
  ctx.fillRect(0, 0, width, HEIGHT);
  for (let i = 0; i < 170; i++) {
    ctx.fillStyle = `rgba(255, 255, 255, ${between(0.2, 0.9)})`;
    const size = between(0.8, 2.4);
    ctx.fillRect(between(0, width), between(0, 520), size, size);
  }
  const halo = ctx.createRadialGradient(moon.x, moon.y, moon.r * 0.8, moon.x, moon.y, moon.r * 3.6);
  halo.addColorStop(0, 'rgba(235, 230, 190, 0.42)');
  halo.addColorStop(1, 'rgba(235, 230, 190, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(moon.x - 300, moon.y - 300, 600, 600);
  ctx.save();
  ctx.beginPath();
  ctx.arc(moon.x, moon.y, moon.r, 0, TAU);
  ctx.fillStyle = '#ece7c8';
  ctx.fill();
  ctx.clip();
  for (const [dx, dy, r] of [[-28, -20, 21], [20, -36, 12], [30, 20, 25], [-16, 32, 15], [-52, 14, 10], [4, 4, 9]] as const) {
    ctx.fillStyle = 'rgba(150, 146, 122, 0.4)';
    ctx.beginPath();
    ctx.arc(moon.x + dx, moon.y + dy, r, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(250, 246, 220, 0.35)';
    ctx.beginPath();
    ctx.arc(moon.x + dx + 3, moon.y + dy + 3, r * 0.8, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

function drawHills(ctx: Ctx, width: number): void {
  for (const [color, y, sway, waves] of [['#191a38', 640, 48, 1.6], ['#10112a', GROUND - 14, 17, 1.1]] as const) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, HEIGHT);
    for (let x = 0; x <= width + 20; x += 20) ctx.lineTo(x, y + sway * Math.sin((x / width) * TAU * waves + 1.2));
    ctx.lineTo(width + 20, HEIGHT);
    ctx.fill();
  }
  // Cesta ke dveřím.
  const path = ctx.createLinearGradient(0, GROUND - 30, 0, HEIGHT);
  path.addColorStop(0, '#2a2b4a');
  path.addColorStop(1, '#3a3a5c');
  ctx.fillStyle = path;
  ctx.beginPath();
  ctx.moveTo(width / 2 - 38, 762);
  ctx.bezierCurveTo(width / 2 - 60, 810, width / 2 - 30, 850, width / 2 - 130, HEIGHT);
  ctx.lineTo(width / 2 + 110, HEIGHT);
  ctx.bezierCurveTo(width / 2 + 60, 850, width / 2 + 50, 810, width / 2 + 38, 762);
  ctx.fill();
}

function polygon(ctx: Ctx, color: string, points: readonly (readonly [number, number])[]): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  for (const [x, y] of points) ctx.lineTo(x, y);
  ctx.closePath();
  ctx.fill();
}

/** Dům se kreslí kolem svislé osy x = 0. */
function drawHouse(ctx: Ctx): void {
  ctx.fillStyle = WALL;
  ctx.fillRect(-310, 345, 620, 425);
  // Prkna obložení.
  ctx.fillStyle = 'rgba(0, 0, 0, 0.17)';
  for (let y = 358; y < GROUND; y += 13) ctx.fillRect(-310, y, 620, 2);
  ctx.fillStyle = TRIM;
  ctx.fillRect(-316, 500, 632, 9);

  // Mansardová střecha s taškami, komíny za ní.
  for (const [x, y] of [[-190, 128], [165, 142]] as const) {
    ctx.fillStyle = '#33283a';
    ctx.fillRect(x, y, 42, 110);
    ctx.fillStyle = '#493a50';
    ctx.fillRect(x - 6, y - 9, 54, 14);
  }
  polygon(ctx, ROOF, [[-338, 350], [-282, 204], [282, 204], [338, 350]]);
  ctx.save();
  ctx.clip();
  ctx.strokeStyle = 'rgba(105, 110, 160, 0.24)';
  ctx.lineWidth = 2;
  for (let row = 0; row < 8; row++) {
    for (let x = -350 + (row % 2) * 15; x < 350; x += 30) {
      ctx.beginPath();
      ctx.arc(x, 204 + row * 19, 15, 0, Math.PI);
      ctx.stroke();
    }
  }
  ctx.restore();
  ctx.fillStyle = TRIM;
  ctx.fillRect(-346, 345, 692, 13);
  ctx.fillRect(-288, 197, 576, 10);
  for (let x = -270; x <= 270; x += 30) if (Math.abs(x) > 80) ctx.fillRect(x - 1.5, 172, 3, 27);
  ctx.fillRect(-276, 180, 190, 3);
  ctx.fillRect(86, 180, 190, 3);

  // Věž uprostřed.
  ctx.fillStyle = WALL_DARK;
  ctx.fillRect(-78, 140, 156, 630);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.2)';
  for (let y = 152; y < 560; y += 13) ctx.fillRect(-78, y, 156, 2);
  ctx.fillStyle = TRIM;
  for (const y of [138, 300, 505]) ctx.fillRect(-86, y, 172, 11);
  polygon(ctx, ROOF, [[-98, 140], [-34, 24], [34, 24], [98, 140]]);
  ctx.fillStyle = TRIM;
  ctx.fillRect(-38, 18, 76, 8);
  ctx.fillRect(-1.5, -14, 3, 34);
  // Korouhvička.
  polygon(ctx, TRIM, [[-24, -4], [8, -4], [8, -10], [24, -2], [8, 6], [8, 0], [-24, 0]]);

  // Vikýře.
  for (const x of [-205, 205]) {
    polygon(ctx, WALL_DARK, [[x - 40, 312], [x - 40, 238], [x, 206], [x + 40, 238], [x + 40, 312]]);
    polygon(ctx, TRIM, [[x - 52, 246], [x, 200], [x + 52, 246], [x + 52, 236], [x, 188], [x - 52, 236]]);
  }

  // Rámy oken, některé okenice visí nakřivo.
  PANES.forEach(([x, y, w, h, arched], i) => {
    ctx.fillStyle = TRIM;
    ctx.beginPath();
    windowPath(ctx, x, y, w + 14, h + 14, arched);
    ctx.fill();
    ctx.fillRect(x - w / 2 - 12, y + h / 2 + 4, w + 24, 8);
    if (i >= 8) return;
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(x + side * (w / 2 + 8), y - h / 2);
      if (i === 2 && side > 0) ctx.rotate(0.16);
      if (i === 5 && side < 0) ctx.rotate(-0.13);
      ctx.fillStyle = '#3a2338';
      ctx.fillRect(side > 0 ? 0 : -17, 0, 17, h);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
      for (let s = 7; s < h - 4; s += 8) ctx.fillRect(side > 0 ? 3 : -14, s, 11, 3);
      ctx.restore();
    }
  });

  // Veranda se sloupy a schody.
  polygon(ctx, ROOF, [[-122, 572], [-92, 538], [92, 538], [122, 572]]);
  ctx.fillStyle = TRIM;
  ctx.fillRect(-126, 570, 252, 10);
  for (const x of [-106, -62, 52, 96]) ctx.fillRect(x, 580, 10, 152);
  ctx.fillRect(-46, 580, 92, 8);
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = i % 2 ? '#383a58' : '#43466a';
    ctx.fillRect(-64 - i * 13, 730 + i * 11, 128 + i * 26, 11);
  }
}

/** Holý strom z náhodných větví; `seed` drží jeho tvar při každém kreslení stejný. */
function drawTree(ctx: Ctx, x: number, y: number, size: number, seed: number): void {
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  ctx.strokeStyle = '#090a17';
  ctx.lineCap = 'round';
  const branch = (bx: number, by: number, angle: number, length: number, thickness: number) => {
    const [ex, ey] = [bx + Math.cos(angle) * length, by + Math.sin(angle) * length];
    const bend = (random() - 0.5) * length * 0.35;
    ctx.lineWidth = thickness;
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.quadraticCurveTo((bx + ex) / 2 - Math.sin(angle) * bend, (by + ey) / 2 + Math.cos(angle) * bend, ex, ey);
    ctx.stroke();
    if (thickness < 1.4) return;
    const count = thickness > 14 ? 3 : 2;
    for (let i = 0; i < count; i++) {
      const spread = (i - (count - 1) / 2) * 0.85 + (random() - 0.5) * 0.5;
      branch(ex, ey, angle + spread, length * (0.66 + random() * 0.18), thickness * 0.63);
    }
  };
  branch(x, y, -Math.PI / 2 + 0.06, 150 * size, 32 * size);
  // Větev pro sovu.
  if (size > 1) branch(x + 4, y - 285, -0.12, 92, 9);
}

function drawFence(ctx: Ctx, width: number, middle: number): void {
  ctx.fillStyle = '#0a0b1a';
  for (const y of [745, 795]) {
    ctx.fillRect(0, y, middle - 125, 7);
    ctx.fillRect(middle + 125, y, width, 7);
  }
  for (let x = (middle - 125) % 25; x < width; x += 25) {
    if (Math.abs(x - middle) < 120) continue;
    polygon(ctx, '#0a0b1a', [[x - 4, 835], [x - 4, 735], [x, 723], [x + 4, 735], [x + 4, 835]]);
  }
  for (const side of [-1, 1]) {
    const x = middle + side * 125;
    ctx.fillStyle = '#23243c';
    ctx.fillRect(x - 15, 705, 30, 140);
    ctx.fillStyle = '#34365a';
    ctx.fillRect(x - 20, 697, 40, 11);
  }
  const ground = ctx.createLinearGradient(0, 820, 0, HEIGHT);
  ground.addColorStop(0, 'rgba(8, 9, 22, 0)');
  ground.addColorStop(1, 'rgba(8, 9, 22, 0.8)');
  ctx.fillStyle = ground;
  ctx.fillRect(0, 820, width, 80);
  // Náhrobky u cesty.
  for (const [dx, tilt] of [[-330, -0.07], [-235, 0.05], [255, 0.09], [350, -0.04]] as const) {
    ctx.save();
    ctx.translate(middle + dx, 868);
    ctx.rotate(tilt);
    ctx.fillStyle = '#3b3d5c';
    ctx.beginPath();
    ctx.roundRect(-20, -58, 40, 62, [20, 20, 0, 0]);
    ctx.fill();
    ctx.fillStyle = '#22243c';
    ctx.fillRect(-2.5, -46, 5, 24);
    ctx.fillRect(-9, -39, 18, 5);
    ctx.restore();
  }
}

/** Pás mlhy, který na sebe na krajích navazuje. */
function drawMist(ctx: Ctx, width: number): void {
  for (let i = 0; i < 26; i++) {
    const [x, y, r] = [between(0, width), between(790, 890), between(80, 190)];
    for (const wrap of [-width, 0, width]) {
      ctx.save();
      ctx.translate(x + wrap, y);
      ctx.scale(1, 0.2);
      const puff = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
      puff.addColorStop(0, 'rgba(150, 155, 205, 0.17)');
      puff.addColorStop(1, 'rgba(150, 155, 205, 0)');
      ctx.fillStyle = puff;
      ctx.fillRect(-r, -r, r * 2, r * 2);
      ctx.restore();
    }
  }
}

function drawFigure(ctx: Ctx, { x, y, w, h, figure }: Pane, t: number): void {
  ctx.fillStyle = '#120c14';
  if (figure === 'person') {
    const px = x + (t - 0.5) * w * 2.2;
    ctx.beginPath();
    ctx.arc(px, y - h * 0.08, w * 0.17, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(px, y + h * 0.48, w * 0.3, h * 0.42, 0, 0, TAU);
    ctx.fill();
  } else if (figure === 'hand') {
    const rise = Math.sin(t * Math.PI);
    const top = y + h / 2 - rise * h * 0.5;
    ctx.fillRect(x - w * 0.1, top, w * 0.2, h);
    ctx.beginPath();
    ctx.arc(x, top, w * 0.16, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#120c14';
    ctx.lineWidth = w * 0.07;
    for (let i = -2; i <= 2; i++) {
      const angle = -Math.PI / 2 + i * 0.38 + 0.1 * Math.sin(t * 26 + i);
      ctx.beginPath();
      ctx.moveTo(x, top);
      ctx.lineTo(x + Math.cos(angle) * w * 0.36, top + Math.sin(angle) * w * 0.36);
      ctx.stroke();
    }
  } else {
    if (Math.sin(t * 19) < -0.9) return;
    const size = w * 0.085;
    for (const dx of [-w * 0.16, w * 0.16]) {
      ctx.fillStyle = '#120c14';
      ctx.beginPath();
      ctx.arc(x + dx, y, size * 1.9, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#ff4a2a';
      ctx.beginPath();
      ctx.arc(x + dx, y, size, 0, TAU);
      ctx.fill();
    }
  }
}

function drawBat(ctx: Ctx, x: number, y: number, size: number, flap: number): void {
  ctx.fillStyle = '#05050c';
  ctx.beginPath();
  ctx.ellipse(x, y, size * 0.26, size * 0.5, 0, 0, TAU);
  ctx.fill();
  for (const side of [-1, 1]) {
    const at = (dx: number, dy: number) => [x + side * dx * size, y + dy * size] as const;
    const tip = -0.75 * flap;
    ctx.beginPath();
    ctx.moveTo(...at(0, -0.3));
    ctx.quadraticCurveTo(...at(0.9, -0.75 + tip * 0.6), ...at(1.9, tip));
    ctx.quadraticCurveTo(...at(1.35, 0.12 + tip * 0.5), ...at(1.15, 0.5 + tip * 0.4));
    ctx.quadraticCurveTo(...at(0.85, 0.12), ...at(0.55, 0.5));
    ctx.quadraticCurveTo(...at(0.3, 0.15), ...at(0, 0.35));
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(...at(0.03, -0.4));
    ctx.lineTo(...at(0.2, -0.85));
    ctx.lineTo(...at(0.26, -0.3));
    ctx.fill();
  }
}

function drawOwl(ctx: Ctx, x: number, y: number, blinking: boolean, looking: boolean): void {
  ctx.fillStyle = '#4b3a33';
  ctx.beginPath();
  ctx.ellipse(x, y - 26, 17, 27, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#6b564a';
  ctx.beginPath();
  ctx.ellipse(x, y - 18, 10, 17, 0, 0, TAU);
  ctx.fill();
  polygon(ctx, '#4b3a33', [[x - 17, y - 58], [x - 13, y - 40], [x + 13, y - 40], [x + 17, y - 58], [x + 5, y - 50], [x - 5, y - 50]]);
  const shift = looking ? 5 : 0;
  for (const dx of [-7, 7]) {
    ctx.fillStyle = blinking ? '#3a2c26' : '#ffcf3a';
    ctx.beginPath();
    ctx.arc(x + dx + shift, y - 39, 6.2, 0, TAU);
    ctx.fill();
    if (blinking) continue;
    ctx.fillStyle = '#0b0708';
    ctx.beginPath();
    ctx.arc(x + dx + shift * 1.3, y - 39, 3, 0, TAU);
    ctx.fill();
  }
  polygon(ctx, '#d58a2a', [[x - 3 + shift, y - 35], [x + 3 + shift, y - 35], [x + shift, y - 28]]);
}

/** Kočka z profilu, hlavou doprava; nula je místo, kde stojí tlapky. */
function walkingCat(ctx: Ctx, time: number): void {
  ctx.fillStyle = ctx.strokeStyle = '#06060d';
  ctx.lineCap = 'round';
  ctx.lineWidth = 6;
  for (const [x, phase] of [[-20, 0], [-14, Math.PI], [16, Math.PI * 0.5], [22, Math.PI * 1.5]] as const) {
    const swing = Math.sin(time * 7 + phase);
    ctx.beginPath();
    ctx.moveTo(x, -20);
    ctx.quadraticCurveTo(x + swing * 4, -10, x + swing * 9, -2 - Math.max(0, Math.cos(time * 7 + phase)) * 4);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.ellipse(0, -26, 30, 11, 0, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-27, -28);
  ctx.bezierCurveTo(-44, -34, -40, -56 + 4 * Math.sin(time * 3), -54, -60 + 6 * Math.sin(time * 3));
  ctx.stroke();
  catHead(ctx, 34, -37);
}

function sittingCat(ctx: Ctx, time: number): void {
  ctx.fillStyle = ctx.strokeStyle = '#06060d';
  ctx.beginPath();
  ctx.ellipse(0, -19, 15, 21, 0, 0, TAU);
  ctx.fill();
  ctx.lineCap = 'round';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(-10, -4);
  ctx.bezierCurveTo(-30, 0, -34, 14, -30 + 7 * Math.sin(time * 2.4), 26);
  ctx.stroke();
  catHead(ctx, 4, -46);
}

function catHead(ctx: Ctx, x: number, y: number): void {
  ctx.beginPath();
  ctx.arc(x, y, 11.5, 0, TAU);
  ctx.fill();
  polygon(ctx, '#06060d', [[x - 11, y - 4], [x - 9, y - 20], [x - 1, y - 10]]);
  polygon(ctx, '#06060d', [[x + 11, y - 4], [x + 9, y - 20], [x + 1, y - 10]]);
  ctx.fillStyle = '#b9ff5a';
  for (const dx of [-4.5, 4.5]) {
    ctx.beginPath();
    ctx.ellipse(x + dx, y - 1, 2.6, 3.2, 0, 0, TAU);
    ctx.fill();
  }
}

function drawGhost(ctx: Ctx, x: number, y: number, strength: number, time: number): void {
  ctx.save();
  ctx.globalAlpha = 0.6 * strength;
  ctx.translate(x, y);
  const body = ctx.createLinearGradient(0, -45, 0, 60);
  body.addColorStop(0, '#f2f6ff');
  body.addColorStop(1, 'rgba(200, 215, 255, 0.05)');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(0, -18, 27, Math.PI, 0);
  for (let i = 0; i <= 6; i++) ctx.lineTo(27 - i * 9, 46 + (i % 2 ? 13 : 0) + 5 * Math.sin(time * 4 + i));
  ctx.fill();
  ctx.fillStyle = '#1a1c38';
  for (const [dx, dy, rx, ry] of [[-9, -20, 4.5, 7], [9, -20, 4.5, 7], [0, -3, 5, 8 + 2 * Math.sin(time * 2)]] as const) {
    ctx.beginPath();
    ctx.ellipse(dx, dy, rx, ry, 0, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}
