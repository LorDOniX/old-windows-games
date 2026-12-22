import {
  HalfFloatType,
  Mesh,
  NearestFilter,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  WebGLRenderTarget,
  type Camera,
  type WebGLRenderer,
} from 'three';

/** Výška obrazu v pixelech, zhruba jako hry pro monitory 640 × 480. */
export const RETRO_HEIGHT = 440;

/**
 * Dobový vzhled: scéna se vykreslí v nízkém rozlišení a barvy se zaokrouhlí na malou paletu
 * s pravidelným rozptylem, jako když hry vystačily s 256 barvami.
 */
export class RetroPass {
  private readonly target = new WebGLRenderTarget(1, 1, {
    type: HalfFloatType,
    samples: 4,
    minFilter: NearestFilter,
    magFilter: NearestFilter,
  });
  private readonly scene = new Scene();
  private readonly camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);

  constructor() {
    const material = new ShaderMaterial({
      uniforms: { image: { value: this.target.texture } },
      vertexShader: `
        varying vec2 at;
        void main() {
          at = uv;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }`,
      fragmentShader: `
        uniform sampler2D image;
        varying vec2 at;
        float bayer2(vec2 p) { p = floor(p); return fract(p.x / 2.0 + p.y * p.y * 0.75); }
        float bayer4(vec2 p) { return bayer2(p * 0.5) * 0.25 + bayer2(p); }
        void main() {
          gl_FragColor = vec4(texture2D(image, at).rgb, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          vec3 levels = vec3(11.0, 13.0, 11.0);
          float spread = bayer4(gl_FragCoord.xy) - 0.47;
          gl_FragColor.rgb = floor(gl_FragColor.rgb * levels + 0.5 + spread * 0.75) / levels;
        }`,
      depthTest: false,
      depthWrite: false,
    });
    this.scene.add(new Mesh(new PlaneGeometry(2, 2), material));
  }

  resize(width: number, height: number): void {
    this.target.setSize(width, height);
  }

  render(renderer: WebGLRenderer, scene: Scene, camera: Camera): void {
    renderer.setRenderTarget(this.target);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    renderer.render(this.scene, this.camera);
  }
}
