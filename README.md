# Solitaire

Klondike ve stylu Solitaire z Windows XP. Vite, TypeScript a Three.js.

```sh
npm install
npm run dev      # vývojový server na http://localhost:5173
npm run build    # kontrola typů a produkční sestavení do dist/
npm test         # testy pravidel a bodování
```

Potřebuje Node 22.12 nebo novější.

## Ovládání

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

## Skóre na čas

Bodování odpovídá standardnímu bodování z Windows: každých 10 vteřin stojí 2 body
a za dohrání je bonus `700 000 / počet vteřin` (hra pod 30 vteřin bonus nemá).
Čas běží od prvního tahu a zastaví se při minimalizaci okna nebo přepnutí panelu.
Deset nejlepších časů pro každý způsob tažení se ukládá do `localStorage`.

## Struktura

- `src/game` – pravidla, bodování a undo, bez závislosti na vykreslování
- `src/render` – scéna v Three.js, kreslení karet a závěrečný efekt (`cascade.ts`)
- `src/ui` – okno, nabídky, dialogy a ovládání myší
- `src/app.ts` – spojuje hru, scénu a rozhraní

## Grafika karet

Figury, znaky a číslice vycházejí ze sady [Adriana Kennarda](https://www.me.uk/cards/)
(CC0), převzaté z balíčku [@letele/playing-cards](https://github.com/letele/playing-cards).
Ruby karet, ikona a pozadí jsou vlastní, žádná grafika nepochází z Windows.
