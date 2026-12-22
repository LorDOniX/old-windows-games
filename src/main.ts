import './style.css';
import { App } from './app';

try {
  const app = await App.create();
  // Pro zkoušení z konzole, v produkčním sestavení není.
  if (import.meta.env.DEV) Object.assign(window, { solitare: app });
} catch (error) {
  console.error(error);
  document.getElementById('status-text')!.textContent =
    'Hru se nepodařilo spustit. Prohlížeč nejspíš nepodporuje WebGL 2.';
}
