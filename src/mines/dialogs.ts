import { formatTime } from '../ui/bestTimes';
import { OK_CANCEL, openDialog } from '../ui/dialog';
import { el } from '../ui/dom';
import type { Level } from './minefield';
import { clampLevel } from './settings';

export async function askCustomLevel(current: Level): Promise<Level | null> {
  const input = (value: number, min: number, max: number) =>
    el('input', { type: 'number', value: String(value), min: String(min), max: String(max), required: true });
  const height = input(current.height, 9, 24);
  const width = input(current.width, 9, 30);
  const mines = input(current.mines, 10, 667);
  const row = (text: string, control: HTMLInputElement) => el('label', {}, el('span', { textContent: text }), control);
  const answer = await openDialog(
    'Vlastní pole',
    [
      el('div', { className: 'numbers' }, row('Výška', height), row('Šířka', width), row('Miny', mines)),
      el('p', { className: 'note', textContent: 'Výška 9–24, šířka 9–30. Minimálně 10 min.' }),
    ],
    OK_CANCEL,
  );
  if (answer !== 'ok') return null;
  return clampLevel({ width: width.valueAsNumber, height: height.valueAsNumber, mines: mines.valueAsNumber });
}

export async function showRecord(level: string, seconds: number): Promise<void> {
  await openDialog(
    'Nový rekord',
    [
      el('p', { className: 'big', textContent: `Čas ${formatTime(seconds)}` }),
      el('p', { textContent: `Nejlepší čas pro úroveň ${level}!` }),
    ],
    [{ label: 'OK', value: 'ok' }],
  );
}

export async function showHelp(): Promise<void> {
  const list = (items: string[]) => el('ul', {}, ...items.map((t) => el('li', { textContent: t })));
  await openDialog(
    'Pravidla a ovládání',
    [
      el('p', {
        textContent:
          'Cílem je co nejrychleji odkrýt všechna políčka bez min. Číslo říká, kolik min je v osmi okolních políčkách.',
      }),
      el('h3', { textContent: 'Ovládání' }),
      list([
        'Levé tlačítko políčko odkryje. První odkrytí nikdy nevybuchne.',
        'Pravé tlačítko (na Macu i Ctrl + klik, na dotyku podržení) přidá vlajku, podruhé otazník, potřetí značku zruší.',
        'Když má číslo kolem sebe správný počet vlajek, dvojklik na něj odkryje zbytek okolí. Jde to i oběma tlačítky naráz, prostředním tlačítkem nebo Shift + klikem.',
        'Smajlík nebo F2 začne novou hru.',
      ]),
      el('p', { textContent: 'Čas běží od prvního odkrytí a při minimalizaci okna se zastaví.' }),
    ],
    [{ label: 'OK', value: 'ok' }],
  );
}
