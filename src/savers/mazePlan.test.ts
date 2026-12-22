import { expect, it } from 'vitest';
import { MazePlan, turned } from './mazePlan';

it('levá ruka projde celé bludiště a neprojde zdí', () => {
  for (let seed = 1; seed <= 20; seed++) {
    let state = seed;
    const plan = new MazePlan(12, () => (state = (state * 16807) % 2147483647) / 2147483647);
    let cell = { x: 0, y: 0 };
    let direction = 1;
    const seen = new Set<string>();
    for (let step = 0; step < 4 * 144; step++) {
      seen.add(`${cell.x},${cell.y}`);
      direction = plan.followLeftHand(cell, direction);
      expect(plan.isOpen(cell, direction)).toBe(true);
      cell = plan.beside(cell, direction);
      expect(plan.isOpen(cell, turned(direction, 2))).toBe(true);
    }
    expect(seen.size).toBe(144);
  }
});
