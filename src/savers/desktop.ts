import wallpaper from '../assets/hills.svg';

const loadImage = async (src: string): Promise<HTMLImageElement> => {
  const image = new Image();
  image.src = src;
  await image.decode();
  return image;
};

const dataUrls = new Map<string, Promise<string>>();

/** Obrázek uvnitř SVG si nesmí nic stahovat, proto se všechno vloží přímo do něj. */
function toDataUrl(url: string): Promise<string> {
  if (url.startsWith('data:')) return Promise.resolve(url);
  let known = dataUrls.get(url);
  if (!known) {
    known = fetch(url)
      .then((response) => response.blob())
      .then(
        (blob) =>
          new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result as string);
            reader.onerror = () => reject(reader.error);
            reader.readAsDataURL(blob);
          }),
      );
    dataUrls.set(url, known);
  }
  return known;
}

async function inlineStyles(): Promise<string> {
  const sheets = [...document.styleSheets].map(async (sheet) => {
    const css = [...sheet.cssRules].map((rule) => rule.cssText).join('\n');
    const urls = [...new Set([...css.matchAll(/url\("([^"]+)"\)/g)].map((match) => match[1]!))];
    const inlined = await Promise.all(
      urls.map(async (url) => [url, await toDataUrl(new URL(url, sheet.href ?? document.baseURI).href)] as const),
    );
    return inlined.reduce((result, [url, data]) => result.replaceAll(`url("${url}")`, `url("${data}")`), css);
  });
  return (await Promise.all(sheets)).join('\n');
}

const blankDesktop = () => {
  const ratio = Math.min(2, devicePixelRatio);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(innerWidth * ratio);
  canvas.height = Math.round(innerHeight * ratio);
  return canvas;
};

/** Samotné pozadí plochy. */
export async function captureWallpaper(): Promise<HTMLCanvasElement> {
  const canvas = blankDesktop();
  const { width, height } = canvas;
  const image = await loadImage(wallpaper);
  const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight);
  const [w, h] = [image.naturalWidth * scale, image.naturalHeight * scale];
  canvas.getContext('2d')!.drawImage(image, (width - w) / 2, height - h, w, h);
  return canvas;
}

/**
 * Snímek plochy i s okny her. Prohlížeč stránku vyfotit neumí, proto se její kopie vloží do SVG
 * a to se nakreslí. Kopie vznikne hned při zavolání, než spořič plochu zakryje.
 */
export async function captureDesktop(): Promise<HTMLCanvasElement> {
  const canvas = blankDesktop();
  const [width, height] = [innerWidth, innerHeight];
  const page = copyPage(width, height);
  const work = Promise.all([
    inlineStyles(),
    ...[...page.querySelectorAll('img')].map(async (img) => {
      img.setAttribute('src', await toDataUrl(img.src));
    }),
  ]);
  try {
    const [css] = await work;
    const style = document.createElement('style');
    style.textContent = css;
    page.prepend(style);
    const markup = new XMLSerializer().serializeToString(page);
    const svg =
      `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">` +
      `<foreignObject width="100%" height="100%">${markup}</foreignObject></svg>`;
    const image = await loadImage(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`);
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    // Plátno, které prohlížeč označí za cizí, by nešlo použít jako textura.
    ctx.getImageData(0, 0, 1, 1);
    return canvas;
  } catch (error) {
    console.warn('Plochu s okny se nepodařilo vyfotit, použije se jen pozadí.', error);
    return captureWallpaper();
  }
}

function copyPage(width: number, height: number): HTMLElement {
  const page = document.body.cloneNode(true) as HTMLElement;
  page.style.width = `${width}px`;
  page.style.height = `${height}px`;
  const canvases = document.body.querySelectorAll('canvas');
  page.querySelectorAll('canvas').forEach((copy, i) => {
    const original = canvases[i]!;
    const picture = document.createElement('img');
    picture.className = copy.className;
    picture.style.cssText = copy.style.cssText;
    if (original.clientWidth > 0) {
      picture.src = original.toDataURL('image/jpeg', 0.92);
      picture.style.width = `${original.clientWidth}px`;
      picture.style.height = `${original.clientHeight}px`;
    }
    copy.replaceWith(picture);
  });
  const selects = document.body.querySelectorAll('select');
  page.querySelectorAll('select').forEach((copy, i) => copy.options[selects[i]!.selectedIndex]?.setAttribute('selected', ''));
  const inputs = document.body.querySelectorAll('input');
  page.querySelectorAll('input').forEach((copy, i) => {
    copy.setAttribute('value', inputs[i]!.value);
    copy.toggleAttribute('checked', inputs[i]!.checked);
  });
  // Okno spořičů by jen zakrývalo rozehranou hru a jeho náhled je při spuštění zhasnutý.
  for (const extra of page.querySelectorAll('script, dialog, [hidden], .window:has(.savers)')) extra.remove();
  return page;
}
