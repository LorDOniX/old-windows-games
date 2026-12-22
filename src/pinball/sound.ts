import { Music } from './music';
import type { Moment } from './rules';
import type { TableEvent } from './table';

type Wave = OscillatorType;

/** Zvuky stolu, všechny vyrobené za běhu ve Web Audio. */
export class Sound {
  enabled = true;
  private context: AudioContext | null = null;
  private output: GainNode | null = null;
  private music: Music | null = null;

  /** Prohlížeč pustí zvuk až po prvním stisku, proto se volá z ovládání. */
  unlock(): void {
    if (!this.context) {
      this.context = new AudioContext();
      this.output = this.context.createGain();
      this.output.gain.value = 0.25;
      this.output.connect(this.context.destination);
      const quiet = this.context.createGain();
      quiet.gain.value = 0.4;
      quiet.connect(this.output);
      this.music = new Music(this.context, quiet);
    }
    if (this.context.state === 'suspended') void this.context.resume();
  }

  /** Hudba hraje, jen když se opravdu hraje. */
  playMusic(on: boolean): void {
    if (on) this.music?.start();
    else this.music?.stop();
  }

  flipper(up: boolean): void {
    this.tone('square', up ? 150 : 95, up ? 70 : 60, 0.05, 0.35);
  }

  launch(power: number): void {
    this.tone('sawtooth', 90, 260 + power * 420, 0.28, 0.35);
  }

  event(event: TableEvent): void {
    switch (event.type) {
      case 'bumper':
        this.tone('sine', 620 + event.index * 130, 240, 0.16, 0.8);
        break;
      case 'sling':
        this.tone('triangle', 330, 150, 0.09, 0.7);
        break;
      case 'target':
        this.tone('triangle', 880, 860, 0.12, 0.6);
        break;
      case 'lane':
      case 'inlane':
        this.tone('sine', 990, 1180, 0.12, 0.5);
        break;
      case 'orbit':
        this.arpeggio([392, 523, 659], 0.05);
        break;
      case 'ramp':
        this.arpeggio([440, 554, 659, 880], 0.06);
        break;
      case 'kickback':
        this.tone('sawtooth', 110, 520, 0.22, 0.5);
        break;
      case 'hole':
        this.tone('sine', 420, 80, 0.7, 0.8);
        break;
      default:
        break;
    }
  }

  moment(moment: Moment): void {
    switch (moment) {
      case 'expedition':
        this.arpeggio([262, 392, 523], 0.11);
        break;
      case 'complete':
      case 'extraBall':
        this.arpeggio([523, 659, 784, 1047, 1319], 0.09);
        break;
      case 'bank':
      case 'lanes':
        this.arpeggio([659, 880, 1109], 0.07);
        break;
      case 'save':
        this.arpeggio([330, 494], 0.1);
        break;
      case 'tilt':
        this.tone('square', 120, 60, 0.8, 0.5);
        break;
      case 'drain':
      case 'over':
        this.arpeggio([392, 311, 233], 0.16);
        break;
      default:
        break;
    }
  }

  private arpeggio(notes: number[], gap: number): void {
    notes.forEach((note, i) => this.tone('triangle', note, note, gap * 2.2, 0.55, i * gap));
  }

  private tone(wave: Wave, from: number, to: number, seconds: number, volume: number, delay = 0): void {
    if (!this.enabled || !this.context || !this.output || this.context.state !== 'running') return;
    const start = this.context.currentTime + delay;
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    oscillator.type = wave;
    oscillator.frequency.setValueAtTime(from, start);
    oscillator.frequency.exponentialRampToValueAtTime(to, start + seconds);
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + seconds);
    oscillator.connect(gain).connect(this.output);
    oscillator.start(start);
    oscillator.stop(start + seconds);
  }
}
