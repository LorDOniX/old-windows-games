import {
  AmbientLight,
  Color,
  CylinderGeometry,
  DirectionalLight,
  InstancedMesh,
  Matrix4,
  MeshPhongMaterial,
  Quaternion,
  SphereGeometry,
  TorusGeometry,
  Vector3,
  type BufferGeometry,
} from 'three';
import { TeapotGeometry } from 'three/examples/jsm/geometries/TeapotGeometry.js';
import { between, pick, type SaverFactory } from './saver';
import { Stage } from './stage';
import { materialTexture, scalesTexture, stripesTexture } from './textures';

const SIZE = { x: 9, y: 6, z: 7 };
const RADIUS = 0.2;
const CAPACITY = 1400;
const SEGMENTS_PER_SECOND = 34;
const PIPES_PER_SCENE = 12;
/** Kolik trubek roste současně. */
const AT_ONCE = 3;
const DIRECTIONS = [
  new Vector3(1, 0, 0), new Vector3(-1, 0, 0),
  new Vector3(0, 1, 0), new Vector3(0, -1, 0),
  new Vector3(0, 0, 1), new Vector3(0, 0, -1),
];
const UP = new Vector3(0, 1, 0);
const COLORS = [0xd93636, 0x3aa845, 0x3a62d9, 0xe0c22f, 0xc944c9, 0x35bcbc, 0xd8d8d8, 0xe07b2c];

type Joints = 'elbow' | 'ball' | 'mixed';

interface Pipe {
  head: Vector3;
  direction: Vector3;
  color: number;
  joints: Joints;
  left: number;
  /** Ještě nemá první díl. */
  fresh: boolean;
}

/** Potrubí: trubky rostou po mřížce, dokud nezaplní prostor, a pak se začne znovu. */
export const pipes: SaverFactory<'pipes'> = (canvas, options) => {
  const stage = new Stage(canvas, 50);
  const { scene, camera } = stage;
  scene.add(new AmbientLight(0xffffff, 0.7));
  const lamp = new DirectionalLight(0xffffff, 2.6);
  lamp.position.set(6, 10, 14);
  scene.add(lamp);

  const { surface } = options;
  const map =
    surface === 'plain'
      ? null
      : surface === 'stripes'
        ? stripesTexture()
        : surface === 'scales'
          ? scalesTexture()
          : materialTexture(surface);
  const material = new MeshPhongMaterial({ shininess: 90, specular: 0x999999, map });
  // Vlastní obrázek má své barvy, trubka ho nemá přebarvit.
  const colored = !(surface instanceof HTMLCanvasElement);
  const flexible = options.kind === 'flex';
  const atOnce = options.amount === 'one' ? 1 : AT_ONCE;
  const instanced = (geometry: BufferGeometry, count: number) => {
    const mesh = new InstancedMesh(geometry, material, count);
    mesh.frustumCulled = false;
    mesh.count = 0;
    scene.add(mesh);
    return mesh;
  };
  const tubes = instanced(new CylinderGeometry(RADIUS, RADIUS, 1, 18, 1, true), CAPACITY);
  const joints = instanced(new SphereGeometry(RADIUS * 1.42, 20, 14), CAPACITY);
  const elbows = instanced(new SphereGeometry(RADIUS, 18, 12), CAPACITY);
  const bends = instanced(new TorusGeometry(0.5, RADIUS, 14, 12, Math.PI / 2), flexible ? CAPACITY : 1);
  const teapots = instanced(new TeapotGeometry(RADIUS * 1.9, 8), 20);

  const used = new Set<string>();
  const key = (p: Vector3) => p.toArray().join();
  const matrix = new Matrix4();
  const one = new Vector3(1, 1, 1);
  const still = new Quaternion();
  const color = new Color();
  let growingPipes: Pipe[] = [];
  let scenes = 0;
  let left = 0;
  let growing = 0;
  let fade = 0;
  let resting = 0;

  const free = (p: Vector3) =>
    Math.abs(p.x) <= SIZE.x && Math.abs(p.y) <= SIZE.y && Math.abs(p.z) <= SIZE.z && !used.has(key(p));

  const put = (mesh: InstancedMesh, m: Matrix4) => {
    if (mesh.count >= mesh.instanceMatrix.count) return;
    mesh.setColorAt(mesh.count, color);
    mesh.setMatrixAt(mesh.count++, m);
    mesh.instanceMatrix.needsUpdate = mesh.instanceColor!.needsUpdate = true;
  };

  const joint = (at: Vector3, kind: Joints) => {
    matrix.compose(at, still, one);
    const big = kind === 'ball' || (kind === 'mixed' && Math.random() < 0.33);
    // Jednou za čas se místo kolena objeví čajová konvice.
    if (Math.random() < 0.002) put(teapots, matrix);
    else put(big ? joints : elbows, matrix);
  };

  const tube = (middle: Vector3, direction: Vector3) =>
    put(tubes, matrix.compose(middle, new Quaternion().setFromUnitVectors(UP, direction), one));

  /** Ohebná trubka projde políčkem rovně, nebo obloukem od jedné stěny k druhé. */
  const passThrough = (cell: Vector3, from: Vector3, to: Vector3) => {
    if (from === to) return tube(cell, to);
    const x = to.clone().negate();
    matrix.makeBasis(x, from, x.clone().cross(from));
    matrix.setPosition(cell.clone().addScaledVector(from, -0.5).addScaledVector(to, 0.5));
    put(bends, matrix);
  };

  /** Konec ohebné trubky: půlka políčka a koule. */
  const cap = (cell: Vector3, toward: Vector3) => {
    const middle = cell.clone().addScaledVector(toward, 0.25);
    put(tubes, matrix.compose(middle, new Quaternion().setFromUnitVectors(UP, toward), new Vector3(1, 0.5, 1)));
    joint(cell, 'ball');
  };

  const jointsNow = (): Joints => {
    if (options.joints === 'cycle') return (['elbow', 'ball', 'mixed'] as const)[scenes % 3]!;
    return options.joints;
  };

  const startPipe = () => {
    left--;
    for (let tries = 0; tries < 60; tries++) {
      const head = new Vector3(
        Math.round(between(-SIZE.x, SIZE.x)),
        Math.round(between(-SIZE.y, SIZE.y)),
        Math.round(between(-SIZE.z, SIZE.z)),
      );
      if (!free(head)) continue;
      const pipe: Pipe = {
        head,
        direction: pick(DIRECTIONS),
        color: colored ? pick(COLORS) : 0xffffff,
        joints: jointsNow(),
        left: Math.round(between(35, 110)),
        fresh: true,
      };
      used.add(key(head));
      color.setHex(pipe.color);
      if (!flexible) joint(head, 'ball');
      growingPipes.push(pipe);
      return;
    }
  };

  const reset = () => {
    used.clear();
    for (const mesh of [tubes, joints, elbows, bends, teapots]) mesh.count = 0;
    growingPipes = [];
    scenes++;
    left = PIPES_PER_SCENE;
    fade = resting = growing = 0;
    const angle = between(0, Math.PI * 2);
    camera.position.set(Math.cos(angle) * 19, between(-3, 5), Math.sin(angle) * 19);
    camera.lookAt(0, 0, 0);
    lamp.position.copy(camera.position).add(new Vector3(4, 12, 3));
    for (let i = 0; i < atOnce; i++) startPipe();
  };

  /** Prodlouží o díl trubku, která je na řadě. */
  const grow = () => {
    const pipe = growingPipes.shift();
    if (!pipe) {
      resting = 2.5;
      return;
    }
    color.setHex(pipe.color);
    const { head, direction } = pipe;
    const options = DIRECTIONS.filter((d) => free(head.clone().add(d)));
    if (options.length === 0 || pipe.left-- === 0) {
      if (!flexible) joint(head, 'ball');
      else if (!pipe.fresh) cap(head, direction.clone().negate());
      if (left > 0) startPipe();
      return;
    }
    const ahead = options.includes(direction) && Math.random() < 0.72;
    const next = ahead ? direction : pick(options);
    const to = head.clone().add(next);
    if (flexible) {
      if (pipe.fresh) cap(head, next);
      else passThrough(head, direction, next);
    } else {
      if (next !== direction) joint(head, pipe.joints);
      tube(head.clone().add(to).multiplyScalar(0.5), next);
    }
    used.add(key(to));
    growingPipes.push({ ...pipe, head: to, direction: next, fresh: false });
  };

  reset();
  return stage.saver((dt) => {
    if (resting > 0) {
      resting -= dt;
      if (resting <= 0) reset();
      stage.setBrightness(Math.min(1, Math.max(0, resting)));
      return;
    }
    fade = Math.min(1, fade + dt * 2);
    stage.setBrightness(fade);
    growing = Math.min(growing + dt * SEGMENTS_PER_SECOND, 6);
    for (; growing >= 1 && resting <= 0; growing--) grow();
  });
};
