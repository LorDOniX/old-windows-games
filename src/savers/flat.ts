import { between, flatSaver, pick, type SaverFactory } from './saver';

export const blank: SaverFactory = flatSaver(() => () => {});

const WINDOW_COLORS = ['#ff4b3e', '#5ad24b', '#3f8cff', '#ffd23e', '#ff7de0', '#4be3e3', '#ffffff'];

/** Létající okna: barevná okénka vylétají ze středu a zvětšují se. */
export const flyingWindows: SaverFactory = flatSaver((ctx, width, height) => {
  const scale = Math.max(width, height);
  const spawn = (z: number) => ({
    x: between(-1, 1),
    y: between(-1, 1),
    z,
    tilt: between(-0.25, 0.25),
    color: pick(WINDOW_COLORS),
  });
  const windows = Array.from({ length: 34 }, () => spawn(between(0.1, 2)));
  return (dt) => {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, width, height);
    windows.sort((a, b) => b.z - a.z);
    windows.forEach((w, i) => {
      w.z -= dt * 0.42;
      const x = width / 2 + (w.x / w.z) * scale * 0.3;
      const y = height / 2 + (w.y / w.z) * scale * 0.3;
      const size = (0.016 * scale) / w.z;
      if (w.z < 0.06 || Math.abs(x - width / 2) > width / 2 + size * 2 || Math.abs(y - height / 2) > height / 2 + size * 2) {
        windows[i] = spawn(2);
        return;
      }
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(w.tilt);
      ctx.fillStyle = w.color;
      if (size < 3) ctx.fillRect(-size, -size, size * 2, size * 2);
      else drawWindow(ctx, size);
      ctx.restore();
    });
  };
});

/** Okno s křížem uprostřed a parapetem. */
function drawWindow(ctx: CanvasRenderingContext2D, size: number): void {
  const pane = size * 0.84;
  const gap = size * 0.12;
  for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
    ctx.fillRect(sx > 0 ? gap : -gap - pane, sy > 0 ? gap : -gap - pane, pane, pane);
  }
  ctx.fillRect(-size * 1.2, size * 1.12, size * 2.4, size * 0.2);
}

export const starfield: SaverFactory = flatSaver((ctx, width, height) => {
  const scale = Math.max(width, height) * 0.5;
  const spawn = (z: number) => ({ x: between(-1, 1), y: between(-1, 1), z });
  const stars = Array.from({ length: 260 }, () => spawn(between(0.05, 1)));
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

/** Dva čtyřúhelníky s ozvěnou, rohy se odrážejí od okrajů. */
export const mystify: SaverFactory = flatSaver((ctx, width, height) => {
  const shapes = [0, 160].map((hue) => ({
    hue,
    corners: Array.from({ length: 4 }, () => bouncer(width, height, Math.max(width, height) * 0.26)),
    trail: [] as { points: [number, number][]; hue: number }[],
  }));
  const advance = everyStep((step) => {
    for (const shape of shapes) {
      for (const corner of shape.corners) bounce(corner, step, width, height);
      shape.hue += step * 16;
      shape.trail.push({ points: shape.corners.map((c) => [c.x, c.y]), hue: shape.hue });
      if (shape.trail.length > 28) shape.trail.shift();
    }
  });
  return (dt) => {
    advance(dt);
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, width, height);
    ctx.lineWidth = Math.max(1, width / 1100);
    for (const { trail } of shapes) {
      for (let i = trail.length - 1; i >= 0; i -= 4) {
        const { points, hue } = trail[i]!;
        ctx.beginPath();
        for (const [x, y] of points) ctx.lineTo(x, y);
        ctx.closePath();
        ctx.strokeStyle = `hsl(${hue} 95% 60%)`;
        ctx.stroke();
      }
    }
  };
});

/** Křivky a barvy: uzavřená křivka za sebou nechává duhovou stopu. */
export const curves: SaverFactory = flatSaver((ctx, width, height) => {
  const points = Array.from({ length: 6 }, () => bouncer(width, height, Math.max(width, height) * 0.2));
  let hue = between(0, 360);
  let age = 0;
  const middle = (a: Bouncer, b: Bouncer) => [(a.x + b.x) / 2, (a.y + b.y) / 2] as const;
  return everyStep((step) => {
    for (const p of points) bounce(p, step, width, height);
    hue += step * 40;
    age += step;
    // Stopa pomalu tmavne, jinak by obrazovka za chvíli zůstala plná.
    if (age > 0.1) {
      age = 0;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.045)';
      ctx.fillRect(0, 0, width, height);
    }
    ctx.beginPath();
    ctx.moveTo(...middle(points.at(-1)!, points[0]!));
    points.forEach((p, i) => ctx.quadraticCurveTo(p.x, p.y, ...middle(p, points[(i + 1) % points.length]!)));
    ctx.closePath();
    ctx.lineWidth = Math.max(1.5, width / 500);
    ctx.strokeStyle = `hsl(${hue} 100% 55%)`;
    ctx.stroke();
  });
});

/** Běžící text přes celou šířku, po každém přejezdu v jiné výšce a barvě. */
export const marquee: SaverFactory = (canvas, { text }) =>
  flatSaver((ctx, width, height) => {
    const size = Math.round(height * 0.16);
    ctx.font = `bold ${size}px Tahoma, 'Trebuchet MS', sans-serif`;
    ctx.textBaseline = 'middle';
    const length = ctx.measureText(text).width;
    let x = width;
    let y = height / 2;
    let hue = 55;
    return (dt) => {
      x -= dt * width * 0.17;
      if (x < -length) {
        x = width;
        y = between(size, height - size);
        hue = between(0, 360);
      }
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = `hsl(${hue} 100% 60%)`;
      ctx.fillText(text, x, y);
    };
  })(canvas);

