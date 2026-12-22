import { el } from './dom';

/** Jednoduchá tabulka výsledků. */
export function dataTable(caption: string, headings: string[], rows: string[][]): HTMLElement {
  const body = el('tbody');
  for (const row of rows) body.append(el('tr', {}, ...row.map((textContent) => el('td', { textContent }))));
  if (rows.length === 0) {
    const empty = el('td', { colSpan: headings.length, className: 'note', textContent: 'Zatím žádná dohraná hra.' });
    body.append(el('tr', {}, empty));
  }
  const head = el('tr', {}, ...headings.map((h) => el('th', { textContent: h, scope: 'col' })));
  return el('table', {}, el('caption', { textContent: caption }), el('thead', {}, head), body);
}
