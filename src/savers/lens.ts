import { CanvasTexture, ClampToEdgeWrapping, LinearFilter, Mesh, PlaneGeometry, ShaderMaterial, Vector2 } from 'three';
import { between, pick, type SaverFactory } from './saver';
import { Stage } from './stage';

const KINDS = ['sphere', 'inside', 'hole', 'dent', 'spiral'] as const;
const SECONDS_EACH = 18;
const CHANGE_SECONDS = 1.2;

const vertexShader = /* glsl */ `
  varying vec2 screen;
  void main() {
    screen = position.xy * 0.5 + 0.5;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

/** Každý druh čočky jen říká, odkud z podkladu se bod uvnitř kruhu vezme. */
const fragmentShader = /* glsl */ `
  uniform sampler2D map;
  uniform vec2 size;
  uniform vec2 cover;
  uniform vec2 center;
  uniform float radius;
  uniform float index;
  uniform float turn;
  uniform int kind;
  uniform float flip;
  varying vec2 screen;

  vec3 desktop(vec2 pixel) {
    vec2 uv = abs(mod(pixel / size + 1.0, 2.0) - 1.0);
    uv = (uv - 0.5) * cover + 0.5;
    return texture2D(map, flip > 0.5 ? vec2(uv.x, 1.0 - uv.y) : uv).rgb;
  }

  // Skleněná koule leží na ploše: paprsek se láme při vstupu i výstupu.
  vec2 throughGlass(vec2 d) {
    vec3 at = vec3(d, sqrt(max(0.0, 1.0 - dot(d, d))));
    vec3 ray = refract(vec3(0.0, 0.0, -1.0), at, 1.0 / index);
    vec3 leaving = at - 2.0 * dot(at, ray) * ray;
    vec3 outward = refract(ray, -leaving, index);
    return leaving.xy + outward.xy * (leaving.z + 1.0) / max(0.15, -outward.z);
  }

  void main() {
    vec2 pixel = screen * size;
    vec2 d = (pixel - center) / radius;
    float r = length(d);
    vec3 color = desktop(pixel);

    if (kind == 0) {
      float shadow = length(d - vec2(0.1, -0.13));
      color *= 1.0 - 0.45 * smoothstep(1.18, 0.86, shadow);
    }
    if (r < 1.0) {
      vec2 from = d;
      float light = 1.0;
      vec3 shine = vec3(0.0);
      if (kind == 0) {
        from = throughGlass(d);
        light = mix(1.0, 0.45, pow(r, 7.0));
        vec3 normal = vec3(d, sqrt(1.0 - r * r));
        float glint = max(0.0, dot(normal, normalize(vec3(-0.42, 0.5, 0.76))));
        shine = vec3(0.95 * pow(glint, 90.0) + 0.16 * pow(glint, 8.0));
      } else if (kind == 1) {
        from = d / max(r * r, 0.035);
      } else if (kind == 2) {
        from = d * (1.0 - 0.13 * (1.0 / (r * r) - 1.0));
        light = smoothstep(0.24, 0.33, r);
        shine = vec3(1.0, 0.72, 0.4) * 0.55 * smoothstep(0.05, 0.0, abs(r - 0.335));
      } else if (kind == 3) {
        float depth = (1.0 - r * r) * (1.0 - r * r);
        from = d * (1.0 + 1.6 * depth);
        light = 1.0 + 0.85 * r * (1.0 - r * r) * dot(d, vec2(0.7, -0.75)) - 0.25 * depth;
      } else {
        float angle = turn * (1.0 - r) * (1.0 - r);
        from = mat2(cos(angle), sin(angle), -sin(angle), cos(angle)) * d;
      }
      vec3 inside = desktop(center + from * radius) * light + shine;
      color = mix(inside, color, smoothstep(1.0 - 2.0 / radius, 1.0, r));
    }
    gl_FragColor = vec4(color, 1.0);
  }
`;

/** Čočka putuje nad snímkem plochy a zkresluje, co je pod ní. */
export const lens: SaverFactory<'lens'> = (canvas, options) => {
  const stage = new Stage(canvas, 50);
  const map = new CanvasTexture(options.background);
  map.wrapS = map.wrapT = ClampToEdgeWrapping;
  map.minFilter = LinearFilter;
  map.generateMipmaps = false;
  const uniforms = {
    map: { value: map },
    size: { value: new Vector2(1, 1) },
    cover: { value: new Vector2(1, 1) },
    center: { value: new Vector2() },
    radius: { value: 1 },
    index: { value: options.index },
    turn: { value: 0 },
    kind: { value: 0 },
    flip: { value: options.flip ? 1 : 0 },
  };
  const mesh = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({ uniforms, vertexShader, fragmentShader }));
  mesh.frustumCulled = false;
  stage.scene.add(mesh);

  // Poloha i rychlost jsou v podílech obrazovky, aby je změna velikosti nerozhodila.
  const place = { x: between(0.2, 0.8), y: between(0.2, 0.8) };
  const way = { x: pick([-1, 1]) * between(0.09, 0.13), y: pick([-1, 1]) * between(0.1, 0.15) };
  const saver = stage.saver((dt, time) => {
    const { size, center, radius, kind, turn } = uniforms;
    let grown = 1;
    if (options.kind === 'all') {
      const phase = time % SECONDS_EACH;
      kind.value = Math.floor(time / SECONDS_EACH) % KINDS.length;
      grown = Math.min(1, phase / CHANGE_SECONDS, (SECONDS_EACH - phase) / CHANGE_SECONDS);
    } else {
      kind.value = KINDS.indexOf(options.kind);
    }
    const full = (options.size * Math.min(size.value.x, size.value.y)) / 2;
    radius.value = Math.max(1, full * (1 - (1 - grown) ** 3));
    for (const axis of ['x', 'y'] as const) {
      const margin = Math.min(0.5, (full / size.value[axis]) * 0.85);
      place[axis] += way[axis] * dt;
      if (place[axis] < margin) way[axis] = Math.abs(way[axis]);
      if (place[axis] > 1 - margin) way[axis] = -Math.abs(way[axis]);
      center.value[axis] = place[axis] * size.value[axis];
    }
    turn.value = 7 * Math.sin(time * 0.7);
  });
  return {
    ...saver,
    resize(width, height) {
      saver.resize(width, height);
      uniforms.size.value.set(width, height);
      const [screen, picture] = [width / height, options.background.width / options.background.height];
      uniforms.cover.value.set(Math.min(1, screen / picture), Math.min(1, picture / screen));
    },
    dispose() {
      map.dispose();
      saver.dispose();
    },
  };
};
