import {
  Mesh,
  OrthographicCamera,
  Scene,
  WebGLRenderer,
  type MeshBasicMaterial,
  type PlaneGeometry,
  type Texture,
} from 'three';
import { flatMaterial, unitPlane } from '../ui/sprites';
import type { Level, Minefield } from './minefield';
import {
  CELL,
  DIGIT_H,
  DIGIT_W,
  FACE,
  digitTextures,
  faceTextures,
  panelTexture,
  tileTextures,
  type Face,
  type PanelLayout,
  type Tile,
} from './sprites';

type Sprite = Mesh<PlaneGeometry, MeshBasicMaterial>;

const FIELD_X = 12;
const FIELD_Y = 55;
const MAX_SCALE = 2;

export type Target = { kind: 'cell'; index: number } | { kind: 'face' } | null;

function materials<K>(textures: Map<K, Texture>): Map<K, MeshBasicMaterial> {
  return new Map([...textures].map(([key, texture]) => [key, flatMaterial(texture)]));
}

/** Vykreslení min v pixelech Windows XP, zvětšené celočíselně, aby hrany zůstaly ostré. */
export class MinesView {
  readonly canvas: HTMLCanvasElement;
  private readonly renderer: WebGLRenderer;
  private readonly camera = new OrthographicCamera(0, 1, 0, -1, 0.1, 10);
  private readonly scene = new Scene();
  private readonly tiles = materials(tileTextures());
  private readonly digits = materials(digitTextures());
  private readonly faces = materials(faceTextures());
  private readonly panel: Sprite;
  private readonly face: Sprite;
  private readonly mineDigits: Sprite[];
  private readonly timeDigits: Sprite[];
  private cells: Sprite[] = [];
  private level: Level = { width: 0, height: 0, mines: 0 };
  private layout: PanelLayout = { minesX: 0, timeX: 0, digitsY: 0, faceX: 0, faceY: 0 };
  /** Kolik CSS pixelů má jeden pixel hry. */
  private cssScale = 1;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    // preserveDrawingBuffer: spořiče si z plátna berou snímek plochy.
    this.renderer = new WebGLRenderer({ canvas, antialias: false, alpha: false, preserveDrawingBuffer: true });
    this.camera.position.z = 5;
    this.panel = this.sprite(this.tiles.get('closed')!, 0);
    this.face = this.sprite(this.faces.get('smile')!, 1);
    const digit = () => this.sprite(this.digits.get(' ')!, 1);
    this.mineDigits = [digit(), digit(), digit()];
    this.timeDigits = [digit(), digit(), digit()];
  }

  setLevel(level: Level): void {
    this.level = level;
    const { width, height } = this;
    this.layout = {
      minesX: 17,
      timeX: width - 13 - 3 * DIGIT_W,
      digitsY: 16,
      faceX: Math.floor((width + 4 - FACE) / 2),
      faceY: 16,
    };
    if (this.panel.material !== this.tiles.get('closed')) {
      this.panel.material.map?.dispose();
      this.panel.material.dispose();
    }
    this.panel.material = flatMaterial(panelTexture(width, height, this.layout));
    place(this.panel, 0, 0, width, height);
    place(this.face, this.layout.faceX, this.layout.faceY, FACE, FACE);
    this.mineDigits.forEach((d, i) => place(d, this.layout.minesX + i * DIGIT_W, this.layout.digitsY, DIGIT_W, DIGIT_H));
    this.timeDigits.forEach((d, i) => place(d, this.layout.timeX + i * DIGIT_W, this.layout.digitsY, DIGIT_W, DIGIT_H));

    this.scene.remove(...this.cells);
    this.cells = Array.from({ length: level.width * level.height }, (_, i) => {
      const cell = this.sprite(this.tiles.get('closed')!, 1);
      const x = i % level.width;
      const y = Math.floor(i / level.width);
      place(cell, FIELD_X + x * CELL, FIELD_Y + y * CELL, CELL, CELL);
      return cell;
    });
  }

  /** Zvolí největší celočíselné zvětšení, které se vejde do daného místa. */
  resize(maxWidth: number, maxHeight: number, pixelRatio: number): void {
    const fit = Math.min(maxWidth / this.width, maxHeight / this.height, MAX_SCALE);
    const pixels = Math.max(1, Math.floor(fit * pixelRatio + 0.001));
    this.cssScale = pixels / pixelRatio;
    this.renderer.setSize(this.width * pixels, this.height * pixels, false);
    this.canvas.style.width = `${this.width * this.cssScale}px`;
    this.canvas.style.height = `${this.height * this.cssScale}px`;
    this.camera.right = this.width;
    this.camera.bottom = -this.height;
    this.camera.updateProjectionMatrix();
  }

  draw(field: Minefield, seconds: number, face: Face, pressed: ReadonlySet<number>): void {
    this.cells.forEach((sprite, i) => {
      sprite.material = this.tiles.get(tileFor(field, i, pressed.has(i)))!;
    });
    this.face.material = this.faces.get(face)!;
    this.show(this.mineDigits, field.minesLeft);
    this.show(this.timeDigits, seconds);
    this.renderer.render(this.scene, this.camera);
  }

  hitTest(clientX: number, clientY: number): Target {
    const rect = this.canvas.getBoundingClientRect();
    const x = (clientX - rect.left) / this.cssScale;
    const y = (clientY - rect.top) / this.cssScale;
    const { faceX, faceY } = this.layout;
    if (x >= faceX && x < faceX + FACE && y >= faceY && y < faceY + FACE) return { kind: 'face' };
    const column = Math.floor((x - FIELD_X) / CELL);
    const row = Math.floor((y - FIELD_Y) / CELL);
    const { width, height } = this.level;
    if (column < 0 || column >= width || row < 0 || row >= height) return null;
    return { kind: 'cell', index: row * width + column };
  }

  private get width(): number {
    return this.level.width * CELL + 20;
  }

  private get height(): number {
    return this.level.height * CELL + 63;
  }

  private show(sprites: Sprite[], value: number): void {
    const text =
      value < 0 ? `-${String(Math.min(99, -value)).padStart(2, '0')}` : String(Math.min(999, value)).padStart(3, '0');
    sprites.forEach((sprite, i) => (sprite.material = this.digits.get(text[i]!)!));
  }

  private sprite(material: MeshBasicMaterial, order: number): Sprite {
    const mesh: Sprite = new Mesh(unitPlane, material);
    mesh.renderOrder = order;
    this.scene.add(mesh);
    return mesh;
  }
}

function place(sprite: Sprite, x: number, y: number, w: number, h: number): void {
  sprite.scale.set(w, h, 1);
  sprite.position.set(x + w / 2, -y - h / 2, 0);
}

function tileFor(field: Minefield, index: number, pressed: boolean): Tile {
  const cell = field.cells[index]!;
  if (cell.open) return `open${cell.near as 0}`;
  if (field.status === 'lost') {
    if (field.exploded.has(index)) return 'mineHit';
    if (cell.mark === 'flag') return cell.mine ? 'flag' : 'mineWrong';
    if (cell.mine) return 'mine';
  }
  if (cell.mark === 'flag') return 'flag';
  if (cell.mark === 'question') return pressed ? 'questionPressed' : 'question';
  return pressed ? 'open0' : 'closed';
}
