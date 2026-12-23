import {
  AmbientLight,
  BoxGeometry,
  CapsuleGeometry,
  CylinderGeometry,
  DirectionalLight,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PMREMGenerator,
  PlaneGeometry,
  Vector3,
  type BufferGeometry,
  type Material,
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { bandTexture, boardTexture, chipLabel } from './boardArt';
import { TAU, between, pick, type SaverFactory } from './saver';
import { Stage } from './stage';

const TILE = 9;
const HALF_VIEW = 5;
const LABELS = [['HLUBINA', '9512'], ['SRDCE-52', 'CZ 98'], ['MINA 40', '16×16'], ['ESO 7404', '9811'], ['KLONDIKE', 'K-13']];

const metal = () => new MeshStandardMaterial({ color: 0xd5d9de, metalness: 0.9, roughness: 0.3 });
const plastic = (color: number, roughness = 0.45) => new MeshStandardMaterial({ color, roughness });

/** Čip s nožičkami po dvou, nebo po čtyřech stranách. */
function chip(width: number, depth: number, sides: 2 | 4): Group {
  const height = 0.3;
  const dark = plastic(0x24262b);
  const top = new MeshStandardMaterial({ map: chipLabel(pick(LABELS)), roughness: 0.5 });
  const body = new Mesh<BufferGeometry, Material[]>(new BoxGeometry(width, height, depth), [dark, dark, top, dark, dark, dark]);
  const pins: BufferGeometry[] = [];
  for (let side = 0; side < sides; side++) {
    // Dvouřadý čip má nožičky podél delších stran.
    const turn = (side * TAU) / sides;
    const [along, out] = side % 2 && sides === 4 ? [depth, width / 2] : [width, depth / 2];
    const count = Math.round(along / 0.26);
    for (let i = 0; i < count; i++) {
      const x = ((i + 0.5) / count - 0.5) * (along - 0.1);
      const shoulder = new BoxGeometry(0.11, 0.035, 0.16).translate(x, 0, out + 0.07);
      const leg = new BoxGeometry(0.08, 0.38, 0.035).translate(x, -0.18, out + 0.15);
      pins.push(shoulder.rotateY(turn), leg.rotateY(turn));
    }
  }
  const group = new Group();
  group.add(body, new Mesh(mergeGeometries(pins), metal()));
  return group;
}

/** Stojatý kondenzátor v barevném plášti. */
function can(): Group {
  const [radius, height] = [between(0.26, 0.42), between(0.75, 1.15)];
  const sleeve = pick(['#8c1f1f', '#1e3f9a', '#20242c', '#1f6b3a']);
  const group = new Group();
  const side = new MeshStandardMaterial({ map: bandTexture(sleeve, []), roughness: 0.35 });
  side.map!.repeat.set(1, 1);
  const body = new Mesh<BufferGeometry, Material[]>(new CylinderGeometry(radius, radius, height, 28), [
    side,
    metal(),
    plastic(0x15161a),
  ]);
  const stripe = new Mesh(
    new CylinderGeometry(radius * 1.012, radius * 1.012, height * 0.96, 8, 1, true, 0, 0.8),
    plastic(0xdfe3e8),
  );
  const wires = [-0.12, 0.12].map((x) => new CylinderGeometry(0.03, 0.03, 0.55, 6).translate(x, -height / 2 - 0.25, 0));
  group.add(body, stripe, new Mesh(mergeGeometries(wires), metal()));
  return group;
}

/** Ležatá součástka s vývody na koncích: odpor s proužky, nebo svitek. */
function axial(): Group {
  const resistor = Math.random() < 0.6;
  const bands = ['#7a3a12', '#c22a22', '#e08a1e', '#ecd22c', '#2f8f3a', '#2a55b8', '#7a3fa8', '#111'];
  const map = resistor
    ? bandTexture(pick(['#d9bf8c', '#8fb7cf']), [
        [0.18, 0.08, pick(bands)],
        [0.34, 0.08, pick(bands)],
        [0.5, 0.08, pick(bands)],
        [0.76, 0.07, '#c9a13b'],
      ])
    : bandTexture('#e09a26', [[0.08, 0.07, '#5a3508']]);
  const [radius, length] = resistor ? [0.19, 0.62] : [0.27, 0.8];
  const body = new Mesh(new CapsuleGeometry(radius, length, 8, 22), new MeshStandardMaterial({ map, roughness: 0.4 }));
  const half = length / 2 + radius;
  const wires = [1, -1].flatMap((side) => [
    new CylinderGeometry(0.03, 0.03, 0.4, 6).translate(0, side * (half + 0.18), 0),
    new CylinderGeometry(0.03, 0.03, 0.42, 6).rotateX(TAU / 4).translate(0, side * (half + 0.37), 0.2),
  ]);
  const group = new Group();
  group.add(body, new Mesh(mergeGeometries(wires), metal()));
  return group;
}

/** Svítivá dioda na dvou drátech. */
function led(): Group {
  const color = pick([0xff3a2e, 0x46e85a, 0xffc02a, 0x4a8cff]);
  const glass = new MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.7, roughness: 0.15 });
  const body = mergeGeometries([
    new CapsuleGeometry(0.2, 0.25, 8, 20),
    new CylinderGeometry(0.25, 0.25, 0.08, 20).translate(0, -0.2, 0),
  ]);
  const wires = [-0.08, 0.08].map((x) => new CylinderGeometry(0.025, 0.025, 0.7, 6).translate(x, -0.6, 0));
  const group = new Group();
  group.add(new Mesh(body, glass), new Mesh(mergeGeometries(wires), metal()));
  return group;
}

const PARTS: readonly (() => Group)[] = [
  () => chip(1.9, 0.75, 2),
  () => chip(2.7, 0.8, 2),
  () => chip(1.1, 0.7, 2),
  () => chip(1.9, 1.9, 4),
  can,
  can,
  axial,
  axial,
  led,
];

interface Flyer {
  part: Group;
  velocity: Vector3;
  axis: Vector3;
  spin: number;
}

/** Součástky se kutálejí vzduchem nad deskou plošných spojů a vrhají na ni stín. */
export const circuit: SaverFactory<'circuit'> = (canvas, options) => {
  const stage = new Stage(canvas, 42);
  const { scene, camera, renderer } = stage;
  renderer.shadowMap.enabled = true;
  camera.position.set(0, -4.2, 12);
  camera.lookAt(0, 0, 0);
  const pmrem = new PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.03).texture;
  scene.environmentIntensity = 0.55;
  pmrem.dispose();
  scene.add(new AmbientLight(0xffffff, 0.5));
  const lamp = new DirectionalLight(0xfff4e2, 2.6);
  lamp.position.set(-6, 7, 13);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(2048, 2048);
  lamp.shadow.bias = -0.002;
  Object.assign(lamp.shadow.camera, { left: -16, right: 16, top: 12, bottom: -12, near: 1, far: 40 });
  scene.add(lamp);

  const { texture, leds } = boardTexture(options.board);
  const tiles = 6;
  texture.repeat.set(tiles, tiles);
  const board = new Mesh(
    new PlaneGeometry(TILE * tiles, TILE * tiles),
    new MeshStandardMaterial({ map: texture, color: 0xb4b4b4, roughness: 0.85, envMapIntensity: 0.25 }),
  );
  board.position.z = -2;
  board.receiveShadow = true;
  scene.add(board);

  // Diody jsou jen na dlaždicích, které můžou být vidět.
  const lights = !options.blink
    ? []
    : leds.flatMap(({ u, v, color }) => {
        const material = new MeshBasicMaterial({ color });
        const rhythm = { rate: between(0.6, 3), phase: between(0, TAU) };
        const shapes: BufferGeometry[] = [];
        for (let x = -3; x < 3; x++) {
          for (let y = -3; y < 3; y++) shapes.push(new BoxGeometry(0.2, 0.13, 0.1).translate((x + u) * TILE, (y + v) * TILE, 0.05));
        }
        board.add(new Mesh(mergeGeometries(shapes), material));
        return [{ material, full: material.color.clone(), rhythm }];
      });

  const flyers: Flyer[] = [];
  const launch = (flyer: Flyer | null, spread: boolean) => {
    if (flyer) stage.remove(flyer.part);
    const part = pick(PARTS)();
    part.traverse((child) => (child.castShadow = child.receiveShadow = true));
    part.scale.setScalar(between(0.85, 1.25));
    const wide = HALF_VIEW * camera.aspect + 2.5;
    const side = pick([1, -1]);
    // Většina letí napříč, občas některá shora dolů nebo zdola nahoru.
    const across = Math.random() < 0.7;
    const depth = between(-0.9, 2.4);
    if (across) part.position.set(-side * (spread ? between(-wide, wide) : wide), between(-4.6, 4.6), depth);
    else part.position.set(between(-wide, wide), -side * (spread ? between(-7, 7) : 7.5), depth);
    const speed = between(1, 2.4) * side;
    const drift = between(-0.25, 0.25);
    scene.add(part);
    part.rotation.set(between(0, TAU), between(0, TAU), between(0, TAU));
    return {
      part,
      velocity: across ? new Vector3(speed, drift, 0) : new Vector3(drift, speed, 0),
      axis: new Vector3().randomDirection(),
      spin: between(0.7, 2),
    };
  };

  return stage.saver((dt, time) => {
    while (flyers.length < options.count) flyers.push(launch(null, true));
    const wide = HALF_VIEW * camera.aspect + 3;
    flyers.forEach((flyer, i) => {
      const { part, velocity, axis, spin } = flyer;
      part.position.addScaledVector(velocity, dt);
      part.rotateOnWorldAxis(axis, spin * dt);
      const { x, y } = part.position;
      const gone = (Math.abs(x) > wide && x * velocity.x > 0) || (Math.abs(y) > 8 && y * velocity.y > 0);
      if (gone) flyers[i] = launch(flyer, false);
    });
    // Deska pomalu ujíždí; po celé dlaždici se vrátí a není to poznat.
    board.position.x = -((time * 0.22) % TILE);
    board.position.y = -((time * 0.09) % TILE);
    for (const { material, full, rhythm } of lights) {
      const on = Math.sin(time * rhythm.rate + rhythm.phase) > 0;
      material.color.copy(full).multiplyScalar(on ? 1 : 0.18);
    }
  });
};
