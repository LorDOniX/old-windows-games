/** Místo kamene: x a y jsou v půlkách kamene, `layer` je patro odspodu. */
export interface Spot {
  x: number;
  y: number;
  layer: number;
}

/** Obdélník kamenů; rozměry i levý horní roh se počítají v celých kamenech. */
const block = (left: number, top: number, columns: number, rows: number, layer: number): Spot[] =>
  Array.from({ length: columns * rows }, (_, i) => ({
    x: 2 * (left + (i % columns)),
    y: 2 * (top + Math.floor(i / columns)),
    layer,
  }));

/** Klasická želva. */
const turtle = (): Spot[] => [
  ...[[1, 12], [3, 8], [2, 10], [1, 12], [1, 12], [2, 10], [3, 8], [1, 12]].flatMap(([left, count], row) =>
    block(left!, row, count!, 1, 0),
  ),
  { x: 0, y: 7, layer: 0 },
  { x: 26, y: 7, layer: 0 },
  { x: 28, y: 7, layer: 0 },
  ...block(4, 1, 6, 6, 1),
  ...block(5, 2, 4, 4, 2),
  ...block(6, 3, 2, 2, 3),
  { x: 13, y: 7, layer: 4 },
];

const pyramid = (): Spot[] => [...block(0, 0, 10, 8, 0), ...block(1, 1, 8, 6, 1), ...block(3, 2, 4, 4, 2)];

/** Nádvoří se čtyřmi věžemi v rozích. */
const fortress = (): Spot[] => [
  ...block(0, 0, 12, 8, 0),
  ...[[0, 0], [10, 0], [0, 6], [10, 6]].flatMap(([left, top]) =>
    [1, 2, 3].flatMap((layer) => block(left!, top!, 2, 2, layer)),
  ),
];

/** Tři podlouhlé střechy vedle sebe. */
const ridges = (): Spot[] =>
  [0, 3, 6].flatMap((top) => [
    ...block(0, top, 12, 2, 0),
    ...block(0.5, top + 0.5, 11, 1, 1),
    ...block(1, top + 0.5, 10, 1, 2),
    ...block(4.5, top + 0.5, 3, 1, 3),
  ]);

/** Dvě křídla a tělíčko mezi nimi. */
const butterfly = (): Spot[] => {
  const wing = (left: number) => [
    ...block(left, 0, 5, 3, 0),
    ...block(left, 5, 5, 3, 0),
    ...block(left + 0.5, 0.5, 4, 2, 1),
    ...block(left + 0.5, 5.5, 4, 2, 1),
    ...block(left + 1, 1, 3, 1, 2),
    ...block(left + 1, 6, 3, 1, 2),
    ...block(left + 1.5, 1, 2, 1, 3),
    ...block(left + 1.5, 6, 2, 1, 3),
    ...block(left + 1, 3, 3, 2, 0),
  ];
  return [
    ...wing(0),
    ...wing(8),
    ...block(6, 0, 1, 8, 0),
    ...block(6, 0.5, 1, 7, 1),
    ...block(6, 2, 1, 5, 2),
  ];
};

export const LAYOUTS = [
  { id: 'turtle', label: 'Želva', spots: turtle() },
  { id: 'pyramid', label: 'Pyramida', spots: pyramid() },
  { id: 'fortress', label: 'Pevnost', spots: fortress() },
  { id: 'ridges', label: 'Střechy', spots: ridges() },
  { id: 'butterfly', label: 'Motýl', spots: butterfly() },
] as const;

export type Layout = (typeof LAYOUTS)[number];
export type LayoutId = Layout['id'];

export const findLayout = (id: string): Layout => LAYOUTS.find((l) => l.id === id) ?? LAYOUTS[0];
