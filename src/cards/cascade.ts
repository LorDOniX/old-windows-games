import { Mesh, Scene, type MeshBasicMaterial, type PlaneGeometry } from 'three';
import { flatMaterial, unitPlane } from '../ui/sprites';
import { suitIndex, type CardId } from './cards';
import type { CardTable, Point } from './cardTable';
import { CARD_H, CARD_W } from './metrics';

const STEP_MS = 1000 / 120;
const MAX_STEPS_PER_FRAME = 10;
const GRAVITY = 0.98;
const BOUNCE = 0.85;

/** Stůl s cílovými balíčky, ze kterých karty vyskakují. */
export type CascadeTable = CardTable & { foundationTop(index: number, count: number): Point };

interface Flying {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

/**
 * Závěrečný efekt: karty po jedné vyskakují z cílových balíčků, odrážejí se ode dna
 * a nechávají za sebou stopu. Stopa vzniká jako v originálu, předchozí snímky se nemažou.
 */
export class Cascade {
  private readonly scene = new Scene();
  private readonly mesh: Mesh<PlaneGeometry, MeshBasicMaterial>;
  private queue: { card: CardId; foundation: number; count: number }[] = [];
  private flying: Flying | null = null;
  private lastTime = 0;
  private pending = 0;
  private onEnd: (() => void) | null = null;

  constructor(private readonly board: CascadeTable) {
    this.mesh = new Mesh(unitPlane, flatMaterial(board.textures.faces[0]!));
    this.scene.add(this.mesh);
  }

  get running(): boolean {
    return this.onEnd !== null;
  }

  /** `foundations` říká, která barva leží na kterém cílovém balíčku. */
  start(foundations: readonly (readonly CardId[])[], onEnd: () => void): void {
    this.queue = [];
    for (let count = 13; count >= 1; count--) {
      foundations.forEach((pile, foundation) => {
        this.queue.push({ card: pile[count - 1]!, foundation, count });
      });
    }
    this.flying = null;
    this.pending = 0;
    this.lastTime = performance.now();
    this.onEnd = onEnd;
  }

  /** Ukončí efekt předčasně, stejně jako by doběhl. */
  stop(): void {
    const { onEnd } = this;
    this.cancel();
    onEnd?.();
  }

  /** Zahodí efekt bez oznámení konce. */
  cancel(): void {
    this.onEnd = null;
    this.flying = null;
    this.board.launched.clear();
  }

  frame(now: number): void {
    this.pending = Math.min(this.pending + now - this.lastTime, MAX_STEPS_PER_FRAME * STEP_MS);
    this.lastTime = now;
    while (this.running && this.pending >= STEP_MS) {
      this.pending -= STEP_MS;
      this.step();
    }
  }

  private step(): void {
    const f = this.flying ?? this.launch();
    if (!f) {
      this.stop();
      return;
    }
    this.board.placeOnPixels(this.mesh, f.x, f.y);
    this.board.renderer.render(this.scene, this.board.camera);

    f.x += f.vx;
    f.y += f.vy;
    f.vy += GRAVITY;
    const floor = this.board.height - CARD_H;
    if (f.y > floor) {
      f.y = floor;
      f.vy *= -BOUNCE;
    }
    if (f.x < -CARD_W || f.x > this.board.width) this.flying = null;
  }

  private launch(): Flying | null {
    const next = this.queue.shift();
    if (!next) return null;
    this.board.launched.add(next.card);
    this.mesh.material.map = this.board.textures.faces[next.card]!;
    const speed = 2 + Math.random() * 5;
    this.flying = {
      ...this.board.foundationTop(next.foundation, next.count),
      vx: Math.random() < 0.7 ? -speed : speed,
      vy: -Math.random() * 13,
    };
    return this.flying;
  }
}

/** Plné cílové balíčky pro ukázku efektu uprostřed rozehrané hry. */
export function fullFoundations(current: readonly (readonly CardId[])[]): CardId[][] {
  const taken = current.flatMap((pile) => (pile.length ? [suitIndex(pile[0]!)] : []));
  const free = [0, 1, 2, 3].filter((s) => !taken.includes(s));
  return current.map((pile) => {
    const suit = pile.length ? suitIndex(pile[0]!) : free.shift()!;
    return Array.from({ length: 13 }, (_, i) => suit * 13 + i);
  });
}
