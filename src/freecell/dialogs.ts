import { formatTime } from '../ui/bestTimes';
import { OK_CANCEL, openDialog } from '../ui/dialog';
import { el } from '../ui/dom';
import { MAX_GAME } from './freecell';

const paragraph = (textContent: string) => el('p', { textContent });

export async function askGameNumber(current: number): Promise<number | null> {
  const input = el('input', { type: 'number', value: String(current), min: '1', max: String(MAX_GAME), required: true });
  const answer = await openDialog(
    'Číslo hry',
    [
      el('div', { className: 'numbers' }, el('label', {}, el('span', { textContent: 'Hra č.' }), input)),
      el('p', { className: 'note', textContent: `Od 1 do ${MAX_GAME.toLocaleString('cs-CZ')}. Čísla odpovídají FreeCellu z Windows.` }),
    ],
    OK_CANCEL,
  );
  if (answer !== 'ok' || Number.isNaN(input.valueAsNumber)) return null;
  return Math.min(MAX_GAME, Math.max(1, Math.round(input.valueAsNumber)));
}

export async function askGiveUp(): Promise<boolean> {
  const answer = await openDialog(
    'FreeCell',
    [paragraph('Chceš tuhle hru vzdát? Započítá se jako prohra.')],
    [{ label: 'Ano', value: 'yes' }, { label: 'Ne', value: '' }],
  );
  return answer === 'yes';
}

export async function askAfterWin(seconds: number, place: number | null): Promise<boolean> {
  const body: Node[] = [el('p', { className: 'big', textContent: `Čas ${formatTime(seconds)}` })];
  if (place !== null) body.push(paragraph(place === 1 ? 'Nový nejlepší čas!' : `${place}. nejlepší čas`));
  body.push(paragraph('Blahopřeju, vyhráváš! Rozdat další hru?'));
  const answer = await openDialog('Konec hry', body, [{ label: 'Ano', value: 'yes' }, { label: 'Ne', value: '' }]);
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

export async function showHelp(): Promise<void> {
  const list = (items: string[]) => el('ul', {}, ...items.map((t) => el('li', { textContent: t })));
  await openDialog(
    'Pravidla a ovládání',
    [
      paragraph('Cílem je složit karty podle barev od esa po krále na čtyři místa vpravo nahoře. Čtyři pole vlevo nahoře slouží k odkládání, do každého se vejde jedna karta.'),
      list([
        'Do sloupců se skládá sestupně, střídavě červená a černá. Na prázdný sloupec smí cokoli.',
        'Karty táhni, nebo na sloupec klikni a pak klikni, kam mají jít.',
        'Kolik karet jde přesunout najednou, záleží na volných polích a prázdných sloupcích.',
        'Dvojklik pošle kartu na cílové místo, a když tam nepatří, odloží ji do volného pole.',
        'Podržení pravého tlačítka ukáže celou zakrytou kartu.',
        'Karty, které už nejsou potřeba, odlétají na cílová místa samy.',
      ]),
      paragraph('Čas běží od prvního tahu. Vrátit se dá libovolný počet tahů.'),
    ],
    [{ label: 'OK', value: 'ok' }],
  );
}
