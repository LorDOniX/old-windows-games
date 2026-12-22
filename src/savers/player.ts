import { el } from '../ui/dom';
import type { SaverInfo } from './catalog';
import type { Saver, SaverOptions } from './saver';

const MAX_FRAME = 0.1;

export interface Player {
  stop(): void;
}

/** Přehrává spořič uvnitř prvku, dokud se nezastaví. Hodí se pro náhled i celou obrazovku. */
export function playSaver(holder: HTMLElement, info: SaverInfo, options: SaverOptions): Player {
  // Každé spuštění má nové plátno, protože 2D a WebGL se na jednom nedají střídat.
  const canvas = el('canvas', { className: 'saver-canvas' });
  holder.replaceChildren(canvas);
  let stopped = false;
  let saver: Saver | null = null;
  let last = 0;
  let time = 0;
  let size = '';

  const fit = () => {
    const ratio = Math.min(2, devicePixelRatio);
    const width = Math.max(1, Math.round(holder.clientWidth * ratio));
    const height = Math.max(1, Math.round(holder.clientHeight * ratio));
    if (size === `${width}×${height}`) return;
    size = `${width}×${height}`;
    saver!.resize(width, height);
  };
  const frame = (now: number) => {
    if (stopped || !saver) return;
    requestAnimationFrame(frame);
    const dt = Math.min(MAX_FRAME, (now - last) / 1000) * options.speed;
    last = now;
    time += dt;
    fit();
    saver.frame(dt, time);
  };
  const start = async () => {
    const create = await info.load();
    if (stopped) return;
    saver = create(canvas, options);
    last = performance.now();
    frame(last);
  };
  start().catch((error: unknown) => {
    console.error(error);
    if (!stopped) holder.replaceChildren(el('p', { textContent: `${info.label} se nepodařilo spustit.` }));
  });

  return {
    stop() {
      stopped = true;
      saver?.dispose();
      canvas.remove();
    },
  };
}
