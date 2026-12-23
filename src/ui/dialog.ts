import { el } from './dom';

export const dialogOpen = (): boolean => document.querySelector('dialog[open]') !== null;

/** Modální okno. Slib se splní hodnotou stisknutého tlačítka, Esc a křížek vrací ''. */
export function openDialog(
  title: string,
  body: Node[],
  buttons: { label: string; value: string }[],
  extra: Node[] = [],
): Promise<string> {
  const close = el('button', { type: 'button', className: 'caption-button close' });
  close.setAttribute('aria-label', 'Zavřít');
  const row = el('div', { className: 'dialog-buttons' }, ...extra);
  buttons.forEach(({ label, value }, i) => {
    row.append(el('button', { type: 'submit', className: 'xp-button', value, textContent: label, autofocus: i === 0 }));
  });
  const form = el('form', { method: 'dialog' }, el('div', { className: 'dialog-body' }, ...body), row);
  const heading = el('h2', { textContent: title });
  const dialog = el('dialog', { className: 'xp-dialog' }, el('header', {}, heading, close), form);
  dialog.setAttribute('aria-label', title);
  close.addEventListener('click', () => dialog.close(''));
  document.body.append(dialog);
  dialog.showModal();
  return new Promise((resolve) => {
    dialog.addEventListener('close', () => {
      dialog.remove();
      resolve(dialog.returnValue);
    });
  });
}

export async function askYesNo(title: string, text: string): Promise<boolean> {
  const answer = await openDialog(
    title,
    [el('p', { textContent: text })],
    [{ label: 'Ano', value: 'yes' }, { label: 'Ne', value: '' }],
  );
  return answer === 'yes';
}

export const OK_CANCEL = [
  { label: 'OK', value: 'ok' },
  { label: 'Storno', value: '' },
];
