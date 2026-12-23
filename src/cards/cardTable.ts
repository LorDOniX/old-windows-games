import { Color, Group, Mesh, type MeshBasicMaterial, OrthographicCamera, Scene, WebGLRenderer } from 'three';
import { flatMaterial, unitPlane } from '../ui/sprites';
import type { CardId } from './cards';
import { CARD_H, CARD_W } from './metrics';
import type { CardTextures } from './textures';

export interface Point {
  x: number;
  y: number;
}

export interface Placement extends Point {
  faceUp: boolean;
  /** Karta, která tuhle po dosednutí úplně zakryje; null, když je vždy aspoň kousek vidět. */
  coveredBy?: CardId | null;
  /** Karta je mimo hru a po dosednutí zmizí. */
  gone?: boolean;
}

interface Tween {
  fromX: number;
  fromY: number;
  fromAngle: number;
  /** Pořadí na původním místě, platí než se karta pohne. */
  fromOrder: number;
  start: number;
  duration: number;
}

const FELT = new Color('#008000');
const PLAIN = new Color('#fff');
const SELECTED = new Color('#7fa2ff');
const RAISED = 1000;

/** Karta je skutečný dvoustranný 3D objekt: líc, rub a otáčení kolem svislé osy. */
class CardView {
  readonly group = new Group();
  private readonly front: Mesh;
  private readonly back: Mesh;
  target: Placement & { order: number } = { x: 0, y: 0, faceUp: false, order: 0 };
  x = 0;
  y = 0;
  angle = Math.PI;
  tween: Tween | null = null;

  constructor(
    readonly face: MeshBasicMaterial,
    back: MeshBasicMaterial,
  ) {
    this.front = new Mesh(unitPlane, face);
    this.back = new Mesh(unitPlane, back);
    this.back.rotation.y = Math.PI;
    this.group.add(this.front, this.back);
  }

  setOrder(order: number): void {
    this.front.renderOrder = this.back.renderOrder = order;
  }
}

/** Zelené plátno s kartami. Která karta kam patří, určuje každá hra sama v `layout`. */
export abstract class CardTable {
  readonly renderer: WebGLRenderer;
  readonly camera = new OrthographicCamera(0, 1, 0, -1, 0.1, 10_000);
  /** Rozměr plochy v jednotkách karet (karta = 71 × 96). */
  width: number;
  height: number;
  /** Počet pixelů obrazovky na jednotku. */
  pixelScale = 1;
  /** Karty, které už odletěly při závěrečné animaci. */
  readonly launched = new Set<CardId>();
  animated = true;
  protected moveMs = 130;

  private cssScale = 1;
  private readonly scene = new Scene();
  private readonly cards: CardView[];
  private readonly slots: { mesh: Mesh; at: () => Point }[] = [];
  private dragging = new Set<CardId>();
  private dirty = true;
  private textureTimer = 0;
  private ready = false;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    readonly textures: CardTextures,
    /** Nejmenší plocha, na kterou se hra musí vejít; podle ní se počítá měřítko. */
    private readonly minimum: { width: number; height: number },
    /** Líce karet na stole; hra se dvěma balíčky jich má 104. */
    faces: readonly CardId[] = textures.faces.map((_, card) => card),
  ) {
    this.width = minimum.width;
    this.height = minimum.height;
    // preserveDrawingBuffer: závěrečná animace kreslí přes předchozí snímky a nemaže je.
    this.renderer = new WebGLRenderer({ canvas, antialias: false, alpha: false, preserveDrawingBuffer: true });
    this.renderer.setClearColor(FELT, 1);
    this.renderer.autoClear = false;
    this.camera.position.z = 5000;
    const backMaterial = flatMaterial(textures.back);
    this.cards = faces.map((face) => new CardView(flatMaterial(textures.faces[face]!), backMaterial));
    this.scene.add(...this.cards.map((c) => c.group));
  }

  /** Umístí karty odspodu nahoru; pozdější leží nad dřívějšími. */
  protected abstract layout(put: (card: CardId, placement: Placement) => void): void;

  protected addSlot(texture: CardTextures['foundationSlot'], at: () => Point): void {
    const mesh = new Mesh(unitPlane, flatMaterial(texture));
    mesh.renderOrder = -1;
    this.slots.push({ mesh, at });
    this.scene.add(mesh);
  }

  resize(cssWidth: number, cssHeight: number, pixelRatio: number): void {
    if (cssWidth < 1 || cssHeight < 1) return;
    const bufferW = Math.round(cssWidth * pixelRatio);
    const bufferH = Math.round(cssHeight * pixelRatio);
    this.cssScale = Math.min(cssWidth / this.minimum.width, cssHeight / this.minimum.height);
    this.pixelScale = this.cssScale * pixelRatio;
    this.width = bufferW / this.pixelScale;
    this.height = bufferH / this.pixelScale;
    this.renderer.setSize(bufferW, bufferH, false);
    this.camera.right = bufferW;
    this.camera.bottom = -bufferH;
    this.camera.updateProjectionMatrix();

    // Překreslit 55 textur při každém pixelu tažení okna by škubalo, stačí až po dotažení.
    clearTimeout(this.textureTimer);
    const refresh = () => {
      this.textures.resize(...this.cardPixels());
      this.dirty = true;
    };
    if (this.ready) this.textureTimer = window.setTimeout(refresh, 120);
    else refresh();

    if (this.ready) this.arrange();
    this.draw();
  }

  /** Srovná karty podle stavu hry; s animací dojedou na místo, jinak skočí. */
  protected arrange(animate = false, delays?: ReadonlyMap<CardId, number>): void {
    this.ready = true;
    const now = performance.now();
    let order = 0;
    this.layout((card, placement) => {
      const view = this.cards[card]!;
      const fromOrder = view.target.order;
      view.target = { ...placement, order: order++ };
      const angle = placement.faceUp ? 0 : Math.PI;
      const moved = view.x !== placement.x || view.y !== placement.y || view.angle !== angle;
      if (animate && this.animated && moved) {
        view.tween = {
          fromX: view.x,
          fromY: view.y,
          fromAngle: view.angle,
          fromOrder,
          start: now + (delays?.get(card) ?? 0),
          duration: this.moveMs,
        };
      } else {
        view.tween = null;
        view.x = placement.x;
        view.y = placement.y;
        view.angle = angle;
      }
    });
    this.dirty = true;
  }

  /** Vymění líce, když se hraje s jiným balíčkem. */
  protected setFaces(faces: readonly CardId[]): void {
    this.cards.forEach((view, i) => (view.face.map = this.textures.faces[faces[i]!]!));
    this.dirty = true;
  }

  /** Umístí všechny karty na jedno místo, odkud se pak rozdají. */
  gatherAt({ x, y }: Point): void {
    for (const view of this.cards) Object.assign(view, { x, y, angle: Math.PI, tween: null });
  }

  /** Zvýrazní vybrané karty. */
  highlight(cards: readonly CardId[]): void {
    this.cards.forEach((view, card) => view.face.color.copy(cards.includes(card) ? SELECTED : PLAIN));
    this.dirty = true;
  }

  drag(cards: readonly CardId[], origin: Point, step: number): void {
    this.dragging = new Set(cards);
    cards.forEach((card, i) => {
      const view = this.cards[card]!;
      view.tween = null;
      view.x = origin.x;
      view.y = origin.y + i * step;
    });
    this.dirty = true;
  }

  /** Vytáhne zakrytou kartu nad ostatní, dokud se nezavolá s null. */
  peek(card: CardId | null): void {
    this.dragging = new Set(card === null ? [] : [card]);
    this.dirty = true;
  }

  endDrag(): void {
    this.dragging.clear();
    this.dirty = true;
  }

  /** Velikost jednotky karet v CSS pixelech. */
  get unit(): number {
    return this.cssScale;
  }

  get busy(): boolean {
    return this.cards.some((c) => c.tween !== null);
  }

  invalidate(): void {
    this.dirty = true;
  }

  /** Posune animace a překreslí, jen když se něco změnilo. */
  frame(now: number): void {
    for (const view of this.cards) {
      const { tween, target } = view;
      if (!tween) continue;
      const t = Math.min(1, Math.max(0, (now - tween.start) / tween.duration));
      const eased = 1 - (1 - t) ** 2;
      view.x = tween.fromX + (target.x - tween.fromX) * eased;
      view.y = tween.fromY + (target.y - tween.fromY) * eased;
      view.angle = tween.fromAngle + ((target.faceUp ? 0 : Math.PI) - tween.fromAngle) * eased;
      if (t === 1) view.tween = null;
      this.dirty = true;
    }
    if (this.dirty) this.draw();
  }

  toBoard(clientX: number, clientY: number): Point {
    const rect = this.canvas.getBoundingClientRect();
    return { x: (clientX - rect.left) / this.cssScale, y: (clientY - rect.top) / this.cssScale };
  }

  /** Umístí objekt na celé pixely, aby se textura nerozmazala. */
  placeOnPixels(object: Mesh | Group, x: number, y: number): void {
    const [w, h] = this.cardPixels();
    object.scale.set(w, h, 1);
    object.position.x = Math.round(x * this.pixelScale) + w / 2;
    object.position.y = -Math.round(y * this.pixelScale) - h / 2;
  }

  /** Místo, kde karta leží nebo kam právě letí. */
  protected placeOf(card: CardId): Point {
    return this.cards[card]!.target;
  }

  protected topOf(pile: readonly CardId[]): Point | null {
    const top = pile.at(-1);
    return top === undefined ? null : this.placeOf(top);
  }

  /** Rozestaví `columns` balíčků rovnoměrně na šířku. */
  protected columnAt(column: number, columns: number, y: number): Point {
    const gap = (this.width - columns * CARD_W) / (columns + 1);
    return { x: gap + column * (CARD_W + gap), y };
  }

  private draw(): void {
    this.dirty = false;
    const now = performance.now();
    for (const [card, view] of this.cards.entries()) {
      const { target, tween } = view;
      const raised = this.dragging.has(card) || tween !== null;
      const { coveredBy = null, gone = false } = target;
      const covered = gone || (coveredBy !== null && this.cards[coveredBy]!.tween === null);
      view.group.visible = (!covered || raised) && !this.launched.has(card);
      view.group.rotation.y = view.angle;
      if (tween && now < tween.start) view.setOrder(tween.fromOrder);
      else view.setOrder(target.order + (raised ? RAISED : 0));
      this.placeOnPixels(view.group, view.x, view.y);
    }
    for (const { mesh, at } of this.slots) {
      const { x, y } = at();
      this.placeOnPixels(mesh, x, y);
    }
    this.renderer.clear();
    this.renderer.render(this.scene, this.camera);
  }

  private cardPixels(): [number, number] {
    return [Math.round(CARD_W * this.pixelScale), Math.round(CARD_H * this.pixelScale)];
  }
}

export const insideCard = (p: Point, card: Point): boolean =>
  p.x >= card.x && p.x < card.x + CARD_W && p.y >= card.y && p.y < card.y + CARD_H;

/** Jak velkou plochou se dvě karty překrývají. */
export function overlap(a: Point, b: Point): number {
  return Math.max(0, CARD_W - Math.abs(a.x - b.x)) * Math.max(0, CARD_H - Math.abs(a.y - b.y));
}
