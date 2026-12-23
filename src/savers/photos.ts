import { flatSaver, between, pick, type SaverFactory } from './saver';

const CHANGE_SECONDS = 1.4;
const CHANGES = ['fade', 'slide', 'grow', 'stripes'] as const;
const smooth = (t: number) => t * t * (3 - 2 * t);

interface Shot {
  image: ImageBitmap;
  name: string;
  /** Odkud kam fotka za dobu zobrazení popojede, v podílech svého rozměru. */
  drift: { x: number; y: number; zoom: number };
  shown: number;
}

/** Prezentace vlastních fotek s přechody a pomalým pohybem. */
export const photos: SaverFactory<'photos'> = (canvas, options) => {
  const { photos: files } = options;
  let order: File[] = [];
  let next: Shot | null = null;
  let loading = false;
  let failures = 0;
  let stopped = false;
  let current: Shot | null = null;
  let previous: Shot | null = null;
  let change: (typeof CHANGES)[number] = 'fade';

  const takeFile = (): File => {
    if (order.length === 0) {
      order = [...files];
      if (options.shuffle) {
        for (let i = order.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [order[i], order[j]] = [order[j]!, order[i]!];
        }
      }
    }
    return order.shift()!;
  };

  /** Další fotka se rozbalí předem, aby se přechod nezasekl. */
  const prepare = async () => {
    if (loading || next || files.length === 0 || failures >= files.length) return;
    loading = true;
    const file = takeFile();
    try {
      const image = await createImageBitmap(file);
      if (stopped) return image.close();
      failures = 0;
      const away = options.drift ? 0.035 : 0;
      next = {
        image,
        name: file.name.replace(/\.\w+$/, ''),
        drift: { x: between(-away, away), y: between(-away, away), zoom: options.drift ? pick([-1, 1]) * 0.08 : 0 },
        shown: 0,
      };
    } catch {
      failures++;
    } finally {
      loading = false;
    }
  };

  const saver = flatSaver<'photos'>((ctx, width, height) => {
    const draw = (shot: Shot, grow = 1) => {
      const { image, drift, shown } = shot;
      const fit = Math.min(width / image.width, height / image.height) * options.size;
      const t = Math.min(1, shown / (options.seconds + CHANGE_SECONDS)) - 0.5;
      const scale = (options.stretch ? fit : Math.min(fit, 1)) * (1 + drift.zoom * t) * grow;
      const [w, h] = [image.width * scale, image.height * scale];
      ctx.drawImage(image, (width - w) / 2 + drift.x * t * width, (height - h) / 2 + drift.y * t * height, w, h);
      if (!options.names || grow < 1) return;
      const size = Math.max(9, height * 0.026);
      ctx.font = `${size}px Tahoma, sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = size / 5;
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.75)';
      ctx.fillStyle = '#fff';
      ctx.strokeText(shot.name, width / 2, height - size * 1.2);
      ctx.fillText(shot.name, width / 2, height - size * 1.2);
    };
    const clear = () => {
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, width, height);
    };
    /** Nakreslí fotku i s černým okolím jen do části obrazovky. */
    const drawInside = (shot: Shot, area: () => void) => {
      ctx.save();
      ctx.beginPath();
      area();
      ctx.clip();
      clear();
      draw(shot);
      ctx.restore();
    };

    const drawChange = (from: Shot, to: Shot, t: number) => {
      if (change === 'slide') {
        for (const [shot, x] of [[from, -t * width], [to, (1 - t) * width]] as const) {
          ctx.save();
          ctx.translate(x, 0);
          drawInside(shot, () => ctx.rect(0, 0, width, height));
          ctx.restore();
        }
      } else if (change === 'grow') {
        ctx.globalAlpha = 1 - t;
        draw(from);
        ctx.globalAlpha = t;
        draw(to, 0.35 + 0.65 * t);
        ctx.globalAlpha = 1;
      } else if (change === 'stripes') {
        draw(from);
        const step = width / 14;
        drawInside(to, () => {
          for (let x = 0; x < width; x += step) ctx.rect(x, 0, step * t + 0.5, height);
        });
      } else {
        ctx.globalAlpha = 1 - t;
        draw(from);
        ctx.globalAlpha = t;
        draw(to);
        ctx.globalAlpha = 1;
      }
    };

    return (dt) => {
      void prepare();
      if (next && (!current || (current.shown > options.seconds && !previous))) {
        previous = current;
        current = next;
        next = null;
        change = pick(CHANGES);
      }
      clear();
      if (!current) {
        if (files.length === 0 || failures >= files.length) writeHint(ctx, width, height);
        return;
      }
      current.shown += dt;
      if (previous) previous.shown += dt;
      const t = options.transitions ? Math.min(1, current.shown / CHANGE_SECONDS) : 1;
      if (previous && t < 1) {
        drawChange(previous, current, smooth(t));
        return;
      }
      previous?.image.close();
      previous = null;
      ctx.globalAlpha = smooth(t);
      draw(current);
      ctx.globalAlpha = 1;
    };
  })(canvas, options);

  return {
    ...saver,
    dispose() {
      stopped = true;
      for (const shot of [next, current, previous]) shot?.image.close();
    },
  };
};

function writeHint(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  const size = height * 0.065;
  ctx.font = `${size}px Tahoma, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ddd';
  ctx.fillText('Zatím tu nejsou žádné fotky.', width / 2, height / 2 - size * 0.4);
  ctx.fillText('Vybereš je v Nastavení.', width / 2, height / 2 + size);
}
