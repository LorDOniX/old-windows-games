/** Stopky, které jdou pozastavit. */
export class Stopwatch {
  private accumulated: number;
  private startedAt: number | null = null;

  constructor(seconds = 0) {
    this.accumulated = seconds * 1000;
  }

  start(): void {
    this.startedAt ??= performance.now();
  }

  pause(): void {
    this.accumulated = this.elapsedMs;
    this.startedAt = null;
  }

  get running(): boolean {
    return this.startedAt !== null;
  }

  get seconds(): number {
    return Math.floor(this.elapsedMs / 1000);
  }

  private get elapsedMs(): number {
    return this.accumulated + (this.startedAt === null ? 0 : performance.now() - this.startedAt);
  }
}
