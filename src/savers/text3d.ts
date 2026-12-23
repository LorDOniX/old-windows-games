import { DirectionalLight, ExtrudeGeometry, Mesh, MeshStandardMaterial, PMREMGenerator } from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { textShapes } from './outline';
import { TAU, pick, type SaverFactory } from './saver';
import { Stage } from './stage';
import { materialTexture } from './textures';

const METALS = { gold: 0xffb52e, silver: 0xdfe4ea };
/** Po kolika vteřinách se u náhodného pohybu vybere jiný. */
const SECONDS_EACH = 12;

/** Natočení nápisu v čase pro jednotlivé druhy pohybu. */
const MOTIONS = {
  wobble: (t: number) => [0.28 * Math.sin(t * 0.7), 0.85 * Math.sin(t * 0.55), 0.08 * Math.sin(t * 0.9)],
  seesaw: (t: number) => [0.12, 0.25, 0.42 * Math.sin(t * 1.1)],
  spin: (t: number) => [0.12 * Math.sin(t * 0.4), (t * 0.9) % TAU, 0],
  none: () => [0, 0, 0],
} as const;

/** Prostorový nápis nebo hodiny, které se kývají a plují po obrazovce. */
export const text3d: SaverFactory<'text3d'> = (canvas, options) => {
  const stage = new Stage(canvas, 40);
  const { scene, camera, renderer } = stage;
  camera.position.z = 8;
  const pmrem = new PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.02).texture;
  pmrem.dispose();
  const lamp = new DirectionalLight(0xffffff, 1.6);
  lamp.position.set(3, 4, 8);
  scene.add(lamp);

  const { surface } = options;
  const metal = surface === 'rainbow' || surface === 'gold' || surface === 'silver';
  const material = metal
    ? new MeshStandardMaterial({ metalness: 0.85, roughness: 0.22, envMapIntensity: 1.6 })
    : new MeshStandardMaterial({ map: materialTexture(surface), roughness: 0.7 });
  if (surface === 'gold' || surface === 'silver') material.color.setHex(METALS[surface]);
  const mesh = new Mesh(new ExtrudeGeometry(), material);
  scene.add(mesh);
  let shown = '';
  let width = 1;
  const show = (value: string) => {
    if (value === shown) return;
    shown = value;
    mesh.geometry.dispose();
    mesh.geometry = new ExtrudeGeometry(textShapes(value, options.font), {
      depth: 0.28,
      bevelSize: 0.018,
      bevelThickness: 0.03,
      bevelSegments: 2,
    });
    mesh.geometry.center();
    const box = mesh.geometry.boundingBox;
    width = box ? Math.max(1, box.max.x - box.min.x) : 1;
  };

  let motion = options.motion === 'random' ? 'wobble' : options.motion;
  let nextChange = SECONDS_EACH;
  return stage.saver((dt, time) => {
    show(options.clock ? new Date().toLocaleTimeString('cs-CZ') : options.text);
    const view = 2 * Math.tan((camera.fov * Math.PI) / 360) * camera.position.z;
    const size = Math.min(1.9 * options.size, (view * camera.aspect * 0.66 * Math.max(1, options.size)) / width);
    mesh.scale.setScalar(size);
    if (surface === 'rainbow') material.color.setHSL((time * 0.03) % 1, 0.75, 0.55);
    if (options.motion === 'random' && time > nextChange) {
      motion = pick(['wobble', 'seesaw', 'spin'] as const);
      nextChange = time + SECONDS_EACH;
    }
    // Plynulé dojetí do cíle, aby změna druhu pohybu neškubla.
    const [x, y, z] = MOTIONS[motion](time) as [number, number, number];
    const follow = 1 - Math.exp(-dt * 5);
    const { rotation } = mesh;
    rotation.x += (x - rotation.x) * follow;
    rotation.y += (Math.atan2(Math.sin(y - rotation.y), Math.cos(y - rotation.y))) * follow;
    rotation.z += (z - rotation.z) * follow;
    mesh.position.x = Math.sin(time * 0.37) * Math.max(0, (view * camera.aspect - width * size) / 2) * 0.6;
    mesh.position.y = Math.sin(time * 0.51) * Math.max(0, view / 2 - size * 0.8) * 0.75;
  });
};
