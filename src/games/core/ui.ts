import { getBoard, findEntry, rename, submit, playerName, cleanName, addStats, type Result } from "./scores";
import { autoPost, boardOpen, closedText, fetchWorld, NAME_EVENT, online, postWorld, setAutoPost, setWorldName, worldBoard, worldName, type Posted, type WorldBoard } from "./online";
import { settings, setSettings, onSettings, load, save, remove, buzz } from "./store";
import { unlock, chime } from "./audio";
import { artImg, preloadEach, shortNum } from "./canvas";
import { todayKey, weekKey } from "./rng";
import { startTelemetry, track } from "./telemetry";
import { bindHelp } from "./help";
import "./input-mode";
export { track, runStart } from "./telemetry";

/**
 * The DOM around a game: the menu, pause and game-over cards that sit over the
 * canvas, the top bar buttons, and the leaderboards under the stage. Menus are
 * real buttons, so they work with a keyboard and a screen reader, and only the
 * play itself is drawn on the canvas.
 */
export interface Shell {
  game: string;
  title: string;
  /** The menu cover URL, with its content version from the build. */
  cover: string;
  stage: HTMLElement;
  canvas: HTMLCanvasElement;
  overlay: HTMLElement;
  panel: HTMLElement;
  pause: HTMLButtonElement;
  toastEl: HTMLElement;
  /** Set by a game whose clock keeps going under some of its panels, such as Merge Isle's shop in a rush. */
  clockRuns?: () => boolean;
}

export interface Action {
  label: string;
  onClick: () => void;
  primary?: boolean;
  /** Small second line under the label, such as "Best 12 400". */
  sub?: string;
  /** Shown but not pressable, such as a garden not reached yet. */
  disabled?: boolean;
  /** Picture shown at the start of the button, such as a weapon icon. */
  icon?: string;
  /** Still pressable, but drawn faded with a grey picture, such as an item not won yet. */
  dim?: boolean;
  /** Handed the button once it is made, for an action that updates its own text in place. */
  ref?: (b: HTMLButtonElement) => void;
}

type Child = Node | string | null | undefined | false;

export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, string> | null = null,
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (attrs) for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  for (const c of children) if (c) el.append(c);
  return el;
}

/**
 * Shows the loading screen (already in the page HTML) until every picture of this game is loaded
 * and decoded and the web fonts are ready. Gives up waiting after 12 s on a very slow network; the
 * rest keeps loading in the background and the game draws simple shapes until it arrives.
 */
/** True while the first menu opens behind a control the player moved focus to, so the menu does not steal it. */
let quiet = false;

export function boot(sh: Shell, show: () => void): void {
  const root = sh.stage.closest<HTMLElement>("[data-game]");
  let urls: string[] = [];
  try {
    const list: unknown = JSON.parse(root?.dataset.assets ?? "[]");
    if (Array.isArray(list)) urls = list.filter((u): u is string => typeof u === "string");
  } catch {
    urls = [];
  }
  const meter = sh.panel.querySelector<HTMLElement>(".gx-meter");
  let done = 0;
  const step = () => {
    done++;
    if (!meter) return;
    const p = Math.round((done / Math.max(1, urls.length)) * 100);
    meter.style.setProperty("--p", `${p}%`);
    meter.setAttribute("aria-valuenow", String(p));
  };
  const fonts = document.fonts ? document.fonts.ready.then(() => undefined, () => undefined) : Promise.resolve();
  const all = Promise.all([preloadEach(urls, step), fonts]).then(() => undefined);
  void Promise.race([all, new Promise<void>((ok) => setTimeout(ok, 12000))]).then(() => {
    // A player who tabbed away from the loader (to the sound button, a link below) keeps that focus.
    const was = document.activeElement;
    quiet = was instanceof HTMLElement && was !== document.body && !sh.panel.contains(was);
    show();
    // Someone who moved away never sees the menu appear, so it is said out loud instead.
    if (quiet) toast(sh, `${sh.title} is ready to play`, 2400);
    quiet = false;
  });
}

export function shell(): Shell {
  const root = document.querySelector<HTMLElement>("[data-game]");
  if (!root) throw new Error("no game shell on this page");
  const q = <T extends Element>(sel: string) => {
    const el = root.querySelector<T>(sel);
    if (!el) throw new Error(`missing ${sel}`);
    return el;
  };
  const sh: Shell = {
    game: root.dataset.game ?? "game",
    title: root.dataset.title ?? "",
    cover: root.dataset.cover ?? `/games/covers/${root.dataset.game ?? "game"}-s.webp`,
    stage: q<HTMLElement>(".gx-stage"),
    canvas: q<HTMLCanvasElement>(".gx-canvas"),
    overlay: q<HTMLElement>(".gx-overlay"),
    panel: q<HTMLElement>(".gx-panel"),
    pause: q<HTMLButtonElement>(".gx-pause"),
    toastEl: q<HTMLElement>(".gx-toast"),
  };

  const sound = q<HTMLButtonElement>(".gx-sound");
  const paint = () => sound.setAttribute("aria-pressed", String(settings().sound));
  paint();
  onSettings(paint);
  sound.addEventListener("click", (e) => {
    setSettings({ sound: !settings().sound });
    paint();
    unlock();
    // A tap or click hands the keys (F too) back to the game; a key press keeps focus here.
    if (e.detail > 0) sh.stage.focus({ preventScroll: true });
  });

  // Browsers only start audio from a gesture; the first touch anywhere on the stage counts.
  sh.stage.addEventListener("pointerdown", unlock, { passive: true });
  window.addEventListener("keydown", unlock, { once: true });
  bindFull(sh, q<HTMLButtonElement>(".gx-full"), q<HTMLButtonElement>(".gx-help"));
  guardTouch(root);
  startTelemetry(sh.game);
  return sh;
}

/**
 * A game page behaves like an app on a phone: no pinch or double-tap zoom, and
 * a long press does not select text or open the copy menu. Text fields, such as
 * the leaderboard name, stay selectable.
 */
function guardTouch(root: HTMLElement): void {
  const page = root.closest<HTMLElement>(".gx-page") ?? root;
  const editable = (t: EventTarget | null) => t instanceof HTMLElement && !!t.closest("input, textarea, [contenteditable]");
  // Safari ignores user-scalable=no, so pinch is stopped at its gesture events, but only on
  // the play surface or in the full-screen view: menus and page text can still be magnified.
  const onStage = (t: EventTarget | null) => t instanceof Element && !!t.closest(".gx-canvas");
  for (const ev of ["gesturestart", "gesturechange"]) {
    document.addEventListener(
      ev,
      (e) => {
        if (immersive || onStage(e.target)) e.preventDefault();
      },
      { passive: false },
    );
  }
  // Links keep their native menu (open in a new tab, copy link).
  page.addEventListener("contextmenu", (e) => {
    if (!editable(e.target) && !(e.target instanceof Element && e.target.closest("a[href]"))) e.preventDefault();
  });
  page.addEventListener("dblclick", (e) => {
    if (!editable(e.target)) e.preventDefault();
  });
  page.addEventListener("selectstart", (e) => {
    if (!editable(e.target)) e.preventDefault();
  });
}

/** True on a phone or small tablet held either way: these get the full-screen play view. */
function handheld(): boolean {
  return matchMedia("(pointer: coarse)").matches && matchMedia("(max-width: 60rem), (max-height: 30rem)").matches;
}

let immersive = false;
// What the game asks for: on during a run, off on the menu. The player's own choice wins over it.
let auto = false;
// The player's choice for this visit on a phone or small tablet. Starts from the saved setting;
// leaving native full screen with the Back gesture turns it off for the visit without changing
// the saved setting.
let choice: boolean | undefined;
// Full screen asked for on a desktop or large tablet. Lasts for the visit only: a page that opened
// already covering the window, without the browser's own full screen, would surprise more than help.
let desk = false;
// True when the view now showing was started by the desktop button, so a resize keeps it for that reason.
let viaDesk = false;
/** The view was turned on because the page runs as a home screen app, not by the player. */
let viaApp = false;
// Where the page was scrolled before the view covered it, to go back there when it ends.
let scrollBack = 0;
let fullBtn: HTMLButtonElement | null = null;
let covered: HTMLElement[] = [];
// True once native fullscreen really started, so leaving it (Android Back) also ends the overlay.
// Browsers without the Fullscreen API never set it and keep the CSS-only view.
let nativeFull = false;
// True while an exit this code asked for is still finishing, so its end is not read as the Back gesture.
let exiting = false;
let fullShell: Shell | null = null;
document.addEventListener("fullscreenchange", () => {
  if (document.fullscreenElement) {
    nativeFull = true;
    // Turned off while the request was still pending: leave again.
    if (!immersive) leaveNative();
  } else if (nativeFull) {
    nativeFull = false;
    if (exiting) {
      exiting = false;
      // Turned back on while the exit was finishing: ask again. Otherwise the browser
      // may have moved the page while it left full screen, so put it back.
      if (immersive) apply();
      else restoreScroll();
    } else if (immersive) {
      // The player left with Back or Esc: off for the rest of this visit, saved setting untouched.
      choice = false;
      desk = false;
      apply();
    }
  }
});

function leaveNative(): void {
  exiting = true;
  void document.exitFullscreen().catch(() => {
    exiting = false;
  });
}

/** Makes everything outside the game inert while it covers the page, so Tab cannot reach hidden links. */
function coverPage(on: boolean): void {
  for (const el of covered) el.inert = false;
  covered = [];
  if (!on) return;
  let node = document.querySelector<HTMLElement>(".gx");
  while (node && node !== document.body && node.parentElement) {
    for (const sib of Array.from(node.parentElement.children)) {
      if (sib !== node && sib instanceof HTMLElement && !sib.inert && sib.tagName !== "SCRIPT" && sib.tagName !== "STYLE") {
        sib.inert = true;
        covered.push(sib);
      }
    }
    node = node.parentElement;
  }
}

/** Back where the page was before the view covered it; a phone mid-run then lines the game up with the top. */
function restoreScroll(): void {
  window.scrollTo(0, scrollBack);
  if (auto && fullShell && handheld()) focusStage(fullShell);
}

function apply(): void {
  // Once on, a resize does not take it away: native full screen itself makes the viewport
  // taller, and that must not end the session the player just asked for.
  // Phones go full screen during runs by themselves; a desktop only when the player asks.
  // A home screen app has no page around the game to go back to, so it always covers the screen.
  const app = standalone();
  const on = app || desk || ((handheld() || (immersive && !viaDesk && !viaApp)) && (choice ?? auto));
  fullBtn?.setAttribute("aria-pressed", String(on));
  if (on !== immersive) {
    immersive = on;
    if (on) {
      viaDesk = desk;
      viaApp = app;
      scrollBack = window.scrollY;
    }
    document.documentElement.classList.toggle("gx-immersive", on);
    coverPage(on);
    if (on) window.scrollTo(0, 0);
    else restoreScroll();
  }
  // Asked again on every call while on: a request without a tap (after a reload) is refused,
  // and the next tap that starts a run or opens a menu gets another try.
  try {
    const el = document.documentElement;
    // The app already runs without a browser bar; asking again would only add the browser's exit hint.
    if (on && !app && !document.fullscreenElement && el.requestFullscreen) void el.requestFullscreen({ navigationUI: "hide" }).catch(() => undefined);
    else if (!on && document.fullscreenElement && !exiting) leaveNative();
  } catch {
    /* no Fullscreen API: the CSS view still covers the page */
  }
}

/**
 * Full screen while a run is going on a phone. The game section covers the
 * whole screen and the page header and footer stay out of the way; where the
 * browser has the Fullscreen API (Android) the browser bar goes too. It must
 * start from a tap, which is where runs start. The full screen button in the
 * top bar overrides this either way. On a desktop the view starts only from
 * that button (or the F key) and lasts until the player leaves it.
 */
export function setImmersive(on: boolean): void {
  auto = on;
  apply();
}

let launchedAsApp: boolean | undefined;

/**
 * True when the page runs as a home screen app, which already has no browser bar. A browser
 * tab also matches the fullscreen display mode once the Fullscreen API is on, so the answer is
 * taken while the page is not in native full screen and kept: the launch mode never changes.
 */
function standalone(): boolean {
  if (launchedAsApp === undefined && !document.fullscreenElement) {
    launchedAsApp = matchMedia("(display-mode: standalone), (display-mode: fullscreen)").matches || (navigator as { standalone?: boolean }).standalone === true;
  }
  return launchedAsApp ?? false;
}

function bindFull(sh: Shell, btn: HTMLButtonElement, helpBtn: HTMLButtonElement): void {
  fullBtn = btn;
  fullShell = sh;
  const stage = sh.stage;
  // Kept apart from the sound settings, so a change in one tab never rewrites the other value.
  // true is always on, false always off, no entry means "full screen during runs".
  const saved = load<boolean | null>("full", null);
  choice = typeof saved === "boolean" ? saved : undefined;
  const help = bindHelp(sh, helpBtn);
  const sync = (): void => {
    const app = standalone();
    // Nothing to switch in a home screen app: the game is the whole screen there. The page
    // section under the game is out of reach, so How to play gets its own button instead.
    btn.hidden = app;
    help(app);
  };
  sync();
  // Chrome can move a loaded tab into its app window, or back, without a reload. A tab in
  // native full screen also matches the fullscreen mode, so the check waits a frame for the
  // Fullscreen API to settle and skips any change made while it is on.
  const modes = ["(display-mode: standalone)", "(display-mode: fullscreen)"].map((q) => matchMedia(q));
  const recheck = (): void => {
    requestAnimationFrame(() => {
      if (document.fullscreenElement || exiting) return;
      const now = modes.some((m) => m.matches);
      if (now === launchedAsApp) return;
      launchedAsApp = now;
      sync();
      apply();
    });
  };
  for (const m of modes) m.addEventListener("change", recheck);
  btn.addEventListener("click", (e) => {
    const want = !immersive;
    if (!want && viaDesk) {
      // Ends a view started on a desktop or wide tablet. Off for this visit; the phone setting is not saved.
      desk = false;
      choice = false;
    } else if (handheld()) {
      desk = false;
      // Matching what the game would do anyway clears the override, back to "full screen during runs".
      choice = want === auto ? undefined : want;
      if (choice === undefined) remove("full");
      else save("full", choice);
    } else {
      desk = want;
      // A tablet turned wide while its own view was on: off means off for this visit.
      if (!want) choice = false;
    }
    apply();
    unlock();
    // iPhone Safari has no Fullscreen API: only a home screen app hides its address bar.
    if (want && !document.documentElement.requestFullscreen && !standalone()) {
      toast(sh, "Tip: Share, then Add to Home Screen, hides the Safari bar too", 3600);
    }
    // A mouse click leaves focus in the game rather than on the button, so F keeps working.
    if (e.detail > 0) stage.focus({ preventScroll: true });
  });
  addEventListener("resize", () => {
    if (!immersive) apply();
  });
  // F toggles full screen, as in most video players, but only while focus is inside the game.
  // It goes by the physical key, like the games' own controls, and no game binds that key.
  // The stage takes focus on a tap or click (it is not a Tab stop), so clicking the play area
  // counts and clicking or tabbing anywhere else on the page turns the key off again.
  const game = btn.closest<HTMLElement>("[data-game]");
  if (!stage.hasAttribute("tabindex")) stage.tabIndex = -1;
  stage.addEventListener(
    "pointerdown",
    (e) => {
      // Native controls take focus themselves. A play surface with its own tabindex (a canvas)
      // takes it here, since the game's pointer handling cancels the browser's own focus move.
      const own = e.target instanceof Element ? e.target.closest("button, a, input, select, textarea, [tabindex]") : null;
      if (own && own !== stage && own.matches("button, a, input, select, textarea")) return;
      const to = own instanceof HTMLElement && stage.contains(own) ? own : stage;
      if (document.activeElement !== to) to.focus({ preventScroll: true });
    },
    true,
  );
  addEventListener("keydown", (e) => {
    const a = document.activeElement;
    // A home screen app hides the button: there is no view to switch, and no setting to change by accident.
    if (e.code !== "KeyF" || e.repeat || e.metaKey || e.ctrlKey || e.altKey || btn.hidden || !game || !a || !game.contains(a)) return;
    const t = e.target;
    if (t instanceof HTMLElement && (t.isContentEditable || t.closest("input, textarea, select"))) return;
    e.preventDefault();
    btn.click();
  });
  apply();
}

function button(a: Action): HTMLButtonElement {
  const b = h("button", { type: "button", class: a.primary ? "gx-act gx-primary" : "gx-act" }, h("span", null, a.label));
  if (a.sub) b.append(h("small", null, a.sub));
  if (a.icon) {
    b.classList.add("gx-has-ico");
    b.prepend(artImg(h("img", { class: "gx-ico", alt: "", width: "48", height: "48", decoding: "async" }), a.icon));
  }
  if (a.disabled) b.disabled = true;
  if (a.dim) b.classList.add("gx-dim");
  a.ref?.(b);
  b.addEventListener("click", () => {
    unlock();
    a.onClick();
  });
  return b;
}

export interface PanelOpts {
  kicker?: string;
  title: string;
  body?: Child[];
  actions: Action[];
  /** Grid of mode buttons gets two columns instead of a stack. */
  grid?: boolean;
  /** Painted banner across the top of the panel. */
  hero?: string;
}

/** The way out of a panel: its last Back action, drawn as a close button in the corner instead of at the end of a long list. */
const isBack = (a: Action) => !a.disabled && (a.label === "Back" || a.label.startsWith("Back to "));

export function showPanel(sh: Shell, o: PanelOpts): void {
  const id = `gx-p-${Math.random().toString(36).slice(2, 7)}`;
  const back = [...o.actions].reverse().find(isBack);
  let x: HTMLButtonElement | null = null;
  if (back) {
    x = h("button", { type: "button", class: "gx-x", "aria-label": back.label, title: back.label }, "×");
    x.addEventListener("click", () => {
      unlock();
      back.onClick();
    });
  }
  const kids: Child[] = [
    x,
    o.hero ? artImg(h("img", { class: "gx-hero", alt: "", width: "600", height: "400", decoding: "async" }), o.hero) : null,
    o.kicker ? h("p", { class: "gx-kicker" }, o.kicker) : null,
    h("h2", { id, class: "gx-h" }, o.title),
    ...(o.body ?? []),
    h("div", { class: o.grid ? "gx-acts gx-grid" : "gx-acts" }, ...o.actions.filter((a) => a !== back).map(button)),
  ];
  sh.panel.classList.remove("gx-loading");
  sh.panel.replaceChildren(...kids.filter((k): k is Node | string => !!k));
  sh.panel.tabIndex = -1; // a click on panel text focuses the panel, not the stage, so Escape still closes it
  sh.panel.setAttribute("aria-labelledby", id);
  sh.overlay.hidden = false;
  sh.panel.scrollTop = 0;
  // A held key repeats native clicks: a rebuilt panel must not take a second buy or drink from one press.
  sh.panel.onkeydown = (e) => {
    if (e.repeat && (e.key === "Enter" || e.key === " ") && e.target instanceof HTMLButtonElement) e.preventDefault();
    // Escape goes back, and stops here so the game's own Escape (Pause) does not also fire.
    // An input method's Escape only closes its candidate list.
    else if (e.key === "Escape" && !e.repeat && !e.isComposing && x) {
      e.preventDefault();
      e.stopPropagation();
      x.click();
    }
  };
  if (quiet) return;
  const first = sh.panel.querySelector<HTMLButtonElement>(".gx-primary:not(:disabled, [data-nofocus]), .gx-act:not(:disabled, [data-nofocus])");
  const box = sh.panel.getBoundingClientRect();
  const r = first?.getBoundingClientRect();
  if (first && r && r.bottom <= box.bottom) first.focus({ preventScroll: true });
  // Close is the only button (an inventory, a bestiary): start on it, since it sits before the heading.
  else if (!first && x) x.focus({ preventScroll: true });
  else {
    // A long panel: start at the heading so focus never sits on a button out of sight.
    const head = sh.panel.querySelector<HTMLElement>(".gx-h")!;
    head.tabIndex = -1;
    head.focus({ preventScroll: true });
  }
}

export function hidePanel(sh: Shell): void {
  const a = document.activeElement;
  sh.overlay.hidden = true;
  // A focused menu button just vanished: keep focus in the game rather than dropping it on the page.
  if (a && sh.overlay.contains(a)) sh.stage.focus({ preventScroll: true });
}

export function panelOpen(sh: Shell): boolean {
  return !sh.overlay.hidden;
}

let toastTimer = 0;
export function toast(sh: Shell, text: string, ms = 1600): void {
  sh.toastEl.textContent = text;
  sh.toastEl.classList.add("on");
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => sh.toastEl.classList.remove("on"), ms);
}

/** Shows the pause button while a run is live; Escape and P pause from the keyboard. */
/**
 * A row that turns vibration on or off for every game, for a pause or settings
 * panel. Null where the device cannot vibrate (desktops, iPhone Safari), so the
 * row never offers a switch that does nothing. redraw shows the panel again.
 */
/** The vibration row on screen, if any, so a change in another tab repaints it. */
let hapticsRow: (() => void) | null = null;
let hapticsWatched = false;

/**
 * The vibration toggle for a pause panel, or null where the device cannot vibrate.
 * It changes its own label in place, so focus stays on it and a second press undoes the first.
 */
export function hapticsAction(): Action | null {
  if (typeof navigator === "undefined" || typeof navigator.vibrate !== "function") return null;
  let btn: HTMLButtonElement | null = null;
  const text = (): [string, string] => (settings().haptics ? ["Vibration: on", "Shakes on hits, boss kills and big moments"] : ["Vibration: off", "Turned off in every game"]);
  const paint = (): void => {
    if (!btn?.isConnected) return;
    const [label, sub] = text();
    btn.querySelector("span")!.textContent = label;
    btn.querySelector("small")!.textContent = sub;
  };
  hapticsRow = paint;
  if (!hapticsWatched) {
    hapticsWatched = true;
    onSettings(() => hapticsRow?.());
  }
  const [label, sub] = text();
  return {
    label,
    sub,
    ref: (b) => (btn = b),
    onClick: () => {
      // Read it again: another tab may have changed it while this panel was open.
      const next = !settings().haptics;
      setSettings({ haptics: next });
      // A short buzz shows it works when it comes back on.
      if (next) buzz(30);
      paint();
    },
  };
}

export function bindPause(sh: Shell, onPause: () => void): (live: boolean) => void {
  sh.pause.addEventListener("click", onPause);
  window.addEventListener("keydown", (e) => {
    const t = e.target as HTMLElement | null;
    // P is a letter in a text field, such as a nickname on a panel shown during play.
    const typing = !!t && (t.isContentEditable || t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT");
    // A held key repeats: the press that closed a panel must not open Pause on its echo.
    if (e.repeat) return;
    if ((e.key === "Escape" || ((e.key === "p" || e.key === "P") && !typing)) && !sh.pause.hidden) {
      e.preventDefault();
      onPause();
    }
  });
  return (live) => {
    sh.pause.hidden = !live;
    if (live) setImmersive(true);
  };
}

export function boardTable(game: string, mode: string, highlight: number | null = null, now = new Date(), id?: string): HTMLElement {
  const b = getBoard(game, mode, now);
  if (highlight != null) highlight = findEntry(b, id, highlight);
  if (!b.top.length) return h("p", { class: "gx-empty" }, "No scores yet. The first one is yours.");
  const rows = b.top.map((e, i) =>
    h(
      "tr",
      i === highlight ? { class: "gx-me" } : null,
      h("td", null, String(i + 1)),
      h("td", null, h("span", { class: "gx-nm" }, e.name), e.detail ? h("small", null, e.detail) : null),
      h("td", null, shortNum(e.score)),
    ),
  );
  return h(
    "table",
    { class: "gx-board" },
    h("thead", null, h("tr", null, h("th", { scope: "col" }, "#"), h("th", { scope: "col" }, "Player"), h("th", { scope: "col" }, "Score"))),
    h("tbody", null, ...rows),
  );
}

/** The world top 20, with the player's own place under it when they are further down. */
export function worldTable(w: WorldBoard | null): HTMLElement {
  if (!w) return h("p", { class: "gx-empty" }, "The world board is out of reach right now. Your scores still count on this device.");
  if (!w.top.length) return h("p", { class: "gx-empty" }, "No world scores yet. The first one is yours.");
  const row = (rank: number, name: string, score: number, me: boolean, detail?: string) =>
    h(
      "tr",
      me ? { class: "gx-me" } : null,
      h("td", null, String(rank)),
      h("td", null, h("span", { class: "gx-nm" }, name), detail ? h("small", null, detail) : null),
      h("td", null, shortNum(score)),
    );
  const rows = w.top.map((e, i) => row(i + 1, e.name, e.score, !!e.me, e.detail));
  if (w.me && w.me.rank > w.top.length) rows.push(row(w.me.rank, "You", w.me.score, true));
  return h(
    "table",
    { class: "gx-board" },
    h("caption", null, `${w.total.toLocaleString("en")} ${w.total === 1 ? "player" : "players"}`),
    h("thead", null, h("tr", null, h("th", { scope: "col" }, "#"), h("th", { scope: "col" }, "Player"), h("th", { scope: "col" }, "Score"))),
    h("tbody", null, ...rows),
  );
}

/** A world table that fills in when the server answers. */
function worldHost(game: string, mode: string, fresh = false, when = new Date()): HTMLElement {
  const host = h("div", { class: "gx-world", "aria-live": "polite" }, h("p", { class: "gx-empty" }, "Loading the world board..."));
  void fetchWorld(game, worldBoard(mode, when), fresh).then((w) => host.replaceChildren(worldTable(w)));
  return host;
}

/**
 * On Monday (UTC) last week's Weekly board still takes runs dealt on Sunday,
 * so it is shown under this week's: a score finished late can still be found.
 */
function lastWeek(game: string, mode: string, fresh: boolean): HTMLElement[] {
  const now = new Date();
  const prev = new Date(now.getTime() - 86400000);
  if (mode !== "weekly" || weekKey(prev) === weekKey(now)) return [];
  return [
    h("h4", null, "Last week"),
    h("p", { class: "gx-empty" }, "Runs begun last week still count here until midnight UTC tonight."),
    ...(online() ? [h("h4", null, "Last week: world"), worldHost(game, mode, fresh, prev), h("h4", null, "Last week: this device")] : []),
    boardTable(game, mode, null, prev),
  ];
}

export interface Mode {
  id: string;
  label: string;
  blurb: string;
  /** True for a mode that records something other than a score (stars, say), so it has no leaderboard. */
  unranked?: boolean;
}

/** Fills the leaderboards section under the stage, one table per mode. */
export function renderPageBoards(game: string, modes: readonly Mode[], fresh = false): void {
  const host = document.getElementById("gx-boards");
  // A score just landed: the leaderboard panel inside the game, if open, shows it too.
  if (!host) {
    if (fresh) openBoards?.redraw(true);
    return;
  }
  shownBoards = { game, modes, day: todayKey() };
  watchDay();
  host.replaceChildren(
    ...modes.map((m) =>
      h(
        "div",
        { class: "gx-board-card" },
        h("h3", null, m.label, m.id === "daily" ? h("small", null, " today") : m.id === "weekly" ? h("small", null, " this week") : null),
        ...(online() ? [h("h4", null, "World"), worldHost(game, m.id, fresh), h("h4", null, "This device")] : []),
        boardTable(game, m.id),
        ...lastWeek(game, m.id, fresh),
      ),
    ),
    ...(online() ? [autoPostToggle()] : []),
  );
  // The page tables above just sent the fresh requests; the open panel shares them.
  if (fresh) openBoards?.redraw();
}

/**
 * The leaderboards inside the game, opened from the menu: one mode at a time,
 * the world board (when online) above this device's board. Same boards as the
 * section under the stage.
 */
export function boardsPanel(sh: Shell, modes: readonly Mode[], back: () => void, start = 0): void {
  const host = h("div", { class: "gx-board-card gx-in-boards", "aria-live": "polite" });
  const tabs = modes.map((m, i) => {
    const b = h("button", { type: "button", class: "gx-act", "aria-pressed": "false" }, h("span", null, m.label));
    b.addEventListener("click", () => pick(i));
    return b;
  });
  let at = Math.min(Math.max(0, start), modes.length - 1);
  const pick = (i: number, fresh = false): void => {
    at = i;
    const m = modes[i]!;
    tabs.forEach((t, j) => {
      t.setAttribute("aria-pressed", String(j === i));
      t.classList.toggle("gx-primary", j === i);
    });
    host.replaceChildren(
      ...(m.id === "daily" ? [h("p", { class: "gx-empty" }, "Today's board. It resets at midnight UTC.")] : []),
      ...(m.id === "weekly" ? [h("p", { class: "gx-empty" }, "This week's board. It resets on Monday at midnight UTC.")] : []),
      ...(online() ? [h("h4", null, "World"), worldHost(sh.game, m.id, fresh), h("h4", null, "This device")] : []),
      boardTable(sh.game, m.id),
      ...lastWeek(sh.game, m.id, fresh),
    );
  };
  // Left open past midnight UTC, or while a score lands, the panel draws its boards again; once closed it lets go.
  const redraw = (fresh = false): void => {
    openBoards = host.isConnected ? { day: todayKey(), redraw } : null;
    if (openBoards) pick(at, fresh);
  };
  pick(at);
  openBoards = { day: todayKey(), redraw };
  watchDay();
  showPanel(sh, {
    kicker: modes.length === 1 ? modes[0]!.label : sh.title,
    title: "Leaderboard",
    // The page boards carry this setting too, but a home screen app never shows the page.
    body: [modes.length > 1 ? h("div", { class: "gx-tabs", role: "group", "aria-label": "Mode" }, ...tabs) : null, host, online() ? autoPostToggle() : null],
    actions: [{ label: "Back", primary: true, onClick: back }],
  });
}

/** The modes with a board: the ones the page section shows, else every ranked mode. */
function rankedOf(game: string, modes: readonly Mode[]): readonly Mode[] {
  return shownBoards?.game === game ? shownBoards.modes : modes.filter((m) => !m.unranked);
}

/** The auto-post setting, also under the boards, so it can be turned off before the next run starts. */
export function autoPostToggle(): HTMLElement {
  const box = h("input", { type: "checkbox", "data-autopost": "" });
  box.checked = autoPost();
  box.addEventListener("change", () => setAutoPost(box.checked));
  return h("label", { class: "gx-check gx-auto-post" }, box, h("span", { "data-autopost-text": "" }, autoPostText()));
}
const autoPostText = () => (worldName() ? `Post my scores to the world boards as ${worldName()}` : "Post my scores to the world boards (pick a nickname after a run)");
// A nickname saved anywhere (the Hall card, a result card) renames every auto-post line on the page.
if (typeof window !== "undefined") addEventListener(NAME_EVENT, () => document.querySelectorAll("[data-autopost-text]").forEach((s) => (s.textContent = autoPostText())));

let shownBoards: { game: string; modes: readonly Mode[]; day: string } | null = null;
/** The leaderboard panel inside the game, while it is open, so a new UTC day redraws it too. */
let openBoards: { day: string; redraw: (fresh?: boolean) => void } | null = null;
let watching = false;

/** A tab left open past midnight UTC swaps in the new daily board, also when it comes back into view. */
function watchDay(): void {
  if (watching) return;
  watching = true;
  const check = () => {
    if (shownBoards && shownBoards.day !== todayKey()) renderPageBoards(shownBoards.game, shownBoards.modes);
    if (openBoards && openBoards.day !== todayKey()) openBoards.redraw();
  };
  setInterval(check, 60_000);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) check();
  });
}

export interface EndOpts {
  mode: Mode;
  /** The rules generation the run played by, for a game whose race boards switch rules (Lantern Night). The server refuses an older one. */
  rules?: number;
  modes: readonly Mode[];
  score: number;
  detail?: string;
  /** Seconds the run lasted, for the lifetime stats. */
  seconds: number;
  title?: string;
  facts?: [string, string][];
  onAgain: () => void;
  onMenu: () => void;
  /** Offered before "Play again", such as a free revive. */
  extra?: Action[];
  /** When the run started. A daily run finished after midnight still counts for the day it was dealt. */
  started?: Date;
  /** Set when recordRun() already saved this run, so it is not counted twice. */
  recorded?: Result;
  /** How the run ended, for the anonymous play counts. A game over is a loss. */
  /** Beacon's run outcomes. A run with no way to fail, such as a timed score attack, ends in a win. */
  outcome?: "win" | "loss" | "abandon";
}

/**
 * Saves the score and play time without showing anything. Games call it the
 * moment a run ends, so closing the tab during a death animation keeps the score.
 */
export function recordRun(sh: Shell, o: Pick<EndOpts, "mode" | "score" | "detail" | "seconds" | "started" | "rules">, replace?: string, play = true): Result {
  const when = o.started ?? new Date();
  const res = submit(sh.game, o.mode.id, o.score, o.detail, when, replace, play);
  addStats(sh.game, o.seconds, play);
  // Only a player who picked a public nickname and asked for it posts on their own; see endRun().
  const alias = worldName();
  if (alias && autoPost() && boardOpen(o.mode.id, when)) res.posted = postWorld(sh.game, worldBoard(o.mode.id, when), o.score, alias, o.detail, o.rules);
  return res;
}

/** Records the run, unless already recorded, then shows the result card with the board and a name field. */
export function endRun(sh: Shell, o: EndOpts): Result {
  const when = o.started ?? new Date();
  const res = o.recorded ?? recordRun(sh, o);
  track("run_end", { mode: o.mode.id, outcome: o.outcome ?? "loss", score: o.score, duration_s: Math.round(o.seconds), record: res.record });
  if (res.record) chime(660, 4);

  const body: Child[] = [
    h("p", { class: "gx-big" }, shortNum(o.score)),
    res.record ? h("p", { class: "gx-flag" }, "New best!") : res.rank != null ? h("p", { class: "gx-flag" }, `Number ${res.rank + 1} on your board`) : null,
  ];
  // A Daily or Weekly finished after its board closed stays on this device: the world board no longer takes it.
  if (online() && o.score > 0) body.push(boardOpen(o.mode.id, when) ? worldBox(sh, o, res, when) : h("p", { class: "gx-world-rank" }, closedText(o.mode.id)));
  if (o.facts?.length) {
    body.push(h("dl", { class: "gx-facts" }, ...o.facts.flatMap(([k, v]) => [h("dt", null, k), h("dd", null, v)])));
  }
  if (res.rank != null) {
    const rank = res.rank;
    const input = h("input", { type: "text", maxlength: "14", autocomplete: "nickname", value: playerName(), "aria-label": "Your name on this device's board" });
    const tableHost = h("div", null, boardTable(sh.game, o.mode.id, rank, when, res.id));
    const commit = () => {
      rename(sh.game, o.mode.id, rank, input.value, when, res.id);
      tableHost.replaceChildren(boardTable(sh.game, o.mode.id, rank, when, res.id));
      renderPageBoards(sh.game, o.modes);
    };
    input.addEventListener("change", commit);
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") input.blur();
    });
    body.push(h("label", { class: "gx-name" }, h("span", null, "Name"), input), tableHost);
  } else {
    body.push(boardTable(sh.game, o.mode.id, null, when));
  }

  const share: Action = {
    label: "Share",
    onClick: () => void shareScore(sh, o.score, o.mode.label),
  };
  showPanel(sh, {
    kicker: o.mode.label,
    title: o.title ?? "Game Over",
    body,
    actions: [...(o.extra ?? []), { label: "Play again", primary: true, onClick: o.onAgain }, { label: "Menu", onClick: o.onMenu }, share],
  });
  renderPageBoards(sh.game, o.modes);
  return res;
}

/**
 * The world board part of a result card. Nothing is published until the player
 * types a public nickname and presses Post; the device board name above never
 * leaves the browser. Automatic posting of later runs is its own checkbox.
 */
export function worldBox(sh: Shell, o: Pick<EndOpts, "mode" | "modes" | "score" | "detail" | "rules">, res: Result, when: Date): HTMLElement {
  const board = worldBoard(o.mode.id, when);
  const status = h("p", { class: "gx-world-rank", "aria-live": "polite" });
  const pick = h("input", { type: "text", maxlength: "14", autocomplete: "off", value: worldName(), placeholder: "Public nickname", "aria-label": "Nickname for the world board" });
  // Never the button a panel focuses first: Enter on a result card means "Play again", not "publish".
  const go = h("button", { type: "button", class: "gx-act", "data-nofocus": "" }, h("span", null, "Post"));
  const auto = h("input", { type: "checkbox", "data-autopost": "" });
  auto.checked = autoPost();
  auto.addEventListener("change", () => setAutoPost(auto.checked));
  const intro = h("p", null, res.posted ? "Posting to the world board..." : "Post this score to the world board? Everyone can see the nickname you pick.");
  const box = h(
    "div",
    { class: "gx-world-join" },
    intro,
    h("div", { class: "gx-name" }, pick, go),
    h("label", { class: "gx-check" }, auto, h("span", null, "Post my next scores too")),
    status,
  );
  let posted = false;
  let pending = false;
  const shown = (p: Posted | null): void => {
    if (p?.me) {
      const place = `${p.me.rank.toLocaleString("en")} of ${p.total.toLocaleString("en")}`;
      // The board keeps each player's best, so a lower run leaves the old score in place.
      status.textContent = p.me.score > o.score ? `Your best of ${shortNum(p.me.score)} stays on the board: world rank ${place}` : `World rank ${place}`;
      intro.textContent = "Posted to the world board.";
      go.replaceChildren(h("span", null, "Rename"));
    } else {
      status.textContent = "Could not reach the world board. Try again in a moment.";
      if (!posted) intro.textContent = "Post this score to the world board? Everyone can see the nickname you pick.";
    }
    if (p?.me) posted = true;
    pending = false;
    go.disabled = false;
    // The boards were drawn before the score landed; draw them again with it.
    renderPageBoards(sh.game, o.modes, true);
  };
  if (res.posted) {
    pending = true;
    go.disabled = true;
    void res.posted.then(shown);
  }
  const post = (): void => {
    if (pending) return;
    // A result card left open past the board's close: say so rather than offer a retry that cannot work.
    if (!boardOpen(o.mode.id, when)) {
      // A score already posted stays on the board; only a new name is refused.
      status.textContent = posted ? "Your score stays on the world board, but that board has closed, so the name can no longer change." : closedText(o.mode.id);
      go.disabled = true;
      return;
    }
    if (!pick.value.trim()) {
      pick.focus();
      return;
    }
    const name = cleanName(pick.value);
    pick.value = name;
    setWorldName(name);
    pending = true;
    go.disabled = true;
    status.textContent = "Posting...";
    // postWorld queues posts per board, so this never lands before an earlier post for the same board.
    void postWorld(sh.game, board, o.score, name, o.detail, o.rules).then(shown);
  };
  go.addEventListener("click", post);
  pick.addEventListener("keydown", (e) => {
    // Enter that confirms an input-method candidate is not a submit.
    if (e.key === "Enter" && !e.repeat && !e.isComposing && e.keyCode !== 229) post();
  });
  return box;
}

async function shareScore(sh: Shell, score: number, mode: string): Promise<void> {
  const url = `${location.origin}${location.pathname}`;
  const text = `I scored ${Math.floor(score).toLocaleString("en")} in ${sh.title} (${mode}). Free to play, no ads:`;
  try {
    if (navigator.share) {
      await navigator.share({ title: sh.title, text, url });
      return;
    }
    await navigator.clipboard.writeText(`${text} ${url}`);
    toast(sh, "Copied to clipboard");
  } catch {
    /* the player closed the share sheet */
  }
}

/** The start card: modes, a resume button when a run was saved, and the best per mode. */
export interface MenuOpts {
  blurb: string;
  modes: readonly Mode[];
  best: (m: Mode) => number;
  onPlay: (m: Mode) => void;
  resume?: Action | null;
  /** A short summary of the saved run in this mode, or null when there is none. */
  saved?: (m: Mode) => string | null;
  onResume?: (m: Mode) => void;
  extra?: Action[];
  /** Draws the menu again from fresh game state; Back from a menu sub-panel uses it. */
  reopen?: () => void;
}

/**
 * The title menu. A mode with a saved run shows as "Continue"; tapping it asks
 * whether to pick the run up or start over, so a run is never thrown away by
 * one stray tap.
 */
export function menu(sh: Shell, o: MenuOpts): void {
  setImmersive(false);
  const again = o.reopen ?? (() => menu(sh, o));
  const actions: Action[] = [];
  if (o.resume) actions.push({ ...o.resume, primary: true });
  let first = !o.resume;
  for (const m of o.modes) {
    const b = o.best(m);
    const s = o.saved?.(m) ?? null;
    if (s && o.onResume) {
      actions.push({ label: `Continue ${m.label}`, sub: s, primary: first, onClick: () => savedChoice(sh, o, m, s) });
    } else {
      actions.push({ label: m.label, sub: b > 0 ? `${m.blurb} · High score ${shortNum(b)}` : m.blurb, primary: first, onClick: () => o.onPlay(m) });
    }
    first = false;
  }
  if (rankedOf(sh.game, o.modes).length > 0) {
    actions.push({
      label: "Leaderboard",
      sub: online() ? "World top 20 and your best scores" : "Your best scores",
      onClick: () => boardsPanel(sh, rankedOf(sh.game, o.modes), again),
    });
  }
  showPanel(sh, { hero: sh.cover, kicker: "Free, no ads, nothing to buy", title: sh.title, body: [h("p", { class: "gx-blurb" }, o.blurb)], actions: [...actions, ...(o.extra ?? [])] });
}

function savedChoice(sh: Shell, o: MenuOpts, m: Mode, summary: string): void {
  showPanel(sh, {
    kicker: m.label,
    title: "Saved game found",
    body: [h("p", { class: "gx-blurb" }, summary)],
    actions: [
      { label: "Continue", primary: true, onClick: () => o.onResume?.(m) },
      { label: "New Game", sub: "Overwrites the saved game", onClick: () => o.onPlay(m) },
      { label: "Back", onClick: () => (o.reopen ? o.reopen() : menu(sh, o)) },
    ],
  });
}

/** Scrolls the stage to the top of the screen when a run starts on a phone, so the whole board is in view. */
export function focusStage(sh: Shell): void {
  if (immersive) return;
  const bar = sh.stage.closest<HTMLElement>("[data-game]");
  if (!bar) return;
  const top = bar.getBoundingClientRect().top;
  if (Math.abs(top) > 4 && matchMedia("(max-width: 60rem)").matches) {
    window.scrollTo({ top: window.scrollY + top, behavior: "smooth" });
  }
}
