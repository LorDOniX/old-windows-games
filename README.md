# Solitaire, FreeCell, Srdce, Hledání min, pinball Hlubina a spořiče

Hry a spořiče obrazovky na jedné ploše ve stylu Windows XP. Vite, TypeScript a Three.js.

```sh
npm install
npm run dev      # vývojový server na http://localhost:5173
npm run build    # kontrola typů a produkční sestavení do dist/
npm test         # testy pravidel a fyziky
```

Potřebuje Node 22.12 nebo novější.

## Solitaire

| Akce | Jak |
| --- | --- |
| Líznout / otočit balíček | klik na balíček |
| Přesunout karty | tažení |
| Otočit zakrytou kartu | klik (nebo automaticky, viz Hra → Možnosti) |
| Poslat kartu na cílové místo | dvojklik |
| Poslat na cílová místa vše, co jde | pravé tlačítko |
| Nová hra / zpět | F2 / Ctrl+Z (na Macu i Cmd+Z) |
| Předvést závěrečný efekt | Alt+Shift+2 nebo Nápověda → Předvést závěrečný efekt |

Jakmile jsou odkryté všechny karty a balíček je prázdný, je vyhráno: čas se zastaví a zbylé
karty samy odletí na cílová místa.

### Skóre na čas

Bodování odpovídá standardnímu bodování z Windows: každých 10 vteřin stojí 2 body
a za dohrání je bonus `700 000 / počet vteřin` (hra pod 30 vteřin bonus nemá).
Čas běží od prvního tahu a zastaví se při minimalizaci okna nebo přepnutí panelu.
Deset nejlepších časů pro každý způsob tažení se ukládá do `localStorage`.

## FreeCell

| Akce | Jak |
| --- | --- |
| Přesunout karty | tažení, nebo klik na sloupec a pak na cíl |
| Odložit kartu | dvojklik: na cílové místo, jinak do volného pole |
| Ukázat zakrytou kartu | podržet pravé tlačítko |
| Nová hra / vybrat číslo / zpět | F2 / F3 / Ctrl+Z |

Hry mají čísla 1 až 1 000 000 a rozdávají se stejně jako ve Windows, takže třeba hra 11982
je i tady neřešitelná. Nepotřebné karty odlétají na cílová místa samy. Statistika a nejlepší
časy se ukládají do `localStorage`.

## Srdce

Proti třem počítačovým hráčům, kteří vidí jen vlastní karty a to, co už bylo zahráno.
Klikem se vybírají karty k předání i karta do štychu. F2 je nová hra, F9 skóre. Hraje se
do 100 bodů a kdo sebere všech 26, připíše je ostatním.

## Hledání min

| Akce | Jak |
| --- | --- |
| Odkrýt políčko | levé tlačítko |
| Vlajka, otazník, zrušit | pravé tlačítko, Ctrl + klik, na dotyku podržení |
| Odkrýt okolí čísla | dvojklik, obě tlačítka naráz, prostřední tlačítko nebo Shift + klik |
| Nová hra | smajlík nebo F2 |

Obtížnosti a meze vlastního pole jsou jako ve Windows XP: začátečník 9 × 9 s 10 minami,
pokročilý 16 × 16 se 40 a expert 30 × 16 s 99. První odkrytí nikdy nevybuchne.
Nejlepší časy se ukládají pro každou obtížnost kromě vlastní.

## Hlubina

Vlastní 3D pinball s podmořským stolem. Stůl, výpravy, grafika i zvuky jsou původní.

| Akce | Jak |
| --- | --- |
| Pálky | šipky vlevo a vpravo, nebo krajní klávesy spodní řady (Y/Z a pomlčka/lomítko) |
| Odpal | podržet a pustit mezerník nebo šipku dolů |
| Strčit do stolu | X, tečka, šipka nahoru |
| Pauza, nová hra | P, F2 |
| Myš a dotyk | levá a pravá půlka stolu jsou pálky, podržení odpaluje |

Klávesy jdou změnit v nabídce Hra. Hrát může až čtveřice hráčů, kteří se střídají po kuličce.
Stůl má detailní modely a jemnou záři. Dobová grafika (`retro.ts`) místo toho kreslí v nízkém
rozlišení s malou paletou a zapíná se v nabídce Hra.

Trefa do vraku spustí výpravu, splněná výprava zvedne hodnost. Fyzika běží v kroku 1 ms
nezávisle na snímkové frekvenci. Rozložení stolu je celé v `src/pinball/table.ts`.

## Spořiče obrazovky

Ikona na ploše otevře výběr s náhledem. Jsou tu všechny systémové spořiče z Windows 95 a 98:
3D bludiště, květinová krabice, létající objekty, potrubí, 3D text, běžící text, křivky a barvy,
létající okna, Mystifikace, prázdná obrazovka a průlet vesmírem, plus náhodný výběr.

K nim patří pět vlastních podle nápadů z tematických spořičů: čočka, která putuje po ploše
a zkresluje ji, kostky, na které se plocha rozřeže, součástky nad deskou plošných spojů,
strašidelný dům v noci a prezentace vlastních fotek.

Každý spořič má v Nastavení vlastní volby, u povrchů jde použít i vlastní obrázek.
Obrázky a fotky se zmenší a uloží jen v prohlížeči (IndexedDB), nikam se neposílají.
Fotky ve formátu HEIC umí otevřít jen Safari.

Spořič ukončí pohyb myši, klik nebo klávesa a rozehraná hra se mezitím pozastaví.

Spořič se umí spustit i sám po nastavené nečinnosti. Prohlížeč pak nedovolí celou obrazovku,
takže zakryje jen stránku.

## Struktura

- `src/cards` – společný základ karetních her: kreslení karet, stůl v Three.js (`cardTable.ts`),
  myš (`pointer.ts`) a závěrečný efekt (`cascade.ts`)
- `src/solitaire` – Solitaire: `klondike.ts` pravidla, `scoring.ts` bodování, `board.ts` rozložení
- `src/freecell` – FreeCell: `freecell.ts` pravidla a rozdávání podle čísla, `board.ts` rozložení
- `src/hearts` – Srdce: `hearts.ts` pravidla, `bot.ts` počítačoví hráči, `board.ts` rozložení
- `src/mines` – Hledání min: `minefield.ts` jsou pravidla, `view.ts` a `sprites.ts` vykreslení
- `src/pinball` – Hlubina: `table.ts` rozložení stolu, `physics.ts` kulička a pálky, `rules.ts` výpravy
  a skóre, `view.ts` scéna, `models.ts` modely, `art.ts` potisk, `sound.ts` a `music.ts` zvuky a hudba
- `src/savers` – spořiče: `catalog.ts` seznam, `options.ts` volby každého z nich, `flat.ts` ploché,
  ostatní po souborech, `desktop.ts` snímek plochy, `pictures.ts` vlastní obrázky,
  `fullscreen.ts` spuštění a hlídání nečinnosti, `app.ts` okno s náhledem
- `src/ui` – společná plocha, okna, nabídky, dialogy a nejlepší časy

## Grafika

Figury, znaky a číslice vycházejí ze sady [Adriana Kennarda](https://www.me.uk/cards/)
(CC0), převzaté z balíčku [@letele/playing-cards](https://github.com/letele/playing-cards).
Ruby karet, miny, pinball, spořiče, ikony a pozadí jsou vlastní, žádná grafika nepochází z Windows.
