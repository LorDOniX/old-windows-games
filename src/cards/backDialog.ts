import { OK_CANCEL, openDialog } from '../ui/dialog';
import { el } from '../ui/dom';
import { CARD_BACKS, drawBack } from './cardBacks';
import { CARD_H, CARD_W } from './metrics';

export async function askCardBack(current: string): Promise<string | null> {
  const grid = el('div', { className: 'backs' });
  for (const back of CARD_BACKS) {
    const canvas = el('canvas', { width: CARD_W * 3, height: CARD_H * 3 });
    drawBack(canvas.getContext('2d')!, back.id);
    const radio = el('input', { type: 'radio', name: 'back', value: back.id, checked: back.id === current });
    radio.setAttribute('aria-label', back.name);
    grid.append(el('label', { title: back.name }, radio, canvas));
  }
  const answer = await openDialog('Vybrat rub karet', [grid], OK_CANCEL);
  if (answer !== 'ok') return null;
  return grid.querySelector<HTMLInputElement>('input:checked')?.value ?? null;
}
