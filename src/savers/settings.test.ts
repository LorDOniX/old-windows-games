import { expect, test } from 'vitest';
import { SAVERS, findSaver } from './catalog';
import { OWN, storedOptions, type SaverSettings, type Stored } from './settings';

const pipes = findSaver('pipes', false);
const settings = (options: Record<string, Record<string, Stored>>): SaverSettings => ({ id: 'pipes', wait: 0, options });

test('chybějící volby mají výchozí hodnoty', () => {
  const options = storedOptions(settings({ pipes: { kind: 'flex' } }), pipes);
  expect(options).toMatchObject({ kind: 'flex', joints: 'mixed', surface: 'plain', speed: 1 });
});

test('nesmyslné hodnoty se nahradí výchozími', () => {
  const options = storedOptions(settings({ pipes: { kind: 'toString', speed: 90, surface: 5, extra: 1 } }), pipes);
  expect(options).toEqual({ speed: 1, amount: 'many', kind: 'rigid', joints: 'mixed', surface: 'plain' });
});

test('vlastní obrázek je platný povrch', () => {
  expect(storedOptions(settings({ pipes: { surface: OWN } }), pipes).surface).toBe(OWN);
});

test('výchozí hodnoty všech spořičů projdou kontrolou', () => {
  for (const info of SAVERS) {
    const initial = Object.fromEntries(Object.entries(info.fields).map(([key, field]) => [key, field.initial]));
    expect(storedOptions(settings({ [info.id]: initial }), info)).toEqual(initial);
  }
});

test('náhodný výběr vynechá prázdnou obrazovku a chybějící fotky', () => {
  const chosen = new Set(Array.from({ length: 500 }, () => findSaver('random', false).id));
  expect(chosen).not.toContain('blank');
  expect(chosen).not.toContain('photos');
  expect(chosen.size).toBe(SAVERS.length - 2);
});
