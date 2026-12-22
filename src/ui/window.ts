import { el } from './dom';

export interface WindowOptions {
  title: string;
  icon: string;
  /** Výchozí velikost pro okna s volitelnou velikostí; bez ní se okno řídí obsahem. */
  size?: { width: number; height: number };
  content: Node[];
  /** Minimalizace, obnovení i zavření: hra podle toho pozastaví čas. */
  onVisibility(): void;
  onClose(): void;
}

const NARROW = 700;
const openWindows: XpWindow[] = [];
let covered = false;

/** Spořič zakryje celou plochu: okna se chovají jako schovaná a hry se pozastaví. */
export function setCovered(on: boolean): void {
  covered = on;
  for (const window of openWindows) window.notifyCovered();
}

/** Okno ve stylu Luna. Křížek i minimalizace ho schovají na ikonu na ploše. */
export class XpWindow {
  readonly menuBar = el('nav', { className: 'menu-bar' });
  private readonly root: HTMLElement;
  private readonly maximizeButton = captionButton('max', 'Maximalizovat');

  constructor(private readonly options: WindowOptions) {
    const minimize = captionButton('min', 'Minimalizovat');
    const close = captionButton('close', 'Zavřít');
    const titleBar = el(
      'header',
      { className: 'title-bar' },
      el('img', { src: options.icon, alt: '', width: 16, height: 16 }),
      el('h1', { textContent: options.title }),
      minimize,
      this.maximizeButton,
      close,
    );
    this.menuBar.setAttribute('role', 'menubar');
    this.menuBar.setAttribute('aria-label', `Nabídka hry ${options.title}`);
    this.root = el('main', { className: 'window' }, titleBar, this.menuBar, ...options.content);
    this.root.setAttribute('aria-label', options.title);
    document.body.append(this.root);

    if (options.size) {
      this.root.classList.add('resizable');
      this.root.style.width = `${options.size.width}px`;
      this.root.style.height = `${options.size.height}px`;
      this.setMaximized(innerWidth < NARROW || innerHeight < 480);
    } else {
      this.maximizeButton.disabled = true;
    }

    minimize.addEventListener('click', () => this.hide());
    close.addEventListener('click', () => {
      this.hide();
      options.onClose();
    });
    this.maximizeButton.addEventListener('click', () => this.setMaximized(!this.maximized));
    titleBar.addEventListener('dblclick', (e) => {
      if (options.size && !(e.target as Element).closest('button')) this.setMaximized(!this.maximized);
    });
    this.enableDragging(titleBar);
    this.root.addEventListener('pointerdown', () => this.activate(), { capture: true });
    addEventListener('resize', () => {
      if (!this.maximized) this.moveTo(this.root.offsetLeft, this.root.offsetTop);
    });

    openWindows.push(this);
    this.activate();
  }

  get visible(): boolean {
    return !this.root.hidden && !covered;
  }

  notifyCovered(): void {
    if (!this.root.hidden) this.options.onVisibility();
  }

  /** Aktivní je nejvýš ležící viditelné okno; jen jemu patří klávesy. */
  get active(): boolean {
    return openWindows.findLast((w) => w.visible) === this;
  }

  show(): void {
    const wasHidden = !this.visible;
    this.root.hidden = false;
    this.activate();
    if (wasHidden) this.options.onVisibility();
  }

  hide(): void {
    this.root.hidden = true;
    restack();
    this.options.onVisibility();
  }

  center(): void {
    this.moveTo((innerWidth - this.root.offsetWidth) / 2, (innerHeight - this.root.offsetHeight) / 2);
  }

  /** Po zvětšení obsahu posune okno tak, aby se pokud možno vešlo celé. */
  fitOnScreen(): void {
    this.moveTo(
      Math.max(0, Math.min(this.root.offsetLeft, innerWidth - this.root.offsetWidth)),
      Math.min(this.root.offsetTop, innerHeight - this.root.offsetHeight),
    );
  }

  private activate(): void {
    openWindows.splice(openWindows.indexOf(this), 1);
    openWindows.push(this);
    restack();
  }

  /** Volá se i pro ostatní okna, když se změní pořadí. */
  updateStacking(order: number, active: boolean): void {
    this.root.style.zIndex = String(order + 1);
    this.root.classList.toggle('inactive', !active);
    if (active) document.title = this.options.title;
  }

  private get maximized(): boolean {
    return this.root.classList.contains('maximized');
  }

  private setMaximized(on: boolean): void {
    this.root.classList.toggle('maximized', on);
    const label = on ? 'Obnovit' : 'Maximalizovat';
    this.maximizeButton.title = label;
    this.maximizeButton.setAttribute('aria-label', label);
  }

  private moveTo(x: number, y: number): void {
    if (!this.visible) return;
    // Titulek musí zůstat na dosah, jinak by okno nešlo vrátit.
    this.root.style.left = `${Math.min(innerWidth - 80, Math.max(80 - this.root.offsetWidth, x))}px`;
    this.root.style.top = `${Math.min(innerHeight - 30, Math.max(0, y))}px`;
  }

  private enableDragging(titleBar: HTMLElement): void {
    titleBar.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || this.maximized || (e.target as Element).closest('button')) return;
      const dx = e.clientX - this.root.offsetLeft;
      const dy = e.clientY - this.root.offsetTop;
      titleBar.setPointerCapture(e.pointerId);
      const move = (m: PointerEvent) => this.moveTo(m.clientX - dx, m.clientY - dy);
      titleBar.addEventListener('pointermove', move);
      titleBar.addEventListener('lostpointercapture', () => titleBar.removeEventListener('pointermove', move), {
        once: true,
      });
    });
  }
}

function restack(): void {
  openWindows.forEach((w, order) => w.updateStacking(order, w.active));
}

function captionButton(kind: 'min' | 'max' | 'close', label: string): HTMLButtonElement {
  const button = el('button', { type: 'button', className: `caption-button ${kind}`, title: label });
  button.setAttribute('aria-label', label);
  return button;
}
