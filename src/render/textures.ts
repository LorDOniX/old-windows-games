import { CanvasTexture, LinearFilter, SRGBColorSpace } from 'three';
import { drawBack } from './cardBacks';
import { drawFace, type CourtImages } from './cardFaces';
import { CARD_H, CARD_W } from './metrics';

type Paint = (ctx: CanvasRenderingContext2D) => void;

function paintTexture(texture: CanvasTexture, width: number, height: number, paint: Paint): void {
  const canvas = texture.image as HTMLCanvasElement;
  canvas.width = width;
  canvas.height = height;
  paint(canvas.getContext('2d')!);
  // WebGL2 textura má pevnou velikost, po změně rozměrů se musí založit znovu.
  texture.dispose();
  texture.needsUpdate = true;
}

function newTexture(): CanvasTexture {
  const texture = new CanvasTexture(document.createElement('canvas'));
  texture.colorSpace = SRGBColorSpace;
  texture.minFilter = texture.magFilter = LinearFilter;
  texture.generateMipmaps = false;
  return texture;
}

/** Textury kreslené přesně v pixelové velikosti karty na obrazovce, takže zůstávají ostré. */
export class CardTextures {
  readonly faces = Array.from({ length: 52 }, newTexture);
  readonly back = newTexture();
  readonly foundationSlot = newTexture();
  readonly recycleSlot = newTexture();
  private width = 0;
  private height = 0;

  constructor(
    private readonly courts: CourtImages,
    private backId: string,
  ) {}

  resize(width: number, height: number): void {
    if (width === this.width && height === this.height) return;
    this.width = width;
    this.height = height;
    this.faces.forEach((t, card) => paintTexture(t, width, height, (c) => drawFace(c, card, this.courts)));
    paintTexture(this.foundationSlot, width, height, drawFoundationSlot);
    paintTexture(this.recycleSlot, width, height, drawRecycleSlot);
    this.paintBack();
  }

  setBack(id: string): void {
    this.backId = id;
    if (this.width > 0) this.paintBack();
  }

  private paintBack(): void {
    paintTexture(this.back, this.width, this.height, (c) => drawBack(c, this.backId));
  }
}

function slotOutline(ctx: CanvasRenderingContext2D): void {
  const { width, height } = ctx.canvas;
  ctx.setTransform(width / CARD_W, 0, 0, height / CARD_H, 0, 0);
  ctx.beginPath();
  ctx.roundRect(0.6, 0.6, CARD_W - 1.2, CARD_H - 1.2, 3.6);
}

function drawFoundationSlot(ctx: CanvasRenderingContext2D): void {
  slotOutline(ctx);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
  ctx.fill();
  ctx.strokeStyle = '#004000';
  ctx.lineWidth = 1.2;
  ctx.stroke();
}

function drawRecycleSlot(ctx: CanvasRenderingContext2D): void {
  slotOutline(ctx);
  ctx.strokeStyle = '#004000';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(CARD_W / 2, CARD_H / 2, 20, 0, Math.PI * 2);
  ctx.strokeStyle = '#00ff00';
  ctx.lineWidth = 5;
  ctx.stroke();
}
