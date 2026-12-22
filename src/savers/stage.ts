import { PerspectiveCamera, Scene, WebGLRenderer, type BufferGeometry, type Material, type Object3D, type Texture } from 'three';
import type { Saver } from './saver';

/** Scéna, kamera a renderer společné všem 3D spořičům. */
export class Stage {
  readonly renderer: WebGLRenderer;
  readonly scene = new Scene();
  readonly camera: PerspectiveCamera;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    fov: number,
  ) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true });
    this.renderer.setClearColor(0x000000);
    this.camera = new PerspectiveCamera(fov, 1, 0.05, 200);
  }

  /** Doplní spořič o změnu velikosti, vykreslení a úklid; zbývá mu jen pohyb. */
  saver(step: (dt: number, time: number) => void): Saver {
    return {
      resize: (width, height) => {
        this.renderer.setSize(width, height, false);
        this.camera.aspect = width / height;
        this.camera.updateProjectionMatrix();
      },
      frame: (dt, time) => {
        step(dt, time);
        this.renderer.render(this.scene, this.camera);
      },
      dispose: () => this.dispose(),
    };
  }

  /** Přechod přes černou: 0 je tma, 1 plný obraz. */
  setBrightness(value: number): void {
    this.canvas.style.opacity = String(value);
  }

  /** Odebere objekt ze scény i s jeho geometrií a materiály. */
  remove(object: Object3D): void {
    object.removeFromParent();
    object.traverse((child) => {
      const { geometry, material } = child as { geometry?: BufferGeometry; material?: Material | Material[] };
      geometry?.dispose();
      for (const m of material ? [material].flat() : []) {
        (m as { map?: Texture | null }).map?.dispose();
        m.dispose();
      }
    });
  }

  private dispose(): void {
    this.remove(this.scene);
    this.renderer.dispose();
    // Prohlížeč povolí jen pár WebGL plátek najednou, proto kontext hned uvolnit.
    this.renderer.forceContextLoss();
  }
}
