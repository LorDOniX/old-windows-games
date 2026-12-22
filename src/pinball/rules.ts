import type { LaneId, TableEvent, TargetId } from './table';

export type Goal = 'bumper' | 'target' | 'lane' | 'orbit' | 'ramp' | 'hole';

export interface Expedition {
  name: string;
  goals: Partial<Record<Goal, number>>;
}

/** Výpravy jdou po sobě, každá začíná ve vraku a posune ponorku hlouběji. */
export const EXPEDITIONS: readonly Expedition[] = [
  { name: 'Hejno medúz', goals: { bumper: 12 } },
  { name: 'Sběr perel', goals: { target: 6 } },
  { name: 'Mořský proud', goals: { orbit: 2 } },
  { name: 'Bludné majáky', goals: { lane: 3, bumper: 8 } },
  { name: 'Skleněný tunel', goals: { ramp: 2 } },
  { name: 'Obří chobotnice', goals: { target: 8, orbit: 1, ramp: 1 } },
  { name: 'Dno příkopu', goals: { ramp: 2, orbit: 2, hole: 1 } },
];

export const RANKS = [
  'Plavčík',
  'Šnorchlař',
  'Potápěč',
  'Lodivod',
  'Průzkumník',
  'Kapitán ponorky',
  'Pán příkopu',
  'Legenda hlubin',
] as const;

const GOAL_LABELS: Record<Goal, string> = {
  bumper: 'odrážeče',
  target: 'terče',
  lane: 'horní průjezdy',
  orbit: 'levý proud',
  ramp: 'rampa',
  hole: 'vrak',
};

const POINTS = {
  bumper: 500,
  sling: 100,
  target: 1000,
  bank: 10_000,
  lane: 1500,
  lanes: 15_000,
  inlane: 500,
  outlane: 2500,
  kickback: 500,
  orbit: 5000,
  ramp: 7500,
  hole: 5000,
  expedition: 50_000,
} as const;

const BALLS = 3;
const MAX_MULTIPLIER = 5;
const MAX_BUMPER_LEVEL = 3;
const SAVE_SECONDS = 12;
const BANK_SAVE_SECONDS = 10;
const TILT_LIMIT = 3;
const TILT_RECOVERY = 0.5;

export type Moment = 'start' | 'save' | 'drain' | 'bank' | 'lanes' | 'expedition' | 'complete' | 'extraBall' | 'tilt' | 'over';

/** Stav partie: skóre, kuličky, výpravy a rozsvícená světla. */
export class PinballGame {
  score = 0;
  ball = 1;
  extraBalls = 0;
  multiplier = 1;
  bumperLevel = 1;
  bonus = 0;
  over = false;
  tilted = false;
  /** Kolik výprav je hotových, zároveň index hodnosti. */
  completed = 0;
  /** Zbývající cíle rozjeté výpravy, null když se čeká na vrak. */
  remaining: Map<Goal, number> | null = null;
  readonly litTargets = new Set<TargetId>();
  readonly litLanes = new Set<LaneId>();
  message = 'Podrž mezerník nebo prst na stole a pusť';
  private saveLeft = 0;
  private tiltHeat = 0;

  constructor(private readonly onMoment: (moment: Moment) => void = () => {}) {}

  get rank(): string {
    return RANKS[Math.min(this.completed, RANKS.length - 1)]!;
  }

  /** Hloubka v metrech pro ukazatel na panelu. */
  get depth(): number {
    return Math.min(11_000, Math.round((this.completed * 11_000) / EXPEDITIONS.length));
  }

  get saving(): boolean {
    return this.saveLeft > 0;
  }

  get expedition(): Expedition {
    return EXPEDITIONS[this.completed % EXPEDITIONS.length]!;
  }

  get goalText(): string {
    if (!this.remaining) return 'Trefuj vrak vpravo nahoře, tam začíná další výprava.';
    return [...this.remaining].map(([goal, count]) => `${GOAL_LABELS[goal]} ${count}×`).join(', ');
  }

  wants(goal: Goal): boolean {
    return this.remaining ? this.remaining.has(goal) : goal === 'hole';
  }

  tick(seconds: number): void {
    this.saveLeft = Math.max(0, this.saveLeft - seconds);
    this.tiltHeat = Math.max(0, this.tiltHeat - TILT_RECOVERY * seconds);
  }

  /** Strčení do stolu; moc strčení za sebou stůl zablokuje do konce kuličky. */
  nudge(): boolean {
    if (this.tilted || this.over) return false;
    this.tiltHeat++;
    if (this.tiltHeat <= TILT_LIMIT) return true;
    this.tilted = true;
    this.saveLeft = 0;
    this.say('TILT! Stůl je zablokovaný', 'tilt');
    return false;
  }

  /** Stisk pálky posouvá rozsvícené horní průjezdy. */
  rotateLanes(direction: 1 | -1): void {
    const moved = [...this.litLanes].map((id): LaneId => {
      const next = (Number(id.at(-1)) + direction + 3) % 3;
      return `lane${next as 0 | 1 | 2}`;
    });
    this.litLanes.clear();
    for (const id of moved) this.litLanes.add(id);
  }

  /**
   * Po propadnutí kuličky vrací, co dál: 'again' hraje stejný hráč znovu, 'next' je na řadě
   * další hráč. Po poslední kuličce vrací také 'next' a nastaví `over`.
   */
  handle(event: TableEvent): 'again' | 'next' | null {
    if (this.over) return null;
    if (event.type === 'drain') return this.drain();
    if (event.type === 'launched') {
      if (!this.tilted) this.saveLeft = Math.max(this.saveLeft, SAVE_SECONDS);
      this.message = 'Hodně štěstí!';
      return null;
    }
    if (this.tilted) return null;
    switch (event.type) {
      case 'bumper':
        this.add(POINTS.bumper * this.bumperLevel);
        this.progress('bumper');
        break;
      case 'sling':
        this.add(POINTS.sling);
        break;
      case 'target':
        this.hitTarget(event.id);
        break;
      case 'lane':
        this.passLane(event.id);
        break;
      case 'orbit':
        this.add(event.up ? POINTS.orbit : POINTS.lane);
        if (event.up) this.progress('orbit');
        break;
      case 'ramp':
        this.add(POINTS.ramp);
        this.progress('ramp');
        break;
      case 'hole':
        this.add(POINTS.hole);
        if (this.remaining) this.progress('hole');
        else this.startExpedition();
        break;
      default:
        this.add(POINTS[event.type]);
    }
    return null;
  }

  private hitTarget(id: TargetId): void {
    this.add(POINTS.target);
    this.litTargets.add(id);
    const side = id.slice(0, -1) as 'left' | 'right';
    const bank = ([0, 1, 2] as const).map((i): TargetId => `${side}${i}`);
    if (bank.every((t) => this.litTargets.has(t))) {
      for (const t of bank) this.litTargets.delete(t);
      this.add(POINTS.bank);
      if (side === 'left') {
        this.saveLeft = Math.max(this.saveLeft, BANK_SAVE_SECONDS);
        this.say('Levé terče: záchrana kuličky', 'bank');
      } else {
        this.bumperLevel = Math.min(MAX_BUMPER_LEVEL, this.bumperLevel + 1);
        this.say(`Pravé terče: odrážeče za ${POINTS.bumper * this.bumperLevel}`, 'bank');
      }
    }
    this.progress('target');
  }

  private passLane(id: LaneId): void {
    this.add(POINTS.lane);
    this.litLanes.add(id);
    if (this.litLanes.size === 3) {
      this.litLanes.clear();
      this.multiplier = Math.min(MAX_MULTIPLIER, this.multiplier + 1);
      this.add(POINTS.lanes);
      this.say(`Všechny průjezdy: skóre ${this.multiplier}×`, 'lanes');
    }
    this.progress('lane');
  }

  private startExpedition(): void {
    this.remaining = new Map(Object.entries(this.expedition.goals) as [Goal, number][]);
    this.say(`Výprava: ${this.expedition.name}`, 'expedition');
  }

  private progress(goal: Goal): void {
    const left = this.remaining?.get(goal);
    if (!this.remaining || left === undefined) return;
    if (left > 1) this.remaining.set(goal, left - 1);
    else this.remaining.delete(goal);
    if (this.remaining.size > 0) return;
    const { name } = this.expedition;
    this.remaining = null;
    this.completed++;
    this.add(POINTS.expedition * this.completed);
    this.say(`${name}: splněno! Hodnost ${this.rank}`, 'complete');
    if (this.completed % 3 === 0) {
      this.extraBalls++;
      this.say(`${name}: splněno! Kulička navíc`, 'extraBall');
    }
  }

  private drain(): 'again' | 'next' {
    if (this.saving) {
      this.saveLeft = 0;
      this.say('Kulička zachráněna', 'save');
      return 'again';
    }
    const bonus = this.tilted ? 0 : this.bonus * this.multiplier;
    this.score += bonus;
    this.bonus = 0;
    this.multiplier = 1;
    this.bumperLevel = 1;
    this.tilted = false;
    this.tiltHeat = 0;
    this.litLanes.clear();
    const bonusText = bonus > 0 ? `, bonus ${bonus.toLocaleString('cs-CZ')}` : '';
    if (this.extraBalls > 0) {
      this.extraBalls--;
      this.say(`Hraješ kuličku navíc${bonusText}`, 'drain');
      return 'again';
    }
    if (this.ball === BALLS) {
      this.over = true;
      this.say(`Konec hry${bonusText}`, 'over');
      return 'next';
    }
    this.ball++;
    this.say(`Kulička ${this.ball} ze ${BALLS}${bonusText}`, 'drain');
    return 'next';
  }

  private add(points: number): void {
    this.score += points * this.multiplier;
    this.bonus += Math.round(points / 10);
  }

  private say(message: string, moment: Moment): void {
    this.message = message;
    this.onMoment(moment);
  }
}
