import { expect, it } from 'vitest';
import { World } from './physics';
import type { TableEvent } from './table';

/** Předvídatelná náhoda, ať testy nejsou jednou zelené a jednou červené. */
function seeded(seed: number): () => number {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}

function run(world: World, steps: number, each?: () => void): TableEvent[] {
  const events: TableEvent[] = [];
  for (let i = 0; i < steps; i++) {
    each?.();
    events.push(...world.step());
  }
  return events;
}

it('kulička čeká na odpalovači', () => {
  const w = new World();
  run(w, 3000);
  expect(w.readyToLaunch).toBe(true);
});

it('slabý výstřel se vrátí, silný dostane kuličku na stůl', () => {
  const w = new World();
  run(w, 200);
  w.launch(0);
  expect(run(w, 4000).some((e) => e.type === 'launched')).toBe(false);
  expect(w.readyToLaunch).toBe(true);
  w.launch(0.8);
  expect(run(w, 2000).some((e) => e.type === 'launched')).toBe(true);
  expect(w.inLane).toBe(false);
});

it('zvednutá pálka vystřelí kuličku nahoru, ležící ne', () => {
  const top = (flip: boolean) => {
    const w = new World();
    Object.assign(w, { x: 3.7, y: 3.2 });
    let highest = 0;
    run(w, 1500, () => {
      if (flip && w.y < 2.7) w.flippers[0]!.pressed = true;
      highest = Math.max(highest, w.y);
    });
    return highest;
  };
  expect(top(true)).toBeGreaterThan(9);
  expect(top(false)).toBeLessThan(4);
});

it('rampa kuličku převeze na levou vracečku', () => {
  const w = new World();
  Object.assign(w, { x: 6.6, y: 8.95, vx: 12, vy: 20.8 });
  const events = run(w, 6000);
  expect(events.findIndex((e) => e.type === 'ramp')).toBeGreaterThanOrEqual(0);
  expect(events.find((e) => e.type === 'inlane')).toBeDefined();
});

it('katapult v krajní dráze kuličku vrátí, ale jen jednou', () => {
  const w = new World();
  const drop = () => Object.assign(w, { x: 0.36, y: 4, vx: 0, vy: -3 });
  drop();
  expect(run(w, 400).filter((e) => e.type === 'kickback')).toHaveLength(1);
  expect(w.y).toBeGreaterThan(4);
  drop();
  expect(run(w, 1500).at(-1)?.type).toBe('drain');
});

it('kulička nikdy neproletí stěnou a každá jednou propadne', () => {
  for (let round = 0; round < 12; round++) {
    const random = seeded(round + 1);
    const w = new World(random);
    run(w, 200);
    w.launch(0.5 + random() / 2);
    let drained = false;
    for (let i = 0; i < 300_000 && !drained; i++) {
      if (i % 150 === 0) for (const f of w.flippers) f.pressed = i < 60_000 && random() < 0.4;
      drained = w.step().some((e) => e.type === 'drain');
      if (w.x < 0 || w.x > 10.3 || w.y > 20.2) throw new Error(`Kulička utekla na ${w.x}, ${w.y}`);
    }
    expect(drained).toBe(true);
  }
}, 30_000);
