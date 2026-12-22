import { el } from '../ui/dom';
import type { CardTable } from './cardTable';

export interface Felt {
  canvas: HTMLCanvasElement;
  holder: HTMLElement;
}

/** Zelená plocha okna s plátnem; další prvky se dají přidat nad ně. */
export function createFelt(...overlay: Node[]): Felt {
  const canvas = el('canvas', { className: 'felt' });
  canvas.setAttribute('aria-label', 'Herní plocha');
  return { canvas, holder: el('div', { className: 'felt-holder' }, canvas, ...overlay) };
}

/** Drží velikost plátna podle okna; `--unit` je pak velikost jednotky karet pro prvky nad plátnem. */
export function keepFitted(table: CardTable, holder: HTMLElement): void {
  const fit = () => {
    table.resize(holder.clientWidth, holder.clientHeight, devicePixelRatio);
    holder.style.setProperty('--unit', `${table.unit}px`);
  };
  fit();
  new ResizeObserver(fit).observe(holder);
  addEventListener('resize', fit);
}
