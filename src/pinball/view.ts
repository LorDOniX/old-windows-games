import {
  NeutralToneMapping,
  AmbientLight,
  BoxGeometry,
  BufferGeometry,
  CatmullRomCurve3,
  CircleGeometry,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Group,
  HalfFloatType,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PCFShadowMap,
  PerspectiveCamera,
  PointLight,
  PlaneGeometry,
  PMREMGenerator,
  Scene,
  Shape,
  ShapeGeometry,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
  WebGLRenderTarget,
  WebGLRenderer,
  type Material,
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { FIELD, playfieldTexture, reefTexture, shellTexture, titleTexture } from './art';
import { MATERIALS, coral, jellyfish, post, rock, seaweed, submarine, urchin, wreck } from './models';
import { RAMP, type World } from './physics';
import { RETRO_HEIGHT, RetroPass } from './retro';
import type { PinballGame } from './rules';
import {
  ARCH,
  BALL_R,
  BUMPERS,
  CENTER_X,
  DIVIDER_X,
  FLIPPER,
  HOLE,
  KICKBACKS,
  LANE_FLOOR,
  LANE_POSTS,
  PLUNGER,
  SLING,
  TABLE_W,
  WALLS,
  type TargetId,
  type Wall,
} from './table';

const WALL_H = 0.5;
const FLASH_SECONDS = 0.16;
/** Sklon pohledu nad rovinou stolu. */
const CAMERA_TILT = (54 * Math.PI) / 180;

/** Barvy medúz a ježků podle úrovně. */
const BUMPER_COLORS = [0xff4f7d, 0xff9a2e, 0xb45cff];
const URCHIN_COLORS = [0x8a5cff, 0xff5c8a, 0x35d6c2];

interface Glow {
  material: MeshStandardMaterial;
  flash: number;
}

/** Trojrozměrný stůl. Osa z míří ze stolu nahoru, x a y odpovídají fyzice. */
export class PinballView {
  readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(19, 1, 1, 300);
  private readonly ball: Mesh;
  private readonly flippers: Group[];
  private readonly plunger: Group;
  private readonly bumpers: (Glow & { cap: Group; colors: readonly number[]; light: PointLight })[] = [];
  private readonly weeds: Mesh[] = [];
  private propeller: Mesh | null = null;
  private readonly slings: Glow[] = [];
  private readonly targets = new Map<TargetId, Glow>();
  private readonly lanes: MeshStandardMaterial[] = [];
  private readonly arrows: Record<'orbit' | 'ramp' | 'hole', MeshStandardMaterial>;
  private readonly saveLight: MeshStandardMaterial;
  private readonly multipliers: MeshStandardMaterial[] = [];
  private readonly kickbacks: MeshStandardMaterial[];
  private readonly retroPass = new RetroPass();
  private readonly composer: EffectComposer;
  private readonly bloom = new UnrealBloomPass(new Vector2(1, 1), 0.1, 0.15, 1.6);
  private retro = false;
  private size = { width: 0, height: 0, pixelRatio: 1 };
  /** Nejvyšší hustota pixelů; na pomalé grafice se sama sníží. */
  private maxPixelRatio = 2;
  private slowFrames = 0;
  private shake = new Vector2();

  constructor(canvas: HTMLCanvasElement) {
    // preserveDrawingBuffer: spořiče si z plátna berou snímek plochy.
    this.renderer = new WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.renderer.toneMapping = NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.setClearColor(0x050b18);
    const pmrem = new PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.3;
    pmrem.dispose();
    this.camera.up.set(0, 0, 1);
    this.composer = new EffectComposer(
      this.renderer,
      new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: 4 }),
    );
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());

    this.addLights();
    this.addCabinet();
    this.addWalls();
    this.addBumpers();
    this.addSlings();
    this.addRamp();
    this.addHole();
    this.addDecor();
    this.addApron();

    this.arrows = {
      orbit: this.insert(0.62, 10.55, 0.2, 0x7dffe0),
      ramp: this.insert(6.12, 8.55, 0.2, 0xffd278),
      hole: this.insert(HOLE.x - 0.75, HOLE.y - 0.6, 0.18, 0xffd278),
    };
    this.saveLight = this.insert(CENTER_X, 1.45, 0.24, 0x8affc8);
    this.kickbacks = KICKBACKS.map(({ x, y }) => this.insert(x, y, 0.16, 0xff8d6b));
    for (let i = 0; i < 3; i++) {
      this.lanes.push(this.insert((LANE_POSTS[i]! + LANE_POSTS[i + 1]!) / 2, 16.6, 0.24, 0x9dfff0));
    }
    for (let i = 0; i < 4; i++) this.multipliers.push(this.insert(CENTER_X - 0.9 + i * 0.6, 4.9, 0.17, 0xffb347));

    this.ball = new Mesh(
      new SphereGeometry(BALL_R, 40, 28),
      new MeshStandardMaterial({ color: 0xf4f7fa, metalness: 1, roughness: 0.08, envMapIntensity: 2.4 }),
    );
    this.ball.castShadow = true;
    this.scene.add(this.ball);
    this.flippers = [1, -1].map((side) => this.makeFlipper(side));
    this.plunger = this.makePlunger();
  }

  resize(width: number, height: number, pixelRatio: number): void {
    if (width < 1 || height < 1) return;
    this.size = { width, height, pixelRatio };
    this.renderer.setPixelRatio(this.retro ? Math.min(1, RETRO_HEIGHT / height) : Math.min(this.maxPixelRatio, pixelRatio));
    this.renderer.setSize(width, height, false);
    const { width: w, height: h } = this.renderer.domElement;
    if (this.retro) {
      this.retroPass.resize(w, h);
    } else {
      this.composer.setPixelRatio(this.renderer.getPixelRatio());
      this.composer.setSize(width, height);
    }
    this.camera.aspect = width / height;
    this.fitCamera();
  }

  setRetro(on: boolean): void {
    this.retro = on;
    this.renderer.domElement.classList.toggle('retro', on);
    this.resize(this.size.width, this.size.height, this.size.pixelRatio);
  }

  flashBumper(index: number): void {
    this.bumpers[index]!.flash = FLASH_SECONDS;
  }

  flashSling(index: number): void {
    this.slings[index]!.flash = FLASH_SECONDS;
  }

  flashTarget(id: TargetId): void {
    this.targets.get(id)!.flash = FLASH_SECONDS;
  }

  bump(dx: number, dy: number): void {
    this.shake.set(dx, dy).multiplyScalar(0.09);
  }

  /** Když se grafika dlouhodobě nedrží aspoň 40 snímků za vteřinu, ubere na ostrosti a pak na záři. */
  private adaptQuality(dt: number): void {
    if (this.retro || dt === 0) return;
    this.slowFrames = Math.max(0, this.slowFrames + (dt > 1 / 40 ? 1 : -2));
    if (this.slowFrames < 60 || !this.bloom.enabled) return;
    this.slowFrames = 0;
    const current = this.renderer.getPixelRatio();
    if (current > 1) this.maxPixelRatio = Math.max(1, current - 0.5);
    else this.bloom.enabled = false;
    this.resize(this.size.width, this.size.height, this.size.pixelRatio);
  }

  draw(world: World, game: PinballGame, charge: number, seconds: number, dt: number): void {
    this.adaptQuality(dt);
    this.ball.position.set(world.x, world.y, world.z + BALL_R);
    this.flippers.forEach((flipper, i) => {
      const { angle, spec } = world.flippers[i]!;
      flipper.rotation.z = spec.side * angle;
    });
    this.plunger.position.y = -charge * 0.85;

    const blink = seconds % 0.6 < 0.3;
    const glow = (g: Glow, base: number) => {
      g.flash = Math.max(0, g.flash - dt);
      g.material.emissiveIntensity = g.flash > 0 ? 3 : base;
    };
    this.bumpers.forEach((b, i) => {
      const color = b.colors[game.bumperLevel - 1]!;
      b.material.color.setHex(color);
      b.material.emissive.setHex(color);
      b.light.color.setHex(color);
      glow(b, 0.3);
      b.light.intensity = b.flash > 0 ? 9 : 1.2;
      b.cap.scale.setScalar(b.flash > 0 ? 1.13 : 1 + 0.025 * Math.sin(seconds * 2.4 + i * 2));
    });
    this.weeds.forEach((weed, i) => {
      weed.rotation.x = 0.09 * Math.sin(seconds * 1.3 + i);
      weed.rotation.y = 0.12 * Math.sin(seconds * 1.1 + i * 1.7);
    });
    if (this.propeller) this.propeller.rotation.x = seconds * 5;
    for (const sling of this.slings) glow(sling, 0.15);
    for (const [id, target] of this.targets) {
      glow(target, game.litTargets.has(id) ? 1.8 : game.remaining?.has('target') && blink ? 0.9 : 0.12);
    }
    this.lanes.forEach((light, i) => {
      const lit = game.litLanes.has(`lane${i as 0 | 1 | 2}`);
      light.emissiveIntensity = lit ? 2.4 : game.remaining?.has('lane') && blink ? 1.1 : 0.08;
    });
    for (const goal of ['orbit', 'ramp', 'hole'] as const) {
      this.arrows[goal].emissiveIntensity = game.wants(goal) && blink ? 2.6 : 0.08;
    }
    this.kickbacks.forEach((light, i) => (light.emissiveIntensity = world.kickbacks[i] ? 1.8 : 0.05));
    this.saveLight.emissiveIntensity = game.saving ? (blink ? 2.6 : 1) : 0.05;
    this.multipliers.forEach((light, i) => (light.emissiveIntensity = game.multiplier > i + 1 ? 2.2 : 0.06));

    this.shake.multiplyScalar(Math.exp(-dt * 9));
    this.scene.position.set(this.shake.x, this.shake.y, 0);
    if (this.retro) this.retroPass.render(this.renderer, this.scene, this.camera);
    else this.composer.render(dt);
  }

  /** Nejbližší pohled, do kterého se vejde celý stůl. */
  private fitCamera(): void {
    const corners = [FIELD.left - 0.5, FIELD.right + 0.5].flatMap((x) =>
      [new Vector3(x, FIELD.bottom, 0.4), new Vector3(x, FIELD.top, 1.7)],
    );
    let near = 10;
    let far = 250;
    let center = 9.3;
    for (let i = 0; i < 40; i++) {
      const distance = (near + far) / 2;
      this.camera.position.set(
        TABLE_W / 2,
        center - Math.cos(CAMERA_TILT) * distance,
        Math.sin(CAMERA_TILT) * distance,
      );
      this.camera.lookAt(TABLE_W / 2, center, 0);
      this.camera.updateProjectionMatrix();
      this.camera.updateMatrixWorld();
      const seen = corners.map((c) => c.clone().project(this.camera));
      const top = Math.max(...seen.map((p) => p.y));
      const bottom = Math.min(...seen.map((p) => p.y));
      center += (top + bottom) * 1.5;
      const fits = top - bottom <= 1.96 && seen.every((p) => Math.abs(p.x) <= 0.99);
      if (fits) far = distance;
      else near = distance;
    }
  }

  private addLights(): void {
    this.scene.add(new AmbientLight(0xbfe6ff, 0.55));
    const lamp = new DirectionalLight(0xfff2dc, 2.6);
    lamp.position.set(0, 14, 17);
    lamp.target.position.set(5.6, 8.6, 0);
    lamp.castShadow = true;
    lamp.shadow.mapSize.set(2048, 2048);
    lamp.shadow.radius = 3;
    lamp.shadow.bias = -0.0006;
    lamp.shadow.normalBias = 0.02;
    Object.assign(lamp.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 50 });
    this.scene.add(lamp, lamp.target);
  }

  private add(geometry: BufferGeometry, material: Material, shadows = true): Mesh {
    const mesh = new Mesh(geometry, material);
    mesh.castShadow = shadows;
    mesh.receiveShadow = true;
    this.scene.add(mesh);
    return mesh;
  }

  private addCabinet(): void {
    const width = FIELD.right - FIELD.left;
    const height = FIELD.top - FIELD.bottom;
    const field = this.add(
      new PlaneGeometry(width, height),
      new MeshStandardMaterial({ map: playfieldTexture(), roughness: 0.62, envMapIntensity: 0.3 }),
      false,
    );
    field.position.set(FIELD.left + width / 2, FIELD.bottom + height / 2, 0);

    // Plocha za obloukem: obdélník s vyříznutým stolem.
    const rim = new Shape();
    const [l, r, b, t] = [-4, TABLE_W + 4, FIELD.bottom, ARCH.y + ARCH.radius + 2];
    rim.moveTo(l, b).lineTo(-0.16, b).lineTo(-0.16, ARCH.y);
    rim.absarc(ARCH.x, ARCH.y, ARCH.radius + 0.16, Math.PI, 0, true);
    rim.lineTo(TABLE_W + 0.16, b).lineTo(r, b).lineTo(r, t).lineTo(l, t).lineTo(l, b);
    const wood = new MeshStandardMaterial({ color: 0x173a58, roughness: 0.7, metalness: 0.1, map: reefTexture() });
    const frame = this.add(new ExtrudeGeometry(rim, { depth: 0.85, bevelEnabled: false, curveSegments: 64 }), wood);
    frame.position.z = -0.1;

    const { brass } = MATERIALS;
    const arch = Array.from({ length: 65 }, (_, i) => {
      const a = Math.PI - (i / 64) * Math.PI;
      return new Vector3(ARCH.x + Math.cos(a) * (ARCH.radius + 0.1), ARCH.y + Math.sin(a) * (ARCH.radius + 0.1), 0.78);
    });
    const rail = [new Vector3(-0.1, FIELD.bottom, 0.78), ...arch, new Vector3(TABLE_W + 0.1, FIELD.bottom, 0.78)];
    this.add(new TubeGeometry(new CatmullRomCurve3(rail, false, 'catmullrom', 0.01), 300, 0.09, 10), brass);
  }

  private addWalls(): void {
    const plain = WALLS.filter((w) => w.look === 'wall' && w.a.x > -0.05 && w.a.x < TABLE_W);
    const teal = new MeshStandardMaterial({ color: 0x27b3ab, metalness: 0.55, roughness: 0.28, envMapIntensity: 1.4 });
    this.add(mergeGeometries(plain.map((w) => capsuleGeometry(w, WALL_H))), teal);
    const caps = plain.map((w) => capsuleGeometry({ ...w, radius: w.radius * 0.72 }, 0.05).translate(0, 0, WALL_H));
    this.add(mergeGeometries(caps), MATERIALS.brass);

    // Sloupky na volných koncích stěn.
    const ends = [
      [1.3, 11.7], [1.75, 16.2], [0.74, 6.2], [DIVIDER_X - 0.74, 6.2], [DIVIDER_X, 13.6],
      ...LANE_POSTS.flatMap((x) => [[x, 16.2], [x, 17]]),
    ] as [number, number][];
    for (const [x, y] of ends) this.scene.add(post(x, y, 0.09));

    const gate = WALLS.find((w) => w.look === 'gate')!;
    this.add(
      capsuleGeometry(gate, 0.4),
      new MeshStandardMaterial({ color: 0xffd98a, metalness: 0.6, roughness: 0.3, transparent: true, opacity: 0.55 }),
    );

    for (const wall of WALLS) {
      if (wall.event?.type !== 'target') continue;
      const color = wall.event.id.startsWith('left') ? 0x59f0c5 : 0xffa046;
      const material = new MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.1, roughness: 0.4 });
      this.add(capsuleGeometry(wall, 0.58), material);
      this.targets.set(wall.event.id, { material, flash: 0 });
      // Bílý terčík s mosazným středem na čelní straně.
      const facing = wall.event.id.startsWith('left') ? 1 : -1;
      const middle = (wall.a.y + wall.b.y) / 2;
      const disc = (r: number, look: Material, lift: number) => {
        const face = this.add(new CylinderGeometry(r, r, 0.02, 28).rotateZ(Math.PI / 2), look, false);
        face.position.set(wall.a.x + facing * (wall.radius + lift), middle, 0.33);
      };
      disc(0.2, MATERIALS.rubber, 0.005);
      disc(0.1, MATERIALS.brass, 0.018);
    }
  }

  private addBumpers(): void {
    for (const { x, y, radius, kind } of BUMPERS) {
      const { group, cap, material } = kind === 'jelly' ? jellyfish(radius) : urchin(radius);
      group.position.set(x, y, 0);
      const light = new PointLight(0xffffff, 2, 3.2, 1.6);
      light.position.set(x, y, 1.15);
      this.scene.add(group, light);
      this.bumpers.push({ material, flash: 0, cap, light, colors: kind === 'jelly' ? BUMPER_COLORS : URCHIN_COLORS });
    }
  }

  private addSlings(): void {
    for (const flip of [false, true]) {
      const points = SLING.map((p) => new Vector2(flip ? DIVIDER_X - p.x : p.x, p.y));
      const top = this.add(
        new ExtrudeGeometry(new Shape(points), { depth: 0.4, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.05 }),
        new MeshStandardMaterial({ color: 0x103f5c, roughness: 0.35, metalness: 0.4 }),
      );
      top.position.z = 0.02;
      for (const p of points) this.scene.add(post(p.x, p.y, 0.12));
      const plastic = new Mesh(
        slingPlastic(points),
        new MeshPhysicalMaterial({ map: shellTexture(), roughness: 0.2, clearcoat: 1, side: DoubleSide }),
      );
      plastic.position.z = 0.49;
      this.scene.add(plastic);
      const rubber = WALLS.filter((w) => w.look === 'rubber')[this.slings.length]!;
      const color = 0xff7e6b;
      const material = new MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.15, roughness: 0.6 });
      this.add(capsuleGeometry(rubber, 0.36), material).position.z = 0.08;
      this.slings.push({ material, flash: 0 });
    }
  }

  private addRamp(): void {
    const path = RAMP.samples().map((p) => new Vector3(p.x, p.y, p.z));
    const curve = new CatmullRomCurve3(path);
    const side = (offset: number, lift: number) =>
      path.map((p, i) => {
        const next = path[Math.min(path.length - 1, i + 1)]!;
        const previous = path[Math.max(0, i - 1)]!;
        const along = next.clone().sub(previous).setZ(0).normalize();
        return new Vector3(p.x + along.y * offset, p.y - along.x * offset, p.z + lift);
      });
    const { chrome } = MATERIALS;
    for (const offset of [-0.3, 0.3]) {
      this.add(new TubeGeometry(new CatmullRomCurve3(side(offset, 0.26)), 260, 0.045, 8), chrome);
    }
    this.add(new TubeGeometry(curve, 260, 0.04, 8), chrome);

    const glass = new MeshPhysicalMaterial({
      color: 0x8ff5ff,
      roughness: 0.1,
      transparent: true,
      opacity: 0.18,
      depthWrite: false,
      side: 2,
    });
    const left = side(-0.3, 0.26);
    const right = side(0.3, 0.26);
    const vertices: number[] = [];
    for (let i = 1; i < path.length; i++) {
      for (const edge of [left, right]) {
        const [a, b, c, d] = [path[i - 1]!, path[i]!, edge[i - 1]!, edge[i]!];
        for (const p of [a, b, c, b, d, c]) vertices.push(p.x, p.y, p.z);
      }
    }
    const trough = new BufferGeometry();
    trough.setAttribute('position', new Float32BufferAttribute(vertices, 3));
    trough.computeVertexNormals();
    this.add(trough, glass, false).receiveShadow = false;

    // Příčky drží koleje pohromadě.
    const ties: BufferGeometry[] = [];
    for (let i = 6; i < path.length - 4; i += 5) {
      const tie = new CatmullRomCurve3([left[i]!, path[i]!.clone().setZ(path[i]!.z - 0.03), right[i]!]);
      ties.push(new TubeGeometry(tie, 12, 0.026, 6));
    }
    this.add(mergeGeometries(ties), MATERIALS.brass);

    // Podpěry, ať koleje nevisí ve vzduchu.
    for (const i of [58, 88, 118]) {
      const p = path[i];
      if (!p || p.z < 0.6) continue;
      const post = this.add(new CylinderGeometry(0.05, 0.07, p.z, 10).rotateX(Math.PI / 2), chrome);
      post.position.set(p.x + 0.42, p.y, p.z / 2);
    }
  }

  private addHole(): void {
    const dark = new Mesh(new CircleGeometry(HOLE.radius, 40), new MeshBasicMaterial({ color: 0x02060d }));
    dark.position.set(HOLE.x, HOLE.y, 0.012);
    const ship = wreck();
    ship.position.set(HOLE.x, HOLE.y, 0);
    ship.scale.setScalar(0.88);
    this.scene.add(dark, ship);
  }

  /** Útes za obloukem: ponorka, skály, korály a řasy. */
  private addDecor(): void {
    const { group, propeller } = submarine();
    group.position.set(0.35, 19.6, 1.35);
    group.rotation.z = -0.3;
    group.scale.setScalar(1.1);
    this.propeller = propeller;
    this.scene.add(group);

    const top = 0.75;
    const place = (object: Mesh, x: number, y: number) => {
      object.position.set(x, y, top);
      this.scene.add(object);
    };
    for (const [x, y, size, seed] of [
      [9.6, 20.2, 0.52, 1], [10.45, 19.3, 0.46, 2], [8.75, 20.75, 0.34, 3], [11.2, 17.6, 0.4, 4],
      [-0.75, 18.1, 0.42, 5], [1.7, 20.75, 0.3, 6], [-1.2, 15.6, 0.34, 7], [11.4, 14.4, 0.3, 8],
    ] as const) {
      place(rock(size, seed), x, y);
    }
    for (const [x, y, height, color, seed] of [
      [10.05, 19.85, 1.25, 0xff6680, 0], [9.2, 20.75, 0.95, 0xffa04a, 1], [10.95, 18.6, 1, 0xc66bff, 2],
      [-0.5, 17.4, 0.95, 0xff7a5c, 3], [1.25, 20.95, 0.8, 0xffc34d, 4], [-0.95, 16.5, 0.8, 0xe45fa8, 5],
      [11.1, 15.6, 0.85, 0xff6680, 6],
    ] as const) {
      place(coral(height, color, seed), x, y);
    }
    const green = new MeshStandardMaterial({ color: 0x46b06e, roughness: 0.75 });
    for (const [x, y, height] of [
      [8.3, 20.9, 1.1], [11.3, 19.5, 1.2], [-1.15, 17.3, 1.2], [2.2, 21, 0.9], [-0.95, 14.5, 1], [11.25, 13.2, 1.1],
    ] as const) {
      const weed = seaweed(height, 7, green);
      this.weeds.push(weed);
      place(weed, x, y);
    }
  }

  /** Kryt pod pálkami, pod kterým propadlá kulička zmizí. */
  private addApron(): void {
    const outline = [[0, 1.75], [3.3, 0.55], [DIVIDER_X - 3.3, 0.55], [DIVIDER_X, 1.75]] as const;
    const shape = new Shape();
    shape.moveTo(0, FIELD.bottom);
    for (const [x, y] of outline) shape.lineTo(x, y);
    shape.lineTo(DIVIDER_X, FIELD.bottom);
    const plate = this.add(
      new ExtrudeGeometry(shape, { depth: 0.08, bevelEnabled: false }),
      new MeshStandardMaterial({ color: 0x0f3150, roughness: 0.5, metalness: 0.4 }),
    );
    plate.position.z = 0.62;
    const trim = outline.slice(1).map((b, i) => {
      const a = outline[i]!;
      return capsuleGeometry({ a: { x: a[0], y: a[1] }, b: { x: b[0], y: b[1] }, radius: 0.05 }, 0.1);
    });
    this.add(mergeGeometries(trim), MATERIALS.brass).position.z = 0.65;
    const title = this.add(
      new PlaneGeometry(4.8, 1.2),
      new MeshBasicMaterial({ map: titleTexture(), transparent: true, toneMapped: false }),
      false,
    );
    title.position.set(CENTER_X, -0.55, 0.715);
  }

  /** Světlo zapuštěné v desce. */
  private insert(x: number, y: number, radius: number, color: number): MeshStandardMaterial {
    // Zhasnuté světlo je tmavé sklíčko, barvu mu dává až svícení.
    const material = new MeshStandardMaterial({ color: 0x12303c, emissive: color, emissiveIntensity: 0.05, roughness: 0.4 });
    const light = this.add(new CircleGeometry(radius, 28), material, false);
    light.position.set(x, y, 0.014);
    const ring = this.add(new TorusGeometry(radius, 0.022, 8, 32), MATERIALS.brass, false);
    ring.position.set(x, y, 0.014);
    return material;
  }

  private makeFlipper(side: number): Group {
    const { length, baseRadius: big, tipRadius: small } = FLIPPER;
    const lean = Math.asin((big - small) / length);
    const outline = (grow: number) => {
      const shape = new Shape();
      shape.absarc(0, 0, big + grow, Math.PI / 2 - lean, -Math.PI / 2 + lean, false);
      shape.absarc(length, 0, small + grow, -Math.PI / 2 + lean, Math.PI / 2 - lean, false);
      shape.closePath();
      return shape;
    };
    const group = new Group();
    const rubber = new Mesh(
      new ExtrudeGeometry(outline(0), { depth: 0.3, bevelEnabled: false, curveSegments: 20 }),
      new MeshStandardMaterial({ color: 0xff6a4d, roughness: 0.55 }),
    );
    rubber.position.z = 0.1;
    const plate = new Mesh(
      new ExtrudeGeometry(outline(-0.05), { depth: 0.42, bevelEnabled: false, curveSegments: 20 }),
      new MeshStandardMaterial({ color: 0xfff4df, roughness: 0.3 }),
    );
    plate.position.z = 0.06;
    const pin = new Mesh(new CylinderGeometry(0.1, 0.1, 0.56, 20).rotateX(Math.PI / 2), MATERIALS.brass);
    pin.position.z = 0.28;
    const stripe = new Mesh(
      new ExtrudeGeometry(outline(-0.105), { depth: 0.02, bevelEnabled: false, curveSegments: 20 }),
      new MeshStandardMaterial({ color: 0x1b8f94, roughness: 0.3, metalness: 0.3 }),
    );
    stripe.position.z = 0.475;
    const arm = new Group();
    arm.add(rubber, plate, stripe, pin);
    for (const mesh of [rubber, plate, stripe, pin]) mesh.castShadow = mesh.receiveShadow = true;
    if (side < 0) arm.rotation.z = Math.PI;
    group.add(arm);
    const x = side > 0 ? 2.75 : DIVIDER_X - 2.75;
    group.position.set(x, 2.6, 0);
    this.scene.add(group);
    return group;
  }

  private makePlunger(): Group {
    const group = new Group();
    const top = PLUNGER.y - BALL_R;
    const metal = new MeshStandardMaterial({ color: 0xdfe8ee, metalness: 1, roughness: 0.2, envMapIntensity: 2 });
    const head = new Mesh(new CylinderGeometry(0.24, 0.24, 0.16, 24), metal);
    head.position.set(PLUNGER.x, top - 0.08, 0.28);
    const rod = new Mesh(new CylinderGeometry(0.09, 0.09, 2.4, 16), metal);
    rod.position.set(PLUNGER.x, top - 1.3, 0.28);
    const knob = new Mesh(new SphereGeometry(0.24, 24, 16), new MeshStandardMaterial({ color: 0xe8532f, roughness: 0.3 }));
    knob.position.set(PLUNGER.x, top - 2.5, 0.28);
    group.add(head, rod, knob);
    this.scene.add(group);

    const floor = this.add(new BoxGeometry(TABLE_W - DIVIDER_X, 0.1, 0.12), MATERIALS.brass);
    floor.position.set((TABLE_W + DIVIDER_X) / 2, LANE_FLOOR - 0.75, 0.06);
    return group;
  }
}

/** Potištěný kryt praku: o kousek menší trojúhelník, na kterém textura vyplní celou plochu. */
function slingPlastic(corners: readonly Vector2[]): ShapeGeometry {
  const middle = corners.reduce((sum, p) => sum.add(p), new Vector2()).divideScalar(corners.length);
  const geometry = new ShapeGeometry(new Shape(corners.map((p) => p.clone().lerp(middle, 0.14))));
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox!;
  const points = geometry.getAttribute('position');
  const uv = geometry.getAttribute('uv');
  for (let i = 0; i < points.count; i++) {
    uv.setXY(i, (points.getX(i) - min.x) / (max.x - min.x), (points.getY(i) - min.y) / (max.y - min.y));
  }
  return geometry;
}

/** Stěna s kulatými konci vytažená do výšky. */
function capsuleGeometry({ a, b, radius }: Pick<Wall, 'a' | 'b' | 'radius'>, height: number): BufferGeometry {
  const angle = Math.atan2(b.y - a.y, b.x - a.x);
  const shape = new Shape();
  shape.absarc(b.x, b.y, radius, angle - Math.PI / 2, angle + Math.PI / 2, false);
  shape.absarc(a.x, a.y, radius, angle + Math.PI / 2, angle + (3 * Math.PI) / 2, false);
  shape.closePath();
  return new ExtrudeGeometry(shape, { depth: height, bevelEnabled: false, curveSegments: 10 });
}
