/**
 * Keeps a canvas sharp and the right size. The backing store follows the CSS
 * size times the device pixel ratio, capped, because a 3x phone drawing at 3x
 * spends more than twice the fill rate for detail nobody can see while playing.
 * Drawing code works in CSS pixels.
 */
export interface View {
  ctx: CanvasRenderingContext2D;
  w: number;
  h: number;
  dpr: number;
  /** Draws at a lower resolution from now on. False when already at the floor. */
  lower: () => boolean;
}

export function fitCanvas(canvas: HTMLCanvasElement, onResize: (v: View) => void, maxDpr = 2): View {
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) throw new Error("2D canvas is not available");
  let cap = maxDpr;
  const view: View = {
    ctx,
    w: 1,
    h: 1,
    dpr: 1,
    lower: () => {
      const floor = Math.min(1.25, window.devicePixelRatio || 1);
      if (view.dpr <= floor + 0.01) return false;
      cap = Math.max(floor, view.dpr * 0.8);
      apply();
      return true;
    },
  };
  const apply = () => {
    const r = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, cap);
    const w = Math.max(1, Math.round(r.width));
    const h = Math.max(1, Math.round(r.height));
    if (w === view.w && h === view.h && dpr === view.dpr) return;
    view.w = w;
    view.h = h;
    view.dpr = dpr;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    onResize(view);
  };
  new ResizeObserver(apply).observe(canvas);
  apply();
  return view;
}

/**
 * Wires a loop to a canvas so a phone that cannot hold the frame rate draws at
 * a lower resolution until it can.
 */
export function adaptive(loop: { onSlow: (() => void) | null }, view: View): void {
  loop.onSlow = () => {
    view.lower();
  };
}

/** Removes items in place, without making a new array every frame. */
export function compact<T>(arr: T[], keep: (x: T) => boolean): void {
  let j = 0;
  for (let i = 0; i < arr.length; i++) {
    const x = arr[i]!;
    if (keep(x)) arr[j++] = x;
  }
  arr.length = j;
}

/**
 * Loads a picture and scales it once into a canvas of the size it is drawn at.
 * Drawing a big image small every frame is slow on phones; a pre-scaled copy is
 * one cheap blit. Returns null until the image has loaded.
 */
const pics = new Map<string, HTMLImageElement>();
const scaled = new Map<string, HTMLCanvasElement>();
// Sizes kept per picture and tint. A window resize asks for a new size every frame;
// older sizes are dropped so a slow resize cannot pile up full-screen copies.
const SIZES_PER_PIC = 4;
const sizesOf = new Map<string, string[]>();
const settled = new Map<string, Promise<void>>();

/**
 * Tablets and computers get the hd copy of each game picture (twice the size,
 * in an hd/ folder next to it); phones get the lighter one. Decided once per load.
 */
const HD = typeof screen !== "undefined" && Math.min(screen.width, screen.height) >= 700;
const ART = /^(\/games\/(?!covers\/)[a-z0-9-]+\/)([^/]+\.webp)$/;

/** The file to fetch for a game picture on this device. */
export function artSrc(url: string): string {
  return HD ? url.replace(ART, "$1hd/$2") : url;
}

/** Points an <img> at this device's art; if the HD file fails, it falls back once to the phone file. */
export function artImg(img: HTMLImageElement, url: string): HTMLImageElement {
  img.addEventListener("error", () => {
    if (img.getAttribute("src") !== url) img.src = url;
  }, { once: true });
  img.src = artSrc(url);
  return img;
}

export function pic(url: string): HTMLImageElement | null {
  let im = pics.get(url);
  if (!im) {
    const img = new Image();
    im = img;
    img.decoding = "async";
    const src = artSrc(url);
    settled.set(
      url,
      new Promise<void>((ok) => {
        img.addEventListener("load", () => ok());
        img.addEventListener("error", () => {
          // A missing hd copy falls back to the phone one; a second failure gives up.
          if (img.src.endsWith(src) && src !== url) img.src = url;
          else ok();
        });
      }),
    );
    img.src = src;
    pics.set(url, img);
  }
  return im.complete && im.naturalWidth > 0 ? im : null;
}

/** True while the picture at url has been requested and is still downloading. */
export function picLoading(url: string): boolean {
  const im = pics.get(url);
  return !!im && !im.complete;
}

/** The picture at url, scaled to h pixels tall (any width), or null while it loads. */
export function picAt(url: string, h: number, tint?: string): HTMLCanvasElement | null {
  const px = Math.max(4, Math.round(h));
  const key = `${url}|${px}|${tint ?? ""}`;
  const hit = scaled.get(key);
  if (hit) {
    // Most recent use last, so eviction drops the size not drawn for longest.
    const list = sizesOf.get(`${url}|${tint ?? ""}`);
    if (list && list[list.length - 1] !== key) {
      list.splice(list.indexOf(key), 1);
      list.push(key);
    }
    return hit;
  }
  const im = pic(url);
  if (!im) return null;
  const cv = document.createElement("canvas");
  cv.height = px;
  cv.width = Math.max(1, Math.round((im.naturalWidth / im.naturalHeight) * px));
  const c = cv.getContext("2d")!;
  c.imageSmoothingQuality = "high";
  c.drawImage(im, 0, 0, cv.width, cv.height);
  if (tint) {
    c.globalCompositeOperation = "source-atop";
    c.fillStyle = tint;
    c.fillRect(0, 0, cv.width, cv.height);
  }
  scaled.set(key, cv);
  const group = `${url}|${tint ?? ""}`;
  const list = sizesOf.get(group) ?? [];
  list.push(key);
  while (list.length > SIZES_PER_PIC) scaled.delete(list.shift()!);
  sizesOf.set(group, list);
  return cv;
}

/** Pre-renders a sprite once, so the hot loop only calls drawImage. */
export function sprite(size: number, draw: (c: CanvasRenderingContext2D, s: number) => void, dpr = 2): HTMLCanvasElement {
  const cv = document.createElement("canvas");
  cv.width = cv.height = Math.ceil(size * dpr);
  const c = cv.getContext("2d")!;
  c.scale(dpr, dpr);
  draw(c, size);
  return cv;
}

export function roundRect(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  // Never negative: arcTo throws on a negative radius, which a tiny layout can produce.
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  c.beginPath();
  c.moveTo(x + rr, y);
  c.arcTo(x + w, y, x + w, y + h, rr);
  c.arcTo(x + w, y + h, x, y + h, rr);
  c.arcTo(x, y + h, x, y, rr);
  c.arcTo(x, y, x + w, y, rr);
  c.closePath();
}

/** Short number for HUDs: 12 345 becomes 12.3k. */
export function shortNum(n: number): string {
  if (n < 10000) return String(Math.floor(n));
  if (n < 1e6) return `${(n / 1000).toFixed(n < 1e5 ? 1 : 0)}k`;
  return `${(n / 1e6).toFixed(n < 1e7 ? 2 : 1)}M`;
}

/**
 * Loads and decodes every picture, calling onEach as each one settles. Decoding up front means
 * the first frame that draws a picture does not stall on it. Never rejects.
 */
export function preloadEach(urls: readonly string[], onEach: () => void): Promise<void> {
  return Promise.all(
    urls.map((u) =>
      preload([u])
        .then(() => {
          const im = pics.get(u);
          return im && im.naturalWidth > 0 && im.decode ? im.decode().catch(() => undefined) : undefined;
        })
        .then(onEach),
    ),
  ).then(() => undefined);
}

/** Starts loading pictures and resolves when all have loaded or failed. */
export function preload(urls: readonly string[]): Promise<void> {
  return Promise.all(
    urls.map((u) => {
      pic(u);
      return settled.get(u) ?? Promise.resolve();
    }),
  ).then(() => undefined);
}
