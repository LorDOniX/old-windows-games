/** Popis jednoho nastavení spořiče: podle něj se kreslí dialog, ukládá volba a odvozuje typ hodnoty. */
export const check = (label: string, initial: boolean) => ({ kind: 'check' as const, label, initial });

export const range = (label: string, min: number, max: number, initial: number, step = 1) => ({
  kind: 'range' as const,
  label,
  min,
  max,
  step,
  initial,
});

export const text = (label: string, initial: string) => ({ kind: 'text' as const, label, initial });

export const color = (label: string, initial: string) => ({ kind: 'color' as const, label, initial });

export const choice = <K extends string>(label: string, choices: Record<K, string>, initial: NoInfer<K>) => ({
  kind: 'choice' as const,
  label,
  choices,
  initial,
});

/** Volba povrchu, ke které se vždy nabízí i vlastní obrázek. */
export const surface = <K extends string>(label: string, choices: Record<K, string>, initial: NoInfer<K>) => ({
  kind: 'surface' as const,
  label,
  choices,
  initial,
});

/** Sada vlastních fotek; uložené jsou zvlášť, v nastavení je jen jejich počet. */
export const photos = (label: string) => ({ kind: 'photos' as const, label, initial: 0 });

export type Field =
  | ReturnType<typeof check>
  | ReturnType<typeof range>
  | ReturnType<typeof text>
  | ReturnType<typeof color>
  | ReturnType<typeof choice<string>>
  | ReturnType<typeof surface<string>>
  | ReturnType<typeof photos>;

export type Fields = Readonly<Record<string, Field>>;

/** Tyto povrchy se před spuštěním promění v obrázek, spořič už dostane hotové plátno. */
export type Captured = 'desktop' | 'wallpaper';

type ValueOf<F> = F extends { kind: 'surface'; choices: Record<infer K, string> }
  ? Exclude<K, Captured> | HTMLCanvasElement
  : F extends { kind: 'choice'; choices: Record<infer K, string> }
    ? K
    : F extends { kind: 'photos' }
      ? File[]
      : F extends { initial: infer V }
        ? V
        : never;

/** Hodnoty, se kterými spořič pracuje. */
export type Values<F> = { [K in keyof F]: ValueOf<F[K]> };
