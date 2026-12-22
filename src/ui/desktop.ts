import { el } from './dom';
import { readStored, writeStored } from './storage';

export interface DesktopApp {
  id: string;
  label: string;
  icon: string;
  /** Spustí hru; načte se až při prvním otevření. */
  start(): Promise<{ window: { show(): void } }>;
}

const LAST_KEY = 'solitare.lastApp';

/** Ikony na ploše. Po načtení stránky se otevře naposledy spuštěná hra. */
export async function setupDesktop(apps: readonly DesktopApp[]): Promise<void> {
  const icons = el('nav', { className: 'desktop-icons' });
  icons.setAttribute('aria-label', 'Plocha');
  document.body.prepend(icons);

  const launchers = new Map(
    apps.map((app) => {
      let running: ReturnType<DesktopApp['start']> | null = null;
      const launch = async () => {
        writeStored(LAST_KEY, app.id);
        const first = running === null;
        running ??= app.start();
        try {
          const { window } = await running;
          if (!first) window.show();
        } catch (error) {
          running = null;
          console.error(error);
          alertFailure(app.label);
        }
      };
      const button = el(
        'button',
        { type: 'button', className: 'desktop-icon' },
        el('img', { src: app.icon, alt: '', width: 40, height: 40 }),
        el('span', { textContent: app.label }),
      );
      button.addEventListener('click', launch);
      icons.append(button);
      return [app.id, launch] as const;
    }),
  );
  const last = readStored(LAST_KEY);
  await (launchers.get(String(last)) ?? launchers.get(apps[0]!.id))?.();
}

function alertFailure(label: string): void {
  const text = `Hru ${label} se nepodařilo spustit. Prohlížeč nejspíš nepodporuje WebGL 2.`;
  const note = el('p', { className: 'failure', textContent: text });
  note.setAttribute('role', 'alert');
  document.querySelector('.failure')?.remove();
  document.body.append(note);
}
