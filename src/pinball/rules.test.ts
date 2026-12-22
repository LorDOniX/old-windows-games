import { describe, expect, it } from 'vitest';
import { EXPEDITIONS, PinballGame, type Goal } from './rules';
import type { TableEvent } from './table';

const hit = (game: PinballGame, event: TableEvent, times = 1) => {
  for (let i = 0; i < times; i++) game.handle(event);
};

const EVENTS: Record<Goal, TableEvent> = {
  bumper: { type: 'bumper', index: 0 },
  target: { type: 'target', id: 'left0' },
  lane: { type: 'lane', id: 'lane0' },
  orbit: { type: 'orbit', up: true },
  ramp: { type: 'ramp' },
  hole: { type: 'hole' },
};

describe('výpravy', () => {
  it('začínají ve vraku a po splnění cílů zvednou hodnost', () => {
    const g = new PinballGame();
    hit(g, EVENTS.bumper, 20);
    expect(g.completed).toBe(0);
    hit(g, EVENTS.hole);
    expect(g.wants('bumper')).toBe(true);
    hit(g, EVENTS.bumper, 11);
    expect(g.completed).toBe(0);
    hit(g, EVENTS.bumper);
    expect(g.completed).toBe(1);
    expect(g.rank).toBe('Šnorchlař');
    expect(g.wants('hole')).toBe(true);
  });

  it('jdou dohrát všechny a pak začnou znovu', () => {
    const g = new PinballGame();
    for (const { goals } of [...EXPEDITIONS, EXPEDITIONS[0]!]) {
      hit(g, EVENTS.hole);
      for (const [goal, count] of Object.entries(goals)) hit(g, EVENTS[goal as Goal], count);
    }
    expect(g.completed).toBe(EXPEDITIONS.length + 1);
    expect(g.rank).toBe('Legenda hlubin');
    expect(g.depth).toBe(11_000);
    expect(g.extraBalls).toBe(2);
  });

  it('průjezd levým proudem shora se do cíle nepočítá', () => {
    const g = new PinballGame();
    g.completed = 2;
    hit(g, EVENTS.hole);
    hit(g, { type: 'orbit', up: false }, 5);
    expect(g.completed).toBe(2);
    hit(g, EVENTS.orbit, 2);
    expect(g.completed).toBe(3);
  });
});

describe('světla', () => {
  it('tři průjezdy zvednou násobič, pálka je posouvá', () => {
    const g = new PinballGame();
    hit(g, { type: 'lane', id: 'lane0' });
    g.rotateLanes(-1);
    expect([...g.litLanes]).toEqual(['lane2']);
    hit(g, { type: 'lane', id: 'lane0' });
    hit(g, { type: 'lane', id: 'lane1' });
    expect(g.multiplier).toBe(2);
    expect(g.litLanes.size).toBe(0);
  });

  it('levé terče zapnou záchranu, pravé zdraží medúzy', () => {
    const g = new PinballGame();
    for (const i of [0, 1, 2] as const) hit(g, { type: 'target', id: `left${i}` });
    expect(g.saving).toBe(true);
    for (const i of [0, 1, 2] as const) hit(g, { type: 'target', id: `right${i}` });
    const before = g.score;
    hit(g, EVENTS.bumper);
    expect(g.score - before).toBe(1000);
  });
});

describe('kuličky', () => {
  it('krátce po vystřelení se propadlá kulička vrátí, potom ne', () => {
    const g = new PinballGame();
    hit(g, { type: 'launched' });
    expect(g.handle({ type: 'drain' })).toBe('again');
    expect(g.ball).toBe(1);
    hit(g, { type: 'launched' });
    g.tick(60);
    expect(g.handle({ type: 'drain' })).toBe('next');
    expect(g.ball).toBe(2);
  });

  it('po třetí kuličce hra skončí a připíše bonus', () => {
    const g = new PinballGame();
    hit(g, EVENTS.ramp);
    const { score, bonus } = g;
    hit(g, { type: 'drain' }, 2);
    expect(g.over).toBe(false);
    expect(g.score).toBe(score + bonus);
    expect(g.handle({ type: 'drain' })).toBe('next');
    expect(g.over).toBe(true);
    hit(g, EVENTS.ramp);
    expect(g.score).toBe(score + bonus);
  });

  it('přehnané strkání stůl zablokuje jen do konce kuličky', () => {
    const g = new PinballGame();
    expect([1, 2, 3, 4].map(() => g.nudge())).toEqual([true, true, true, false]);
    hit(g, EVENTS.ramp);
    expect(g.score).toBe(0);
    hit(g, { type: 'drain' });
    expect(g.tilted).toBe(false);
  });
});
