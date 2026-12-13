import { gameBySlug } from "../catalog";
import { Loop, onLeave } from "../core/loop";
import { dailySeed, dailyStillOpen, dayOf, randomSeed, todayKey } from "../core/rng";
import { load, save, remove } from "../core/store";
import { tone, chime } from "../core/audio";
import { best, getBoard, type Result } from "../core/scores";
import { forControl, pointer } from "../core/input";
import { h, shell, boot, menu, showPanel, hidePanel, panelOpen, bindPause, endRun, recordRun, renderPageBoards, toast, focusStage, worldBox, track, runStart, type Mode } from "../core/ui";
import { online } from "../core/online";
import { NAMED, RUSH_SECONDS, buildingName, islandDef, shortCoins, shortRate, startCoins } from "./content";
import { build, buildCost, canShop, catchGull, deliver, emptyPlot, fx, goalMet, income, isOpen, move, newGame, plotIncome, sail, settleAway, tap, tick, validGame } from "./rules";
import { SHOP } from "./content";
import type { Game } from "./state";
import { View } from "./view3d";
import { Pops } from "./pops";
import { Hud, tipFor } from "./hud";
import { Effects } from "./effects";
import { ordersPanel } from "./orders-panel";
import { journal, type FeatCtx } from "./feats";
import { awayPanel, bookPanel, forgetPanel, howPanel, panelKind, perksPanel, refreshPanel, sailPanel, shopPanel } from "./panels";

/**
 * Merge Isle: a cosy merge-and-idle island builder. Drag two matching
 * buildings together to make the next one up, from a Tent to a Palace and on
 * into endless Wonders. Every building earns coins every second; coins buy
 * more buildings and island upgrades. Reach an island's goal building to sail
 * on for Pearls, which buy perks that last forever. Island Rush is the daily:
 * five minutes on one island. Rules live in rules.ts, the 3D island in
 * view3d.ts, the bars and buttons in hud.ts.
 */
const info = gameBySlug("merge-isle");
const sh = shell();
const GAME = info.slug;

interface Saved {
  g: Game;
  mode: string;
  date: string;
  seconds: number;
  /** The scoreboard row this island game keeps replacing as its Fame grows. */
  entry?: string;
  /** Seconds already counted toward the play-time stats. */
  counted?: number;
  /** True once this run added one to the library's play count. */
  played?: boolean;
  /** The Fame total on the scoreboard row, so a resumed run only writes the board when it has more. */
  recorded?: number;
}

let mode: Mode = info.modes[0]!;
let g: Game | null = null;
let live = false;
/** Stopped by the pause screen; the shop and the book let time run on. */
let halted = false;
let runDate = todayKey();
let seconds = 0;
let counted = 0;
let entry: string | undefined;
let played = false;
/** True once another tab saved this island; this tab then never saves again. */
let stale = false;
let endedAt = -1e9;
/** Picked plot (by tap or drag), and the keyboard cursor. */
let sel = -1;
let cursor = -1;
let shownIsle = -1;
let hudT = 0;
let popT = 0;
let popAt = 0;

const key = (id: string) => `save:${GAME}:${id}`;

// ---- View ----
let view: View | null = null;
try {
  view = new View(sh.canvas);
} catch {
  view = null;
}
const thumbs = new Map<string, string>();
function thumb(lv: number): string {
  if (!view) return "";
  const idx = g?.isle.idx ?? 0;
  const k = `${idx}:${lv}`;
  let url = thumbs.get(k);
  if (url === undefined) {
    url = view.thumb(lv, islandDef(idx));
    thumbs.set(k, url);
  }
  return url;
}

const pops = new Pops(sh.stage, sh.overlay);
const hud = new Hud(
  sh.stage,
  sh.overlay,
  {
    build: () => doBuild(),
    shop: () => openShop(),
    sail: () => askSail(),
    gull: () => doGull(),
    perks: () => openPerks(),
    book: () => side((back) => bookPanel(sh, bookFound(), thumb, back, runMastery())),
    orders: () => openOrders(),
  },
  thumb,
);
let ratioCap = Math.min(2, window.devicePixelRatio || 1);
sh.canvas.tabIndex = -1;
sh.canvas.setAttribute("aria-label", "Island. Arrow keys move the cursor, Enter picks up a building and puts it down. Drop it on a matching building to merge.");
new MutationObserver(() => {
  const covered = panelOpen(sh);
  hud.top.inert = covered;
  hud.bottom.inert = covered;
  if (!covered) {
    sideBack = null;
    forgetPanel();
    refresh();
  }
  kick();
}).observe(sh.overlay, { attributes: true, attributeFilter: ["hidden"] });

// The island framing only ever grows its margins for one stage size, so a tip that wraps or a Sail
// button that comes and goes does not make the camera jump back and forth.
let fitKey = "";
let fitTop = 0;
let fitBottom = 0;
function resize(): void {
  const r = sh.stage.getBoundingClientRect();
  const w = Math.max(1, Math.round(r.width));
  const hh = Math.max(1, Math.round(r.height));
  const { top, bottom } = hud.heights();
  const k = `${w}x${hh}:${hud.top.hidden}`;
  if (k !== fitKey) {
    fitKey = k;
    fitTop = top;
    fitBottom = bottom;
  } else {
    fitTop = Math.max(fitTop, top);
    fitBottom = Math.max(fitBottom, bottom);
  }
  // Toasts sit just under the top HUD rather than behind it.
  sh.stage.style.setProperty("--mi-hud-top", `${Math.round(top)}px`);
  view?.resize(w, hh, Math.min(ratioCap, window.devicePixelRatio || 1), fitTop, fitBottom);
  pops.resize(w, hh, Math.min(2, window.devicePixelRatio || 1));
  kick();
}
new ResizeObserver(resize).observe(sh.stage);
new ResizeObserver(resize).observe(hud.top);
new ResizeObserver(resize).observe(hud.bottom);

let lost = false;
sh.canvas.addEventListener("webglcontextlost", (e) => {
  e.preventDefault();
  lost = true;
});
sh.canvas.addEventListener("webglcontextrestored", () => {
  lost = false;
  thumbs.clear();
  shownIsle = -1;
  showIsle();
  kick();
});

/** True while island time runs: live and not paused. Shop and book panels do not stop it. */
const running = () => !!g && live && !halted;
/** True while the player can touch the island itself. */
const playing = () => running() && !panelOpen(sh);

let last = performance.now();
const loop = new Loop(
  (dt) => {
    if (!running() || !g) return;
    tick(g, dt);
    if (g.mode === "daily" && g.isle.time >= RUSH_SECONDS) {
      drain();
      finishRush();
      return;
    }
    if (fx.length) drain();
    hudT -= dt;
    if (hudT <= 0) {
      hudT = 0.25;
      refresh();
      refreshPanel();
    }
    popT -= dt;
    if (popT <= 0) {
      popT = 0.7;
      idlePop();
    }
  },
  () => {
    const now = performance.now();
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (!view || lost) return false;
    view.render(dt, g);
    const moving = pops.draw(dt, view);
    // The island keeps earning behind the shop, so the loop runs while time runs.
    return running() || moving;
  },
);
loop.onSlow = () => {
  if (ratioCap > 1) {
    ratioCap = Math.max(1, ratioCap - 0.25);
    resize();
  }
};

function kick(): void {
  if (!loop.running) last = performance.now();
  loop.wake();
}

const sr = document.createElement("p");
sr.className = "gx-sr";
sr.setAttribute("role", "status");
sr.setAttribute("aria-live", "polite");
sh.stage.append(sr);
function say(text: string): void {
  if (sr.textContent !== text) sr.textContent = text;
}

// ---- Saving ----
function persist(): void {
  if (!g || !live || stale) return;
  if (!document.hidden) g.seen = Date.now();
  save(key(mode.id), { g, mode: mode.id, date: runDate, seconds, entry, counted, played, recorded: recordedFame } satisfies Saved);
  save(`last:${GAME}`, mode.id);
}

function savedRun(id: string): Saved | null {
  const s = load<Saved | null>(key(id), null);
  if (!s || !validGame(s.g)) return null;
  if (s.mode === "daily" && !dailyStillOpen(s.date)) return null;
  return s;
}

// ---- Drawing the state ----
function showIsle(): void {
  if (!g || !view) return;
  if (g.isle.idx !== shownIsle) {
    shownIsle = g.isle.idx;
    view.setIsle(g);
    pops.clear();
  }
  view.sync(g);
  marks();
  refresh();
}

function matches(p: number): number[] {
  if (!g || p < 0) return [];
  const lv = g.isle.plots[p] ?? 0;
  if (!lv) return [];
  return g.isle.plots.flatMap((n, q) => (q !== p && n === lv && isOpen(g!.isle, q) ? [q] : []));
}

function marks(): void {
  view?.setMarks(sel, matches(sel), live ? cursor : -1);
}

/** Mastery belongs to the Island run: the live one, else its save. The menu island and Island Rush have none of their own. */
function runMastery(): number[] | undefined {
  return live && g?.mode === "run" ? g.mastery : savedRun("run")?.g.mastery;
}

function bookFound(): number {
  return Math.max(g?.found ?? 0, journal.stat("bestFound"));
}

function refresh(): void {
  if (!g) return;
  const affordable = SHOP.some((d) => canShop(g!, d.id));
  hud.update(g, tipFor(g, sel >= 0 ? matches(sel).length : -1, journal.stat("merges") === 0), g.mode === "daily" ? RUSH_SECONDS - g.isle.time : null, affordable);
}

/** Every so often one building shows what it earns, so the island feels busy. */
function idlePop(): void {
  if (!g || panelOpen(sh)) return;
  const built = g.isle.plots.flatMap((lv, p) => (lv > 0 ? [p] : []));
  if (!built.length) return;
  popAt = (popAt + 1) % built.length;
  const p = built[popAt]!;
  // A per-second rate, the same unit as the HUD's total: every building's /s adds up to it.
  pops.pop(p, `+${shortRate(plotIncome(g, p))}/s`, g.isle.boost > 0 ? "#ffd84a" : "#fff3b0", 12);
}

// ---- Rule effects: pictures, sounds, words ----
const effects = new Effects({
  sh,
  pops,
  hud,
  view: () => view,
  say,
  sr,
  thumbs,
  merged: (a, b) => {
    if (sel === a || sel === b) sel = -1;
  },
});

function drain(): void {
  if (!g) {
    fx.length = 0;
    return;
  }
  if (!fx.length) return;
  view?.sync(g);
  let keep = false;
  for (const f of fx.splice(0)) {
    view?.fx(f);
    if (effects.play(g, f)) keep = true;
  }
  if (keep) persist();
  if (g.mode === "run" && g.fame > 0 && g.fame !== recordedFame) recordSoon();
  marks();
  refresh();
  feats();
  kick();
}

function feats(): void {
  if (!g) return;
  journal.check(sh, { g, gulls: journal.stat("gulls"), merges: journal.stat("merges"), orders: journal.stat("orders"), festivals: journal.stat("festivals") } satisfies FeatCtx);
}

// ---- Actions ----
function doBuild(): void {
  if (!g || !playing()) return;
  const i = g.isle;
  if (emptyPlot(i) < 0) {
    hud.nudge("build");
    toast(sh, "No empty plot. Merge buildings to make room.", 1500);
    return;
  }
  const cost = buildCost(i);
  if (i.coins < cost) {
    hud.nudge("build");
    toast(sh, `Need ${shortCoins(cost - i.coins)} more coins`, 1200);
    return;
  }
  if (build(g) >= 0) {
    journal.add("builds");
    drain();
  }
}

function doGull(): void {
  if (!g || !running()) return;
  if (catchGull(g)) drain();
}

function doMove(a: number, b: number): void {
  if (!g) return;
  if (!isOpen(g.isle, b)) {
    toast(sh, "That land is still wild. Buy More Land in the Shop.", 1500);
    return;
  }
  // The festival week is read from the game clock; set it now so a merge just after Monday 00:00 UTC counts for the new week.
  if (!document.hidden) g.seen = Date.now();
  if (move(g, a, b)) {
    drain();
    persist();
  }
}

/** A tap or Enter on a plot: pick up, put down, or merge. */
function usePlot(p: number, withCoins: boolean): void {
  if (!g || !playing()) return;
  const i = g.isle;
  if (p < 0) {
    sel = -1;
    marks();
    refresh();
    return;
  }
  if (sel >= 0) {
    const from = sel;
    sel = -1;
    if (p !== from) doMove(from, p);
    marks();
    refresh();
    return;
  }
  if (!isOpen(i, p)) {
    toast(sh, "Wild land. Buy More Land in the Shop to open it.", 1500);
    return;
  }
  if (!i.plots[p]) {
    if (withCoins) say("Empty plot.");
    return;
  }
  if (withCoins) {
    tap(g, p);
    drain();
  }
  sel = p;
  say(`${buildingName(i.plots[p]!)} picked up. ${matches(p).length} matches.`);
  marks();
  refresh();
  kick();
}

// ---- Panels from the HUD ----
/** Opens a panel over the island; time keeps running. */
let sideBack: (() => void) | null = null;
let escHeld = false;
function side(open: (back: () => void) => void): void {
  if (!g || !live || halted || panelOpen(sh)) return;
  sel = -1;
  marks();
  const back = () => {
    sideBack = null;
    forgetPanel();
    hidePanel(sh);
    focusStage(sh);
    refresh();
  };
  sideBack = back;
  open(back);
}

// Escape closes a shop, perks or book panel back to the island instead of opening Pause over it.
// Capture phase, so it runs before the shared pause key handler.
window.addEventListener(
  "keydown",
  (e) => {
    if (e.key !== "Escape") return;
    // One held Escape is one action: its repeats must not go on to open Pause over the island.
    const repeat = escHeld && e.repeat;
    if (!repeat && (!sideBack || !live || halted || !panelOpen(sh))) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (repeat) return;
    escHeld = true;
    sideBack?.();
  },
  true,
);
window.addEventListener("keyup", (e) => {
  if (e.key === "Escape") escHeld = false;
});

function openShop(): void {
  side((back) =>
    g &&
    shopPanel(
      sh,
      g,
      (id) => {
        chime(587, 3, 0.05);
        if (id === "land") toast(sh, "New land opened!", 1200);
        drain();
        view?.sync(g!);
        feats();
        persist();
      },
      back,
    ),
  );
}

function openOrders(): void {
  if (g?.mode !== "run") return;
  side((back) =>
    g &&
    ordersPanel(
      sh,
      g,
      (k) => {
        if (!g) return;
        g.seen = Date.now();
        if (deliver(g, k)) drain();
      },
      back,
    ),
  );
}

function openPerks(): void {
  if (g?.mode !== "run") return;
  side((back) =>
    g &&
    perksPanel(
      sh,
      g,
      () => {
        chime(698, 4, 0.06);
        persist();
      },
      back,
    ),
  );
}

function askSail(): void {
  if (!g || g.mode !== "run" || !goalMet(g)) return;
  side((back) => g && sailPanel(sh, g, () => doSail(), back));
}

function doSail(): void {
  if (!g) return;
  // Achievements for the island being left, before sail() replaces it.
  feats();
  const n = sail(g);
  if (!n) return;
  journal.add("sails");
  journal.max("farthest", g.isle.idx + 1);
  track("sail", { island: g.isle.idx + 1, pearls: n });
  sel = -1;
  cursor = -1;
  fx.length = 0;
  thumbs.clear();
  const res = recordIsland();
  showIsle();
  feats();
  persist();
  chime(523, 5, 0.1);
  const def = islandDef(g.isle.idx);
  say(`Sailed to ${def.name}. Goal: ${buildingName(def.goal)}.`);
  // Straight to the perks with the fresh Pearls, then onto the new island.
  // The score was saved; offer the world board here, since Island mode has no game-over card.
  const post = res && online() ? worldBox(sh, { mode, modes: info.modes, score: g.fame, detail: islandDetail() }, res, new Date()) : undefined;
  perksPanel(
    sh,
    g,
    (id) => {
      // The new island already got its start coins; a Head Start bought now still counts for it.
      if (id === "start" && g) g.isle.coins += startCoins(g.perks.start) - startCoins(g.perks.start - 1);
      chime(698, 4, 0.06);
      persist();
    },
    (sideBack = () => {
      sideBack = null;
      forgetPanel();
      hidePanel(sh);
      focusStage(sh);
      toast(sh, `${def.name}: ${def.twist}`, 3200);
      refresh();
    }),
    post,
  );
  const label = sh.panel.querySelector(".gx-kicker");
  if (label) label.textContent = `+${n} Pearls · ${g.pearls} to spend`;
}

/**
 * Orders and festival rewards add Fame between sails. Record it on the board at most every few
 * minutes, so a stream of rewards makes one update (and, with auto-post on, one world post)
 * instead of one per ship; the world board allows a player only so many posts an hour.
 */
const RECORD_GAP = 180_000;
let recordTimer = 0;
/** The Fame total last written to the board; -1 when unknown (a new run, or a save from before this was kept). */
let recordedFame = -1;
/** Writes a waiting Fame update now: the player is leaving the island, closing the tab or hiding it. */
function flushRecord(): void {
  if (!recordTimer) return;
  clearTimeout(recordTimer);
  recordTimer = 0;
  if (live && g?.mode === "run" && g.fame !== recordedFame) recordIsland();
}

function recordSoon(): void {
  if (recordTimer) return;
  const run = g;
  recordTimer = window.setTimeout(() => {
    recordTimer = 0;
    if (g === run && live && g?.mode === "run" && g.fame !== recordedFame) recordIsland();
  }, RECORD_GAP);
}

/** Island mode keeps one scoreboard row that grows with its Fame. */
function recordIsland(): Result | null {
  if (!g || g.mode !== "run" || g.fame <= 0 || stale) return null;
  const res = recordRun(sh, { mode, score: g.fame, detail: islandDetail(), seconds: seconds - counted }, entry, !played);
  counted = seconds;
  played = true;
  recordedFame = g.fame;
  if (res.id) entry = res.id;
  renderPageBoards(GAME, info.modes);
  if (res.posted) void res.posted.then(() => renderPageBoards(GAME, info.modes, true));
  return res;
}

/** Score detail from this run only; the building book keeps the lifetime best. */
function islandDetail(): string {
  return g ? `Island ${g.isle.idx + 1} · ${buildingName(g.found)}` : "";
}

// ---- Run lifecycle ----
function begin(m: Mode, game: Game, date = todayKey()): void {
  runStart(m.id);
  mode = m;
  fx.length = 0;
  recordedFame = -1;
  g = game;
  seconds = 0;
  counted = 0;
  entry = undefined;
  played = false;
  runDate = date;
  start();
  toast(sh, m.id === "daily" ? `Island Rush: ${islandDef(g.isle.idx).name}, five minutes` : "Drag the two Tents together!", 2400);
  persist();
}

function start(): void {
  live = true;
  halted = false;
  sel = -1;
  cursor = -1;
  shownIsle = -1;
  thumbs.clear();
  hidePanel(sh);
  hud.show(true);
  setLive(true);
  showIsle();
  resize();
  focusStage(sh);
  kick();
}

function resume(s: Saved): void {
  mode = info.modes.find((m) => m.id === s.mode) ?? info.modes[0]!;
  runStart(mode.id, { resumed: true });
  fx.length = 0;
  recordedFame = s.recorded ?? -1;
  g = s.g;
  seconds = s.seconds || 0;
  counted = s.counted ?? seconds;
  entry = s.entry;
  played = s.played ?? !!s.entry;
  runDate = s.date;
  start();
  fx.length = 0;
  const away = settleAway(g);
  if (away.coins > 0 && away.seconds < 60) toast(sh, `+${shortCoins(away.coins)} coins while you were away`, 2400);
  else if (away.coins > 0) {
    halted = true;
    awayPanel(sh, away.coins, away.seconds, () => {
      halted = false;
      hidePanel(sh);
      focusStage(sh);
      refresh();
      kick();
    });
  }
}

function play(m: Mode): void {
  if (m.id === "daily") return begin(m, newGame("daily", dailySeed(GAME)));
  const s = savedRun("run");
  const fresh = () => begin(m, newGame("run", randomSeed() || 1));
  if (!s) return fresh();
  showPanel(sh, {
    kicker: `${islandDef(s.g.isle.idx).name} · ${s.g.pearls} Pearls`,
    title: "Start a new island game?",
    body: [h3("Your saved game, its Pearls and its perks will be gone for good.")],
    actions: [
      // Read again: another tab may have saved newer progress while this question was open.
      { label: "Keep my islands", primary: true, onClick: () => resume(savedRun("run") ?? s) },
      { label: "Start over", onClick: fresh },
    ],
  });
}

/** Posts the saved Island score later, for a player who skipped it after sailing. */
function postPanel(cg: Game, back: () => void): void {
  const when = new Date();
  const res: Result = { rank: null, record: false, board: getBoard(GAME, mode.id, when) };
  showPanel(sh, {
    kicker: `${mode.label} · ${islandDef(cg.isle.idx).name}`,
    title: "World board",
    body: [worldBox(sh, { mode, modes: info.modes, score: cg.fame, detail: islandDetail() }, res, when)],
    actions: [{ label: "Back", primary: true, onClick: back }],
  });
}

function h3(text: string): HTMLElement {
  const p = document.createElement("p");
  p.className = "gx-blurb";
  p.textContent = text;
  return p;
}

function finishRush(): void {
  const cg = g;
  if (!cg || !live) return;
  endedAt = performance.now();
  sideBack = null;
  live = false;
  setLive(false);
  hud.show(false);
  sel = -1;
  marks();
  remove(key(mode.id));
  journal.add("rushes");
  feats();
  const score = Math.floor(cg.isle.earned);
  endRun(sh, {
    mode,
    modes: info.modes,
    score,
    seconds,
    detail: `${islandDef(cg.isle.idx).name} · ${buildingName(cg.isle.best)}`,
    title: "Time's up!",
    outcome: "win",
    facts: [
      ["Island", islandDef(cg.isle.idx).name],
      ["Coins earned", shortCoins(cg.isle.earned)],
      ["Best building", buildingName(cg.isle.best)],
      ["Income at the end", `${shortCoins(income(cg, false))}/s`],
    ],
    started: dayOf(runDate),
    onAgain: () => play(mode),
    onMenu: showMenu,
  });
}

function showMenu(): void {
  // The board write first: it updates the row id and counted time that the save must keep.
  flushRecord();
  if (live) persist();
  live = false;
  halted = false;
  setLive(false);
  hud.show(false);
  sel = -1;
  if (!view) {
    showPanel(sh, {
      title: "3D graphics are off",
      body: ["Merge Isle needs WebGL, and this browser could not start it. Try another browser, or turn on hardware acceleration."],
      actions: [{ label: "Try again", primary: true, onClick: () => location.reload() }],
    });
    return;
  }
  if (!g) {
    // A quiet island behind the menu.
    g = newGame("run", 7);
    g.isle.plots = g.isle.plots.map((n, p) => (isOpen(g!.isle, p) ? [3, 1, 2, 4, 1, 5, 2, 0, 6, 3, 1, 2][p % 12]! : n));
    fx.length = 0;
  }
  showIsle();
  marks();
  journal.sync();
  menu(sh, {
    blurb: "A cosy merge-and-idle island builder. Drag two matching buildings together to make a bigger one: Tents become Huts, Huts become Cabins, all the way to Palaces and endless Wonders. Every building earns coins, even while you are away. Reach each island's goal, sail on for Pearls, and buy perks that last forever.",
    modes: info.modes,
    best: (m) => best(GAME, m.id),
    onPlay: play,
    saved: (m) => {
      const s = savedRun(m.id);
      if (!s) return null;
      return m.id === "daily" ? `${Math.max(0, Math.ceil((RUSH_SECONDS - s.g.isle.time) / 60))} min left · ${shortCoins(s.g.isle.earned)} coins` : `${islandDef(s.g.isle.idx).name} · ${s.g.pearls} Pearls · ${shortCoins(s.g.isle.coins)} coins`;
    },
    onResume: (m) => {
      const s = savedRun(m.id);
      if (s) resume(s);
      else play(m);
    },
    extra: [
      { label: "Building book", sub: `${Math.min(bookFound(), NAMED)} of ${NAMED} found`, onClick: () => bookPanel(sh, bookFound(), thumb, showMenu, runMastery()) },
      { label: "How to play", onClick: () => howPanel(sh, showMenu) },
      { label: "Achievements", sub: `${journal.earned}/${journal.feats.length}`, onClick: () => journal.panel(sh, showMenu) },
    ],
  });
  kick();
}

function showPause(): void {
  const cg = g;
  if (!cg || !live) return;
  halted = true;
  sideBack = null;
  forgetPanel();
  sel = -1;
  marks();
  persist();
  const back = () => {
    halted = false;
    hidePanel(sh);
    focusStage(sh);
    refresh();
    kick();
  };
  const pause = () =>
    showPanel(sh, {
      kicker: `${mode.label} · ${islandDef(cg.isle.idx).name}`,
      title: "Paused",
      actions: [
        { label: "Resume", primary: true, onClick: back },
        { label: "Building book", onClick: () => bookPanel(sh, bookFound(), thumb, pause, runMastery()) },
        { label: "How to play", onClick: () => howPanel(sh, pause) },
        { label: "Achievements", onClick: () => journal.panel(sh, pause) },
        ...(cg.mode === "run" && cg.fame > 0 && online() ? [{ label: "World board", sub: `Post your ${cg.fame} Fame`, onClick: () => postPanel(cg, pause) }] : []),
        { label: "Menu", sub: cg.mode === "run" ? "Your islands keep earning while you are away" : "Your rush is saved", onClick: () => showMenu() },
      ],
    });
  pause();
}

const setLive = bindPause(sh, () => {
  if (!g || !live || halted) return;
  showPause();
});

onLeave(() => {
  persist();
  // The rush clock stops while the page is hidden; island time is paid as away earnings on return.
  if (live && !halted && g?.mode === "daily") showPause();
});

document.addEventListener("visibilitychange", () => {
  if (!g || !live) return;
  if (document.hidden) {
    flushRecord();
    persist();
    return;
  }
  const away = settleAway(g);
  if (away.coins > 0) {
    toast(sh, `+${shortCoins(away.coins)} coins while you were away`, 2400);
    refresh();
  }
  kick();
});
window.addEventListener("pagehide", () => {
  flushRecord();
  persist();
});

// Another tab saved this island: its copy is newer, so this one stops and never writes over it.
window.addEventListener("storage", (e) => {
  if (stale || !g || !live || !e.key?.endsWith(`:${key(mode.id)}`)) return;
  stale = true;
  halted = true;
  sel = -1;
  marks();
  showPanel(sh, {
    kicker: "Merge Isle",
    title: "Playing in another tab",
    body: [h("p", { class: "gx-blurb" }, "This island was saved from another tab or window. Reload to continue with the newest progress.")],
    actions: [{ label: "Reload", primary: true, onClick: () => location.reload() }],
  });
});

setInterval(() => {
  if (!live || document.hidden || !g) return;
  if (!halted) seconds++;
  // A sleeping computer leaves the page visible but stops the clock: pay that gap like time away.
  if (Date.now() - g.seen > 5000) {
    const away = settleAway(g);
    if (away.coins > 0) toast(sh, `+${shortCoins(away.coins)} coins while you were away`, 2400);
  }
  g.seen = Date.now();
  if (seconds % 5 === 0) persist();
}, 1000);

// ---- Pointer: tap to pick up and put down, or drag ----
let downPlot = -1;
let downAt: [number, number] | null = null;
let dragging = false;
pointer(sh.canvas, {
  down: (x, y) => {
    downAt = null;
    if (!view || !g || !playing()) return;
    if (view.hitsGull(x, y)) {
      doGull();
      return;
    }
    downAt = [x, y];
    downPlot = view.pick(x, y);
    dragging = false;
  },
  move: (x, y) => {
    if (!view || !g || !downAt || !playing()) return;
    if (!dragging) {
      if (Math.hypot(x - downAt[0], y - downAt[1]) < 9) return;
      if (downPlot < 0 || !g.isle.plots[downPlot] || !isOpen(g.isle, downPlot)) return;
      dragging = true;
      sel = downPlot;
      marks();
      refresh();
    }
    view.drag(x, y);
    kick();
  },
  up: (x, y) => {
    const was = downAt;
    downAt = null;
    if (!view || !g || !was || !playing()) return;
    if (dragging) {
      dragging = false;
      const to = view.drag(x, y);
      view.drag(null);
      const from = sel;
      sel = -1;
      if (to >= 0 && to !== from) doMove(from, to);
      marks();
      refresh();
      kick();
      return;
    }
    usePlot(view.pick(x, y), true);
  },
  cancel: () => {
    downAt = null;
    if (dragging) {
      dragging = false;
      view?.drag(null);
      sel = -1;
      marks();
    }
  },
});

// ---- Keyboard ----
/** The open plot nearest the cursor in a screen direction, so arrows match what the player sees. */
function step(dx: number, dy: number): void {
  if (!g || !view) return;
  const open = g.isle.plots.flatMap((_, p) => (isOpen(g!.isle, p) ? [p] : []));
  if (!open.length) return;
  if (cursor < 0 || !open.includes(cursor)) {
    cursor = sel >= 0 ? sel : open[0]!;
  } else {
    const a = view.floor(cursor);
    let bestP = -1;
    let bestScore = Infinity;
    for (const p of open) {
      if (p === cursor) continue;
      const b = view.floor(p);
      const vx = b.x - a.x;
      const vy = b.y - a.y;
      const along = vx * dx + vy * dy;
      if (along <= 4) continue;
      const across = Math.abs(vx * dy - vy * dx);
      const score = along + across * 2.5;
      if (score < bestScore) {
        bestScore = score;
        bestP = p;
      }
    }
    if (bestP >= 0) cursor = bestP;
  }
  const lv = g.isle.plots[cursor] ?? 0;
  const at = view.cell(cursor);
  const what = lv ? `${buildingName(lv)}${sel >= 0 && matches(sel).includes(cursor) ? ", a match" : ""}` : "Empty plot";
  say(`${what}, row ${at.row}, column ${at.col}`);
  marks();
  kick();
}

window.addEventListener("keydown", (e) => {
  // G (gull) and O (orders) work even with a game button focused (HUD or top bar): the arrival lines tell players to press them.
  const t = e.target;
  const hudKey = (e.code === "KeyG" || e.code === "KeyO") && t instanceof HTMLButtonElement && !!t.closest('.gx[data-game="merge-isle"]');
  if (e.metaKey || e.ctrlKey || e.altKey || !g || !live || halted || panelOpen(sh) || (forControl(e) && !hudKey)) return;
  const c = e.code;
  const dirs: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1], KeyA: [-1, 0], KeyD: [1, 0], KeyW: [0, -1] };
  const d = dirs[c];
  if (d) {
    e.preventDefault();
    step(d[0], d[1]);
    return;
  }
  if (c === "Enter" || c === "NumpadEnter" || c === "Space") {
    e.preventDefault();
    if (e.repeat) return;
    if (cursor < 0) step(0, 0);
    else usePlot(cursor, true);
    return;
  }
  if (e.repeat) return;
  if (c === "KeyB") {
    e.preventDefault();
    doBuild();
  } else if (c === "KeyU") {
    e.preventDefault();
    openShop();
  } else if (c === "KeyG") {
    e.preventDefault();
    doGull();
  } else if (c === "KeyS" && g.mode === "run" && goalMet(g)) {
    e.preventDefault();
    askSail();
  } else if (c === "KeyO") {
    e.preventDefault();
    openOrders();
  } else if (c === "KeyK") {
    e.preventDefault();
    openPerks();
  } else if (c === "KeyT" && cursor >= 0 && g.isle.plots[cursor]) {
    // T taps the building under the cursor for bonus coins.
    e.preventDefault();
    tap(g, cursor);
    drain();
  }
});

for (const type of ["keydown", "keyup"] as const) {
  window.addEventListener(
    type,
    (e) => {
      if ((e.code === "Space" || e.code === "Enter") && performance.now() - endedAt < 1200) {
        e.preventDefault();
        e.stopPropagation();
      }
    },
    true,
  );
}

// ---- Start ----
renderPageBoards(GAME, info.modes);
boot(sh, showMenu);
