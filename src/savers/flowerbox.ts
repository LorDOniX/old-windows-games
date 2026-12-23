import {
  AmbientLight,
  BufferGeometry,
  Color,
  DirectionalLight,
  DoubleSide,
  Float32BufferAttribute,
  Mesh,
  MeshPhongMaterial,
  Vector3,
} from 'three';
import { TAU, type SaverFactory } from './saver';
import { Stage } from './stage';

/** Kolik polí šachovnice připadá na stranu. */
const CHECKS = 6;
const SIDE_HUES = [0.01, 0.37, 0.61, 0.14, 0.86, 0.51, 0.07, 0.75];

/** Kus povrchu: bod podle dvou souřadnic od 0 do 1. */
type Patch = (u: number, v: number) => Vector3;

const flat = (origin: Vector3, across: Vector3, up: Vector3): Patch => (u, v) =>
  origin.clone().addScaledVector(across, u).addScaledVector(up, v);

const triangle = (a: Vector3, b: Vector3, c: Vector3): Patch => (u, v) =>
  a.clone().lerp(b, u).lerp(c, v);

const cube = (): Patch[] => {
  const axes = [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)];
  return axes.flatMap((normal, i) =>
    [1, -1].map((side) => {
      const across = axes[(i + 1) % 3]!.clone().multiplyScalar(2 * side);
      const up = axes[(i + 2) % 3]!.clone().multiplyScalar(2);
      const corner = normal.clone().multiplyScalar(side).addScaledVector(across, -0.5).addScaledVector(up, -0.5);
      return flat(corner, across, up);
    }),
  );
};

const tetrahedron = (): Patch[] => {
  const [a, b, c, d] = [[1, 1, 1], [-1, -1, 1], [-1, 1, -1], [1, -1, -1]].map(([x, y, z]) =>
    new Vector3(x, y, z).multiplyScalar(1.1),
  ) as [Vector3, Vector3, Vector3, Vector3];
  return [triangle(a, c, b), triangle(a, b, d), triangle(a, d, c), triangle(b, c, d)];
};

/** Dva jehlany podstavami k sobě. */
const pyramids = (): Patch[] => {
  const rim = [0, 1, 2, 3].map((i) => new Vector3(1.3 * Math.cos((i * TAU) / 4), 0, 1.3 * Math.sin((i * TAU) / 4)));
  return [1, -1].flatMap((side) =>
    rim.map((corner, i) => {
      const next = rim[(i + 1) % 4]!;
      const tip = new Vector3(0, 1.7 * side, 0);
      return side > 0 ? triangle(next, corner, tip) : triangle(corner, next, tip);
    }),
  );
};

const cylinder = (): Patch[] => {
  const around = (angle: number, radius: number, y: number) =>
    new Vector3(Math.sin(angle) * radius, y, Math.cos(angle) * radius);
  const sides = [0, 1, 2, 3].map((i): Patch => (u, v) => around(((i + u) / 4) * TAU, 1, (v - 0.5) * 2.2));
  return [
    ...sides,
    (u, v) => around(u * TAU, 1 - v, 1.1),
    (u, v) => around(u * TAU, v, -1.1),
  ];
};

const spring = (): Patch[] => {
  const turns = 3;
  return Array.from({ length: turns * 2 }, (_, i): Patch => (u, v) => {
    const along = (i + u) / (turns * 2);
    const angle = along * turns * TAU;
    const [out, up] = [Math.cos(v * TAU) * 0.26, Math.sin(v * TAU) * 0.26];
    return new Vector3(Math.cos(angle) * (1 + out), (along - 0.5) * 2.2 + up, -Math.sin(angle) * (1 + out));
  });
};

const SHAPES = { cube, tetrahedron, pyramids, cylinder, spring };

/** Květinová krabice: těleso se nafukuje do koule a dál do květu, otáčí se a odráží od stěn. */
export const flowerBox: SaverFactory<'flowerbox'> = (canvas, options) => {
  const stage = new Stage(canvas, 40);
  const { scene, camera } = stage;
  camera.position.z = 9;
  scene.add(new AmbientLight(0xffffff, 0.6));
  const lamp = new DirectionalLight(0xffffff, 2.8);
  lamp.position.set(3, 5, 8);
  scene.add(lamp);

  // Bez sdílených vrcholů, aby každé políčko šachovnice mělo vlastní barvu.
  const base: Vector3[] = [];
  const paint: { hue: number; lightness: number }[] = [];
  /** Vrcholy na stejném místě sdílejí normálu, když má být povrch hladký. */
  const places = new Map<string, number>();
  const placeOf: number[] = [];
  const n = options.detail;
  SHAPES[options.shape]().forEach((patch, side) => {
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        const pale = (Math.floor((i * CHECKS) / n) + Math.floor((j * CHECKS) / n)) % 2 === 0;
        const hue = options.coloring === 'single' ? 0.61 : SIDE_HUES[side % SIDE_HUES.length]!;
        for (const [di, dj] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]] as const) {
          const point = patch((i + di) / n, (j + dj) / n);
          const key = point.toArray().map((c) => Math.round(c * 1000)).join();
          if (!places.has(key)) places.set(key, places.size);
          placeOf.push(places.get(key)!);
          base.push(point);
          paint.push({ hue, lightness: options.coloring === 'checker' && pale ? 0.88 : 0.55 });
        }
      }
    }
  });
  const geometry = new BufferGeometry();
  const positions = new Float32BufferAttribute(new Float32Array(base.length * 3), 3);
  const colors = new Float32BufferAttribute(new Float32Array(base.length * 3), 3);
  geometry.setAttribute('position', positions);
  geometry.setAttribute('color', colors);
  const color = new Color();
  const recolor = (shift: number) => {
    paint.forEach(({ hue, lightness }, i) => {
      color.setHSL((hue + shift) % 1, 0.95, lightness);
      colors.setXYZ(i, color.r, color.g, color.b);
    });
    colors.needsUpdate = true;
  };
  recolor(0);
  const mesh = new Mesh(geometry, new MeshPhongMaterial({ vertexColors: true, shininess: 60, side: DoubleSide }));
  mesh.frustumCulled = false;
  mesh.scale.setScalar(options.size);
  mesh.rotation.set(0.5, 0.6, 0);
  scene.add(mesh);

  const sums = new Float32Array(places.size * 3);
  const joinNormals = () => {
    const normals = geometry.getAttribute('normal');
    sums.fill(0);
    placeOf.forEach((place, i) => {
      sums[place * 3]! += normals.getX(i);
      sums[place * 3 + 1]! += normals.getY(i);
      sums[place * 3 + 2]! += normals.getZ(i);
    });
    // Délku si dorovná shader.
    placeOf.forEach((p, i) => normals.setXYZ(i, sums[p * 3]!, sums[p * 3 + 1]!, sums[p * 3 + 2]!));
  };

  const velocity = new Vector3(1.15, 0.85, 0);
  const point = new Vector3();
  return stage.saver((dt, time) => {
    // Nula je původní těleso, jednička koule, vyšší hodnoty vtáhnou rohy dovnitř a vytlačí středy stěn.
    const bloom = options.bloom ? 1.15 - 1.75 * Math.cos(time * 0.9) : 0;
    base.forEach((from, i) => {
      point.copy(from).multiplyScalar(1 + bloom * (1.35 / Math.max(0.3, from.length()) - 1) * 0.75);
      positions.setXYZ(i, point.x, point.y, point.z);
    });
    positions.needsUpdate = true;
    geometry.computeVertexNormals();
    if (options.smooth) joinNormals();
    if (options.cycle) recolor(time * 0.05);

    if (options.spin) {
      mesh.rotation.x += dt * 0.9;
      mesh.rotation.y += dt * 1.2;
    }
    mesh.position.addScaledVector(velocity, dt);
    const halfHeight = Math.tan((camera.fov * Math.PI) / 360) * camera.position.z;
    const limitX = Math.max(0.2, halfHeight * camera.aspect - 1.5 * options.size);
    const limitY = Math.max(0.2, halfHeight - 1.5 * options.size);
    if (Math.abs(mesh.position.x) > limitX) velocity.x = -Math.sign(mesh.position.x) * Math.abs(velocity.x);
    if (Math.abs(mesh.position.y) > limitY) velocity.y = -Math.sign(mesh.position.y) * Math.abs(velocity.y);
  });
};
