import { Path, Shape, Vector2 } from 'three';

const SIZE = 96;
const THRESHOLD = 128;
const TOLERANCE = 0.22;

/** Strany čtverečku: horní, pravá, dolní, levá. */
const [T, R, B, L] = [0, 1, 2, 3];

/**
 * Úsečky obrysu podle toho, které rohy čtverečku leží v písmu
 * (8 levý horní, 4 pravý horní, 2 pravý dolní, 1 levý dolní). Písmo je vždy po levé ruce.
 */
const SEGMENTS: readonly (readonly [number, number][])[] = [
  [], [[B, L]], [[R, B]], [[R, L]], [[T, R]], [[T, R], [B, L]], [[T, B]], [[T, L]],
  [[L, T]], [[B, T]], [[L, T], [R, B]], [[R, T]], [[L, R]], [[B, R]], [[L, B]], [],
];

/**
 * Převede text na tvary pro vytažení do prostoru. Obrys se obkreslí z plátna,
 * takže fungují všechna písma i znaky včetně češtiny. Výška písma je zhruba 1.
 */
export function textShapes(text: string, font: string): Shape[] {
  const loops = trace(text, font).map((loop) => simplify(loop));
  const outer = loops.filter((loop) => area(loop) > 0).map((points) => ({ points, shape: new Shape(points) }));
  for (const hole of loops.filter((loop) => area(loop) < 0)) {
    // Dírka patří nejmenšímu tvaru, který ji obsahuje.
    const owner = outer
      .filter(({ points }) => contains(points, hole[0]!))
      .sort((a, b) => Math.abs(area(a.points)) - Math.abs(area(b.points)))[0];
    owner?.shape.holes.push(new Path(hole));
  }
  return outer.map(({ shape }) => shape);
}

function trace(text: string, family: string): Vector2[][] {
  const canvas = document.createElement('canvas');
  const font = `bold ${SIZE}px '${family}', sans-serif`;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.font = font;
  const width = Math.ceil(ctx.measureText(text).width) + 12;
  const height = Math.ceil(SIZE * 1.5);
  canvas.width = width;
  canvas.height = height;
  ctx.font = font;
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 6, height / 2);
  const { data } = ctx.getImageData(0, 0, width, height);
  const alpha = (x: number, y: number) => data[(y * width + x) * 4 + 3]!;

  /** Bod na hraně mezi dvěma pixely, kde krytí projde polovinou. */
  const crossing = (x1: number, y1: number, x2: number, y2: number) => {
    const t = (THRESHOLD - alpha(x1, y1)) / (alpha(x2, y2) - alpha(x1, y1));
    return new Vector2((x1 + (x2 - x1) * t - width / 2) / SIZE, (height / 2 - y1 - (y2 - y1) * t) / SIZE);
  };
  const edge = (x: number, y: number, side: number) => {
    if (side === T) return { key: `h${x},${y}`, at: () => crossing(x, y, x + 1, y) };
    if (side === B) return { key: `h${x},${y + 1}`, at: () => crossing(x, y + 1, x + 1, y + 1) };
    if (side === L) return { key: `v${x},${y}`, at: () => crossing(x, y, x, y + 1) };
    return { key: `v${x + 1},${y}`, at: () => crossing(x + 1, y, x + 1, y + 1) };
  };

  const next = new Map<string, { key: string; point: Vector2 }>();
  for (let y = 0; y < height - 1; y++) {
    for (let x = 0; x < width - 1; x++) {
      const inside = [[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1]] as const;
      const index = inside.reduce((sum, [cx, cy]) => sum * 2 + (alpha(cx, cy) >= THRESHOLD ? 1 : 0), 0);
      for (const [from, to] of SEGMENTS[index]!) {
        const end = edge(x, y, to);
        next.set(edge(x, y, from).key, { key: end.key, point: end.at() });
      }
    }
  }

  const loops: Vector2[][] = [];
  for (let [start] = next.keys(); start !== undefined; [start] = next.keys()) {
    const loop: Vector2[] = [];
    for (let key = start; next.has(key); ) {
      const step = next.get(key)!;
      next.delete(key);
      loop.push(step.point);
      key = step.key;
    }
    if (loop.length > 3) loops.push(loop);
  }
  return loops;
}

/** Vynechá body, bez kterých se obrys skoro nezmění (Douglas–Peucker). */
function simplify(points: Vector2[]): Vector2[] {
  const keep = (from: number, to: number): Vector2[] => {
    const a = points[from]!;
    const b = points[to % points.length]!;
    let worst = 0;
    let at = -1;
    for (let i = from + 1; i < to; i++) {
      const d = distance(points[i]!, a, b);
      if (d > worst) [worst, at] = [d, i];
    }
    return worst * SIZE > TOLERANCE ? [...keep(from, at), ...keep(at, to)] : [a];
  };
  const half = Math.floor(points.length / 2);
  return [...keep(0, half), ...keep(half, points.length)];
}

function distance(p: Vector2, a: Vector2, b: Vector2): number {
  const length = a.distanceTo(b);
  if (length === 0) return p.distanceTo(a);
  return Math.abs((b.x - a.x) * (a.y - p.y) - (a.x - p.x) * (b.y - a.y)) / length;
}

function area(points: readonly Vector2[]): number {
  return points.reduce((sum, p, i) => sum + p.cross(points[(i + 1) % points.length]!), 0) / 2;
}

function contains(points: readonly Vector2[], { x, y }: Vector2): boolean {
  let inside = false;
  points.forEach((a, i) => {
    const b = points[(i + 1) % points.length]!;
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  });
  return inside;
}
