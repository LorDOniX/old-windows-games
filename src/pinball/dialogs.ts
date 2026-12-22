import { openDialog } from '../ui/dialog';
import { el } from '../ui/dom';
import type { KeyMap } from './keys';
import type { PinballGame } from './rules';

export async function askPlayAgain(games: readonly PinballGame[], place: number | null): Promise<boolean> {
  const points = (game: PinballGame) => game.score.toLocaleString('cs-CZ');
  const winner = games.reduce((best, game) => (game.score > best.score ? game : best));
  const body: Node[] = [];
  if (games.length > 1) {
    body.push(el('p', { className: 'big', textContent: `Vyhrává hráč ${games.indexOf(winner) + 1}` }));
    body.push(el('ol', {}, ...games.map((g) => el('li', { textContent: `${points(g)}, ${g.rank}` }))));
  } else {
    body.push(el('p', { className: 'big', textContent: `Skóre ${points(winner)}` }));
    body.push(el('p', { textContent: `Hodnost ${winner.rank}, hloubka ${winner.depth.toLocaleString('cs-CZ')} m` }));
  }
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

export async function showHelp(keys: KeyMap): Promise<void> {
  const list = (items: string[]) => el('ul', {}, ...items.map((t) => el('li', { textContent: t })));
  await openDialog(
    'Pravidla a ovládání',
    [
      el('h3', { textContent: 'Ovládání' }),
      list([
        `Levá pálka: ${keys.left.label} nebo šipka vlevo.`,
        `Pravá pálka: ${keys.right.label} nebo šipka vpravo.`,
        `Odpal: podržet a pustit ${keys.plunger.label} nebo šipku dolů. Čím déle, tím silněji.`,
        `Strčení do stolu: ${keys.nudgeLeft.label} zleva, ${keys.nudgeRight.label} zprava, ${keys.nudgeUp.label} zespodu. Moc strkání stůl zablokuje.`,
        'Klávesy se mění v nabídce Hra → Klávesy.',
        'Myší nebo prstem: levá a pravá půlka stolu jsou pálky, podržení odpaluje čekající kuličku.',
      ]),
      el('h3', { textContent: 'Jak na skóre' }),
      list([
        'Trefa do vraku vpravo nahoře spustí výpravu. Blikající světla ukazují, co k ní zbývá.',
        'Každá splněná výprava zvedne hodnost a posune tě hlouběji. Za každou třetí je kulička navíc.',
        'Katapulty v krajních drahách kuličku vrátí, každý jednou za kuličku.',
        'Levé terče zapnou záchranu kuličky, pravé zdraží odrážeče (medúzy a ježky).',
        'Tři horní průjezdy zvednou násobič skóre, stiskem pálky rozsvícená světla posouváš.',
      ]),
    ],
    [{ label: 'OK', value: 'ok' }],
  );
}
