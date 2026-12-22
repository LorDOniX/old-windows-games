import { OK_CANCEL, openDialog } from '../ui/dialog';
import { el } from '../ui/dom';
import { dataTable } from '../ui/table';
import type { Hearts, Player } from './hearts';
import { DEFAULT_NAMES } from './settings';

const paragraph = (textContent: string) => el('p', { textContent });

/** Průběžné součty po kolech, jak se body psaly na papír. */
function scoreSheet(game: Hearts, names: readonly string[]): HTMLElement {
  const sums = names.map(() => 0);
  const rows = game.rounds.map((round, i) => [`${i + 1}.`, ...round.map((points, p) => String((sums[p]! += points)))]);
  return el('div', { className: 'times scores' }, dataTable('Součty po kolech', ['Kolo', ...names], rows));
}

export async function showScore(game: Hearts, names: readonly string[]): Promise<void> {
  await openDialog('Skóre', [scoreSheet(game, names)], [{ label: 'OK', value: 'ok' }]);
}

export async function showRoundEnd(game: Hearts, names: readonly string[], moon: Player | null): Promise<void> {
  const note =
    moon === null ? [] : [paragraph(`${names[moon]}: všech 26 bodů v jednom kole! Každý ze soupeřů si je připíše místo toho.`)];
  await openDialog('Konec kola', [...note, scoreSheet(game, names)], [{ label: 'Další kolo', value: 'ok' }]);
}

export async function askNewGame(game: Hearts, names: readonly string[]): Promise<boolean> {
  const { winners } = game;
  const headline = winners.includes(0)
    ? winners.length === 1
      ? 'Vyhráváš!'
      : 'Remíza na prvním místě!'
    : `Vítěz: ${winners.map((p) => names[p]).join(' a ')}`;
  const answer = await openDialog(
    'Konec hry',
    [el('p', { className: 'big', textContent: headline }), scoreSheet(game, names), paragraph('Hrát znovu?')],
    [{ label: 'Ano', value: 'yes' }, { label: 'Ne', value: '' }],
  );
  return answer === 'yes';
}

export async function askNames(names: readonly string[]): Promise<string[] | null> {
  const labels = ['Ty', 'Vlevo', 'Naproti', 'Vpravo'];
  const inputs = names.map((value) => el('input', { type: 'text', value, maxLength: 12 }));
  const rows = inputs.map((input, i) => el('label', {}, el('span', { textContent: labels[i]! }), input));
  const answer = await openDialog('Jména hráčů', [el('div', { className: 'numbers names' }, ...rows)], OK_CANCEL);
  return answer === 'ok' ? inputs.map((input, i) => input.value.trim() || DEFAULT_NAMES[i]!) : null;
}

export async function showHelp(): Promise<void> {
  const list = (items: string[]) => el('ul', {}, ...items.map((t) => el('li', { textContent: t })));
  await openDialog(
    'Pravidla a ovládání',
    [
      paragraph('Cílem je mít co nejméně bodů. Každé srdce v sebraném štychu je za bod, piková dáma za 13. Hra končí, když někdo dosáhne 100 bodů.'),
      list([
        'Před kolem každý předá tři karty: doleva, doprava, naproti a ve čtvrtém kole nic.',
        'Začíná ten, kdo má křížovou dvojku. Barva se musí přiznat, štych bere nejvyšší karta vynesené barvy.',
        'Kdo barvu nemá, smí hodit cokoli, jen v prvním štychu ne srdce ani pikovou dámu.',
        'Srdce jde vynést až potom, co někdo nějaké odhodil.',
        'Kdo sebere všech 26 bodů, nedostane nic a 26 bodů dostanou ostatní.',
      ]),
      paragraph('Karty k předání se vybírají klikem, stejně tak se karta zahraje. Soupeři vidí jen svoje karty.'),
    ],
    [{ label: 'OK', value: 'ok' }],
  );
}
