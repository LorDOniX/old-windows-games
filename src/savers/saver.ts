import type { OptionsOf, SaverId } from './options';

/** Běžící spořič. Rozměry jsou v pixelech plátna, čas ve vteřinách. */
export interface Saver {
  resize(width: number, height: number): void;
  frame(dt: number, time: number): void;
  dispose(): void;
}

export type SaverFactory<K extends SaverId> = (canvas: HTMLCanvasElement, options: OptionsOf<K>) => Saver;

export const TAU = Math.PI * 2;
export const between = (min: number, max: number): number => min + Math.random() * (max - min);
export const pick = <T>(items: readonly T[]): T => items[Math.floor(Math.random() * items.length)]!;

/** Spořič kreslený do 2D plátna: `start` se volá po každé změně velikosti a vrací kreslení snímku. */
export function flatSaver<K extends SaverId>(
  start: (
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    options: OptionsOf<K>,
  ) => (dt: number, time: number) => void,
): SaverFactory<K> {
  return (canvas, options) => {
    const ctx = canvas.getContext('2d')!;
    let draw: (dt: number, time: number) => void = () => {};
    return {
      resize(width, height) {
        canvas.width = width;
        canvas.height = height;
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, width, height);
        draw = start(ctx, width, height, options);
      },
      frame: (dt, time) => draw(dt, time),
      dispose() {},
    };
  };
}
