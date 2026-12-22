import './style.css';
import solitaireIcon from './assets/solitaire.svg';
import { setupDesktop } from './ui/desktop';

/** Při vývoji zpřístupní hru z konzole, v produkčním sestavení nedělá nic. */
function expose<T>(name: string, app: T): T {
  if (import.meta.env.DEV) Object.assign(window, { [name]: app });
  return app;
}

await setupDesktop([
  {
    id: 'solitaire',
    label: 'Solitaire',
    icon: solitaireIcon,
    start: async () => expose('solitare', await (await import('./solitaire/app')).SolitaireApp.create()),
  },
]);
