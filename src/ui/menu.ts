import { el } from './dom';

export interface MenuItem {
  label: string;
  shortcut?: string;
  enabled?: () => boolean;
  /** Položky s touto funkcí se zatrhávají. */
  checked?: () => boolean;
  run: () => void;
}

export interface Menu {
  label: string;
  items: (MenuItem | 'separator')[];
}

/** Nabídky v horní liště: otevírají se klikem, přejížděním i šipkami. */
export function buildMenuBar(bar: HTMLElement, menus: Menu[]): void {
  let open = -1;
  const tops: HTMLButtonElement[] = [];
  const popups: HTMLElement[] = [];

  const itemsOf = (i: number) =>
    [...popups[i]!.querySelectorAll<HTMLButtonElement>('button:not([aria-disabled="true"])')];

  const show = (index: number, focusFirst = false) => {
    open = index;
    popups.forEach((popup, i) => {
      popup.hidden = i !== index;
      tops[i]!.setAttribute('aria-expanded', String(i === index));
    });
    if (index < 0) return;
    menus[index]!.items.forEach((item, i) => {
      if (item === 'separator') return;
      const button = popups[index]!.children[i]!;
      button.setAttribute('aria-disabled', String(!(item.enabled?.() ?? true)));
      if (item.checked) button.setAttribute('aria-checked', String(item.checked()));
    });
    if (focusFirst) itemsOf(index)[0]?.focus();
  };

  menus.forEach((menu, index) => {
    const top = el('button', { type: 'button', className: 'menu-top', textContent: menu.label });
    top.setAttribute('role', 'menuitem');
    top.setAttribute('aria-haspopup', 'menu');
    top.setAttribute('aria-expanded', 'false');
    top.addEventListener('click', (e) => show(open === index ? -1 : index, e.detail === 0));
    top.addEventListener('pointerenter', () => open >= 0 && show(index));

    const popup = el('div', { className: 'menu-popup', hidden: true });
    popup.setAttribute('role', 'menu');
    for (const item of menu.items) {
      if (item === 'separator') {
        popup.append(el('hr'));
        continue;
      }
      const button = el('button', { type: 'button' }, el('span', { textContent: item.label }));
      if (item.shortcut) button.append(el('kbd', { textContent: item.shortcut }));
      button.setAttribute('role', item.checked ? 'menuitemcheckbox' : 'menuitem');
      button.addEventListener('pointerenter', () => button.focus());
      button.addEventListener('click', () => {
        if (button.getAttribute('aria-disabled') === 'true') return;
        show(-1);
        button.blur();
        item.run();
      });
      popup.append(button);
    }
    tops.push(top);
    popups.push(popup);
    bar.append(el('div', { className: 'menu' }, top, popup));
  });

  bar.addEventListener('keydown', (e) => {
    const current = open >= 0 ? open : tops.indexOf(document.activeElement as HTMLButtonElement);
    if (current < 0) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      const next = (current + (e.key === 'ArrowRight' ? 1 : -1) + menus.length) % menus.length;
      if (open >= 0) show(next, true);
      else tops[next]!.focus();
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (open < 0) {
        show(current, true);
      } else {
        const items = itemsOf(open);
        const at = items.indexOf(document.activeElement as HTMLButtonElement);
        const step = e.key === 'ArrowDown' ? 1 : -1;
        items.at(at < 0 && step < 0 ? -1 : (at + step) % items.length)?.focus();
      }
    } else if (e.key === 'Escape' && open >= 0) {
      show(-1);
      tops[current]!.focus();
    } else {
      return;
    }
    e.preventDefault();
    e.stopPropagation();
  });

  document.addEventListener('pointerdown', (e) => {
    if (open >= 0 && !bar.contains(e.target as Node)) show(-1);
  });
}
