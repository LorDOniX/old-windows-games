import {
  AmbientLight,
  BoxGeometry,
  CanvasTexture,
  DirectionalLight,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  MeshLambertMaterial,
  Quaternion,
  SRGBColorSpace,
  Vector3,
} from 'three';
import { TAU, between, pick, type SaverFactory } from './saver';
import { Stage } from './stage';

/** Kolik kostek se vejde na výšku. */
const ROWS = { tiny: 36, small: 24, medium: 15, large: 9 };
const HEIGHT = 10;
const FOV = 34;
const REST_SECONDS = 1.5;
const FLIP_SECONDS = 2.6;
const ease = (t: number) => t * t * (3 - 2 * t);

interface Wave {
  x: number;
  y: number;
  start: number;
}

interface Flip {
  start: number;
  axis: Vector3;
}

/** Plocha rozřezaná na kostky, které se vlní, vylézají z řady a převracejí. */
export const blocks: SaverFactory<'blocks'> = (canvas, { size, background }) => {
  const stage = new Stage(canvas, FOV);
  const { scene, camera, renderer } = stage;
  renderer.shadowMap.enabled = true;
  const distance = HEIGHT / 2 / Math.tan((FOV * Math.PI) / 360);
  scene.add(new AmbientLight(0xffffff, 1.35));
  const lamp = new DirectionalLight(0xffffff, 2.1);
  lamp.position.set(-7, 9, 14);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(2048, 2048);
  lamp.shadow.bias = -0.002;
  Object.assign(lamp.shadow.camera, { left: -13, right: 13, top: 9, bottom: -9, near: 1, far: 40 });
  scene.add(lamp);

  const map = new CanvasTexture(background);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  let grid: InstancedMesh | null = null;
  let homes: Vector3[] = [];
  let flips = new Map<number, Flip>();
  let waves: Wave[] = [];
  let nextWave = REST_SECONDS;
  let nextFlip = REST_SECONDS + 3;

  const build = (aspect: number) => {
    if (grid) {
      // Snímek plochy se použije znovu, uklidit se smí jen tvar a materiál.
      grid.removeFromParent();
      grid.geometry.dispose();
      (grid.material as MeshLambertMaterial).dispose();
      grid.dispose();
    }
    const rows = ROWS[size];
    const columns = Math.max(1, Math.round(rows * aspect));
    const [w, h] = [(HEIGHT * aspect) / columns, HEIGHT / rows];
    const geometry = new BoxGeometry(w, h, h);
    // Obrázek se ořízne, aby vyplnil obrazovku bez deformace.
    const picture = background.width / background.height;
    const [cover, coverY] = [Math.min(1, aspect / picture), Math.min(1, picture / aspect)];
    const tiles = new Float32Array(rows * columns * 4);
    homes = [];
    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++) {
        tiles.set(
          [
            0.5 + (column / columns - 0.5) * cover,
            0.5 + (row / rows - 0.5) * coverY,
            cover / columns,
            coverY / rows,
          ],
          homes.length * 4,
        );
        homes.push(new Vector3((column + 0.5) * w - (HEIGHT * aspect) / 2, (row + 0.5) * h - HEIGHT / 2, -h / 2));
      }
    }
    geometry.setAttribute('tile', new InstancedBufferAttribute(tiles, 4));
    const material = new MeshLambertMaterial({ map });
    material.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec4 tile;')
        .replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = tile.xy + uv * tile.zw;');
    };
    grid = new InstancedMesh(geometry, material, homes.length);
    grid.frustumCulled = false;
    grid.castShadow = grid.receiveShadow = true;
    scene.add(grid);
    flips = new Map();
  };

  const matrix = new Matrix4();
  const turn = new Quaternion();
  const at = new Vector3();
  const one = new Vector3(1, 1, 1);
  const saver = stage.saver((_dt, time) => {
    if (!grid) return;
    const wide = HEIGHT * camera.aspect;
    if (time > nextWave) {
      waves = [...waves.filter((w) => time - w.start < 9), { x: between(-wide, wide) / 2, y: between(-5, 5), start: time }];
      nextWave = time + between(2.5, 4.5);
    }
    if (time > nextFlip) {
      flipSome(time, wide);
      nextFlip = time + between(2.5, 5);
    }
    homes.forEach((home, i) => {
      let lift = 0;
      for (const { x, y, start } of waves) {
        const behind = (time - start) * 3.2 - Math.hypot(home.x - x, home.y - y);
        if (behind > 0) lift += 1.15 * Math.sin(behind * 1.9) ** 2 * Math.exp(-behind * 0.42);
      }
      turn.identity();
      const flip = flips.get(i);
      if (flip && time > flip.start) {
        const t = Math.min(1, (time - flip.start) / FLIP_SECONDS);
        lift += 2.2 * Math.sin(t * Math.PI);
        turn.setFromAxisAngle(flip.axis, TAU * ease(t));
        if (t === 1) flips.delete(i);
      }
      grid!.setMatrixAt(i, matrix.compose(at.copy(home).setZ(home.z + lift), turn, one));
    });
    grid.instanceMatrix.needsUpdate = true;
    // Ze začátku je pohled přesně zepředu, aby nebylo poznat, že je plocha rozřezaná.
    const sway = ease(Math.min(1, Math.max(0, time - REST_SECONDS) / 6));
    const [yaw, pitch] = [0.42 * Math.sin(time * 0.21) * sway, 0.26 * Math.sin(time * 0.16 + 0.7) * sway];
    const away = distance * (1 + 0.12 * sway);
    camera.position.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(away);
    camera.lookAt(0, 0, 0);
  });

  /** Převrátí celý řádek, sloupec, nebo pár náhodných kostek. */
  const flipSome = (time: number, wide: number) => {
    const kind = pick(['row', 'column', 'some'] as const);
    const chosen = pick(homes);
    const axis = kind === 'row' ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0);
    homes.forEach((home, i) => {
      if (flips.has(i)) return;
      if (kind === 'row' && home.y === chosen.y) flips.set(i, { axis, start: time + ((home.x + wide / 2) / wide) * 1.6 });
      if (kind === 'column' && home.x === chosen.x) flips.set(i, { axis, start: time + (home.y + HEIGHT / 2) * 0.12 });
      if (kind === 'some' && Math.random() < 0.05) flips.set(i, { axis, start: time + Math.random() * 1.5 });
    });
  };

  return {
    ...saver,
    resize(width, height) {
      saver.resize(width, height);
      build(width / height);
    },
  };
};
