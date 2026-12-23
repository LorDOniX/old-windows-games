import { OK_CANCEL, askYesNo, openDialog } from '../ui/dialog';
import { el } from '../ui/dom';
import { formatTime } from '../ui/bestTimes';
import { LEVELS } from './settings';
import type { Suits } from './spider';

const paragraph = (textContent: string) => el('p', { textContent });

export async function askLevel(current: Suits): Promise<Suits | null> {
  const radios = LEVELS.map(({ suits, label, note }) => {
    const radio = el('input', { type: 'radio', name: 'suits', checked: suits === current });
    return { suits, radio, row: el('label', {}, radio, `${label}: ${note}`) };
  });
  const answer = await openDialog(
    'Obtížnost',
    [
      el('fieldset', {}, el('legend', { textContent: 'Vyber obtížnost hry' }), ...radios.map(({ row }) => row)),
      el('p', { className: 'note', textContent: 'Rozdá se nová hra.' }),
    ],
    OK_CANCEL,
  );
  return answer === 'ok' ? (radios.find(({ radio }) => radio.checked)?.suits ?? null) : null;
}

export const askGiveUp = () => askYesNo('Spider', 'Chceš rozehranou hru vzdát? Započítá se jako prohra.');

export const askReplaceSaved = () => askYesNo('Spider', 'Jedna hra už je uložená. Chceš ji přepsat?');

export async function askAfterWin(score: number, seconds: number, record: boolean): Promise<boolean> {
  const body: Node[] = [el('p', { className: 'big', textContent: `Skóre ${score}` }), paragraph(`Čas ${formatTime(seconds)}`)];
  if (record) body.push(paragraph('Nové nejlepší skóre!'));
  body.push(paragraph('Všechny řady jsou hotové. Rozdat další hru?'));
  const answer = await openDialog('Vyhráváš!', body, [{ label: 'Ano', value: 'yes' }, { label: 'Ne', value: '' }]);
  return answer === 'yes';
}

export async function askAfterLoss(): Promise<'undo' | 'again' | 'new'> {
  const answer = await openDialog(
    'Konec hry',
    [paragraph('Už nemáš žádný možný tah.')],
    [
      { label: 'Vrátit tah', value: 'undo' },
      { label: 'Stejná hra', value: 'again' },
      { label: 'Nová hra', value: 'new' },
    ],
  );
  return answer === 'again' || answer === 'new' ? answer : 'undo';
}

export async function showEmptyColumn(): Promise<void> {
  await openDialog(
    'Spider',
    [paragraph('Rozdat další karty jde, až když v žádném sloupci není prázdné místo.')],
    [{ label: 'OK', value: 'ok' }],
  );
}

export async function showHelp(): Promise<void> {
  const list = (items: string[]) => el('ul', {}, ...items.map((t) => el('li', { textContent: t })));
  await openDialog(
    'Pravidla a ovládání',
    [
      paragraph('Cílem je složit osm řad od krále po eso, každou v jedné barvě. Hotová řada ze stolu sama odejde.'),
      list([
        'Kartu jde položit na kartu o jedna vyšší, na barvě nezáleží. Na prázdné místo smí cokoli.',
        'Najednou se přesouvá jen řada karet stejné barvy.',
        'Klik na balíčky vpravo dole přidá do každého sloupce jednu kartu. Nejdřív musí být obsazené všechny sloupce.',
        'Dvojklik pošle karty na nejlepší místo.',
        'Klávesa M nebo klik na skóre poradí tah, D rozdá další karty.',
      ]),
      paragraph('Začínáš s 500 body, každý tah i jeho vrácení stojí bod a hotová řada přidá 100.'),
    ],
    [{ label: 'OK', value: 'ok' }],
  );
}
