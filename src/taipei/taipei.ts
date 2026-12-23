import type { Spot } from './layouts';

/** Líc kamene 0–41: kruhy, bambusy a znaky po devíti, 4 větry, 3 draci, 4 květiny a 4 roční období. */
export type Face = number;

export const FIRST = { dots: 0, bamboo: 9, characters: 18, winds: 27, dragons: 31, flowers: 34, seasons: 38 };
export const FACES = 42;

/** Květiny i roční období se párují libovolně mezi sebou, ostatní jen se stejným kamenem. */
export const kindOf = (face: Face): number =>
  face >= FIRST.seasons ? FIRST.seasons : face >= FIRST.flowers ? FIRST.flowers : face;

export const matches = (a: Face, b: Face): boolean => kindOf(a) === kindOf(b);

const shuffle = <T>(items: readonly T[], random: () => number): T[] => {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j]!, result[i]!];
  }
  return result;
};

/** 72 dvojic celé sady. */
function fullSet(random: () => number): [Face, Face][] {
  const plain = Array.from({ length: FIRST.flowers }, (_, face): [Face, Face][] => [[face, face], [face, face]]).flat();
  const loose = [FIRST.flowers, FIRST.seasons].flatMap((first): [Face, Face][] => {
    const [a, b, c, d] = shuffle([0, 1, 2, 3], random) as [number, number, number, number];
    return [[first + a, first + b], [first + c, first + d]];
  });
  return [...plain, ...loose];
}

interface Neighbours {
  above: number[];
  left: number[];
  right: number[];
}

/** Které kameny leží na kterých a které je svírají z boku. */
const neighboursOf = (spots: readonly Spot[]): Neighbours[] =>
  spots.map((spot) => {
    const find = (test: (dx: number, dy: number, up: number) => boolean) =>
      spots.flatMap((s, i) => (test(s.x - spot.x, s.y - spot.y, s.layer - spot.layer) ? [i] : []));
    return {
      above: find((dx, dy, up) => up === 1 && Math.abs(dx) < 2 && Math.abs(dy) < 2),
      left: find((dx, dy, up) => up === 0 && dx === -2 && Math.abs(dy) < 2),
      right: find((dx, dy, up) => up === 0 && dx === 2 && Math.abs(dy) < 2),
    };
  });

const ATTEMPTS = 400;

export type Pair = readonly [number, number];

/** Pravidla Taipei. Neví nic o vykreslování ani o čase. */
export class Taipei {
  readonly faces: Face[];
  readonly present: boolean[];
  private readonly neighbours: Neighbours[];
  private history: ({ pair: Pair } | { faces: Face[] })[] = [];

  /** Bez zadaných lící rozdá kameny tak, aby hra šla určitě dohrát. */
  constructor(
    readonly spots: readonly Spot[],
    faces?: readonly Face[],
    private readonly random: () => number = Math.random,
  ) {
    this.neighbours = neighboursOf(spots);
    this.present = spots.map(() => true);
    const dealt = faces ?? this.solvable(fullSet(random));
    if (!dealt) throw new Error('Tohle rozložení nejde rozdat tak, aby mělo řešení.');
    this.faces = [...dealt];
  }

  get left(): number {
    return this.present.filter(Boolean).length;
  }

  get isWon(): boolean {
    return this.left === 0;
  }

  get canUndo(): boolean {
    return this.history.length > 0;
  }

  /** Nic na něm neleží a aspoň z jedné strany jde vysunout. */
  isFree(index: number, present: readonly boolean[] = this.present): boolean {
    if (!present[index]) return false;
    const { above, left, right } = this.neighbours[index]!;
    const blocked = (side: number[]) => side.some((i) => present[i]);
    return !blocked(above) && !(blocked(left) && blocked(right));
  }

  canRemove(a: number, b: number): boolean {
    return a !== b && matches(this.faces[a]!, this.faces[b]!) && this.isFree(a) && this.isFree(b);
  }

  remove(a: number, b: number): boolean {
    if (!this.canRemove(a, b)) return false;
    this.present[a] = this.present[b] = false;
    this.history.push({ pair: [a, b] });
    return true;
  }

  /** Všechny dvojice, které jdou právě odebrat. */
  pairs(): Pair[] {
    const free = this.present.flatMap((_, i) => (this.isFree(i) ? [i] : []));
    return free.flatMap((a, i) => free.slice(i + 1).flatMap((b): Pair[] => (this.canRemove(a, b) ? [[a, b]] : [])));
  }

  /** Vrátí tah nebo zamíchání. */
  undo(): boolean {
    const last = this.history.pop();
    if (!last) return false;
    if ('pair' in last) for (const i of last.pair) this.present[i] = true;
    else this.faces.splice(0, this.faces.length, ...last.faces);
    return true;
  }

  /** Zamíchá zbylé kameny tak, aby šlo dohrát; false, když to z téhle pozice nejde. */
  reshuffle(): boolean {
    const byKind = new Map<number, Face[]>();
    this.present.forEach((here, i) => {
      if (!here) return;
      const kind = kindOf(this.faces[i]!);
      byKind.set(kind, [...(byKind.get(kind) ?? []), this.faces[i]!]);
    });
    const pairs = [...byKind.values()].flatMap((faces) =>
      Array.from({ length: faces.length / 2 }, (_, i): [Face, Face] => [faces[2 * i]!, faces[2 * i + 1]!]),
    );
    const next = this.solvable(pairs);
    if (!next) return false;
    this.history.push({ faces: [...this.faces] });
    this.faces.splice(0, this.faces.length, ...next);
    return true;
  }

  /**
   * Rozmístí dvojice na zbylá místa pozpátku: vybere dva volné kameny, dá jim stejný líc,
   * odebere je a pokračuje. Stejným postupem pak jde hra vyřešit.
   */
  private solvable(pairs: readonly (readonly [Face, Face])[]): Face[] | null {
    for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
      const present = [...this.present];
      const faces = [...(this.faces ?? this.spots.map(() => 0))];
      const complete = shuffle(pairs, this.random).every((pair) => {
        const free = shuffle(
          present.flatMap((_, i) => (this.isFree(i, present) ? [i] : [])),
          this.random,
        );
        if (free.length < 2) return false;
        pair.forEach((face, n) => {
          faces[free[n]!] = face;
          present[free[n]!] = false;
        });
        return true;
      });
      if (complete) return faces;
    }
    return null;
  }
}
