import { FrontSide, MeshBasicMaterial, PlaneGeometry, type Texture } from 'three';

export const unitPlane = new PlaneGeometry(1, 1);

/** Plochý obrázek; o překrývání rozhoduje renderOrder, ne hloubka. */
export function flatMaterial(map: Texture): MeshBasicMaterial {
  return new MeshBasicMaterial({
    map,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    side: FrontSide,
  });
}
