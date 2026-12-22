const TEMPO = 104;
const STEP_SECONDS = 60 / TEMPO / 4;
const STEPS_PER_BAR = 16;
const LOOKAHEAD = 0.25;
/** Tónina d moll bez citlivých tónů, takže k sobě ladí cokoli. */
const SCALE = [0, 3, 5, 7, 10];
const ROOT = 73.42;
const BASS_DEGREES = [0, 0, 3, 2, 0, 4, 3, 1];

/**
 * Podmořský doprovod skládaný za běhu: basa drží osm taktů, nad ní se melodie náhodně
 * prochází po stupnici. Nic se nepřehrává ze souboru.
 */
export class Music {
  private timer = 0;
  private step = 0;
  private nextTime = 0;
  private degree = 7;

  constructor(
    private readonly context: AudioContext,
    private readonly output: AudioNode,
  ) {}

  start(): void {
    if (this.timer) return;
    this.nextTime = this.context.currentTime + 0.1;
    this.timer = window.setInterval(() => this.schedule(), 80);
  }

  stop(): void {
    clearInterval(this.timer);
    this.timer = 0;
  }

  private schedule(): void {
    // Po uspání panelu se zmeškané doby nedohánějí.
    if (this.nextTime < this.context.currentTime) this.nextTime = this.context.currentTime + 0.05;
    while (this.nextTime < this.context.currentTime + LOOKAHEAD) {
      this.play(this.step, this.nextTime);
      this.step = (this.step + 1) % (STEPS_PER_BAR * BASS_DEGREES.length);
      this.nextTime += STEP_SECONDS;
    }
  }

  private play(step: number, time: number): void {
    const beat = step % STEPS_PER_BAR;
    const bass = BASS_DEGREES[Math.floor(step / STEPS_PER_BAR)]!;
    if (beat === 0 || beat === 6 || beat === 10) this.note(pitch(bass), time, 0.34, 0.32, 'triangle');
    if (beat % 4 === 2) this.note(pitch(bass + 5), time, 0.08, 0.1, 'square');
    if (beat % 2 === 0 && Math.random() < 0.55) {
      this.degree = Math.min(14, Math.max(5, this.degree + Math.floor(Math.random() * 5) - 2));
      this.note(pitch(this.degree + 5), time, 0.3, 0.13, 'sine');
    }
  }

  private note(frequency: number, time: number, seconds: number, volume: number, wave: OscillatorType): void {
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    oscillator.type = wave;
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(volume, time + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + seconds);
    oscillator.connect(gain).connect(this.output);
    oscillator.start(time);
    oscillator.stop(time + seconds);
  }
}

function pitch(degree: number): number {
  const octave = Math.floor(degree / SCALE.length);
  return ROOT * 2 ** (octave + SCALE[degree % SCALE.length]! / 12);
}
