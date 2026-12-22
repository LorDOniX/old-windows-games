export interface Level {
  width: number;
  height: number;
  mines: number;
}

export type Mark = 'none' | 'flag' | 'question';

export interface Cell {
  mine: boolean;
  open: boolean;
  mark: Mark;
  /** Počet min v okolí. */
  near: number;
}

export type Status = 'ready' | 'playing' | 'won' | 'lost';

/** Pravidla Hledání min. Neví nic o vykreslování ani o čase. */
export class Minefield {
  readonly cells: Cell[];
  status: Status = 'ready';
  /** Miny, na které hráč šlápl. */
  readonly exploded = new Set<number>();

  constructor(
    readonly level: Level,
    private readonly random: () => number = Math.random,
  ) {
    this.cells = Array.from({ length: level.width * level.height }, () => ({
      mine: false,
      open: false,
      mark: 'none',
      near: 0,
    }));
  }

  get over(): boolean {
    return this.status === 'won' || this.status === 'lost';
  }

  /** Miny minus vlajky; když hráč vlajek rozdá moc, jde do záporu. */
  get minesLeft(): number {
    return this.level.mines - this.cells.filter((c) => c.mark === 'flag').length;
  }

  neighbours(index: number): number[] {
    const { width, height } = this.level;
    const x = index % width;
    const y = Math.floor(index / width);
    const result: number[] = [];
    for (let ny = Math.max(0, y - 1); ny <= Math.min(height - 1, y + 1); ny++) {
      for (let nx = Math.max(0, x - 1); nx <= Math.min(width - 1, x + 1); nx++) {
        if (nx !== x || ny !== y) result.push(ny * width + nx);
      }
    }
    return result;
  }

  /** Odkryje políčko. Miny se kladou až při prvním odkrytí, takže to nikdy nevybuchne. */
  open(index: number): boolean {
    const cell = this.cells[index]!;
    if (this.over || cell.open || cell.mark === 'flag') return false;
    if (this.status === 'ready') {
      this.layMines(this.pickMines(index));
      this.status = 'playing';
    }
    this.reveal([index]);
    return true;
  }

  /** Odkryje okolí čísla, kolem kterého už je správný počet vlajek. */
  chord(index: number): boolean {
    const cell = this.cells[index]!;
    if (this.over || !cell.open || cell.near === 0) return false;
    const around = this.neighbours(index);
    if (around.filter((i) => this.cells[i]!.mark === 'flag').length !== cell.near) return false;
    const targets = around.filter((i) => !this.cells[i]!.open && this.cells[i]!.mark !== 'flag');
    if (targets.length === 0) return false;
    this.reveal(targets);
    return true;
  }

  /** Vlajka → otazník → nic; bez otazníků jen vlajka → nic. */
  cycleMark(index: number, questions: boolean): boolean {
    const cell = this.cells[index]!;
    if (this.over || cell.open) return false;
    if (cell.mark === 'none') cell.mark = 'flag';
    else cell.mark = cell.mark === 'flag' && questions ? 'question' : 'none';
    return true;
  }

  layMines(mines: Iterable<number>): void {
    for (const mine of mines) {
      this.cells[mine]!.mine = true;
      for (const i of this.neighbours(mine)) this.cells[i]!.near++;
    }
  }

  private pickMines(safe: number): number[] {
    const free = this.cells.flatMap((_, i) => (i === safe ? [] : [i]));
    for (let i = 0; i < this.level.mines; i++) {
      const j = i + Math.floor(this.random() * (free.length - i));
      [free[i], free[j]] = [free[j]!, free[i]!];
    }
    return free.slice(0, this.level.mines);
  }

  private reveal(indices: number[]): void {
    const queue = [...indices];
    for (let index = queue.pop(); index !== undefined; index = queue.pop()) {
      const cell = this.cells[index]!;
      if (cell.open || cell.mark === 'flag') continue;
      if (cell.mine) {
        this.exploded.add(index);
        continue;
      }
      cell.open = true;
      cell.mark = 'none';
      if (cell.near === 0) queue.push(...this.neighbours(index));
    }
    if (this.exploded.size > 0) {
      this.status = 'lost';
    } else if (this.cells.every((c) => c.open || c.mine)) {
      this.status = 'won';
      for (const cell of this.cells) if (cell.mine) cell.mark = 'flag';
    }
  }
}
