import {
  AmbientLight,
  BufferGeometry,
  CanvasTexture,
  Color,
  DirectionalLight,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  IcosahedronGeometry,
  Mesh,
  MeshPhongMaterial,
  Quaternion,
  SRGBColorSpace,
  Vector3,
  type Object3D,
} from 'three';
import type { OptionsOf } from './options';
import { TAU, between, type SaverFactory } from './saver';
import { Stage } from './stage';

const U = 64;
const V = 16;
const SECONDS_EACH = 16;

type Surface = (u: number, v: number, time: number, out: Vector3) => void;

interface Shape {
  style: Exclude<OptionsOf<'objects'>['style'], 'all' | 'explode'>;
  surfaces: Surface[];
  /** Barva podél pásu; bez ní má povrch texturu. */
  hue?: (u: number, v: number, index: number) => number;
  /** Začátek a konec na sebe navazují, šev nesmí být vidět. */
  closed?: boolean;
}

/** Tvary, které se střídají, výbuch se počítá zvlášť. */
const SHAPES: readonly Shape[] = [
  {
    style: 'flag',
    surfaces: [
      (u, v, t, out) => {
        const wave = 0.42 * u * Math.sin(u * 7 - t * 4) + 0.12 * Math.sin(v * 3 + t * 2) * u;
        out.set((u - 0.5) * 4, (v - 0.5) * 2.6 + 0.12 * Math.sin(u * 6 - t * 4), wave);
      },
    ],
  },
  {
    style: 'ribbon',
    surfaces: [ribbon(0)],
    hue: (u) => 0.55 + 0.35 * u,
  },
  {
    style: 'ribbons',
    surfaces: [ribbon(0), ribbon(Math.PI)],
    hue: (u, _v, index) => (index === 0 ? 0.02 + 0.12 * u : 0.33 + 0.2 * u),
  },
  {
    style: 'twist',
    surfaces: [
      (u, v, t, out) => {
        const angle = (u - 0.5) * TAU * (1.1 + 0.6 * Math.sin(t * 0.8)) + t;
        const r = (v - 0.5) * 2.2;
        out.set((u - 0.5) * 4.4, Math.sin(angle) * r, Math.cos(angle) * r);
      },
    ],
    hue: (u, v) => u * 0.8 + v * 0.15,
  },
  {
    style: 'splash',
    surfaces: [
      (u, v, t, out) => {
        const r = v * 2.1;
        const a = u * TAU;
        out.set(Math.cos(a) * r, Math.sin(a) * r, 0.55 * Math.sin(r * 5 - t * 5) * Math.exp(-r * 0.6));
      },
    ],
    hue: (_u, v) => 0.48 + 0.2 * v,
    closed: true,
  },
];

function ribbon(phase: number): Surface {
  return (u, v, t, out) => {
    const s = u * 4.2 + t * 0.9 + phase;
    const width = (v - 0.5) * 0.75;
    out.set(
      1.9 * Math.sin(s) + width * Math.cos(s * 1.3),
      1.25 * Math.sin(s * 1.7 + 0.6) + width * Math.sin(s * 0.9),
      1.3 * Math.cos(s * 1.2) + width * 0.8,
    );
  };
}

/** Těleso na jevišti: `update` ho posune do daného času. */
interface Actor {
  object: Object3D;
  update(time: number): void;
}

function sheets(shape: Shape, picture: OptionsOf<'objects'>['picture'], cycle: boolean): Actor {
  const group = new Group();
  group.add(...shape.surfaces.map((_, i) => sheet(shape, i, picture)));
  const point = new Vector3();
  return {
    object: group,
    update(time) {
      shape.surfaces.forEach((surface, s) => {
        const { geometry } = group.children[s] as Mesh;
        const positions = geometry.getAttribute('position');
        for (let i = 0; i <= U; i++) {
          for (let j = 0; j <= V; j++) {
            surface(i / U, j / V, time, point);
            positions.setXYZ(i * (V + 1) + j, point.x, point.y, point.z);
          }
        }
        positions.needsUpdate = true;
        if (cycle && shape.hue) paintSheet(geometry, shape.hue, s, time * 0.06);
        geometry.computeVertexNormals();
        if (shape.closed) joinSeam(geometry);
      });
    },
  };
}

/** Koule z trojúhelníků, která se rozletí na kusy a zase složí. */
function explosion(cycle: boolean): Actor {
  const geometry = new IcosahedronGeometry(1.5, 5);
  const base = geometry.getAttribute('position').clone();
  const positions = geometry.getAttribute('position');
  const pieces = Array.from({ length: base.count / 3 }, (_, i) => {
    const corners = [0, 1, 2].map((c) => new Vector3().fromBufferAttribute(base, i * 3 + c));
    const center = corners[0]!.clone().add(corners[1]!).add(corners[2]!).divideScalar(3);
    return {
      center,
      corners: corners.map((c) => c.sub(center)),
      axis: new Vector3().randomDirection(),
      spin: between(4, 13),
      reach: between(0.3, 1.1),
    };
  });
  const colors = new Float32BufferAttribute(new Float32Array(base.count * 3), 3);
  geometry.setAttribute('color', colors);
  const color = new Color();
  const recolor = (shift: number) => {
    pieces.forEach(({ center }, i) => {
      color.setHSL(((center.y / 3 + 0.5) * 0.22 + shift) % 1, 0.95, i % 2 ? 0.5 : 0.62);
      for (let c = 0; c < 3; c++) colors.setXYZ(i * 3 + c, color.r, color.g, color.b);
    });
    colors.needsUpdate = true;
  };
  recolor(0);
  const mesh = new Mesh(geometry, new MeshPhongMaterial({ vertexColors: true, side: DoubleSide, shininess: 60 }));
  mesh.frustumCulled = false;
  const turn = new Quaternion();
  const point = new Vector3();
  return {
    object: mesh,
    update(time) {
      // Chvíli drží pohromadě, pak vyletí a zvolna se vrátí.
      const away = Math.max(0, Math.sin(time * 1.1 - 0.9)) ** 0.8;
      pieces.forEach(({ center, corners, axis, spin, reach }, i) => {
        turn.setFromAxisAngle(axis, away * spin);
        corners.forEach((corner, c) => {
          point.copy(corner).applyQuaternion(turn).addScaledVector(center, 1 + away * reach);
          positions.setXYZ(i * 3 + c, point.x, point.y, point.z);
        });
      });
      positions.needsUpdate = true;
      if (cycle) recolor(time * 0.06);
      geometry.computeVertexNormals();
    },
  };
}

/** Vlajka s vlastním znakem: kopce, slunce a hvězdy v barvách plochy. */
function flagTexture(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#2f6fe0';
  ctx.fillRect(0, 0, 384, 256);
  ctx.fillStyle = '#ffd84a';
  ctx.beginPath();
  ctx.arc(270, 96, 44, 0, TAU);
  ctx.fill();
  for (const [color, y, sway] of [['#7cc142', 170, 34], ['#3f8f2a', 205, -26]] as const) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, 256);
    for (let x = 0; x <= 384; x += 8) ctx.lineTo(x, y + sway * Math.sin((x / 384) * TAU * 0.75));
    ctx.lineTo(384, 256);
    ctx.fill();
  }
  ctx.fillStyle = '#fff';
  for (const [x, y] of [[60, 50], [110, 88], [150, 40]] as const) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU - Math.PI / 2;
      ctx.lineTo(x + Math.cos(a) * (i % 2 ? 6 : 14), y + Math.sin(a) * (i % 2 ? 6 : 14));
    }
    ctx.fill();
  }
  return new CanvasTexture(canvas);
}

function sheet(shape: Shape, index: number, picture: OptionsOf<'objects'>['picture']): Mesh {
  const uv: number[] = [];
  const faces: number[] = [];
  for (let i = 0; i <= U; i++) {
    for (let j = 0; j <= V; j++) {
      uv.push(i / U, j / V);
      if (i === U || j === V) continue;
      const a = i * (V + 1) + j;
      faces.push(a, a + V + 1, a + 1, a + 1, a + V + 1, a + V + 2);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setIndex(faces);
  geometry.setAttribute('position', new Float32BufferAttribute(new Float32Array((uv.length / 2) * 3), 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geometry.setAttribute('color', new Float32BufferAttribute(new Float32Array((uv.length / 2) * 3).fill(1), 3));
  if (shape.hue) paintSheet(geometry, shape.hue, index, 0);
  const map = shape.hue ? null : picture === 'landscape' ? flagTexture() : new CanvasTexture(picture);
  if (map) map.colorSpace = SRGBColorSpace;
  const mesh = new Mesh(
    geometry,
    new MeshPhongMaterial({ vertexColors: true, side: DoubleSide, shininess: 70, specular: 0x777777, map }),
  );
  mesh.frustumCulled = false;
  return mesh;
}

function paintSheet(geometry: BufferGeometry, hue: NonNullable<Shape['hue']>, index: number, shift: number): void {
  const colors = geometry.getAttribute('color');
  const color = new Color();
  for (let i = 0; i <= U; i++) {
    for (let j = 0; j <= V; j++) {
      color.setHSL((hue(i / U, j / V, index) + shift) % 1, 0.95, 0.5);
      colors.setXYZ(i * (V + 1) + j, color.r, color.g, color.b);
    }
  }
  colors.needsUpdate = true;
}

/** Srovná normály na začátku a konci uzavřeného pásu. */
function joinSeam(geometry: BufferGeometry): void {
  const normals = geometry.getAttribute('normal');
  const first = new Vector3();
  const last = new Vector3();
  for (let j = 0; j <= V; j++) {
    const end = U * (V + 1) + j;
    first.fromBufferAttribute(normals, j).add(last.fromBufferAttribute(normals, end)).normalize();
    normals.setXYZ(j, first.x, first.y, first.z);
    normals.setXYZ(end, first.x, first.y, first.z);
  }
}

export const flyingObjects: SaverFactory<'objects'> = (canvas, options) => {
  const stage = new Stage(canvas, 42);
  const { scene, camera } = stage;
  camera.position.z = 9.5;
  scene.add(new AmbientLight(0xffffff, 0.8));
  const lamp = new DirectionalLight(0xffffff, 2.6);
  lamp.position.set(4, 6, 9);
  scene.add(lamp);

  const all = [
    ...SHAPES.map((shape) => ({ style: shape.style, create: () => sheets(shape, options.picture, options.cycle) })),
    { style: 'explode', create: () => explosion(options.cycle) },
  ];
  const acts = options.style === 'all' ? all : all.filter(({ style }) => style === options.style);
  let current = -1;
  let actor: Actor | null = null;

  return stage.saver((_dt, time) => {
    const index = Math.floor(time / SECONDS_EACH) % acts.length;
    if (index !== current || !actor) {
      if (actor) stage.remove(actor.object);
      actor = acts[index]!.create();
      actor.object.scale.setScalar(options.size);
      scene.add(actor.object);
      current = index;
    }
    const phase = time % SECONDS_EACH;
    // Jediný tvar není mezi čím střídat, zhasínat by byla škoda.
    stage.setBrightness(acts.length > 1 ? Math.min(1, phase, SECONDS_EACH - phase) : 1);
    actor.update(time);
    const roam = Math.max(0, camera.aspect * 3.4 - 2.4 * options.size);
    actor.object.position.set(Math.sin(time * 0.43) * roam, Math.sin(time * 0.61) * 0.8, Math.sin(time * 0.3) * 1.2);
    actor.object.rotation.set(0.35 * Math.sin(time * 0.5), 0.8 * Math.sin(time * 0.37), 0.15 * Math.sin(time * 0.7));
  });
};
