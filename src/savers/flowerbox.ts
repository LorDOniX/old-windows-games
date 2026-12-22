import {
  AmbientLight,
  BoxGeometry,
  Color,
  DirectionalLight,
  DoubleSide,
  Float32BufferAttribute,
  Mesh,
  MeshPhongMaterial,
  Vector3,
} from 'three';
import type { SaverFactory } from './saver';
import { Stage } from './stage';

const DIVISIONS = 18;
const FACE_COLORS = [0xff3b30, 0x34c759, 0x2f6bff, 0xffd60a, 0xff4fd8, 0x32d7e0];

/** Květinová krabice: krychle se nafukuje do koule a dál do květu, otáčí se a odráží od stěn. */
export const flowerBox: SaverFactory = (canvas) => {
  const stage = new Stage(canvas, 40);
  const { scene, camera } = stage;
  camera.position.z = 9;
  scene.add(new AmbientLight(0xffffff, 0.6));
  const lamp = new DirectionalLight(0xffffff, 2.8);
  lamp.position.set(3, 5, 8);
  scene.add(lamp);

  // Bez sdílených vrcholů, aby každé políčko šachovnice mělo vlastní barvu.
  const geometry = new BoxGeometry(2, 2, 2, DIVISIONS, DIVISIONS, DIVISIONS).toNonIndexed();
  const base = geometry.getAttribute('position').clone();
  const colors: number[] = [];
  const color = new Color();
  for (let i = 0; i < base.count; i++) {
    const quad = Math.floor(i / 6);
    const face = Math.floor(quad / DIVISIONS ** 2);
    const inFace = quad % DIVISIONS ** 2;
    const light = (Math.floor((inFace % DIVISIONS) / 3) + Math.floor(inFace / DIVISIONS / 3)) % 2 === 0;
    color.setHex(FACE_COLORS[face]!);
    if (light) color.lerp(new Color(0xffffff), 0.75);
    colors.push(color.r, color.g, color.b);
  }
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  const mesh = new Mesh(geometry, new MeshPhongMaterial({ vertexColors: true, shininess: 60, side: DoubleSide }));
  scene.add(mesh);

  const velocity = new Vector3(1.15, 0.85, 0);
  const point = new Vector3();
  const positions = geometry.getAttribute('position');
  return stage.saver((dt, time) => {
    // Nula je krychle, jednička koule, vyšší hodnoty vtáhnou rohy dovnitř a vytlačí středy stěn.
    const bloom = 1.15 - 1.75 * Math.cos(time * 0.9);
    for (let i = 0; i < base.count; i++) {
      point.fromBufferAttribute(base, i);
      point.multiplyScalar(1 + bloom * (1.35 / point.length() - 1) * 0.75);
      positions.setXYZ(i, point.x, point.y, point.z);
    }
    positions.needsUpdate = true;
    geometry.computeVertexNormals();

    mesh.rotation.x += dt * 0.9;
    mesh.rotation.y += dt * 1.2;
    mesh.position.addScaledVector(velocity, dt);
    const halfHeight = Math.tan((camera.fov * Math.PI) / 360) * camera.position.z;
    const limitX = Math.max(0.2, halfHeight * camera.aspect - 1.5);
    const limitY = Math.max(0.2, halfHeight - 1.5);
    if (Math.abs(mesh.position.x) > limitX) velocity.x = -Math.sign(mesh.position.x) * Math.abs(velocity.x);
    if (Math.abs(mesh.position.y) > limitY) velocity.y = -Math.sign(mesh.position.y) * Math.abs(velocity.y);
  });
};
