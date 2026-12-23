import icon from '../assets/savers.svg';
import { el } from '../ui/dom';
import { XpWindow } from '../ui/window';
import { RANDOM, SAVERS, findSaver } from './catalog';
import { askOptions } from './dialog';
import { runSaver } from './fullscreen';
import { playSaver, type Player } from './player';
import { hasPhotos, loadSettings, saveSettings, storedOptions, type SaverSettings } from './settings';

const MAX_WAIT = 60;

/** Okno s výběrem spořiče a náhledem na malém monitoru, jako bývalo ve vlastnostech zobrazení. */
export class SaversApp {
  private settings = loadSettings();
  private player: Player | null = null;
  private running = false;
  private readonly screen = el('div', { className: 'monitor-screen' });
  private readonly status = el('p', { className: 'savers-status' });
  private readonly optionsButton = el('button', { type: 'button', className: 'xp-button', textContent: 'Nastavení…' });
  readonly window: XpWindow;

  constructor() {
    const select = el('select', { id: 'saver-select' });
    for (const { id, label } of SAVERS) select.append(el('option', { value: id, textContent: label }));
    select.append(el('option', { value: RANDOM, textContent: 'Náhodný' }));
    select.value = this.settings.id;
    select.addEventListener('change', () => this.change({ id: select.value }));

    this.status.setAttribute('role', 'status');
    this.optionsButton.addEventListener('click', () => this.askOptions());
    const start = el('button', { type: 'button', className: 'xp-button', textContent: 'Spustit' });
    start.addEventListener('click', () => this.start());

    const wait = el('input', { type: 'number', min: '1', max: String(MAX_WAIT), value: String(this.settings.wait || 10) });
    wait.setAttribute('aria-label', 'Počet minut nečinnosti');
    const auto = el('input', { type: 'checkbox', checked: this.settings.wait > 0 });
    const updateWait = () => {
      const minutes = Math.min(MAX_WAIT, Math.max(1, Math.round(wait.valueAsNumber) || 1));
      wait.disabled = !auto.checked;
      this.settings = { ...this.settings, wait: auto.checked ? minutes : 0 };
      saveSettings(this.settings);
    };
    wait.disabled = !auto.checked;
    wait.addEventListener('change', updateWait);
    auto.addEventListener('change', updateWait);

    const label = el('label', { textContent: 'Spořič obrazovky', htmlFor: select.id });
    this.window = new XpWindow({
      title: 'Spořiče obrazovky',
      icon,
      content: [
        el(
          'div',
          { className: 'savers' },
          el('div', { className: 'monitor' }, this.screen),
          label,
          el('div', { className: 'savers-row' }, select, this.optionsButton, start),
          el(
            'div',
            { className: 'savers-row' },
            el('label', {}, auto, 'Spouštět samo po'),
            wait,
            'min nečinnosti',
          ),
          this.status,
        ),
      ],
      onVisibility: () => this.preview(),
      onClose: () => {},
    });
    this.window.menuBar.remove();
    this.window.center();
    this.preview();
  }

  private async start(): Promise<void> {
    this.running = true;
    this.preview();
    await runSaver(this.settings);
    this.running = false;
    this.preview();
  }

  private change(next: Partial<SaverSettings>): void {
    this.settings = { ...this.settings, ...next };
    saveSettings(this.settings);
    this.preview();
  }

  /** Náhled běží jen ve viditelném okně, aby zbytečně nezatěžoval grafiku. */
  private preview(): void {
    this.player?.stop();
    this.player = null;
    const info = SAVERS.find((s) => s.id === this.settings.id);
    this.optionsButton.disabled = !info || Object.keys(info.fields).length === 0;
    if (this.running || !this.window?.visible) return;
    const shown = info ?? findSaver(RANDOM, hasPhotos(this.settings));
    this.player = playSaver(this.screen, shown, storedOptions(this.settings, shown));
  }

  private async askOptions(): Promise<void> {
    const info = SAVERS.find((s) => s.id === this.settings.id);
    if (!info) return;
    const options = await askOptions(info, storedOptions(this.settings, info), (message) => {
      this.status.textContent = message;
    });
    if (options) this.change({ options: { ...this.settings.options, [info.id]: options } });
  }
}
