import {
  ARCH,
  BALL_R,
  BUMPERS,
  DIVIDER_X,
  DRAIN_Y,
  FLIPPER,
  FLIPPERS,
  HOLE,
  KICKBACKS,
  PLUNGER,
  RAMP_DIR,
  RAMP_ENTRY,
  RAMP_PATH,
  SENSORS,
  WALLS,
  type FlipperSpec,
  type TableEvent,
  type Vec,
  type Wall,
} from './table';

export const STEP = 1 / 1000;
const GRAVITY = 17;
const MAX_SPEED = 40;
/** Valivý odpor, podíl rychlosti za vteřinu. */
const DRAG = 0.06;
const BUMPER_KICK = 13;
const FLIP_UP_SPEED = 22.5;
const FLIP_DOWN_SPEED = 11;
const FLIPPER_BOUNCE = 0.3;
const KICKBACK_SPEED = 25;
const HOLE_SECONDS = 1.3;
const STUCK_SECONDS = 2.5;
const LAUNCH = { min: 13, max: 35 };

export interface Point3 {
  x: number;
  y: number;
  z: number;
}

export class Flipper {
  angle = FLIPPER.rest;
  /** Úhlová rychlost ve směru zvedání. */
  velocity = 0;
  pressed = false;

  constructor(readonly spec: FlipperSpec) {}

  step(dt: number): void {
    const goal = this.pressed ? FLIPPER.up : FLIPPER.rest;
    const speed = this.pressed ? FLIP_UP_SPEED : -FLIP_DOWN_SPEED;
    const next = this.angle + speed * dt;
    const done = this.pressed ? next >= goal : next <= goal;
    this.velocity = done ? 0 : speed;
    this.angle = done ? goal : next;
  }

  get tip(): Vec {
    const { pivot, side } = this.spec;
    return {
      x: pivot.x + side * Math.cos(this.angle) * FLIPPER.length,
      y: pivot.y + Math.sin(this.angle) * FLIPPER.length,
    };
  }
}

/** Koleje rampy předpočítané na body s délkou, aby se po nich dalo jet stálou rychlostí. */
class Rail {
  readonly length: number;
  private readonly points: (Point3 & { s: number })[] = [];

  constructor(path: typeof RAMP_PATH) {
    const at = (i: number) => path[Math.min(path.length - 1, Math.max(0, i))]!;
    let s = 0;
    for (let i = 0; i < path.length - 1; i++) {
      const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
      for (let k = i === 0 ? 0 : 1; k <= 16; k++) {
        const t = k / 16;
        const [x, y, z] = [0, 1, 2].map((d) => {
          const [a, b, c, e] = [p0[d]!, p1[d]!, p2[d]!, p3[d]!];
          return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - e) * t * t + (3 * b - a - 3 * c + e) * t ** 3);
        }) as [number, number, number];
        const last = this.points.at(-1);
        if (last) s += Math.hypot(x - last.x, y - last.y, z - last.z);
        this.points.push({ x, y, z: Math.max(0, z), s });
      }
    }
    this.length = s;
  }

  at(s: number): Point3 {
    const i = Math.max(1, this.points.findIndex((p) => p.s >= s));
    const [a, b] = [this.points[i - 1]!, this.points[i]!];
    const t = Math.min(1, Math.max(0, (s - a.s) / (b.s - a.s)));
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t };
  }

  samples(): readonly Point3[] {
    return this.points;
  }
}

export const RAMP = new Rail(RAMP_PATH);

type BallMode = { kind: 'free' } | { kind: 'rail'; s: number; v: number } | { kind: 'hole'; left: number };

/** Kulička, pálky a kolize. Co se na stole stalo, hlásí jako události. */
export class World {
  x = PLUNGER.x;
  y = PLUNGER.y;
  z = 0;
  vx = 0;
  vy = 0;
  mode: BallMode = { kind: 'free' };
  readonly flippers = FLIPPERS.map((spec) => new Flipper(spec));
  /** Které katapulty jsou nabité. */
  readonly kickbacks = [true, true];
  private events: TableEvent[] = [];
  private inside = new Set<number>();
  private holeCooldown = 0;
  private stuckFor = 0;
  private drained = false;
  private launchPending = false;

  constructor(private readonly random: () => number = Math.random) {}

  /** Další kulička dostane oba katapulty znovu nabité. */
  armKickbacks(): void {
    this.kickbacks.fill(true);
  }

  resetBall(): void {
    Object.assign(this, { x: PLUNGER.x, y: PLUNGER.y, z: 0, vx: 0, vy: 0, mode: { kind: 'free' } });
    this.inside.clear();
    this.holeCooldown = this.stuckFor = 0;
    this.drained = this.launchPending = false;
  }

  get inLane(): boolean {
    return this.mode.kind === 'free' && this.x > DIVIDER_X && this.y < 13.6;
  }

  get readyToLaunch(): boolean {
    return this.inLane && this.y < PLUNGER.y + 0.15 && Math.abs(this.vy) < 1;
  }

  /** `power` od 0 do 1. */
  launch(power: number): boolean {
    if (!this.readyToLaunch) return false;
    this.vy = LAUNCH.min + (LAUNCH.max - LAUNCH.min) * power;
    this.launchPending = true;
    return true;
  }

  nudge(dx: number, dy: number): void {
    if (this.mode.kind !== 'free' || this.inLane) return;
    this.vx += dx;
    this.vy += dy;
  }

  /** Posune svět o jeden krok a vrátí události, které při něm nastaly. */
  step(): TableEvent[] {
    this.events = [];
    for (const flipper of this.flippers) flipper.step(STEP);
    if (this.drained) return this.events;
    this.holeCooldown = Math.max(0, this.holeCooldown - STEP);
    if (this.mode.kind === 'rail') this.ride(this.mode);
    else if (this.mode.kind === 'hole') this.wait(this.mode);
    else this.roll();
    return this.events;
  }

  private roll(): void {
    this.vy -= GRAVITY * STEP;
    const damping = 1 - DRAG * STEP;
    this.vx *= damping;
    this.vy *= damping;
    this.limitSpeed();
    this.x += this.vx * STEP;
    this.y += this.vy * STEP;

    this.collideArch();
    for (const wall of WALLS) this.collideWall(wall);
    BUMPERS.forEach((bumper, index) => {
      const hit = this.collide(this.x - bumper.x, this.y - bumper.y, bumper.radius, 0.5, BUMPER_KICK);
      if (hit > 0.3) this.events.push({ type: 'bumper', index });
    });
    for (const flipper of this.flippers) this.collideFlipper(flipper);

    this.sense();
    this.unstick();
    if (this.launchPending && !this.inLane) {
      this.launchPending = false;
      this.events.push({ type: 'launched' });
    }
    if (this.y < DRAIN_Y) {
      this.drained = true;
      this.events.push({ type: 'drain' });
    }
  }

  /**
   * Srážka s bodem povrchu ve směru (dx, dy) od kuličky. Vrací rychlost nárazu, 0 bez srážky.
   * (sx, sy) je rychlost povrchu.
   */
  private collide(dx: number, dy: number, radius: number, bounce: number, kick = 0, sx = 0, sy = 0): number {
    const distance = Math.hypot(dx, dy);
    const overlap = radius + BALL_R - distance;
    if (overlap <= 0 || distance === 0) return 0;
    const nx = dx / distance;
    const ny = dy / distance;
    this.x += nx * overlap;
    this.y += ny * overlap;
    const approach = (this.vx - sx) * nx + (this.vy - sy) * ny;
    if (approach >= 0) return 0;
    const impact = -approach;
    // Slabé nárazy nepruží, aby se kulička uklidnila a kutálela.
    let out = impact * (impact > 1 ? bounce : 0);
    const kicked = kick > 0 && impact > 0.3;
    if (kicked) out = Math.max(out, kick);
    this.vx += (impact + out) * nx;
    this.vy += (impact + out) * ny;
    if (kicked) this.scatter();
    return impact;
  }

  /** Drobný rozptyl po odpálení, jinak by se kulička mohla zacyklit na stále stejné dráze. */
  private scatter(): void {
    const turn = (this.random() - 0.5) * 0.36;
    const { vx, vy } = this;
    this.vx = vx * Math.cos(turn) - vy * Math.sin(turn);
    this.vy = vx * Math.sin(turn) + vy * Math.cos(turn);
  }

  private collideArch(): void {
    if (this.y < ARCH.y) return;
    const dx = ARCH.x - this.x;
    const dy = ARCH.y - this.y;
    const distance = Math.hypot(dx, dy);
    const overlap = distance + BALL_R - ARCH.radius;
    if (overlap <= 0) return;
    const nx = dx / distance;
    const ny = dy / distance;
    this.x += nx * overlap;
    this.y += ny * overlap;
    const approach = this.vx * nx + this.vy * ny;
    if (approach >= 0) return;
    const out = -approach > 1.5 ? 0.25 : 0;
    this.vx -= (1 + out) * approach * nx;
    this.vy -= (1 + out) * approach * ny;
  }

  private collideWall({ a, b, radius, bounce, kick, event, oneWay }: Wall): void {
    const abx = b.x - a.x;
    const aby = b.y - a.y;
    const t = Math.min(1, Math.max(0, ((this.x - a.x) * abx + (this.y - a.y) * aby) / (abx * abx + aby * aby)));
    const dx = this.x - a.x - abx * t;
    const dy = this.y - a.y - aby * t;
    if (dx * dx + dy * dy > (radius + BALL_R) ** 2) return;
    if (oneWay && (dx * oneWay.x + dy * oneWay.y < 0 || this.vx * oneWay.x + this.vy * oneWay.y > 0)) return;
    const impact = this.collide(dx, dy, radius, bounce, kick);
    if (event && impact > 0.8) this.events.push(event);
  }

  private collideFlipper(flipper: Flipper): void {
    const { pivot, side } = flipper.spec;
    const tip = flipper.tip;
    const ax = tip.x - pivot.x;
    const ay = tip.y - pivot.y;
    const t = Math.min(1, Math.max(0, ((this.x - pivot.x) * ax + (this.y - pivot.y) * ay) / FLIPPER.length ** 2));
    const px = ax * t;
    const py = ay * t;
    const spin = flipper.velocity * side;
    const radius = FLIPPER.baseRadius + (FLIPPER.tipRadius - FLIPPER.baseRadius) * t;
    this.collide(this.x - pivot.x - px, this.y - pivot.y - py, radius, FLIPPER_BOUNCE, 0, -spin * py, spin * px);
  }

  private sense(): void {
    SENSORS.forEach((sensor, i) => {
      const within = Math.hypot(this.x - sensor.x, this.y - sensor.y) < sensor.radius;
      if (within && !this.inside.has(i)) {
        const { event } = sensor;
        this.events.push(event.type === 'orbit' ? { ...event, up: this.vy > 0 } : event);
      }
      if (within) this.inside.add(i);
      else this.inside.delete(i);
    });

    KICKBACKS.forEach((at, index) => {
      if (!this.kickbacks[index] || this.vy > 0 || this.y > at.y || Math.abs(this.x - at.x) > 0.4) return;
      this.kickbacks[index] = false;
      this.vx = 0;
      this.vy = KICKBACK_SPEED;
      this.events.push({ type: 'kickback', index });
    });

    const speed = Math.hypot(this.vx, this.vy);
    if (this.holeCooldown === 0 && speed < 24 && Math.hypot(this.x - HOLE.x, this.y - HOLE.y) < HOLE.radius * 0.7) {
      this.mode = { kind: 'hole', left: HOLE_SECONDS };
      this.events.push({ type: 'hole' });
      return;
    }
    const along = this.vx * RAMP_DIR.x + this.vy * RAMP_DIR.y;
    if (along > 4 && Math.hypot(this.x - RAMP_ENTRY.x, this.y - RAMP_ENTRY.y) < RAMP_ENTRY.radius) {
      this.mode = { kind: 'rail', s: 0, v: along };
    }
  }

  private ride(mode: Extract<BallMode, { kind: 'rail' }>): void {
    const height = RAMP.at(mode.s).z;
    const slope = (RAMP.at(mode.s + 0.05).z - height) / 0.05;
    mode.v -= (slope * 34 + (slope < 0.05 && mode.v > 9 ? 4 : 0)) * STEP;
    // Na rovince nahoře ať se kulička nezastaví.
    if (height > 1.2 && mode.v > 0) mode.v = Math.max(5, mode.v);
    mode.s += mode.v * STEP;
    if (mode.s <= 0) {
      this.leaveRail(RAMP_ENTRY, -RAMP_DIR.x * 4, -RAMP_DIR.y * 4);
    } else if (mode.s >= RAMP.length) {
      this.leaveRail(RAMP.at(RAMP.length), 0, -Math.min(6, mode.v));
      this.events.push({ type: 'ramp' });
    } else {
      Object.assign(this, RAMP.at(mode.s));
    }
  }

  private leaveRail(at: Vec, vx: number, vy: number): void {
    Object.assign(this, { x: at.x, y: at.y, z: 0, vx, vy, mode: { kind: 'free' } });
  }

  private wait(mode: Extract<BallMode, { kind: 'hole' }>): void {
    this.x += (HOLE.x - this.x) * 0.02;
    this.y += (HOLE.y - this.y) * 0.02;
    this.z = Math.max(-0.45, this.z - 3 * STEP);
    mode.left -= STEP;
    if (mode.left > 0) return;
    this.holeCooldown = 0.6;
    this.mode = { kind: 'free' };
    this.z = 0;
    this.vx = -6 - this.random() * 3;
    this.vy = -3 - this.random() * 3;
  }

  /** Kdyby kulička někde zůstala ležet, stůl do ní sám strčí. */
  private unstick(): void {
    const held = this.flippers.some((f) => f.pressed);
    if (this.inLane || held || Math.hypot(this.vx, this.vy) > 0.4) {
      this.stuckFor = 0;
      return;
    }
    this.stuckFor += STEP;
    if (this.stuckFor < STUCK_SECONDS) return;
    this.stuckFor = 0;
    this.vx = (this.random() - 0.5) * 8;
    this.vy = 6;
  }

  private limitSpeed(): void {
    const speed = Math.hypot(this.vx, this.vy);
    if (speed <= MAX_SPEED) return;
    this.vx *= MAX_SPEED / speed;
    this.vy *= MAX_SPEED / speed;
  }
}
