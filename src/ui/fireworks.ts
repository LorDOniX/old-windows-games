import { el } from './dom';

const TAU = Math.PI * 2;
const SECONDS = 7;
const ROCKET_EVERY = 0.34;
const COLORS = ['#ff5a4a', '#ffd84a', '#5ee05a', '#5ab4ff', '#ff7ae0', '#ffffff', '#ffa03c'];

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  color: string;
}

interface Rocket {
  x: number;
  y: number;
  vy: number;
  top: number;
  color: string;
}

/** Ohňostroj s nápisem přes herní plochu. Délky jsou v podílech výšky, čas ve vteřinách. */
export class Fireworks {
  readonly canvas = el('canvas', { className: 'fireworks', hidden: true });
  private onEnd: (() => void) | null = null;

  constructor() {
    this.canvas.setAttribute('aria-hidden', 'true');
  }

  get running(): boolean {
    return this.onEnd !== null;
  }

  start(message: string, onEnd: () => void): void {
    this.cancel();
    this.onEnd = onEnd;
    this.canvas.hidden = false;
    const ctx = this.canvas.getContext('2d')!;
    const rockets: Rocket[] = [];
    let sparks: Spark[] = [];
    let time = 0;
    let last = performance.now();
    let nextRocket = 0.1;

    const frame = (now: number) => {
      // Kdyby mezitím začal jiný ohňostroj, tenhle už nesmí kreslit.
      if (this.onEnd !== onEnd) return;
      const dt = Math.min(0.05, Math.max(0, now - last) / 1000);
      last = now;
      time += dt;
      if (time > SECONDS) {
        this.stop();
        return;
      }
      requestAnimationFrame(frame);
      const ratio = Math.min(2, devicePixelRatio);
      const [width, height] = [this.canvas.clientWidth * ratio, this.canvas.clientHeight * ratio];
      if (this.canvas.width !== Math.round(width) || this.canvas.height !== Math.round(height)) {
        this.canvas.width = Math.round(width);
        this.canvas.height = Math.round(height);
      }
      const wide = width / Math.max(1, height);

      if (time > nextRocket && time < SECONDS - 1.6) {
        nextRocket = time + ROCKET_EVERY * (0.6 + Math.random() * 0.8);
        rockets.push({
          x: wide * (0.12 + Math.random() * 0.76),
          y: 1,
          vy: -(0.95 + Math.random() * 0.25),
          top: 0.14 + Math.random() * 0.36,
          color: COLORS[Math.floor(Math.random() * COLORS.length)]!,
        });
      }
      for (const rocket of rockets.splice(0)) {
        rocket.y += rocket.vy * dt;
        if (rocket.y > rocket.top) rockets.push(rocket);
        else sparks.push(...burst(rocket));
      }
      sparks = sparks.filter((s) => (s.age += dt) < s.life);
      const drag = Math.exp(-dt * 1.7);
      for (const s of sparks) {
        s.vx *= drag;
        s.vy = s.vy * drag + 0.22 * dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
      }

      const shown = Math.min(1, time * 2, (SECONDS - time) * 2);
      ctx.globalCompositeOperation = 'source-over';
      ctx.clearRect(0, 0, width, height);
      // Potemnělá obloha, aby jiskry vynikly.
      ctx.fillStyle = `rgba(4, 8, 38, ${0.62 * shown})`;
      ctx.fillRect(0, 0, width, height);
      ctx.globalCompositeOperation = 'lighter';
      const dot = (x: number, y: number, r: number, color: string, alpha: number) => {
        ctx.globalAlpha = alpha;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(x * height, y * height, r * height, 0, TAU);
        ctx.fill();
      };
      for (const { x, y, color } of rockets) {
        for (let i = 0; i < 5; i++) dot(x, y + i * 0.013, 0.006 - i * 0.0009, i ? color : '#fff', 1 - i * 0.18);
      }
      for (const { x, y, vx, vy, age, life, color } of sparks) {
        const light = (1 - age / life) ** 1.4;
        dot(x, y, 0.0065, color, light);
        dot(x - vx * 0.05, y - vy * 0.05, 0.0045, color, light * 0.5);
        dot(x - vx * 0.1, y - vy * 0.1, 0.003, color, light * 0.25);
      }
      ctx.globalAlpha = shown;
      ctx.globalCompositeOperation = 'source-over';
      const size = height * 0.13 * (1 + 0.04 * Math.sin(time * 4));
      ctx.font = `bold ${size}px 'Trebuchet MS', Tahoma, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.lineWidth = size * 0.14;
      ctx.strokeStyle = '#5a1500';
      ctx.fillStyle = '#ffe14a';
      ctx.strokeText(message, width / 2, height * 0.46);
      ctx.fillText(message, width / 2, height * 0.46);
      ctx.globalAlpha = 1;
    };
    frame(last);
  }

  /** Ukončí ohňostroj předčasně, stejně jako by doběhl. */
  stop(): void {
    const { onEnd } = this;
    this.cancel();
    onEnd?.();
  }

  /** Zahodí ohňostroj bez oznámení konce. */
  cancel(): void {
    this.onEnd = null;
    this.canvas.hidden = true;
  }
}

function burst({ x, y, color }: Rocket): Spark[] {
  const second = Math.random() < 0.4 ? COLORS[Math.floor(Math.random() * COLORS.length)]! : color;
  return Array.from({ length: 90 }, (_, i) => {
    const angle = Math.random() * TAU;
    const speed = 0.55 * Math.sqrt(Math.random()) * (i % 3 === 0 ? 0.6 : 1);
    return {
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      age: 0,
      life: 0.9 + Math.random() * 0.8,
      color: i % 3 === 0 ? second : color,
    };
  });
}
