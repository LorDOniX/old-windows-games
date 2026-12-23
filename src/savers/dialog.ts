import { OK_CANCEL, openDialog } from '../ui/dialog';
import { el } from '../ui/dom';
import type { SaverInfo } from './catalog';
import type { Field } from './fields';
import { PHOTO_SIZE, PICTURE_SIZE, savePictures, shrink } from './pictures';
import { pictureKey } from './resolve';
import { OWN, type Stored } from './settings';

interface Control {
  node: HTMLElement;
  /** Nová hodnota; obrázky se při tom uloží. */
  read(): Stored | Promise<Stored>;
}

type Report = (message: string) => void;

/** Dialog sestavený podle popisu voleb. Vrací nové volby, při stornu null. */
export async function askOptions(
  info: SaverInfo,
  stored: Record<string, Stored>,
  report: Report,
): Promise<Record<string, Stored> | null> {
  const controls: [string, Control][] = [];
  const rows: HTMLElement[] = [];
  for (const [key, field] of Object.entries(info.fields)) {
    const control = controlFor(field, stored[key]!, pictureKey(info.id, key), report);
    const input = control.node.matches('input, select') ? control.node : control.node.querySelector('input, select')!;
    input.id = `saver-${key}`;
    controls.push([key, control]);
    rows.push(el('label', { textContent: field.label, htmlFor: input.id }), control.node);
  }
  const body = el('div', { className: 'saver-options' }, ...rows);
  const answer = await openDialog(`Nastavení: ${info.label}`, [body], OK_CANCEL);
  if (answer !== 'ok') return null;
  report('');
  const values: Record<string, Stored> = {};
  for (const [key, control] of controls) {
    try {
      values[key] = await control.read();
    } catch (error) {
      console.error(error);
      report('Obrázky se nepodařilo uložit, v prohlížeči na ně nejspíš není místo.');
      values[key] = stored[key]!;
    }
  }
  return values;
}

function controlFor(field: Field, value: Stored, key: string, report: Report): Control {
  switch (field.kind) {
    case 'check': {
      const node = el('input', { type: 'checkbox', checked: value as boolean });
      return { node, read: () => node.checked };
    }
    case 'range': {
      const { min, max, step } = field;
      const node = el('input', { type: 'range', min: `${min}`, max: `${max}`, step: `${step}`, value: `${value}` });
      return { node, read: () => node.valueAsNumber };
    }
    case 'color': {
      const node = el('input', { type: 'color', value: String(value) });
      return { node, read: () => node.value };
    }
    case 'text': {
      const node = el('input', { type: 'text', value: String(value), maxLength: 60, required: true });
      return { node, read: () => node.value.trim() || value };
    }
    case 'choice': {
      const node = selectOf(field.choices, value);
      return { node, read: () => node.value };
    }
    case 'surface':
      return surfaceControl(field.choices, value, key, report);
    case 'photos':
      return photosControl(value as number, key, report);
  }
}

function selectOf(choices: Record<string, string>, value: Stored): HTMLSelectElement {
  const select = el('select');
  for (const [id, label] of Object.entries(choices)) select.append(el('option', { value: id, textContent: label }));
  select.value = String(value);
  return select;
}

function surfaceControl(choices: Record<string, string>, value: Stored, key: string, report: Report): Control {
  const select = selectOf({ ...choices, [OWN]: 'Vlastní obrázek' }, value);
  const file = el('input', { type: 'file', accept: 'image/*' });
  file.setAttribute('aria-label', 'Soubor s obrázkem');
  const update = () => {
    file.hidden = select.value !== OWN;
    // Bez dříve uloženého obrázku je potřeba nějaký vybrat.
    file.required = !file.hidden && value !== OWN;
  };
  select.addEventListener('change', update);
  update();
  return {
    node: el('div', { className: 'wide' }, select, file),
    async read() {
      if (select.value !== OWN || !file.files?.length) return select.value;
      const pictures = await shrink([...file.files], PICTURE_SIZE);
      if (pictures.length === 0) {
        report('Tenhle obrázek prohlížeč neumí otevřít.');
        return value;
      }
      await savePictures(key, pictures);
      return OWN;
    },
  };
}

function photosControl(count: number, key: string, report: Report): Control {
  const files = el('input', { type: 'file', accept: 'image/*', multiple: true });
  const folder = el('input', { type: 'file', webkitdirectory: true });
  folder.setAttribute('aria-label', 'Celá složka s fotkami');
  // Platí to, co se vybralo naposledy.
  files.addEventListener('change', () => (folder.value = ''));
  folder.addEventListener('change', () => (files.value = ''));
  const node = el(
    'div',
    { className: 'wide' },
    el('span', { textContent: count > 0 ? `Uloženo fotek: ${count}` : 'Zatím žádné nejsou' }),
    'Vybrat fotky:',
    files,
    'Nebo celou složku:',
    folder,
  );
  return {
    node,
    async read() {
      const chosen = [...(files.files ?? []), ...(folder.files ?? [])].filter(({ type }) => type.startsWith('image/'));
      if (chosen.length === 0) {
        if (folder.files?.length) report('Ve složce nejsou žádné obrázky.');
        return count;
      }
      const kept = await shrink(chosen, PHOTO_SIZE, (done) => report(`Připravuju fotky: ${done + 1} z ${chosen.length}`));
      if (kept.length === 0) {
        report('Tyhle fotky prohlížeč neumí otevřít.');
        return count;
      }
      await savePictures(key, kept);
      const skipped = chosen.length - kept.length;
      report(`Uloženo fotek: ${kept.length}${skipped > 0 ? `, neumím otevřít: ${skipped}` : ''}`);
      return kept.length;
    },
  };
}
