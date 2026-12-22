import {
  BufferGeometry,
  CatmullRomCurve3,
  CircleGeometry,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Group,
  IcosahedronGeometry,
  LatheGeometry,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Quaternion,
  Shape,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
  type Material,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { brushedTexture } from './art';
import { HOLE } from './table';

const brushed = brushedTexture();

export const MATERIALS = {
  brass: new MeshStandardMaterial({
    color: 0xe0a64a, metalness: 0.95, roughness: 0.42, roughnessMap: brushed, envMapIntensity: 2,
  }),
  chrome: new MeshStandardMaterial({ color: 0xe6eef2, metalness: 1, roughness: 0.14, envMapIntensity: 2.2 }),
  rubber: new MeshStandardMaterial({ color: 0xf2efe6, roughness: 0.75 }),
  rust: new MeshStandardMaterial({ color: 0x7a4a34, roughness: 0.85, metalness: 0.35, roughnessMap: brushed }),
  rock: new MeshStandardMaterial({ color: 0x48748a, roughness: 0.95, flatShading: true }),
} as const;

const UP = new Vector3(0, 0, 1);

function mesh(geometry: BufferGeometry, material: Material): Mesh {
  const result = new Mesh(geometry, material);
  result.castShadow = result.receiveShadow = true;
  return result;
}

/** Válec postavený na výšku, osa z. */
function upright(top: number, bottom: number, height: number, sides = 24): BufferGeometry {
  return new CylinderGeometry(top, bottom, height, sides).rotateX(Math.PI / 2);
}

/** Geometrie natočená tak, aby její osa z mířila daným směrem. */
function pointed(geometry: BufferGeometry, direction: Vector3): BufferGeometry {
  return geometry.applyQuaternion(new Quaternion().setFromUnitVectors(UP, direction.clone().normalize()));
}

/** Sloupek s gumovým kroužkem a šroubem, stojí na koncích stěn. */
export function post(x: number, y: number, radius = 0.13): Group {
  const group = new Group();
  const ring = mesh(new TorusGeometry(radius, 0.05, 10, 24), MATERIALS.rubber);
  ring.position.z = 0.27;
  const body = mesh(upright(radius * 0.8, radius, 0.58), MATERIALS.chrome);
  body.position.z = 0.29;
  const screw = mesh(upright(radius * 0.55, radius * 0.75, 0.08, 6), MATERIALS.brass);
  screw.position.z = 0.62;
  group.add(ring, body, screw);
  group.position.set(x, y, 0);
  return group;
}

export interface BumperModel {
  group: Group;
  /** Část, která při nárazu poskočí. */
  cap: Group;
  material: MeshStandardMaterial;
}

/** Medúza: žebrovaný zvon, zvlněný lem a chapadla kolem mosazného límce. */
export function jellyfish(radius: number): BumperModel {
  const group = new Group();
  const collar = mesh(new TorusGeometry(radius - 0.06, 0.08, 14, 56), MATERIALS.brass);
  collar.position.z = 0.26;
  const base = mesh(upright(radius * 0.72, radius * 0.86, 0.34, 40), MATERIALS.chrome);
  base.position.z = 0.17;
  group.add(collar, base);

  const material = new MeshPhysicalMaterial({ roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.15, envMapIntensity: 0.6 });
  const profile = [[0.52, 0], [0.6, 0.05], [0.58, 0.2], [0.5, 0.37], [0.36, 0.52], [0.18, 0.61], [0, 0.64]] as const;
  const bell = new LatheGeometry(profile.map(([r, z]) => new Vector2((r * radius) / 0.62, z)), 96).rotateX(Math.PI / 2);
  const points = bell.getAttribute('position');
  for (let i = 0; i < points.count; i++) {
    const [x, y, z] = [points.getX(i), points.getY(i), points.getZ(i)];
    const ribs = 1 + 0.035 * Math.cos(Math.atan2(y, x) * 12) * (1 - z / 0.64);
    points.setXYZ(i, x * ribs, y * ribs, z);
  }
  bell.computeVertexNormals();

  const cap = new Group();
  cap.add(mesh(bell, material));
  const pale = new MeshStandardMaterial({ color: 0xfff0f4, roughness: 0.4 });
  const spots: BufferGeometry[] = [];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    spots.push(new SphereGeometry(0.035, 10, 8).translate(Math.cos(a) * radius * 0.72, Math.sin(a) * radius * 0.72, 0.43));
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    spots.push(new TorusGeometry(0.08, 0.02, 8, 18).translate(Math.cos(a) * 0.13, Math.sin(a) * 0.13, 0.615));
  }
  cap.add(mesh(mergeGeometries(spots), pale));
  const frill = new CatmullRomCurve3(
    Array.from({ length: 72 }, (_, i) => {
      const a = (i / 72) * Math.PI * 2;
      return new Vector3(Math.cos(a) * radius * 0.95, Math.sin(a) * radius * 0.95, 0.03 + 0.035 * Math.sin(a * 14));
    }),
    true,
  );
  cap.add(mesh(new TubeGeometry(frill, 220, 0.035, 8, true), pale));
  cap.position.z = 0.36;
  group.add(cap);
  return { group, cap, material };
}

/** Mořský ježek: koule s bodlinami na mosazném prstenci. */
export function urchin(radius: number): BumperModel {
  const group = new Group();
  const ring = mesh(new TorusGeometry(radius - 0.03, 0.055, 12, 40), MATERIALS.brass);
  ring.position.z = 0.24;
  const base = mesh(upright(radius * 0.7, radius * 0.9, 0.3), MATERIALS.chrome);
  base.position.z = 0.15;
  group.add(ring, base);
  const material = new MeshStandardMaterial({ roughness: 0.45 });
  const shapes: BufferGeometry[] = [new SphereGeometry(radius * 0.62, 28, 18)];
  const count = 70;
  for (let i = 0; i < count; i++) {
    const z = 1 - (i / count) * 1.15;
    const a = i * 2.39996;
    const r = Math.sqrt(Math.max(0, 1 - z * z));
    const direction = new Vector3(Math.cos(a) * r, Math.sin(a) * r, z);
    const spike = new ConeGeometry(0.022, radius * 0.6, 6).rotateX(Math.PI / 2).translate(0, 0, radius * 0.82);
    shapes.push(pointed(spike, direction));
  }
  const cap = new Group();
  cap.add(mesh(mergeGeometries(shapes), material));
  cap.position.z = 0.42;
  group.add(cap);
  return { group, cap, material };
}

/** Potopený parník: příď obepíná díru, za ní trčí komín a stožár. */
export function wreck(): Group {
  const group = new Group();
  const shell = (z: number, grow: number) => {
    const shape = new Shape();
    shape.moveTo(-1.02 - grow, -0.1);
    shape.bezierCurveTo(-1 - grow, 0.75, -0.5, 1.25 + grow, 0.35, 1.62 + grow);
    shape.lineTo(0.62 + grow, 1.35);
    shape.bezierCurveTo(0.98 + grow, 0.9, 1.02 + grow, 0.3, 0.86 + grow, -0.12);
    shape.lineTo(0.66, -0.08);
    shape.absarc(0, 0, 0.66, 0, Math.PI, false);
    shape.closePath();
    const plate = mesh(new ExtrudeGeometry(shape, { depth: 0.2, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03 }), MATERIALS.rust);
    plate.position.z = z;
    return plate;
  };
  group.add(shell(0.03, 0), shell(0.28, 0.06));

  const details: BufferGeometry[] = [];
  for (let i = 0; i < 15; i++) {
    const a = Math.PI * (0.03 + (i / 14) * 0.94);
    details.push(new SphereGeometry(0.032, 8, 6).translate(Math.cos(a) * 0.78, Math.sin(a) * 0.78, 0.53));
  }
  details.push(new TorusGeometry(HOLE.radius + 0.08, 0.08, 14, 56).translate(0, 0, 0.03));
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    details.push(new SphereGeometry(0.04, 10, 8).translate(Math.cos(a) * 0.5, Math.sin(a) * 0.5, 0.11));
  }
  group.add(mesh(mergeGeometries(details), MATERIALS.brass));

  const funnel = mesh(upright(0.17, 0.2, 0.62), new MeshStandardMaterial({ color: 0xb8402c, roughness: 0.7, metalness: 0.2 }));
  funnel.position.set(0.12, 1.12, 0.75);
  funnel.rotation.y = 0.22;
  const band = mesh(upright(0.18, 0.185, 0.12), MATERIALS.rubber);
  band.position.set(0.15, 1.12, 0.88);
  band.rotation.y = 0.22;
  const mast = mesh(upright(0.02, 0.035, 1.15, 10), MATERIALS.brass);
  mast.position.set(-0.5, 0.86, 0.9);
  mast.rotation.y = -0.28;
  group.add(funnel, band, mast);
  const weed = new MeshStandardMaterial({ color: 0x4fae6b, roughness: 0.8, side: DoubleSide });
  for (const [x, y] of [[-0.86, 0.35], [0.72, 0.72], [0.3, 1.42]] as const) {
    const tuft = seaweed(0.5, 5, weed);
    tuft.position.set(x, y, 0.48);
    group.add(tuft);
  }
  return group;
}

export function seaweed(height: number, blades: number, material: Material): Mesh {
  const parts: BufferGeometry[] = [];
  for (let i = 0; i < blades; i++) {
    const a = i * 2.4;
    const h = height * (0.65 + 0.35 * Math.abs(Math.sin(i * 1.7)));
    const reach = 0.12 + 0.08 * (i % 3);
    const curve = new CatmullRomCurve3([
      new Vector3(Math.cos(a) * 0.03, Math.sin(a) * 0.03, 0),
      new Vector3(Math.cos(a) * reach * 0.3, Math.sin(a) * reach * 0.3, h * 0.4),
      new Vector3(Math.cos(a + 0.7) * reach, Math.sin(a + 0.7) * reach, h),
    ]);
    parts.push(new TubeGeometry(curve, 14, 0.028, 6));
  }
  return mesh(mergeGeometries(parts), material);
}

/** Větvený korál z trubic. */
export function coral(height: number, color: number, seed: number): Mesh {
  const parts: BufferGeometry[] = [];
  const grow = (from: Vector3, direction: Vector3, length: number, depth: number, turn: number) => {
    const to = from.clone().addScaledVector(direction, length);
    parts.push(
      pointed(upright(0.022 * depth, 0.03 * depth, length, 8), direction).translate(
        (from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2,
      ),
      new SphereGeometry(0.026 * depth, 8, 6).translate(to.x, to.y, to.z),
    );
    if (depth === 1) return;
    for (let i = 0; i < 3; i++) {
      const a = turn + (i * Math.PI * 2) / 3;
      const next = direction.clone().add(new Vector3(Math.cos(a) * 0.62, Math.sin(a) * 0.62, 0.1)).normalize();
      grow(to, next, length * 0.7, depth - 1, a + 1.1);
    }
  };
  grow(new Vector3(), UP.clone(), height * 0.4, 4, seed);
  return mesh(mergeGeometries(parts), new MeshStandardMaterial({ color, roughness: 0.65 }));
}

export function rock(size: number, seed: number): Mesh {
  const geometry = new IcosahedronGeometry(size, 2);
  const points = geometry.getAttribute('position');
  for (let i = 0; i < points.count; i++) {
    const [x, y, z] = [points.getX(i), points.getY(i), points.getZ(i)];
    const bump = 1 + 0.16 * Math.sin(x * 9 + seed) * Math.cos(y * 8 - seed) + 0.1 * Math.sin(z * 13 + seed * 2);
    points.setXYZ(i, x * bump, y * bump, z * bump * 0.8);
  }
  geometry.computeVertexNormals();
  return mesh(geometry, MATERIALS.rock);
}

/** Průzkumná ponorka s kabinou, reflektorem, šroubem a ploutvemi. */
export function submarine(): { group: Group; propeller: Mesh } {
  const group = new Group();
  const paint = new MeshPhysicalMaterial({ color: 0xe8532f, roughness: 0.32, clearcoat: 0.8, metalness: 0.1 });
  const cream = new MeshStandardMaterial({ color: 0xffeccb, roughness: 0.4 });
  const add = (geometry: BufferGeometry, material: Material, x: number, y: number, z: number) => {
    const part = mesh(geometry, material);
    part.position.set(x, y, z);
    group.add(part);
    return part;
  };
  add(new SphereGeometry(0.42, 40, 28).scale(1.5, 1, 0.95), paint, 0, 0, 0);
  add(new TorusGeometry(0.405, 0.03, 10, 48).rotateY(Math.PI / 2), cream, -0.12, 0, 0);
  add(new TorusGeometry(0.36, 0.03, 10, 48).rotateY(Math.PI / 2), cream, 0.28, 0, 0);
  add(upright(0.16, 0.2, 0.3), paint, -0.05, 0, 0.45);
  add(new TorusGeometry(0.165, 0.025, 8, 28), MATERIALS.brass, -0.05, 0, 0.6);
  add(upright(0.02, 0.02, 0.34, 10), MATERIALS.brass, -0.1, 0.04, 0.72);
  add(new CylinderGeometry(0.03, 0.03, 0.14, 10), MATERIALS.brass, -0.1, -0.01, 0.88);

  const glass = new MeshPhysicalMaterial({
    color: 0xbdf6ff, emissive: 0xffe28a, emissiveIntensity: 1.1, roughness: 0.05, clearcoat: 1,
  });
  for (const x of [-0.26, 0.04, 0.32]) {
    const y = -0.4 * Math.sqrt(1 - (x / 0.63) ** 2);
    add(new SphereGeometry(0.085, 18, 12), glass, x, y + 0.02, 0.1);
    add(new TorusGeometry(0.09, 0.022, 8, 24).rotateX(Math.PI / 2), MATERIALS.brass, x, y, 0.1);
  }
  const lamp = new MeshStandardMaterial({ color: 0xfff6d0, emissive: 0xffedb0, emissiveIntensity: 3 });
  add(new CylinderGeometry(0.09, 0.06, 0.14, 18).rotateZ(-Math.PI / 2), MATERIALS.brass, 0.6, -0.12, -0.12);
  add(new CircleGeometry(0.075, 20).rotateY(Math.PI / 2), lamp, 0.675, -0.12, -0.12);

  for (const turn of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    const fin = new Shape([new Vector2(0, 0.1), new Vector2(-0.34, 0.42), new Vector2(-0.44, 0.42), new Vector2(-0.3, 0.04)]);
    const part = add(new ExtrudeGeometry(fin, { depth: 0.03, bevelEnabled: false }), cream, -0.38, 0, 0);
    part.rotation.x = turn;
  }
  const blades = [0, 1, 2].map((i) =>
    new SphereGeometry(0.12, 12, 8).scale(0.16, 0.5, 1).translate(0, 0, 0.13).rotateX((i * Math.PI * 2) / 3),
  );
  const propeller = add(mergeGeometries(blades), MATERIALS.brass, -0.72, 0, 0);
  return { group, propeller };
}
