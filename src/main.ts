import './style.css';
import freecellIcon from './assets/freecell.svg';
import heartsIcon from './assets/hearts.svg';
import minesIcon from './assets/mines.svg';
import pinballIcon from './assets/pinball.svg';
import solitaireIcon from './assets/solitaire.svg';
import saversIcon from './assets/savers.svg';
import spiderIcon from './assets/spider.svg';
import taipeiIcon from './assets/taipei.svg';
import tripeaksIcon from './assets/tripeaks.svg';
import { watchIdle } from './savers/fullscreen';
import { setupDesktop } from './ui/desktop';

/** Při vývoji zpřístupní hru z konzole, v produkčním sestavení nedělá nic. */
function expose<T>(name: string, app: T): T {
  if (import.meta.env.DEV) Object.assign(window, { [name]: app });
  return app;
}

watchIdle();
await setupDesktop([
  {
    id: 'solitaire',
    label: 'Solitaire',
    icon: solitaireIcon,
    start: async () => expose('solitare', await (await import('./solitaire/app')).SolitaireApp.create()),
  },
  {
    id: 'freecell',
    label: 'FreeCell',
    icon: freecellIcon,
    start: async () => expose('freecell', await (await import('./freecell/app')).FreeCellApp.create()),
  },
  {
    id: 'spider',
    label: 'Spider',
    icon: spiderIcon,
    start: async () => expose('spider', await (await import('./spider/app')).SpiderApp.create()),
  },
  {
    id: 'tripeaks',
    label: 'TriPeaks',
    icon: tripeaksIcon,
    start: async () => expose('tripeaks', await (await import('./tripeaks/app')).TriPeaksApp.create()),
  },
  {
    id: 'hearts',
    label: 'Srdce',
    icon: heartsIcon,
    start: async () => expose('srdce', await (await import('./hearts/app')).HeartsApp.create()),
  },
  {
    id: 'taipei',
    label: 'Taipei',
    icon: taipeiIcon,
    start: async () => expose('taipei', new (await import('./taipei/app')).TaipeiApp()),
  },
  {
    id: 'mines',
    label: 'Hledání min',
    icon: minesIcon,
    start: async () => expose('miny', new (await import('./mines/app')).MinesApp()),
  },
  {
    id: 'pinball',
    label: 'Hlubina',
    icon: pinballIcon,
    start: async () => expose('pinball', new (await import('./pinball/app')).PinballApp()),
  },
  {
    id: 'savers',
    label: 'Spořiče obrazovky',
    icon: saversIcon,
    start: async () => expose('sporice', new (await import('./savers/app')).SaversApp()),
  },
]);
