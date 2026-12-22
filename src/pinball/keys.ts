import { openDialog } from '../ui/dialog';
import { el } from '../ui/dom';

export type Action = 'left' | 'right' | 'plunger' | 'nudgeLeft' | 'nudgeRight' | 'nudgeUp';

/** Klávesa podle polohy; popisek je znak, který na ní má hráč natištěný. */
export interface Key {
  code: string;
  label: string;
}

export type KeyMap = Record<Action, Key>;

export const DEFAULT_KEYS: KeyMap = {
  left: { code: 'KeyZ', label: 'Y (vedle levého Shiftu)' },
  right: { code: 'Slash', label: '- (vedle pravého Shiftu)' },
  plunger: { code: 'Space', label: 'Mezerník' },
  nudgeLeft: { code: 'KeyX', label: 'X' },
  nudgeRight: { code: 'Period', label: '.' },
  nudgeUp: { code: 'ArrowUp', label: 'Šipka nahoru' },
};

/** Tyhle šipky fungují vždycky, pokud je hráč nepřidělil něčemu jinému. */
const FIXED: Record<string, Action> = { ArrowLeft: 'left', ArrowRight: 'right', ArrowDown: 'plunger' };

const ACTIONS: readonly { action: Action; label: string }[] = [
  { action: 'left', label: 'Levá pálka' },
  { action: 'right', label: 'Pravá pálka' },
  { action: 'plunger', label: 'Odpal' },
  { action: 'nudgeLeft', label: 'Strčit zleva' },
  { action: 'nudgeRight', label: 'Strčit zprava' },
  { action: 'nudgeUp', label: 'Strčit zespodu' },
];

const NAMES: Record<string, string> = {
  Space: 'Mezerník',
  ArrowLeft: 'Šipka vlevo',
  ArrowRight: 'Šipka vpravo',
  ArrowUp: 'Šipka nahoru',
  ArrowDown: 'Šipka dolů',
  ShiftLeft: 'Levý Shift',
  ShiftRight: 'Pravý Shift',
  Enter: 'Enter',
};

/** Klávesy, které už ve hře něco dělají. */
const RESERVED = ['Escape', 'Tab', 'F1', 'F2', 'F3', 'KeyP'];

export function actionFor(keys: KeyMap, code: string): Action | undefined {
  return ACTIONS.find(({ action }) => keys[action].code === code)?.action ?? FIXED[code];
}

/** Přidělí klávesu akci; když ji už měla jiná, vymění si je. */
export function assignKey(keys: KeyMap, action: Action, key: Key): KeyMap {
  const other = ACTIONS.find((a) => a.action !== action && keys[a.action].code === key.code)?.action;
  return { ...keys, ...(other && { [other]: keys[action] }), [action]: key };
}

export async function askKeys(current: KeyMap): Promise<KeyMap | null> {
  let keys = current;
  let waiting: Action | null = null;
  const buttons = new Map<Action, HTMLButtonElement>();
  const render = () => {
    for (const [action, button] of buttons) {
      button.textContent = waiting === action ? 'Stiskni klávesu…' : keys[action].label;
    }
  };
  const rows = ACTIONS.map(({ action, label }) => {
    const button = el('button', { type: 'button', className: 'xp-button' });
    button.setAttribute('aria-label', `${label}: změnit klávesu`);
    button.addEventListener('click', () => {
      waiting = action;
      render();
    });
    button.addEventListener('blur', () => {
      if (waiting === action) waiting = null;
      render();
    });
    button.addEventListener('keydown', (e) => {
      if (waiting !== action) return;
      e.preventDefault();
      e.stopPropagation();
      if (!RESERVED.includes(e.code)) {
        const name = NAMES[e.code] ?? (e.key.length === 1 ? e.key.toUpperCase() : e.code);
        keys = assignKey(keys, action, { code: e.code, label: name });
      }
      waiting = null;
      render();
    });
    // Mezerník mačká tlačítko až při puštění, to by hned začalo nové čekání.
    button.addEventListener('keyup', (e) => e.code === 'Space' && e.preventDefault());
    buttons.set(action, button);
    return el('div', { className: 'pb-key' }, el('span', { textContent: label }), button);
  });
  render();
  const reset = el('button', { type: 'button', className: 'xp-button', textContent: 'Výchozí' });
  reset.addEventListener('click', () => {
    keys = DEFAULT_KEYS;
    render();
  });
  const note = 'Klikni na klávesu a stiskni novou. Šipky vlevo, vpravo a dolů fungují vždy také.';
  const answer = await openDialog(
    'Klávesy',
    [...rows, el('p', { className: 'note', textContent: note })],
    [
      { label: 'OK', value: 'ok' },
      { label: 'Storno', value: '' },
    ],
    [reset],
  );
  return answer === 'ok' ? keys : null;
}
