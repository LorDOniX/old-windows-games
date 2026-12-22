import { formatTime } from '../ui/bestTimes';
import { OK_CANCEL, openDialog } from '../ui/dialog';
import { el } from '../ui/dom';
import type { Settings } from './settings';

export async function askOptions(settings: Settings): Promise<Settings | null> {
  const input = (type: 'radio' | 'checkbox', checked: boolean, name = '') =>
    el('input', { type, checked, name });
  const field = (control: HTMLInputElement, text: string) => el('label', {}, control, text);

  const drawOne = input('radio', settings.draw === 1, 'draw');
  const drawThree = input('radio', settings.draw === 3, 'draw');
  const timed = input('checkbox', settings.timed);
  const autoFlip = input('checkbox', settings.autoFlip);
  const animations = input('checkbox', settings.animations);

  const answer = await openDialog(
    'Možnosti',
    [
      el(
        'div',
        { className: 'columns' },
        el(
          'fieldset',
          {},
          el('legend', { textContent: 'Tažení' }),
          field(drawOne, 'Po jedné kartě'),
          field(drawThree, 'Po třech kartách'),
        ),
        el(
          'fieldset',
          {},
          el('legend', { textContent: 'Hra' }),
          field(timed, 'Hra na čas'),
          field(autoFlip, 'Otáčet karty samo'),
          field(animations, 'Animovat karty'),
        ),
      ),
      el('p', { className: 'note', textContent: 'Změna tažení nebo hry na čas rozdá novou hru.' }),
    ],
    OK_CANCEL,
  );
  if (answer !== 'ok') return null;
  return {
    ...settings,
    draw: drawThree.checked ? 3 : 1,
    timed: timed.checked,
    autoFlip: autoFlip.checked,
    animations: animations.checked,
  };
}

export interface Result {
  seconds: number | null;
  score: number;
  bonus: number;
  place: number | null;
}

export async function askDealAgain({ seconds, score, bonus, place }: Result): Promise<boolean> {
  const body: Node[] = [];
  if (seconds !== null) {
    body.push(el('p', { className: 'big', textContent: `Čas ${formatTime(seconds)}` }));
    if (place !== null) {
      body.push(el('p', { textContent: place === 1 ? 'Nový nejlepší čas!' : `${place}. nejlepší čas` }));
    }
  }
  const bonusText = bonus > 0 ? ` (z toho ${bonus} bonus za čas)` : '';
  body.push(el('p', { textContent: `Skóre ${score}${bonusText}` }), el('p', { textContent: 'Rozdat znovu?' }));
  const answer = await openDialog('Konec hry', body, [
    { label: 'Ano', value: 'yes' },
    { label: 'Ne', value: '' },
  ]);
  return answer === 'yes';
}

export async function showHelp(): Promise<void> {
  const list = (items: string[]) => el('ul', {}, ...items.map((t) => el('li', { textContent: t })));
  await openDialog(
    'Pravidla a ovládání',
    [
      el('p', {
        textContent:
          'Cílem je složit všechny karty podle barev od esa po krále na čtyři místa vpravo nahoře, co nejrychleji.',
      }),
      el('h3', { textContent: 'Ovládání' }),
      list([
        'Klik na balíček lízne kartu, klik na prázdný balíček ho otočí.',
        'Karty se přesouvají tažením, do sloupců střídavě červená a černá sestupně.',
        'Klik na zakrytou vrchní kartu sloupce ji otočí.',
        'Dvojklik pošle kartu na cílové místo, pravé tlačítko tam pošle všechno, co jde.',
        'Jakmile jsou odkryté všechny karty a balíček je prázdný, máš vyhráno a zbytek se dohraje sám.',
      ]),
      el('h3', { textContent: 'Bodování' }),
      list([
        '+10 karta na cílové místo, +5 karta z balíčku do sloupce, +5 otočení karty.',
        '−15 karta z cílového místa zpět do sloupce.',
        '−100 každé otočení balíčku při tažení po jedné, −20 od třetího otočení při tažení po třech.',
        'Hra na čas: −2 každých 10 vteřin a na konci bonus 700 000 ÷ počet vteřin. Hra kratší než 30 vteřin bonus nemá.',
      ]),
    ],
    [{ label: 'OK', value: 'ok' }],
  );
}
