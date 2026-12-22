/** Stopky, které jdou pozastavit. */
export class Stopwatch {
  private accumulated = 0;
  private startedAt: number | null = null;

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
