import { TAU, between, flatSaver, pick, type SaverFactory } from './saver';

export const blank: SaverFactory<'blank'> = flatSaver(() => () => {});

const WINDOW_COLORS = ['#ff4b3e', '#5ad24b', '#3f8cff', '#ffd23e', '#ff7de0', '#4be3e3', '#ffffff'];

interface FlyingWindow {
  x: number;
  y: number;
  z: number;
  /** Posun vlnění, aby se okna nevlnila naráz. */
  phase: number;
  color: string;
}

/** Létající okna: vlající okna v plných barvách vylétají ze středu a táhnou za sebou stopu. */
export const flyingWindows: SaverFactory<'windows'> = flatSaver((ctx, width, height, { count }) => {
  const reach = Math.max(width, height) * 0.3;
  const spawn = (z: number): FlyingWindow => ({
    x: between(-1, 1),
    y: between(-1, 1),
    z,
    phase: between(0, TAU),
    color: pick(WINDOW_COLORS),
  });
  const windows = Array.from({ length: count }, () => spawn(between(0.1, 2)));

  const draw = (w: FlyingWindow, z: number, time: number) => {
    const size = (0.075 * reach) / z;
    ctx.save();
    ctx.translate(width / 2 + (w.x / z) * reach, height / 2 + (w.y / z) * reach);
    ctx.fillStyle = w.color;
    // Z dálky je okno jen barevný bod.
    if (size < 3) ctx.fillRect(-size, -size, size * 2, size * 2);
    else drawWindow(ctx, size, time * 5 + w.phase);
    ctx.restore();
  };

  return (dt, time) => {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, width, height);
    windows.sort((a, b) => b.z - a.z);
    windows.forEach((w, i) => {
      w.z -= dt * 0.42;
      const margin = 0.2 * reach;
      const outside =
        (Math.abs(w.x) * reach - margin) / w.z > width / 2 || (Math.abs(w.y) * reach - margin) / w.z > height / 2;
      if (w.z < 0.06 || outside) {
        windows[i] = spawn(2);
        return;
      }
      for (const [behind, light] of TRAIL) {
        ctx.globalAlpha = light;
        draw(w, w.z * behind, time - (behind - 1));
      }
      ctx.globalAlpha = 1;
      draw(w, w.z, time);
    });
  };
});

/** Stopa: o kolik dál od diváka zůstává a jak je tmavá. */
const TRAIL = [[1.42, 0.1], [1.27, 0.18], [1.13, 0.3]] as const;

/** Okno s obloukem nahoře a parapetem, které vlaje jako látka ve větru. */
function drawWindow(ctx: CanvasRenderingContext2D, size: number, phase: number): void {
  const wave = (x: number) => 0.13 * Math.sin(x * 2.3 - phase);
  const shape = (left: number, right: number, top: (x: number) => number, bottom: number) => {
    const steps = 8;
    const at = (i: number) => left + ((right - left) * i) / steps;
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) ctx.lineTo(at(i) * size, (top(at(i)) + wave(at(i))) * size);
    for (let i = steps; i >= 0; i--) ctx.lineTo(at(i) * size, (bottom + wave(at(i))) * size);
    ctx.fill();
  };
  const arch = (x: number) => -0.75 - 0.5 * Math.sqrt(1 - x * x);
  for (const [left, right] of [[-0.95, -0.07], [0.07, 0.95]] as const) {
    shape(left, right, arch, -0.09);
    shape(left, right, () => 0.09, 0.9);
  }
  shape(-1.15, 1.15, () => 1.02, 1.2);
}

export const starfield: SaverFactory<'starfield'> = flatSaver((ctx, width, height, { count }) => {
  const scale = Math.max(width, height) * 0.5;
  const spawn = (z: number) => ({ x: between(-1, 1), y: between(-1, 1), z });
  const stars = Array.from({ length: count }, () => spawn(between(0.05, 1)));
  return (dt) => {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, width, height);
    stars.forEach((s, i) => {
      s.z -= dt * 0.22;
      const x = width / 2 + (s.x / s.z) * scale;
      const y = height / 2 + (s.y / s.z) * scale;
      if (s.z < 0.02 || x < 0 || x > width || y < 0 || y > height) {
        stars[i] = spawn(1);
        return;
      }
      const light = Math.round(255 * Math.min(1, 1.25 - s.z));
      const size = Math.max(1, (0.0035 * scale) / (s.z + 0.12));
      ctx.fillStyle = `rgb(${light}, ${light}, ${light})`;
      ctx.fillRect(x, y, size, size);
    });
  };
});

interface Bouncer {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

const bouncer = (width: number, height: number, speed: number): Bouncer => ({
  x: between(0, width),
  y: between(0, height),
  vx: between(0.5, 1) * speed * pick([-1, 1]),
  vy: between(0.5, 1) * speed * pick([-1, 1]),
});

function bounce(b: Bouncer, dt: number, width: number, height: number): void {
  b.x += b.vx * dt;
  b.y += b.vy * dt;
  if (b.x < 0 || b.x > width) b.vx = Math.abs(b.vx) * (b.x < 0 ? 1 : -1);
  if (b.y < 0 || b.y > height) b.vy = Math.abs(b.vy) * (b.y < 0 ? 1 : -1);
}

const TRAIL_STEP = 1 / 30;

/** Zavolá `add` po pevných krocích, aby hustota stopy nezávisela na snímkové frekvenci. */
function everyStep(add: (step: number) => void): (dt: number) => void {
  let pending = 0;
  return (dt) => {
    pending = Math.min(pending + dt, 0.25);
    for (; pending >= TRAIL_STEP; pending -= TRAIL_STEP) add(TRAIL_STEP);
  };
}

/** O kolik kroků se liší sousední čáry ozvěny. */
const ECHO = 4;

/** Mnohoúhelníky s ozvěnou, rohy se odrážejí od okrajů. */
export const mystify: SaverFactory<'mystify'> = flatSaver((ctx, width, height, options) => {
  const shapes = Array.from({ length: options.count }, (_, i) => ({
    hue: i * 160,
    corners: Array.from({ length: options.corners }, () => bouncer(width, height, Math.max(width, height) * 0.26)),
    trail: [] as { points: [number, number][]; hue: number }[],
  }));
  const advance = everyStep((step) => {
    for (const shape of shapes) {
      for (const corner of shape.corners) bounce(corner, step, width, height);
      shape.hue += step * 16;
      shape.trail.push({ points: shape.corners.map((c) => [c.x, c.y]), hue: shape.hue });
      if (shape.trail.length > options.lines * ECHO) shape.trail.shift();
    }
  });
  return (dt) => {
    advance(dt);
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, width, height);
    ctx.lineWidth = Math.max(1, width / 1100);
    for (const { trail } of shapes) {
      for (let i = trail.length - 1; i >= 0; i -= ECHO) {
        const { points, hue } = trail[i]!;
        ctx.beginPath();
        for (const [x, y] of points) ctx.lineTo(x, y);
        ctx.closePath();
        ctx.strokeStyle = options.colors === 'single' ? options.color : `hsl(${hue} 95% 60%)`;
        ctx.stroke();
      }
    }
  };
});

/** Bez pohasínání se obrazovka zaplní, proto se jednou za čas smaže. */
const CLEAR_SECONDS = 45;

/** Křivky a barvy: uzavřené křivky za sebou nechávají stopu. */
export const curves: SaverFactory<'curves'> = flatSaver((ctx, width, height, options) => {
  const shapes = Array.from({ length: options.count }, () =>
    Array.from({ length: options.bends }, () => bouncer(width, height, Math.max(width, height) * 0.2)),
  );
  let hue = between(0, 360);
  let age = 0;
  const middle = (a: Bouncer, b: Bouncer) => [(a.x + b.x) / 2, (a.y + b.y) / 2] as const;
  return everyStep((step) => {
    hue += step * 40;
    age += step;
    if (age > (options.fade ? 0.1 : CLEAR_SECONDS)) {
      age = 0;
      ctx.fillStyle = options.fade ? 'rgba(0, 0, 0, 0.045)' : '#000';
      ctx.fillRect(0, 0, width, height);
    }
    ctx.lineWidth = Math.max(1.5, width / 500);
    shapes.forEach((points, n) => {
      for (const p of points) bounce(p, step, width, height);
      ctx.beginPath();
      ctx.moveTo(...middle(points.at(-1)!, points[0]!));
      points.forEach((p, i) => ctx.quadraticCurveTo(p.x, p.y, ...middle(p, points[(i + 1) % points.length]!)));
      ctx.closePath();
      ctx.strokeStyle = options.colors === 'single' ? options.color : `hsl(${hue + n * 90} 100% 55%)`;
      ctx.stroke();
    });
  });
});

/** Běžící text přes celou šířku. */
export const marquee: SaverFactory<'marquee'> = flatSaver((ctx, width, height, options) => {
  const size = Math.round(height * 0.16);
  ctx.font = `bold ${size}px '${options.font}', sans-serif`;
  ctx.textBaseline = 'middle';
  const length = ctx.measureText(options.text).width;
  let x = width;
  let y = height / 2;
  let hue = 55;
  return (dt) => {
    x -= dt * width * 0.17;
    if (x < -length) {
      x = width;
      if (options.position === 'random') y = between(size, height - size);
      hue = between(0, 360);
    }
    ctx.fillStyle = options.background;
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = options.colors === 'single' ? options.color : `hsl(${hue} 100% 60%)`;
    ctx.fillText(options.text, x, y);
  };
});
