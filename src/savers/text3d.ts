import { DirectionalLight, ExtrudeGeometry, Mesh, MeshStandardMaterial, PMREMGenerator } from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { textShapes } from './outline';
import type { SaverFactory } from './saver';
import { Stage } from './stage';

/** Prostorový nápis nebo hodiny, které se kývají a plují po obrazovce. */
export const text3d: SaverFactory = (canvas, { text, clock }) => {
  const stage = new Stage(canvas, 40);
  const { scene, camera, renderer } = stage;
  camera.position.z = 8;
  const pmrem = new PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.02).texture;
  pmrem.dispose();
  const lamp = new DirectionalLight(0xffffff, 1.6);
  lamp.position.set(3, 4, 8);
  scene.add(lamp);

  const material = new MeshStandardMaterial({ metalness: 0.85, roughness: 0.22, envMapIntensity: 1.6 });
  const mesh = new Mesh(new ExtrudeGeometry(), material);
  scene.add(mesh);
  let shown = '';
  let width = 1;
  const show = (value: string) => {
    if (value === shown) return;
    shown = value;
    mesh.geometry.dispose();
    mesh.geometry = new ExtrudeGeometry(textShapes(value), {
      depth: 0.28,
      bevelSize: 0.018,
      bevelThickness: 0.03,
      bevelSegments: 2,
    });
    mesh.geometry.center();
    const box = mesh.geometry.boundingBox;
    width = box ? Math.max(1, box.max.x - box.min.x) : 1;
  };

  return stage.saver((_dt, time) => {
    show(clock ? new Date().toLocaleTimeString('cs-CZ') : text);
    const view = 2 * Math.tan((camera.fov * Math.PI) / 360) * camera.position.z;
    const size = Math.min(1.9, (view * camera.aspect * 0.66) / width);
    mesh.scale.setScalar(size);
    material.color.setHSL((time * 0.03) % 1, 0.75, 0.55);
    mesh.rotation.set(0.28 * Math.sin(time * 0.7), 0.85 * Math.sin(time * 0.55), 0.08 * Math.sin(time * 0.9));
    mesh.position.x = Math.sin(time * 0.37) * Math.max(0, (view * camera.aspect - width * size) / 2) * 0.6;
    mesh.position.y = Math.sin(time * 0.51) * Math.max(0, view / 2 - size * 0.8) * 0.75;
  });
};
