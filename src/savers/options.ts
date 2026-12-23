import { check, choice, color, photos, range, surface, text, type Fields, type Values } from './fields';

const speed = range('Rychlost', 0.4, 2.2, 1, 0.2);
const font = choice(
  'Písmo',
  {
    'Trebuchet MS': 'Trebuchet',
    Tahoma: 'Tahoma',
    Georgia: 'Georgia',
    'Times New Roman': 'Times New Roman',
    'Courier New': 'Courier New',
    'Comic Sans MS': 'Comic Sans',
    Impact: 'Impact',
  },
  'Trebuchet MS',
);
const colors = choice('Barvy', { rainbow: 'Duhové', single: 'Jedna' }, 'rainbow');
const desktop = surface('Podklad', { desktop: 'Plocha s okny', wallpaper: 'Jen pozadí' }, 'desktop');

/** Nastavení jednotlivých spořičů, z velké části stejná jako v původních dialozích. */
export const OPTIONS = {
  maze: {
    speed,
    walls: surface('Stěny', { brick: 'Cihly', stone: 'Kámen', planks: 'Prkna', hedge: 'Živý plot' }, 'brick'),
    floor: surface('Podlaha', { planks: 'Prkna', tiles: 'Dlaždice', stone: 'Kámen', hedge: 'Tráva' }, 'planks'),
    ceiling: surface('Strop', { plaster: 'Omítka', planks: 'Prkna', stone: 'Kámen', sky: 'Obloha' }, 'plaster'),
    size: range('Velikost', 8, 20, 12),
    rats: range('Počet krys', 0, 10, 4),
    map: check('Plánek', false),
  },
  flowerbox: {
    speed,
    shape: choice(
      'Tvar',
      { cube: 'Krychle', tetrahedron: 'Čtyřstěn', pyramids: 'Jehlany', cylinder: 'Válec', spring: 'Pružina' },
      'cube',
    ),
    coloring: choice('Barvení', { checker: 'Šachovnice', sides: 'Po stranách', single: 'Jedna barva' }, 'checker'),
    detail: range('Jemnost', 6, 30, 18, 6),
    size: range('Velikost', 0.5, 1.5, 1, 0.1),
    smooth: check('Hladký povrch', false),
    cycle: check('Měnit barvy', false),
    spin: check('Otáčet', true),
    bloom: check('Rozkvétat', true),
  },
  objects: {
    speed,
    style: choice(
      'Styl',
      {
        all: 'Všechny postupně',
        flag: 'Vlajka',
        ribbon: 'Stuha',
        ribbons: 'Dvě stuhy',
        twist: 'Vír',
        splash: 'Hladina',
        explode: 'Výbuch',
      },
      'all',
    ),
    picture: surface('Obrázek na vlajce', { landscape: 'Krajina' }, 'landscape'),
    size: range('Velikost', 0.5, 1.4, 1, 0.1),
    cycle: check('Měnit barvy', false),
  },
  pipes: {
    speed,
    amount: choice('Trubky', { many: 'Více najednou', one: 'Jedna' }, 'many'),
    kind: choice('Druh', { rigid: 'Rovné', flex: 'Ohebné' }, 'rigid'),
    joints: choice('Spoje', { mixed: 'Smíšené', elbow: 'Kolena', ball: 'Koule', cycle: 'Střídat po scénách' }, 'mixed'),
    surface: surface('Povrch', { plain: 'Hladký', stripes: 'Proužky', scales: 'Šupiny' }, 'plain'),
  },
  text3d: {
    speed,
    text: text('Text', 'Ahoj!'),
    clock: check('Hodiny místo textu', false),
    font,
    surface: surface(
      'Povrch',
      { rainbow: 'Duhový kov', gold: 'Zlato', silver: 'Stříbro', brick: 'Cihly', stone: 'Kámen' },
      'rainbow',
    ),
    motion: choice(
      'Pohyb',
      { wobble: 'Kolébání', seesaw: 'Houpačka', spin: 'Otáčení', random: 'Náhodný', none: 'Žádný' },
      'wobble',
    ),
    size: range('Velikost', 0.5, 1.4, 1, 0.1),
  },
  marquee: {
    speed,
    text: text('Text', 'Ahoj!'),
    font,
    position: choice('Umístění', { random: 'Náhodné', center: 'Uprostřed' }, 'random'),
    colors,
    color: color('Barva textu', '#ffff33'),
    background: color('Barva pozadí', '#000000'),
  },
  curves: {
    speed,
    count: range('Počet křivek', 1, 4, 1),
    bends: range('Počet zákrutů', 3, 10, 6),
    colors,
    color: color('Jedna barva', '#33ddff'),
    fade: check('Stopa pohasíná', true),
  },
  windows: { speed, count: range('Počet oken', 5, 75, 30, 5) },
  mystify: {
    speed,
    count: range('Počet obrazců', 1, 4, 2),
    corners: range('Počet rohů', 3, 8, 4),
    lines: range('Počet čar', 1, 15, 7),
    colors,
    color: color('Jedna barva', '#66ff66'),
  },
  blank: {},
  starfield: { speed, count: range('Počet hvězd', 20, 500, 260, 20) },
  lens: {
    speed,
    kind: choice(
      'Druh čočky',
      {
        all: 'Všechny postupně',
        sphere: 'Skleněná koule',
        inside: 'Naruby',
        hole: 'Černá díra',
        dent: 'Důlek',
        spiral: 'Spirála',
      },
      'all',
    ),
    size: range('Velikost', 0.15, 0.7, 0.4, 0.05),
    index: range('Lom skla', 1.1, 1.9, 1.5, 0.1),
    background: desktop,
    flip: check('Převrátit podklad', false),
  },
  blocks: {
    speed,
    size: choice('Velikost kostek', { tiny: 'Drobné', small: 'Malé', medium: 'Střední', large: 'Velké' }, 'medium'),
    background: desktop,
  },
  circuit: {
    speed,
    count: range('Počet součástek', 4, 30, 14, 2),
    board: choice('Deska', { green: 'Zelená', blue: 'Modrá', black: 'Černá' }, 'green'),
    blink: check('Blikající diody', true),
  },
  house: {
    speed,
    bats: range('Počet netopýrů', 0, 16, 7),
    ghost: check('Duch', true),
    storm: check('Blýskání v dálce', true),
  },
  photos: {
    photos: photos('Fotky'),
    seconds: range('Vteřin na fotku', 3, 60, 8),
    size: range('Velikost', 0.4, 1, 1, 0.1),
    transitions: check('Přechody', true),
    drift: check('Pomalý pohyb', true),
    shuffle: check('Náhodné pořadí', true),
    stretch: check('Zvětšit malé fotky', true),
    names: check('Názvy souborů', false),
  },
} satisfies Record<string, Fields>;

export type SaverId = keyof typeof OPTIONS;
export type OptionsOf<K extends SaverId> = Values<(typeof OPTIONS)[K]>;
