import { getBoard, findEntry, rename, submit, playerName, addStats, type Result } from "./scores";
import { settings, setSettings } from "./store";
import { unlock, chime } from "./audio";
import { shortNum } from "./canvas";
import { todayKey } from "./rng";

/**
 * The DOM around a game: the menu, pause and game-over cards that sit over the
 * canvas, the top bar buttons, and the leaderboards under the stage. Menus are
 * real buttons, so they work with a keyboard and a screen reader, and only the
 * play itself is drawn on the canvas.
 */
export interface Shell {
  game: string;
  title: string;
  stage: HTMLElement;
  canvas: HTMLCanvasElement;
  overlay: HTMLElement;
  panel: HTMLElement;
  pause: HTMLButtonElement;
  toastEl: HTMLElement;
}

export interface Action {
  label: string;
  onClick: () => void;
  primary?: boolean;
  /** Small second line under the label, such as "Best 12 400". */
  sub?: string;
  /** Shown but not pressable, such as a garden not reached yet. */
  disabled?: boolean;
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
  sound.addEventListener("click", (e) => {
    setSettings({ sound: !settings().sound });
    paint();
    unlock();
    // A tap or click hands the keys back to the game; a key press keeps focus here.
    if (e.detail > 0) sound.blur();
  });

  // Browsers only start audio from a gesture; the first touch anywhere on the stage counts.
  sh.stage.addEventListener("pointerdown", unlock, { passive: true });
  window.addEventListener("keydown", unlock, { once: true });
  return sh;
}

function button(a: Action): HTMLButtonElement {
  const b = h("button", { type: "button", class: a.primary ? "gx-act gx-primary" : "gx-act" }, h("span", null, a.label));
  if (a.sub) b.append(h("small", null, a.sub));
  if (a.disabled) b.disabled = true;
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
}

export function showPanel(sh: Shell, o: PanelOpts): void {
  const id = `gx-p-${Math.random().toString(36).slice(2, 7)}`;
  const kids: Child[] = [
    o.kicker ? h("p", { class: "gx-kicker" }, o.kicker) : null,
    h("h2", { id, class: "gx-h" }, o.title),
    ...(o.body ?? []),
    h("div", { class: o.grid ? "gx-acts gx-grid" : "gx-acts" }, ...o.actions.map(button)),
  ];
  sh.panel.replaceChildren(...kids.filter((k): k is Node | string => !!k));
  sh.panel.setAttribute("aria-labelledby", id);
  sh.overlay.hidden = false;
  sh.panel.scrollTop = 0;
  const first = sh.panel.querySelector<HTMLButtonElement>(".gx-primary, .gx-act");
  const box = sh.panel.getBoundingClientRect();
  const r = first?.getBoundingClientRect();
  if (first && r && r.bottom <= box.bottom) first.focus({ preventScroll: true });
  else {
    // A long panel: start at the heading so focus never sits on a button out of sight.
    const head = sh.panel.querySelector<HTMLElement>(".gx-h")!;
    head.tabIndex = -1;
    head.focus({ preventScroll: true });
  }
}

export function hidePanel(sh: Shell): void {
  sh.overlay.hidden = true;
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
export function bindPause(sh: Shell, onPause: () => void): (live: boolean) => void {
  sh.pause.addEventListener("click", onPause);
  window.addEventListener("keydown", (e) => {
    if ((e.key === "Escape" || e.key === "p" || e.key === "P") && !sh.pause.hidden) {
      e.preventDefault();
      onPause();
    }
  });
  return (live) => {
    sh.pause.hidden = !live;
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

export interface Mode {
  id: string;
  label: string;
  blurb: string;
}

/** Fills the leaderboards section under the stage, one table per mode. */
export function renderPageBoards(game: string, modes: readonly Mode[]): void {
  const host = document.getElementById("gx-boards");
  if (!host) return;
  shownBoards = { game, modes, day: todayKey() };
  watchDay();
  host.replaceChildren(
    ...modes.map((m) =>
      h(
        "div",
        { class: "gx-board-card" },
        h("h3", null, m.label, m.id === "daily" ? h("small", null, " today") : null),
        boardTable(game, m.id),
      ),
    ),
  );
}

let shownBoards: { game: string; modes: readonly Mode[]; day: string } | null = null;
let watching = false;

/** A tab left open past midnight UTC swaps in the new daily board, also when it comes back into view. */
function watchDay(): void {
  if (watching) return;
  watching = true;
  const check = () => {
    if (shownBoards && shownBoards.day !== todayKey()) renderPageBoards(shownBoards.game, shownBoards.modes);
  };
  setInterval(check, 60_000);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) check();
  });
}

export interface EndOpts {
  mode: Mode;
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
}

/**
 * Saves the score and play time without showing anything. Games call it the
 * moment a run ends, so closing the tab during a death animation keeps the score.
 */
export function recordRun(sh: Shell, o: Pick<EndOpts, "mode" | "score" | "detail" | "seconds" | "started">): Result {
  const res = submit(sh.game, o.mode.id, o.score, o.detail, o.started ?? new Date());
  addStats(sh.game, o.seconds);
  return res;
}

/** Records the run, unless already recorded, then shows the result card with the board and a name field. */
export function endRun(sh: Shell, o: EndOpts): Result {
  const when = o.started ?? new Date();
  const res = o.recorded ?? recordRun(sh, o);
  if (res.record) chime(660, 4);

  const body: Child[] = [
    h("p", { class: "gx-big" }, shortNum(o.score)),
    res.record ? h("p", { class: "gx-flag" }, "New best!") : res.rank != null ? h("p", { class: "gx-flag" }, `Number ${res.rank + 1} on your board`) : null,
  ];
  if (o.facts?.length) {
    body.push(h("dl", { class: "gx-facts" }, ...o.facts.flatMap(([k, v]) => [h("dt", null, k), h("dd", null, v)])));
  }
  if (res.rank != null) {
    const rank = res.rank;
    const input = h("input", { type: "text", maxlength: "14", autocomplete: "nickname", value: playerName(), "aria-label": "Your name on the board" });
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
    title: o.title ?? "Run over",
    body,
    actions: [...(o.extra ?? []), { label: "Play again", primary: true, onClick: o.onAgain }, { label: "Menu", onClick: o.onMenu }, share],
  });
  renderPageBoards(sh.game, o.modes);
  return res;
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
    toast(sh, "Copied to the clipboard");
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
}

/**
 * The title menu. A mode with a saved run shows as "Continue"; tapping it asks
 * whether to pick the run up or start over, so a run is never thrown away by
 * one stray tap.
 */
export function menu(sh: Shell, o: MenuOpts): void {
  const actions: Action[] = [];
  if (o.resume) actions.push({ ...o.resume, primary: true });
  let first = !o.resume;
  for (const m of o.modes) {
    const b = o.best(m);
    const s = o.saved?.(m) ?? null;
    if (s && o.onResume) {
      actions.push({ label: `Continue ${m.label}`, sub: s, primary: first, onClick: () => savedChoice(sh, o, m, s) });
    } else {
      actions.push({ label: m.label, sub: b > 0 ? `${m.blurb} · best ${shortNum(b)}` : m.blurb, primary: first, onClick: () => o.onPlay(m) });
    }
    first = false;
  }
  showPanel(sh, { kicker: "Free, no ads, nothing to buy", title: sh.title, body: [h("p", { class: "gx-blurb" }, o.blurb)], actions: [...actions, ...(o.extra ?? [])] });
}

function savedChoice(sh: Shell, o: MenuOpts, m: Mode, summary: string): void {
  showPanel(sh, {
    kicker: m.label,
    title: "Your run is waiting",
    body: [h("p", { class: "gx-blurb" }, summary)],
    actions: [
      { label: "Continue", primary: true, onClick: () => o.onResume?.(m) },
      { label: "Start over", sub: "The saved run ends", onClick: () => o.onPlay(m) },
      { label: "Back", onClick: () => menu(sh, o) },
    ],
  });
}

/** Scrolls the stage to the top of the screen when a run starts on a phone, so the whole board is in view. */
export function focusStage(sh: Shell): void {
  const bar = sh.stage.closest<HTMLElement>("[data-game]");
  if (!bar) return;
  const top = bar.getBoundingClientRect().top;
  if (Math.abs(top) > 4 && matchMedia("(max-width: 60rem)").matches) {
    window.scrollTo({ top: window.scrollY + top, behavior: "smooth" });
  }
}
