import type { SaverInfo } from './catalog';
import { captureDesktop, captureWallpaper } from './desktop';
import type { Field } from './fields';
import { PICTURE_SIZE, loadPictures, toCanvas } from './pictures';
import { OWN, type Stored } from './settings';

export const pictureKey = (saver: string, field: string): string => `${saver}.${field}`;

/**
 * Promění uložené volby na hodnoty pro spořič: vlastní obrázky a snímek plochy načte předem,
 * aby už samotný spořič na nic nečekal.
 */
export async function resolveOptions(info: SaverInfo, stored: Record<string, Stored>): Promise<Record<string, unknown>> {
  const values = Object.entries(info.fields).map(
    async ([key, field]) => [key, await resolve(field, stored[key]!, pictureKey(info.id, key))] as const,
  );
  return Object.fromEntries(await Promise.all(values));
}

async function resolve(field: Field, value: Stored, key: string): Promise<unknown> {
  if (field.kind === 'photos') return value === 0 ? [] : loadPictures(key).catch(() => []);
  if (field.kind !== 'surface') return value;
  if (value === OWN) {
    try {
      const [file] = await loadPictures(key);
      if (file) return await toCanvas(file, PICTURE_SIZE);
    } catch (error) {
      console.warn('Vlastní obrázek se nepodařilo načíst.', error);
    }
    return capture(field.initial);
  }
  return capture(value);
}

function capture(value: Stored): unknown {
  if (value === 'desktop') return captureDesktop();
  if (value === 'wallpaper') return captureWallpaper();
  return value;
}
