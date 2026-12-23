/** Vlastní obrázky a fotky. Jsou velké, proto leží v IndexedDB a ne v localStorage. */
const STORE = 'pictures';

export const PICTURE_SIZE = 1024;
export const PHOTO_SIZE = 2560;

const finished = <T>(request: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

async function open(): Promise<IDBDatabase> {
  const request = indexedDB.open('savers', 1);
  request.onupgradeneeded = () => request.result.createObjectStore(STORE);
  return finished(request);
}

export async function savePictures(key: string, files: File[]): Promise<void> {
  const db = await open();
  try {
    const transaction = db.transaction(STORE, 'readwrite');
    transaction.objectStore(STORE).put(files, key);
    // Nedostatek místa se ohlásí až při dokončení transakce.
    await new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
}

export async function loadPictures(key: string): Promise<File[]> {
  const db = await open();
  try {
    return ((await finished(db.transaction(STORE).objectStore(STORE).get(key))) as File[] | undefined) ?? [];
  } finally {
    db.close();
  }
}

/** Obrázek nakreslený do plátna, nejvýš `limit` pixelů na delší straně. */
export async function toCanvas(blob: Blob, limit: number): Promise<HTMLCanvasElement> {
  const bitmap = await createImageBitmap(blob);
  const scale = Math.min(1, limit / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas;
}

/** Zmenší fotky, aby úložiště zbytečně nenabobtnalo. Co prohlížeč neumí otevřít, vynechá. */
export async function shrink(
  files: readonly File[],
  limit: number,
  onProgress: (done: number) => void = () => {},
): Promise<File[]> {
  const kept: File[] = [];
  for (const [i, file] of files.entries()) {
    onProgress(i);
    const canvas = await toCanvas(file, limit).catch(() => null);
    // Průhledný obrázek by v JPEG zčernal.
    const type = /png|webp|gif|svg/.test(file.type) ? 'image/webp' : 'image/jpeg';
    const blob = canvas && (await new Promise<Blob | null>((done) => canvas.toBlob(done, type, 0.88)));
    if (blob) kept.push(new File([blob], file.name, { type: blob.type }));
  }
  return kept;
}
