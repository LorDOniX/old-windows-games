import { describe, expect, it } from 'vitest';
import { Minefield, type Level } from './minefield';

/** `*` je mina, řádky odpovídají řádkům pole. */
function field(...rows: string[]): Minefield {
  const text = rows.join('');
  const mines = [...text].flatMap((c, i) => (c === '*' ? [i] : []));
  const f = new Minefield({ width: rows[0]!.length, height: rows.length, mines: mines.length });
  f.layMines(mines);
  f.status = 'playing';
  return f;
}

const opened = (f: Minefield) => f.cells.filter((c) => c.open).length;

describe('pokládání min', () => {
  it('první odkrytí nikdy nevybuchne a min je přesně tolik, kolik má být', () => {
    const levels: Level[] = [
      { width: 9, height: 9, mines: 10 },
      { width: 30, height: 16, mines: 99 },
      { width: 9, height: 9, mines: 80 },
    ];
    for (const level of levels) {
      for (let round = 0; round < 100; round++) {
        const f = new Minefield(level);
        const first = Math.floor(Math.random() * f.cells.length);
        f.open(first);
        expect(f.status).not.toBe('lost');
        expect(f.cells[first]!.open).toBe(true);
        expect(f.cells.filter((c) => c.mine)).toHaveLength(level.mines);
      }
    }
  });

  it('spočítá miny v okolí včetně rohů a krajů', () => {
    const f = field('*..', '...', '.**');
    expect(f.cells.map((c) => c.near)).toEqual([0, 1, 0, 2, 3, 2, 1, 1, 1]);
  });
});

describe('odkrývání', () => {
  it('prázdné místo odkryje celou souvislou oblast, ale ne vlajky', () => {
    const f = field('....*', '....*', '....*');
    f.cycleMark(0, true);
    f.open(1);
    expect(opened(f)).toBe(11);
    expect(f.status).toBe('playing');
  });

  it('mina ukončí hru', () => {
    const f = field('*..', '...');
    f.open(0);
    expect(f.status).toBe('lost');
    expect([...f.exploded]).toEqual([0]);
    expect(f.open(2)).toBe(false);
  });

  it('vlajka chrání před odkrytím, otazník ne', () => {
    const f = field('*..', '...');
    f.cycleMark(0, true);
    expect(f.open(0)).toBe(false);
    f.cycleMark(0, true);
    expect(f.cells[0]!.mark).toBe('question');
    expect(f.open(0)).toBe(true);
  });

  it('po odkrytí všeho ostatního je výhra a miny dostanou vlajky', () => {
    const f = field('*...', '....');
    f.open(3);
    expect(f.status).toBe('playing');
    f.open(4);
    f.open(5);
    f.open(1);
    expect(f.status).toBe('won');
    expect(f.minesLeft).toBe(0);
  });
});

describe('odkrytí okolí čísla', () => {
  it('funguje jen se správným počtem vlajek', () => {
    const f = field('*..', '...', '..*');
    f.open(4);
    expect(f.chord(4)).toBe(false);
    f.cycleMark(0, true);
    f.cycleMark(8, true);
    expect(f.chord(4)).toBe(true);
    expect(f.status).toBe('won');
  });

  it('se špatnou vlajkou vybuchne', () => {
    const f = field('*..', '...', '...');
    f.open(4);
    f.cycleMark(1, true);
    f.chord(4);
    expect(f.status).toBe('lost');
    expect([...f.exploded]).toEqual([0]);
  });
});

it('značky bez otazníků a záporné počítadlo', () => {
  const f = field('*..', '...');
  f.cycleMark(0, false);
  f.cycleMark(1, false);
  expect(f.minesLeft).toBe(-1);
  f.cycleMark(1, false);
  expect(f.cells[1]!.mark).toBe('none');
});
