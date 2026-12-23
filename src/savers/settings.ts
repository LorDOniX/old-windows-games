import { readStored, writeStored } from '../ui/storage';
import type { SaverInfo } from './catalog';
import type { Field } from './fields';

export type Stored = string | number | boolean;

export interface SaverSettings {
  id: string;
  /** Po kolika minutách nečinnosti se spořič spustí sám; 0 nikdy. */
  wait: number;
  /** Volby každého spořiče zvlášť; co chybí, má výchozí hodnotu. */
  options: Record<string, Record<string, Stored>>;
}

/** Hodnota volby `surface`, která znamená obrázek uložený uživatelem. */
export const OWN = 'own';

const KEY = 'savers.settings';

export const loadSettings = (): SaverSettings => ({
  id: 'windows',
  wait: 0,
  options: {},
  ...(readStored(KEY) as Partial<SaverSettings> | null),
});

export const saveSettings = (settings: SaverSettings): void => writeStored(KEY, settings);

export const hasPhotos = (settings: SaverSettings): boolean => Number(settings.options.photos?.photos ?? 0) > 0;

/** Uložené volby spořiče doplněné o výchozí; neznámé hodnoty se nahradí výchozí. */
export function storedOptions(settings: SaverSettings, info: SaverInfo): Record<string, Stored> {
  const saved = settings.options[info.id] ?? {};
  return Object.fromEntries(
    Object.entries(info.fields).map(([key, field]) => [key, valid(field, saved[key]) ? saved[key]! : field.initial]),
  );
}

function valid(field: Field, value: Stored | undefined): boolean {
  if (typeof value !== typeof field.initial) return false;
  if (field.kind === 'range') return (value as number) >= field.min && (value as number) <= field.max;
  if (field.kind === 'choice') return Object.hasOwn(field.choices, value as string);
  if (field.kind === 'surface') return value === OWN || Object.hasOwn(field.choices, value as string);
  return true;
}
