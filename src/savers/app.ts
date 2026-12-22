import icon from '../assets/savers.svg';
import { OK_CANCEL, openDialog } from '../ui/dialog';
import { el } from '../ui/dom';
import { XpWindow } from '../ui/window';
import { RANDOM, SAVERS, findSaver } from './catalog';
import { runSaver } from './fullscreen';
import { playSaver, type Player } from './player';
import { loadSettings, saveSettings, type SaverSettings } from './settings';

const MAX_WAIT = 60;

/** Okno s výběrem spořiče a náhledem na malém monitoru, jako bývalo ve vlastnostech zobrazení. */
export class SaversApp {
  private settings = loadSettings();
  private player: Player | null = null;
  private running = false;
  private readonly screen = el('div', { className: 'monitor-screen' });
  readonly window: XpWindow;

  constructor() {
    const select = el('select', { id: 'saver-select' });
    for (const { id, label } of SAVERS) select.append(el('option', { value: id, textContent: label }));
    select.append(el('option', { value: RANDOM, textContent: 'Náhodný' }));
    select.value = this.settings.id;
    select.addEventListener('change', () => this.change({ id: select.value }));

    const options = el('button', { type: 'button', className: 'xp-button', textContent: 'Nastavení…' });
    options.addEventListener('click', () => this.askOptions());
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
          el('div', { className: 'savers-row' }, select, options, start),
          el(
            'div',
            { className: 'savers-row' },
            el('label', {}, auto, 'Spouštět samo po'),
            wait,
            'min nečinnosti',
          ),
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
    if (this.running || !this.window?.visible) return;
    this.player = playSaver(this.screen, findSaver(this.settings.id), this.settings);
  }

  private async askOptions(): Promise<void> {
    const { settings } = this;
    const known = SAVERS.find((s) => s.id === settings.id);
    const fields = known ? (known.fields ?? []) : (['text', 'clock', 'map'] as const);
    const speed = el('input', { type: 'range', min: '0.4', max: '2.2', step: '0.2', value: String(settings.speed) });
    const text = el('input', { type: 'text', value: settings.text, maxLength: 60, required: true });
    const clock = el('input', { type: 'checkbox', checked: settings.clock });
    const map = el('input', { type: 'checkbox', checked: settings.map });
    const rows = [el('label', {}, el('span', { textContent: 'Rychlost' }), speed)];
    if (fields.includes('text')) rows.push(el('label', {}, el('span', { textContent: 'Text' }), text));
    if (fields.includes('clock')) rows.push(el('label', {}, el('span', { textContent: 'Hodiny' }), clock));
    if (fields.includes('map')) rows.push(el('label', {}, el('span', { textContent: 'Plánek' }), map));
    const answer = await openDialog(
      `Nastavení: ${known?.label ?? 'Náhodný'}`,
      [el('div', { className: 'numbers names' }, ...rows)],
      OK_CANCEL,
    );
    if (answer !== 'ok') return;
    this.change({
      speed: speed.valueAsNumber,
      text: text.value.trim() || settings.text,
      clock: clock.checked,
      map: map.checked,
    });
  }
}
