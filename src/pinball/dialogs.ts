import { openDialog } from '../ui/dialog';
import { el } from '../ui/dom';
import type { PinballGame } from './rules';

export async function askPlayAgain(game: PinballGame, place: number | null): Promise<boolean> {
  const body: Node[] = [
    el('p', { className: 'big', textContent: `Skóre ${game.score.toLocaleString('cs-CZ')}` }),
    el('p', { textContent: `Hodnost ${game.rank}, hloubka ${game.depth.toLocaleString('cs-CZ')} m` }),
  ];
  if (place !== null) {
    body.push(el('p', { textContent: place === 1 ? 'Nové nejlepší skóre!' : `${place}. nejlepší skóre` }));
  }
  body.push(el('p', { textContent: 'Hrát znovu?' }));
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
      el('h3', { textContent: 'Ovládání' }),
      list([
        'Levá pálka: šipka vlevo nebo levá klávesa ve spodní řadě písmen (Y, na anglické Z).',
        'Pravá pálka: šipka vpravo nebo klávesa vedle pravého Shiftu (pomlčka, na anglické lomítko).',
        'Odpal: podrž mezerník nebo šipku dolů a pusť. Čím déle, tím silněji.',
        'Strčení do stolu: X zleva, tečka zprava, šipka nahoru zespodu. Moc strkání stůl zablokuje.',
        'Myší nebo prstem: levá a pravá půlka stolu jsou pálky, podržení odpaluje čekající kuličku.',
      ]),
      el('h3', { textContent: 'Jak na skóre' }),
      list([
        'Trefa do vraku vpravo nahoře spustí výpravu. Blikající světla ukazují, co k ní zbývá.',
        'Každá splněná výprava zvedne hodnost a posune tě hlouběji. Za každou třetí je kulička navíc.',
        'Levé terče zapnou záchranu kuličky, pravé zdraží medúzy.',
        'Tři horní průjezdy zvednou násobič skóre, stiskem pálky rozsvícená světla posouváš.',
      ]),
    ],
    [{ label: 'OK', value: 'ok' }],
  );
}
