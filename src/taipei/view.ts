import {
  Color,
  DirectionalLight,
  Float32BufferAttribute,
  Group,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Raycaster,
  Scene,
  Vector2,
  Vector3,
  WebGLRenderer,
  type BufferGeometry,
  type Texture,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Spot } from './layouts';
import type { Pair, Taipei } from './taipei';
import { tileTextures } from './tileArt';

/** Rozteč kamenů; samotný kámen je o chlup menší, aby byly vidět spáry. */
const WIDTH = 1;
const HEIGHT = 1.32;
const THICK = 0.62;
const GAP = 0.03;
const BACK = 0.22;

const VIEW_FROM = new Vector3(0, -0.34, 1).normalize();
const FILL = 0.955;

const PLAIN = new Color('#ffffff');
const BLOCKED = new Color('#8f8a80');
const SELECTED = new Color('#8fc0ff');
const HINTED = new Color('#ffd34d');

const DEAL_MS = 260;
const DEAL_STAGGER_MS = 5;
const MEET_MS = 260;
const VANISH_MS = 160;
const MOVE_MS = 110;

const easeOut = (t: number) => 1 - (1 - t) ** 2;

interface Tile {
  group: Group;
  body: Mesh<BufferGeometry, MeshStandardMaterial>;
  face: Mesh<BufferGeometry, MeshStandardMaterial>;
  home: Vector3;
}

interface Motion {
  start: number;
  duration: number;
  /** Dostává čas od 0 do 1. */
  step(t: number): void;
}

/** Kameny ve scéně Three.js. Překresluje se, jen když se něco změní. */
export class View {
  /** Ztmaví kameny, které teď odebrat nejdou. */
  dimBlocked = false;
  animated = true;

  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(20, 1, 1, 120);
  private readonly textures: Texture[];
  private readonly bodyShape = tileShape();
  private readonly faceShape = new PlaneGeometry((WIDTH - GAP) * 0.86, (HEIGHT - GAP) * 0.88);
  private readonly raycaster = new Raycaster();
  private tiles: Tile[] = [];
  private motions = new Map<number, Motion>();
  private spots: readonly Spot[] = [];
  private raised: number | null = null;
  private dirty = true;

  constructor(private readonly canvas: HTMLCanvasElement) {
    // preserveDrawingBuffer: spořiče si z plátna berou snímek plochy.
    this.renderer = new WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
    this.renderer.shadowMap.enabled = true;
    this.textures = tileTextures(this.renderer.capabilities.getMaxAnisotropy());
    this.scene.add(new HemisphereLight(0xffffff, 0xb8c4b0, 1.75));
    const lamp = new DirectionalLight(0xfff6e4, 2);
    lamp.position.set(-7, 9, 15);
    lamp.castShadow = true;
    lamp.shadow.mapSize.set(2048, 2048);
    lamp.shadow.radius = 3;
    lamp.shadow.normalBias = 0.02;
    Object.assign(lamp.shadow.camera, { left: -11, right: 11, top: 9, bottom: -9, near: 1, far: 40 });
    this.scene.add(lamp);
    const table = new Mesh(new PlaneGeometry(90, 70), new MeshStandardMaterial({ color: 0x0f5c49, roughness: 0.95 }));
    table.receiveShadow = true;
    this.scene.add(table);
  }

  get busy(): boolean {
    return this.motions.size > 0;
  }

  /** Postaví nové rozložení; s animací kameny napadají na stůl. */
  deal(game: Taipei): void {
    for (const { group, body, face } of this.tiles) {
      group.removeFromParent();
      body.material.dispose();
      face.material.dispose();
    }
    this.motions.clear();
    this.raised = null;
    this.spots = game.spots;
    const [right, bottom] = [Math.max(...game.spots.map((s) => s.x)) + 2, Math.max(...game.spots.map((s) => s.y)) + 2];
    this.tiles = game.spots.map((spot, i) => {
      const body = new Mesh(this.bodyShape, new MeshStandardMaterial({ vertexColors: true, roughness: 0.38 }));
      body.castShadow = body.receiveShadow = true;
      body.userData.index = i;
      const face = new Mesh(this.faceShape, new MeshStandardMaterial({ transparent: true, roughness: 0.45 }));
      face.position.z = THICK / 2 + 0.004;
      face.receiveShadow = true;
      const group = new Group();
      group.add(body, face);
      const home = new Vector3(
        ((spot.x + 1 - right / 2) * WIDTH) / 2,
        ((bottom / 2 - spot.y - 1) * HEIGHT) / 2,
        (spot.layer + 0.5) * THICK,
      );
      group.position.copy(home);
      this.scene.add(group);
      return { group, body, face, home };
    });
    this.sync(game);
    this.fitCamera();
    if (!this.animated) return;
    const now = performance.now();
    const order = game.spots.map((s, i) => ({ i, key: s.layer * 100 + s.x + s.y * 0.6 })).sort((a, b) => a.key - b.key);
    order.forEach(({ i }, n) => {
      const { group, home } = this.tiles[i]!;
      group.visible = false;
      this.motions.set(i, {
        start: now + n * DEAL_STAGGER_MS,
        duration: DEAL_MS,
        step: (t) => {
          group.visible = true;
          group.position.z = home.z + 3 * (1 - t * t);
        },
      });
    });
  }

  /** Dokončí rozběhnuté pohyby hned. */
  settle(): void {
    for (const { step } of this.motions.values()) step(1);
    this.motions.clear();
  }

  /** Srovná všechny kameny podle stavu hry. */
  sync(game: Taipei, marked: { selected?: number | null; hint?: Pair | null } = {}): void {
    const { selected = null, hint = null } = marked;
    this.tiles.forEach(({ group, body, face, home }, i) => {
      const texture = this.textures[game.faces[i]!]!;
      if (face.material.map !== texture) {
        face.material.map = texture;
        face.material.needsUpdate = true;
      }
      const color =
        i === selected
          ? SELECTED
          : hint?.includes(i)
            ? HINTED
            : this.dimBlocked && !game.isFree(i)
              ? BLOCKED
              : PLAIN;
      body.material.color.copy(color);
      face.material.color.copy(color === BLOCKED ? BLOCKED : PLAIN);
      if (this.motions.has(i)) return;
      group.visible = game.present[i]!;
      group.scale.setScalar(1);
      if (i !== this.raised) group.position.copy(home);
    });
    this.raise(selected);
    this.dirty = true;
  }

  /** Dvojice se zvedne, cvakne o sebe a zmizí. */
  removePair([a, b]: Pair): void {
    if (this.raised === a || this.raised === b) this.raised = null;
    const [first, second] = [this.tiles[a]!, this.tiles[b]!];
    const left = first.group.position.x <= second.group.position.x ? first : second;
    const meeting = first.home.clone().add(second.home).multiplyScalar(0.5);
    meeting.z = Math.max(...this.spots.map((s) => s.layer)) * THICK + 2.4;
    for (const [i, tile] of [[a, first], [b, second]] as const) {
      const { group } = tile;
      const from = group.position.clone();
      const to = meeting.clone().setX(meeting.x + (tile === left ? -0.5 : 0.5) * WIDTH);
      const total = MEET_MS + VANISH_MS;
      this.motions.set(i, {
        start: performance.now(),
        duration: this.animated ? total : 0,
        step: (t) => {
          const elapsed = t * total;
          group.position.lerpVectors(from, to, easeOut(Math.min(1, elapsed / MEET_MS)));
          group.scale.setScalar(Math.max(0.001, 1 - Math.max(0, elapsed - MEET_MS) / VANISH_MS));
          if (t === 1) group.visible = false;
        },
      });
    }
  }

  /** Zatřese kamenem, který odebrat nejde. */
  refuse(index: number): void {
    if (this.motions.has(index)) return;
    const { group, home } = this.tiles[index]!;
    this.motions.set(index, {
      start: performance.now(),
      duration: 260,
      step: (t) => (group.position.x = home.x + 0.05 * Math.sin(t * Math.PI * 6) * (1 - t)),
    });
  }

  private raise(index: number | null): void {
    if (index === this.raised) return;
    const lift = (i: number, z: number) => {
      const { group, home } = this.tiles[i]!;
      const from = group.position.z;
      this.motions.set(i, {
        start: performance.now(),
        duration: this.animated ? MOVE_MS : 0,
        step: (t) => group.position.set(home.x, home.y, from + (home.z + z - from) * easeOut(t)),
      });
    };
    if (this.raised !== null) lift(this.raised, 0);
    if (index !== null) lift(index, 0.24);
    this.raised = index;
  }

  /** Index kamene pod myší. */
  tileAt(clientX: number, clientY: number): number | null {
    const rect = this.canvas.getBoundingClientRect();
    const at = new Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      1 - ((clientY - rect.top) / rect.height) * 2,
    );
    this.raycaster.setFromCamera(at, this.camera);
    const bodies = this.tiles.filter(({ group }) => group.visible).map(({ body }) => body);
    return (this.raycaster.intersectObjects(bodies, false)[0]?.object.userData.index as number | undefined) ?? null;
  }

  resize(width: number, height: number, pixelRatio: number): void {
    if (width < 1 || height < 1) return;
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.fitCamera();
    this.render();
  }

  frame(now: number): void {
    for (const [i, { start, duration, step }] of this.motions) {
      if (now < start) continue;
      const t = duration > 0 ? Math.min(1, (now - start) / duration) : 1;
      step(t);
      if (t === 1) this.motions.delete(i);
      this.dirty = true;
    }
    if (this.dirty) this.render();
  }

  private render(): void {
    this.dirty = false;
    this.renderer.render(this.scene, this.camera);
  }

  /** Najde nejbližší pohled, do kterého se vejdou všechny kameny, a vystředí ho. */
  private fitCamera(): void {
    if (this.tiles.length === 0) return;
    const { camera } = this;
    const corners = this.tiles.flatMap(({ home }) =>
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].flatMap(([x, y]) =>
        [-1, 1].map((z) => new Vector3(home.x + (x! * WIDTH) / 2, home.y + (y! * HEIGHT) / 2, home.z + (z * THICK) / 2)),
      ),
    );
    const target = new Vector3(0, 0, THICK);
    const point = new Vector3();
    let distance = 30;
    for (let i = 0; i < 8; i++) {
      camera.position.copy(target).addScaledVector(VIEW_FROM, distance);
      camera.lookAt(target);
      camera.updateMatrixWorld();
      camera.updateProjectionMatrix();
      const [min, max] = [new Vector2(Infinity, Infinity), new Vector2(-Infinity, -Infinity)];
      for (const corner of corners) {
        point.copy(corner).project(camera);
        min.set(Math.min(min.x, point.x), Math.min(min.y, point.y));
        max.set(Math.max(max.x, point.x), Math.max(max.y, point.y));
      }
      const halfHeight = Math.tan((camera.fov * Math.PI) / 360) * distance;
      const right = new Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
      const up = new Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
      target.addScaledVector(right, ((min.x + max.x) / 2) * halfHeight * camera.aspect);
      target.addScaledVector(up, ((min.y + max.y) / 2) * halfHeight);
      distance *= Math.max(max.x - min.x, max.y - min.y) / 2 / FILL;
    }
    this.dirty = true;
  }
}

/** Kámen ze slonové kosti s bambusovým hřbetem. */
function tileShape(): BufferGeometry {
  const layer = (thickness: number, bottom: number, color: string) => {
    const shape = new RoundedBoxGeometry(WIDTH - GAP, HEIGHT - GAP, thickness, 3, 0.055);
    shape.translate(0, 0, bottom + thickness / 2 - THICK / 2);
    const { r, g, b } = new Color(color);
    const { count } = shape.getAttribute('position');
    shape.setAttribute('color', new Float32BufferAttribute(Array.from({ length: count }, () => [r, g, b]).flat(), 3));
    return shape;
  };
  return mergeGeometries([layer(BACK + 0.06, 0, '#2f8a4e'), layer(THICK - BACK, BACK, '#f7f0dd')]);
}
