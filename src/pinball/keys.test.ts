import { expect, it } from 'vitest';
import { DEFAULT_KEYS, actionFor, assignKey } from './keys';

it('šipky fungují vedle vlastních kláves, dokud nejsou přidělené jinak', () => {
  expect(actionFor(DEFAULT_KEYS, 'KeyZ')).toBe('left');
  expect(actionFor(DEFAULT_KEYS, 'ArrowLeft')).toBe('left');
  const keys = assignKey(DEFAULT_KEYS, 'nudgeUp', { code: 'ArrowLeft', label: 'Šipka vlevo' });
  expect(actionFor(keys, 'ArrowLeft')).toBe('nudgeUp');
  expect(actionFor(keys, 'KeyQ')).toBeUndefined();
});

it('obsazenou klávesu si akce vymění', () => {
  const keys = assignKey(DEFAULT_KEYS, 'left', DEFAULT_KEYS.right);
  expect(keys.left.code).toBe('Slash');
  expect(keys.right.code).toBe('KeyZ');
});
