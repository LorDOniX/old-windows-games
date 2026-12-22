import {
  Color,
  FrontSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  WebGLRenderer,
  type Texture,
} from 'three';
import type { CardId } from '../game/cards';
import type { Klondike, PileRef } from '../game/klondike';
import { CARD_H, CARD_W, MIN_FELT_H, MIN_FELT_W } from './metrics';
import type { CardTextures } from './textures';

export interface Point {
  x: number;
  y: number;
}

export interface Hit {
  pile: PileRef;
  /** Index karty v balíčku, -1 pro prázdné místo. */
  index: number;
  /** Levý horní roh zasažené karty. */
  origin: Point;
}

interface Placement extends Point {
  faceUp: boolean;
  order: number;
  /** Karta, která tuhle po dosednutí úplně zakryje; null, když je vždy aspoň kousek vidět. */
  coveredBy: CardId | null;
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
const MARGIN_TOP = 6;
const TABLEAU_TOP = MARGIN_TOP + CARD_H + 11;
const FAN_DOWN = 3;
const FAN_UP = 15;
const WASTE_FAN: Point = { x: 14, y: 1 };
const MOVE_MS = 130;
const RAISED = 1000;

const unitPlane = new PlaneGeometry(1, 1);

export function flatMaterial(map: Texture): MeshBasicMaterial {
  return new MeshBasicMaterial({
    map,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    side: FrontSide,
  });
}

/** Karta je skutečný dvoustranný 3D objekt: líc, rub a otáčení kolem svislé osy. */
class CardView {
  readonly group = new Group();
  private readonly front: Mesh;
  private readonly back: Mesh;
  target: Placement = { x: 0, y: 0, faceUp: false, order: 0, coveredBy: null };
  x = 0;
  y = 0;
  angle = Math.PI;
  tween: Tween | null = null;

  constructor(face: MeshBasicMaterial, back: MeshBasicMaterial) {
    this.front = new Mesh(unitPlane, face);
    this.back = new Mesh(unitPlane, back);
    this.back.rotation.y = Math.PI;
    this.group.add(this.front, this.back);
  }

  setOrder(order: number): void {
    this.front.renderOrder = this.back.renderOrder = order;
  }
}

export class Board {
  readonly renderer: WebGLRenderer;
  readonly camera = new OrthographicCamera(0, 1, 0, -1, 0.1, 10_000);
  /** Rozměr plochy v jednotkách karet (karta = 71 × 96). */
  width = MIN_FELT_W;
  height = MIN_FELT_H;
  /** Počet pixelů obrazovky na jednotku. */
  pixelScale = 1;
  /** Karty, které už odletěly při závěrečné animaci. */
  readonly launched = new Set<CardId>();
  animated = true;

  private cssScale = 1;
  private readonly scene = new Scene();
  private readonly cards: CardView[];
  private readonly recycleSlot: Mesh;
  private readonly foundationSlots: Mesh[];
  private game: Klondike | null = null;
  private dragging = new Set<CardId>();
  private dirty = true;
  private textureTimer = 0;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    readonly textures: CardTextures,
  ) {
    // preserveDrawingBuffer: závěrečná animace kreslí přes předchozí snímky a nemaže je.
    this.renderer = new WebGLRenderer({ canvas, antialias: false, alpha: false, preserveDrawingBuffer: true });
    this.renderer.setClearColor(FELT, 1);
    this.renderer.autoClear = false;
    this.camera.position.z = 5000;

    const backMaterial = flatMaterial(textures.back);
    this.cards = textures.faces.map((face) => new CardView(flatMaterial(face), backMaterial));
    this.recycleSlot = new Mesh(unitPlane, flatMaterial(textures.recycleSlot));
    this.foundationSlots = Array.from(
      { length: 4 },
      () => new Mesh(unitPlane, flatMaterial(textures.foundationSlot)),
    );
    for (const slot of [this.recycleSlot, ...this.foundationSlots]) slot.renderOrder = -1;
    this.scene.add(this.recycleSlot, ...this.foundationSlots, ...this.cards.map((c) => c.group));
  }

  resize(cssWidth: number, cssHeight: number, pixelRatio: number): void {
    if (cssWidth < 1 || cssHeight < 1) return;
    const bufferW = Math.round(cssWidth * pixelRatio);
    const bufferH = Math.round(cssHeight * pixelRatio);
    this.cssScale = Math.min(cssWidth / MIN_FELT_W, cssHeight / MIN_FELT_H);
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
    if (this.game) this.textureTimer = window.setTimeout(refresh, 120);
    else refresh();

    if (this.game) this.sync(this.game);
    this.draw();
  }

  /** Srovná karty podle stavu hry; s animací dojedou na místo, jinak skočí. */
  sync(game: Klondike, animate = false, delays?: ReadonlyMap<CardId, number>): void {
    this.game = game;
    const now = performance.now();
    this.place(game, (card, placement) => {
      const view = this.cards[card]!;
      const fromOrder = view.target.order;
      view.target = placement;
      const angle = placement.faceUp ? 0 : Math.PI;
      const moved = view.x !== placement.x || view.y !== placement.y || view.angle !== angle;
      if (animate && this.animated && moved) {
        view.tween = {
          fromX: view.x,
          fromY: view.y,
          fromAngle: view.angle,
          fromOrder,
          start: now + (delays?.get(card) ?? 0),
          duration: MOVE_MS,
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

  /** Umístí všechny karty na balíček, odkud se pak rozdají. */
  gatherAtStock(): void {
    const { x, y } = this.columnOrigin(0, MARGIN_TOP);
    for (const view of this.cards) Object.assign(view, { x, y, angle: Math.PI, tween: null });
  }

  drag(cards: readonly CardId[], origin: Point): void {
    this.dragging = new Set(cards);
    cards.forEach((card, i) => {
      const view = this.cards[card]!;
      view.tween = null;
      view.x = origin.x;
      view.y = origin.y + i * FAN_UP;
    });
    this.dirty = true;
  }

  endDrag(): void {
    this.dragging.clear();
    this.dirty = true;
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

  hitTest({ x, y }: Point): Hit | null {
    if (!this.game) return null;
    const { state } = this.game;
    const inside = (p: Point) => x >= p.x && x < p.x + CARD_W && y >= p.y && y < p.y + CARD_H;

    const stockAt = this.columnOrigin(0, MARGIN_TOP);
    const stockTop = this.topOf(state.stock) ?? stockAt;
    if (inside(stockAt) || inside(stockTop)) {
      return { pile: { kind: 'stock' }, index: state.stock.length - 1, origin: stockTop };
    }
    const waste = this.topOf(state.waste);
    if (waste && inside(waste)) {
      return { pile: { kind: 'waste' }, index: state.waste.length - 1, origin: waste };
    }
    for (let i = 0; i < 4; i++) {
      const pile = state.foundations[i]!;
      const origin = this.topOf(pile) ?? this.columnOrigin(3 + i, MARGIN_TOP);
      if (inside(origin)) {
        return { pile: { kind: 'foundation', index: i }, index: pile.length - 1, origin };
      }
    }
    for (let i = 0; i < 7; i++) {
      const { cards } = state.tableau[i]!;
      for (let index = cards.length - 1; index >= 0; index--) {
        const origin = this.cards[cards[index]!]!.target;
        if (inside(origin)) return { pile: { kind: 'tableau', index: i }, index, origin };
      }
    }
    return null;
  }

  /** Balíčky seřazené podle toho, jak velkou plochou je tažená karta překrývá. */
  dropCandidates(origin: Point): PileRef[] {
    if (!this.game) return [];
    const { state } = this.game;
    const candidates: { pile: PileRef; area: number }[] = [];
    const consider = (pile: PileRef, at: Point) => {
      const w = CARD_W - Math.abs(at.x - origin.x);
      const h = CARD_H - Math.abs(at.y - origin.y);
      if (w > 0 && h > 0) candidates.push({ pile, area: w * h });
    };
    for (let i = 0; i < 4; i++) {
      consider({ kind: 'foundation', index: i }, this.columnOrigin(3 + i, MARGIN_TOP));
    }
    for (let i = 0; i < 7; i++) {
      const top = this.topOf(state.tableau[i]!.cards);
      consider({ kind: 'tableau', index: i }, top ?? this.columnOrigin(i, TABLEAU_TOP));
    }
    return candidates.sort((a, b) => b.area - a.area).map((c) => c.pile);
  }

  foundationTop(index: number, count: number): Point {
    const { x, y } = this.columnOrigin(3 + index, MARGIN_TOP);
    const layer = Math.floor(Math.max(0, count - 1) / 4);
    return { x: x + layer * 2, y: y + layer };
  }

  /** Umístí objekt na celé pixely, aby se textura nerozmazala. */
  placeOnPixels(object: Mesh | Group, x: number, y: number): void {
    const [w, h] = this.cardPixels();
    object.scale.set(w, h, 1);
    object.position.x = Math.round(x * this.pixelScale) + w / 2;
    object.position.y = -Math.round(y * this.pixelScale) - h / 2;
  }

  private draw(): void {
    this.dirty = false;
    const now = performance.now();
    for (const [card, view] of this.cards.entries()) {
      const { target, tween } = view;
      const raised = this.dragging.has(card) || tween !== null;
      const covered = target.coveredBy !== null && this.cards[target.coveredBy]!.tween === null;
      view.group.visible = (!covered || raised) && !this.launched.has(card);
      view.group.rotation.y = view.angle;
      if (tween && now < tween.start) view.setOrder(tween.fromOrder);
      else view.setOrder(target.order + (raised ? RAISED : 0));
      this.placeOnPixels(view.group, view.x, view.y);
    }
    const stock = this.columnOrigin(0, MARGIN_TOP);
    this.placeOnPixels(this.recycleSlot, stock.x, stock.y);
    this.foundationSlots.forEach((slot, i) => {
      const at = this.columnOrigin(3 + i, MARGIN_TOP);
      this.placeOnPixels(slot, at.x, at.y);
    });
    this.renderer.clear();
    this.renderer.render(this.scene, this.camera);
  }

  private cardPixels(): [number, number] {
    return [Math.round(CARD_W * this.pixelScale), Math.round(CARD_H * this.pixelScale)];
  }

  private columnOrigin(column: number, y: number): Point {
    const gap = (this.width - 7 * CARD_W) / 8;
    return { x: gap + column * (CARD_W + gap), y };
  }

  private topOf(pile: readonly CardId[]): Point | null {
    const top = pile.at(-1);
    return top === undefined ? null : this.cards[top]!.target;
  }

  private place(game: Klondike, put: (card: CardId, placement: Placement) => void): void {
    const { stock, waste, wasteFan, foundations, tableau } = game.state;
    let order = 0;
    /** V balíčku na sobě stačí kreslit vršek a okraje, zbytek by jen ztmavil rohy. */
    const coveredBy = (pile: readonly CardId[], i: number, layer: number, shown = 4) =>
      (i + 1) % layer === 0 ? null : (pile[i + shown] ?? null);

    const stockAt = this.columnOrigin(0, MARGIN_TOP);
    stock.forEach((card, i) => {
      const layer = Math.floor(i / 10);
      put(card, {
        x: stockAt.x + layer * 2,
        y: stockAt.y + layer,
        faceUp: false,
        order: order++,
        coveredBy: coveredBy(stock, i, 10),
      });
    });

    const wasteAt = this.columnOrigin(1, MARGIN_TOP);
    waste.forEach((card, i) => {
      const fanned = Math.max(0, i - (waste.length - wasteFan));
      const layer = Math.floor(Math.min(i, waste.length - wasteFan) / 10);
      put(card, {
        x: wasteAt.x + layer * 2 + fanned * WASTE_FAN.x,
        y: wasteAt.y + layer + fanned * WASTE_FAN.y,
        faceUp: true,
        order: order++,
        coveredBy: coveredBy(waste, i, 10, 6),
      });
    });

    foundations.forEach((pile, f) => {
      pile.forEach((card, i) => {
        put(card, {
          ...this.foundationTop(f, i + 1),
          faceUp: true,
          order: order++,
          coveredBy: coveredBy(pile, i, 4),
        });
      });
    });

    tableau.forEach(({ cards, down }, c) => {
      const at = this.columnOrigin(c, TABLEAU_TOP);
      const fanUp = cards.length - 1 - down;
      const room = this.height - TABLEAU_TOP - CARD_H - 3 - down * FAN_DOWN;
      const step = fanUp > 0 ? Math.min(FAN_UP, room / fanUp) : FAN_UP;
      cards.forEach((card, i) => {
        put(card, {
          x: at.x,
          y: at.y + Math.min(i, down) * FAN_DOWN + Math.max(0, i - down) * step,
          faceUp: i >= down,
          order: order++,
          coveredBy: null,
        });
      });
    });
  }
}
