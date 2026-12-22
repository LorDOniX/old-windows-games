/** Směry po směru hodinových ručiček: sever, východ, jih, západ. */
export const STEPS = [
  { x: 0, y: -1 },
  { x: 1, y: 0 },
  { x: 0, y: 1 },
  { x: -1, y: 0 },
] as const;

export interface Cell {
  x: number;
  y: number;
}

export const turned = (direction: number, by: number): number => (direction + by + 4) % 4;

/** Dokonalé bludiště: mezi každými dvěma políčky vede právě jedna cesta. */
export class MazePlan {
  private readonly open: boolean[][];

  constructor(
    readonly size: number,
    random: () => number = Math.random,
  ) {
    this.open = Array.from({ length: size * size }, () => [false, false, false, false]);
    const visited = new Set([0]);
    const path: Cell[] = [{ x: 0, y: 0 }];
    while (path.length > 0) {
      const here = path.at(-1)!;
      const ways = [0, 1, 2, 3].filter((d) => {
        const to = this.beside(here, d);
        return this.inside(to) && !visited.has(this.index(to));
      });
      if (ways.length === 0) {
        path.pop();
        continue;
      }
      const direction = ways[Math.floor(random() * ways.length)]!;
      const to = this.beside(here, direction);
      this.open[this.index(here)]![direction] = true;
      this.open[this.index(to)]![turned(direction, 2)] = true;
      visited.add(this.index(to));
      path.push(to);
    }
  }

  isOpen(cell: Cell, direction: number): boolean {
    return this.open[this.index(cell)]![direction]!;
  }

  beside({ x, y }: Cell, direction: number): Cell {
    const step = STEPS[direction]!;
    return { x: x + step.x, y: y + step.y };
  }

  /** Kam dál podle pravidla levé ruky. */
  followLeftHand(cell: Cell, direction: number): number {
    return [-1, 0, 1, 2].map((by) => turned(direction, by)).find((d) => this.isOpen(cell, d)) ?? direction;
  }

  private inside({ x, y }: Cell): boolean {
    return x >= 0 && y >= 0 && x < this.size && y < this.size;
  }

  private index({ x, y }: Cell): number {
    return y * this.size + x;
  }
}
