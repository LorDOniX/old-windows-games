import { CARD_BACKS, drawBack } from '../render/cardBacks';
import { CARD_H, CARD_W } from '../render/metrics';
import { clearBestTimes, formatTime, loadBestTimes, type BestTime, type Settings } from '../settings';
import { el } from './dom';

export const dialogOpen = (): boolean => document.querySelector('dialog[open]') !== null;

/** Modální okno. Slib se splní hodnotou stisknutého tlačítka, Esc a křížek vrací ''. */
function openDialog(
  title: string,
  body: Node[],
  buttons: { label: string; value: string }[],
  extra: Node[] = [],
): Promise<string> {
  const close = el('button', { type: 'button', className: 'caption-button close' });
  close.setAttribute('aria-label', 'Zavřít');
  const row = el('div', { className: 'dialog-buttons' }, ...extra);
  buttons.forEach(({ label, value }, i) => {
    row.append(el('button', { type: 'submit', className: 'xp-button', value, textContent: label, autofocus: i === 0 }));
  });
  const form = el('form', { method: 'dialog' }, el('div', { className: 'dialog-body' }, ...body), row);
  const heading = el('h2', { textContent: title });
  const dialog = el('dialog', { className: 'xp-dialog' }, el('header', {}, heading, close), form);
  dialog.setAttribute('aria-label', title);
  close.addEventListener('click', () => dialog.close(''));
  document.body.append(dialog);
  dialog.showModal();
  return new Promise((resolve) => {
    dialog.addEventListener('close', () => {
      dialog.remove();
      resolve(dialog.returnValue);
    });
  });
}

const OK_CANCEL = [
  { label: 'OK', value: 'ok' },
  { label: 'Storno', value: '' },
];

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

export async function askCardBack(current: string): Promise<string | null> {
  const grid = el('div', { className: 'backs' });
  for (const back of CARD_BACKS) {
    const canvas = el('canvas', { width: CARD_W * 3, height: CARD_H * 3 });
    drawBack(canvas.getContext('2d')!, back.id);
    const radio = el('input', { type: 'radio', name: 'back', value: back.id, checked: back.id === current });
    radio.setAttribute('aria-label', back.name);
    grid.append(el('label', { title: back.name }, radio, canvas));
  }
  const answer = await openDialog('Vybrat rub karet', [grid], OK_CANCEL);
  if (answer !== 'ok') return null;
  return grid.querySelector<HTMLInputElement>('input:checked')?.value ?? null;
}

function timesTable(caption: string, times: readonly BestTime[]): HTMLElement {
  const body = el('tbody');
  times.forEach((t, i) => {
    body.append(
      el(
        'tr',
        {},
        el('td', { textContent: `${i + 1}.` }),
        el('td', { textContent: formatTime(t.seconds) }),
        el('td', { textContent: String(t.score) }),
        el('td', { textContent: new Date(t.date).toLocaleDateString('cs-CZ') }),
      ),
    );
  });
  if (times.length === 0) {
    body.append(el('tr', {}, el('td', { colSpan: 4, className: 'note', textContent: 'Zatím žádná dohraná hra.' })));
  }
  const head = el('tr', {}, ...['', 'Čas', 'Skóre', 'Datum'].map((h) => el('th', { textContent: h, scope: 'col' })));
  return el('table', {}, el('caption', { textContent: caption }), el('thead', {}, head), body);
}

export async function showBestTimes(): Promise<void> {
  const holder = el('div', { className: 'columns times' });
  const render = () => {
    const times = loadBestTimes();
    holder.replaceChildren(
      timesTable('Po jedné kartě', times[1]),
      timesTable('Po třech kartách', times[3]),
    );
  };
  render();
  const reset = el('button', { type: 'button', className: 'xp-button', textContent: 'Vynulovat' });
  let armed = false;
  reset.addEventListener('click', () => {
    if (armed) {
      clearBestTimes();
      render();
    }
    armed = !armed;
    reset.textContent = armed ? 'Opravdu?' : 'Vynulovat';
  });
  await openDialog('Nejlepší časy', [holder], [{ label: 'OK', value: 'ok' }], [reset]);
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
