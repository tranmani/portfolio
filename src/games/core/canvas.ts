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
const ART = /^(\/games\/(?!covers\/)[a-z0-9-]+\/)((?:[a-z0-9-]+\/)?[^/]+\.webp)$/;

/** The file to fetch for a game picture on this device. */
export function artSrc(url: string): string {
  return HD ? url.replace(ART, "$1hd/$2") : url;
}

// Waits before each new try of a picture that failed to download. A dropped request on a weak
// phone connection should not leave the game on plain shapes until the page is reloaded.
const RETRY_MS = [700, 2500, 6000];
/** Pictures that failed every try: a function that starts a fresh round, and whether it is still wanted. */
const failed = new Map<() => void, () => boolean>();
const artListeners = new Set<() => void>();
/** Counts every retry on the page, so no retry reuses an address a failure may be cached under. */
let attempt = 0;

/**
 * Calls fn each time a game picture finishes loading, including ones that arrive late after a
 * retry. Games that bake pictures into sprites rebuild them here; others just wake their loop.
 */
export function onArt(fn: () => void): () => void {
  artListeners.add(fn);
  return () => artListeners.delete(fn);
}

/** When the browser last came back online; a try sent before then may have failed offline. */
let onlineAt = 0;
if (typeof window !== "undefined") {
  window.addEventListener("online", () => {
    onlineAt = performance.now();
    for (const again of [...failed.keys()]) again();
  });
}

/**
 * Loads this device's copy of url into img. A missing hd copy falls back to the phone one at
 * once; a failed download is tried again a few times, and once more after a reconnect.
 * settle runs after the first load or the first real failure, so a loading screen never waits
 * on retries. A page <img> (onPage) stops retrying once its panel is hidden or replaced, so a
 * closed menu does not keep downloading; the off-page images pic() draws from always keep trying.
 */
function fetchArt(img: HTMLImageElement, url: string, settle: () => void, onPage = false): void {
  const wanted = () => !onPage || (img.isConnected && !img.closest("[hidden]"));
  // Drop images from closed panels still waiting for a reconnect, so they can be freed.
  for (const [again, still] of failed) if (!still()) failed.delete(again);
  const src = artSrc(url);
  let tries = 0;
  let sentAt = 0;
  const send = (to: string) => {
    sentAt = performance.now();
    img.src = to;
  };
  const fresh = () => `${url}${url.includes("?") ? "&" : "?"}retry=${++attempt}`;
  const again = () => {
    failed.delete(again);
    if (!wanted()) return;
    tries = 0;
    send(fresh());
  };
  img.addEventListener("load", () => {
    failed.delete(again);
    settle();
    for (const fn of artListeners) fn();
  });
  img.addEventListener("error", () => {
    if (img.src.endsWith(src) && src !== url) {
      send(url);
      return;
    }
    settle();
    if (!wanted()) return;
    if (tries < RETRY_MS.length) {
      const wait = RETRY_MS[tries++];
      setTimeout(() => {
        if (wanted()) send(fresh());
      }, wait);
      return;
    }
    // Out of tries: start over now if the browser reconnected during the last try, else on the next reconnect.
    if (onlineAt > sentAt) again();
    else failed.set(again, wanted);
  });
  send(src);
}

/** Points an <img> at this device's art, with the same fallback and retries as pic(). */
export function artImg(img: HTMLImageElement, url: string): HTMLImageElement {
  fetchArt(img, url, () => undefined, true);
  return img;
}

export function pic(url: string): HTMLImageElement | null {
  let im = pics.get(url);
  if (!im) {
    const img = new Image();
    im = img;
    img.decoding = "async";
    settled.set(url, new Promise<void>((ok) => fetchArt(img, url, ok)));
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
