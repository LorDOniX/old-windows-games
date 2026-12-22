/** Rozměry karty z původního cards.dll. Karetní hry počítají v těchto jednotkách. */
export const CARD_W = 71;
export const CARD_H = 96;

/** Titulek, nabídka, stavový řádek a rámeček okna. */
const CHROME_H = 78;
const CHROME_W = 8;

/** Velikost okna, do kterého se vejde plátno daných rozměrů, zvětšená podle obrazovky. */
export function windowSizeFor(feltW: number, feltH: number): { width: number; height: number } {
  const scale = Math.max(1, Math.min((innerWidth * 0.86) / feltW, (innerHeight * 0.86 - CHROME_H) / feltH, 2.4));
  return { width: Math.round(feltW * scale) + CHROME_W, height: Math.round(feltH * scale) + CHROME_H };
}
