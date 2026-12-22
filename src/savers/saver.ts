export interface SaverOptions {
  /** Násobek běžné rychlosti. */
  speed: number;
  text: string;
  clock: boolean;
  map: boolean;
}

/** Běžící spořič. Rozměry jsou v pixelech plátna, čas ve vteřinách. */
export interface Saver {
  resize(width: number, height: number): void;
  frame(dt: number, time: number): void;
  dispose(): void;
}

export type SaverFactory = (canvas: HTMLCanvasElement, options: SaverOptions) => Saver;

export const TAU = Math.PI * 2;
export const between = (min: number, max: number): number => min + Math.random() * (max - min);
export const pick = <T>(items: readonly T[]): T => items[Math.floor(Math.random() * items.length)]!;

/** Spořič kreslený do 2D plátna: `start` se volá po každé změně velikosti a vrací kreslení snímku. */
export function flatSaver(
  start: (ctx: CanvasRenderingContext2D, width: number, height: number) => (dt: number, time: number) => void,
): (canvas: HTMLCanvasElement) => Saver {
  return (canvas) => {
    const ctx = canvas.getContext('2d')!;
    let draw: (dt: number, time: number) => void = () => {};
    return {
      resize(width, height) {
        canvas.width = width;
        canvas.height = height;
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, width, height);
        draw = start(ctx, width, height);
      },
      frame: (dt, time) => draw(dt, time),
      dispose() {},
    };
  };
}
