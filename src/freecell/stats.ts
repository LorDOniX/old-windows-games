import { BestTimes } from '../ui/bestTimes';
import { Stats } from '../ui/stats';

export const bestTimes = new BestTimes<'all'>('freecell.bestTimes', [{ key: 'all', label: 'Všechny hry' }], false);

export const stats = new Stats('Statistika FreeCell', [{ key: 'freecell.stats' }]);
