import {
  AmbientLight,
  DirectionalLight,
  DodecahedronGeometry,
  DoubleSide,
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  LineBasicMaterial,
  LineSegments,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshPhongMaterial,
  OctahedronGeometry,
  PlaneGeometry,
  Quaternion,
  Vector3,
  type Texture,
} from 'three';
import { MazePlan, STEPS, turned, type Cell } from './mazePlan';
import { pick, type SaverFactory } from './saver';
import { Stage } from './stage';
import { materialTexture, pictureTexture, ratTexture, smileyTexture, startTexture } from './textures';

const EYE = 0.5;
const MOVE_SECONDS = 0.62;
const TURN_SECONDS = 0.5;
const FLIP_SECONDS = 1.4;
const FADE_SECONDS = 0.9;
const UP = new Vector3(0, 1, 0);

interface Rat {
  mesh: Mesh;
  from: Cell;
  direction: number;
  progress: number;
}

interface Stone {
  mesh: Mesh;
  cell: Cell;
}

const same = (a: Cell, b: Cell) => a.x === b.x && a.y === b.y;
/** Natočení kamery, aby se dívala daným směrem. */
const yawOf = (direction: number) => (-direction * Math.PI) / 2;

/** Bludiště: kamera jde podle levé ruky ke smajlíkovi, potká krysy a kameny, které převrátí svět. */
export const maze: SaverFactory<'maze'> = (canvas, options) => {
  const { size } = options;
  const stage = new Stage(canvas, 62);
  const { scene, camera } = stage;
  camera.rotation.order = 'YXZ';
  scene.add(camera, new AmbientLight(0xffffff, 1));
  const lamp = new DirectionalLight(0xffffff, 2);
  lamp.position.set(2, 5, 3);
  scene.add(lamp);

  let world = new Group();
  let plan = new MazePlan(size);
  let here: Cell = { x: 0, y: 0 };
  let direction = 0;
  let goal: Cell = { x: 0, y: 0 };
  let action: { kind: 'move' } | { kind: 'turn'; by: 1 | -1; left: number } = { kind: 'move' };
  let progress = 0;
  let flips = 0;
  let roll = 0;
  let brightness = 0;
  let leaving = false;
  let rats: Rat[] = [];
  let stones: Stone[] = [];
  let signs: Mesh[] = [];
  let marker: Mesh | null = null;

  const randomCell = (): Cell => ({ x: Math.floor(Math.random() * size), y: Math.floor(Math.random() * size) });
  const farCell = (): Cell => {
    for (;;) {
      const cell = randomCell();
      if (Math.abs(cell.x - here.x) + Math.abs(cell.y - here.y) >= 6) return cell;
    }
  };

  const flat = (texture: Texture, width: number, height: number) => {
    const material = new MeshBasicMaterial({ map: texture, alphaTest: 0.4, side: DoubleSide });
    const mesh = new Mesh(new PlaneGeometry(width, height), material);
    world.add(mesh);
    return mesh;
  };

  const build = () => {
    stage.remove(world);
    if (marker?.parent) stage.remove(marker.parent);
    world = new Group();
    scene.add(world);
    plan = new MazePlan(size);
    here = randomCell();
    direction = plan.followLeftHand(here, 0);
    goal = farCell();
    action = { kind: 'move' };
    progress = flips = roll = 0;
    leaving = false;

    addWalls();
    for (const [texture, y] of [[materialTexture(options.floor), 0], [materialTexture(options.ceiling), 1]] as const) {
      texture.repeat.set(size, size);
      const plane = new Mesh(new PlaneGeometry(size, size), new MeshBasicMaterial({ map: texture, side: DoubleSide }));
      plane.rotation.x = -Math.PI / 2;
      plane.position.set(size / 2 - 0.5, y, size / 2 - 0.5);
      world.add(plane);
    }

    const smiley = flat(smileyTexture(), 0.5, 0.5);
    smiley.position.set(goal.x, EYE, goal.y);
    const start = flat(startTexture(), 0.44, 0.165);
    const ahead = plan.beside(here, direction);
    start.position.set(ahead.x, EYE, ahead.y);
    signs = [smiley, start];

    rats = Array.from({ length: options.rats }, () => {
      const from = farCell();
      const mesh = flat(ratTexture(), 0.36, 0.18);
      return { mesh, from, direction: plan.followLeftHand(from, 0), progress: 0 };
    });
    stones = [new IcosahedronGeometry(0.15), new OctahedronGeometry(0.17), new DodecahedronGeometry(0.15)].map((shape) => {
      const mesh = new Mesh(shape, new MeshPhongMaterial({ color: 0xb9bcc6, flatShading: true, shininess: 60 }));
      world.add(mesh);
      return { mesh, cell: farCell() };
    });
    if (options.map) addMap();
  };

  /** Zdi mezi políčky; severojižní jsou o něco tmavší, aby byly rohy čitelné. */
  const addWalls = () => {
    const brick = materialTexture(options.walls);
    const picture = pictureTexture();
    const groups = [
      new MeshBasicMaterial({ map: brick, side: DoubleSide }),
      new MeshBasicMaterial({ map: brick, side: DoubleSide, color: 0xc4c4c4 }),
      new MeshBasicMaterial({ map: picture, side: DoubleSide }),
    ].map((material) => {
      const mesh = new InstancedMesh(new PlaneGeometry(1, 1), material, size * size * 4);
      mesh.count = 0;
      mesh.frustumCulled = false;
      world.add(mesh);
      return mesh;
    });
    const matrix = new Matrix4();
    const turn = new Quaternion();
    forEachWall((cell, side) => {
      const step = STEPS[side]!;
      const target = groups[Math.random() < 0.03 ? 2 : side % 2]!;
      turn.setFromAxisAngle(UP, yawOf(side));
      matrix.compose(new Vector3(cell.x + step.x / 2, 0.5, cell.y + step.y / 2), turn, new Vector3(1, 1, 1));
      target.setMatrixAt(target.count++, matrix);
    });
  };

  const forEachWall = (visit: (cell: Cell, side: number) => void) => {
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        for (let side = 0; side < 4; side++) {
          // Vnitřní zeď patří dvěma políčkům, stačí ji postavit jednou.
          const inner = (side === 1 && x < size - 1) || (side === 2 && y < size - 1);
          if (!inner && !plan.isOpen({ x, y }, side)) visit({ x, y }, side);
        }
      }
    }
  };

  /** Plánek přes obraz: zdi a trojúhelník ukazující polohu. */
  const addMap = () => {
    const lines: number[] = [];
    forEachWall((cell, side) => {
      const { x, y } = STEPS[side]!;
      const [mx, my] = [cell.x + x / 2, cell.y + y / 2];
      lines.push(mx - y / 2, -(my - x / 2), 0, mx + y / 2, -(my + x / 2), 0);
    });
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(lines, 3));
    const overlay = { depthTest: false, transparent: true };
    const walls = new LineSegments(geometry, new LineBasicMaterial({ color: 0x9fe8ff, ...overlay }));
    const arrow = new BufferGeometry();
    arrow.setAttribute('position', new Float32BufferAttribute([0, 0.45, 0, -0.3, -0.35, 0, 0.3, -0.35, 0], 3));
    marker = new Mesh(arrow, new MeshBasicMaterial({ color: 0xff4040, side: DoubleSide, ...overlay }));
    const group = new Group();
    group.add(walls, marker);
    group.scale.setScalar(0.72 / size);
    group.position.set(-0.33, 0.33, -1);
    walls.renderOrder = marker.renderOrder = 10;
    camera.add(group);
  };

  /** Co udělat na dalším políčku. */
  const decide = () => {
    if (same(here, goal)) {
      leaving = true;
      return;
    }
    const stone = stones.find(({ cell }) => same(cell, here));
    if (stone) {
      flips++;
      stone.cell = farCell();
    }
    const quarters = turned(plan.followLeftHand(here, direction), -direction);
    if (quarters === 0) action = { kind: 'move' };
    else if (quarters === 3) action = { kind: 'turn', by: -1, left: 1 };
    else action = { kind: 'turn', by: 1, left: quarters };
  };

  const advance = (dt: number) => {
    progress += dt / (action.kind === 'move' ? MOVE_SECONDS : TURN_SECONDS);
    if (progress < 1) return;
    progress = 0;
    if (action.kind === 'move') {
      here = plan.beside(here, direction);
      decide();
    } else {
      direction = turned(direction, action.by);
      action = action.left > 1 ? { ...action, left: action.left - 1 } : { kind: 'move' };
    }
  };

  const moveRats = (dt: number) => {
    for (const rat of rats) {
      rat.progress += dt * 1.1;
      if (rat.progress >= 1) {
        rat.progress = 0;
        rat.from = plan.beside(rat.from, rat.direction);
        const ways = [-1, 0, 1].map((by) => turned(rat.direction, by)).filter((d) => plan.isOpen(rat.from, d));
        rat.direction = ways.length > 0 ? pick(ways) : turned(rat.direction, 2);
      }
      const step = STEPS[rat.direction]!;
      rat.mesh.position.set(rat.from.x + step.x * rat.progress, 0.1, rat.from.y + step.y * rat.progress);
      rat.mesh.rotation.y = camera.rotation.y;
      // Čumák míří tam, kam krysa z pohledu kamery běží.
      const right = Math.cos(camera.rotation.y) * step.x - Math.sin(camera.rotation.y) * step.y;
      rat.mesh.scale.x = right < -0.1 ? -1 : 1;
    }
  };

  build();
  return stage.saver((dt, time) => {
    if (leaving) {
      brightness -= dt / FADE_SECONDS;
      if (brightness <= 0) build();
    } else {
      brightness = Math.min(1, brightness + dt / FADE_SECONDS);
      if (brightness > 0.6) advance(dt);
    }
    stage.setBrightness(Math.max(0, brightness));

    const forward = action.kind === 'move' && !leaving ? progress : 0;
    const step = STEPS[direction]!;
    camera.position.set(here.x + step.x * forward, EYE, here.y + step.y * forward);
    camera.rotation.y = yawOf(direction) - (action.kind === 'turn' ? action.by * progress * (Math.PI / 2) : 0);
    const target = flips * Math.PI;
    roll = Math.min(target, roll + (dt * Math.PI) / FLIP_SECONDS);
    camera.rotation.z = roll;

    moveRats(dt);
    for (const sign of signs) sign.rotation.y = camera.rotation.y;
    signs[0]!.position.y = EYE + 0.03 * Math.sin(time * 2.5);
    stones.forEach(({ mesh, cell }, i) => {
      mesh.position.set(cell.x, EYE, cell.y);
      mesh.rotation.set(time * 0.9 + i, time * 1.3, 0);
    });
    marker?.position.set(camera.position.x, -camera.position.z, 0);
    if (marker) marker.rotation.z = camera.rotation.y;
  });
};
