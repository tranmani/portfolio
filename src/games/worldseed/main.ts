import { gameBySlug } from "../catalog";
import { Loop, onLeave } from "../core/loop";
import { Rand, dailySeed, dailyStillOpen, dayOf, randomSeed, todayKey } from "../core/rng";
import { load, save, remove, buzz } from "../core/store";
import { tone, chime, noise } from "../core/audio";
import { best } from "../core/scores";
import { forControl, pointer } from "../core/input";
import { shell, boot, menu, showPanel, hidePanel, panelOpen, bindPause, endRun, renderPageBoards, toast, focusStage, type EndOpts, type Mode } from "../core/ui";
import { GARDENERS, VOYAGE, biomeDef, cardDef, gardenerDef, targets, wildDef, type GardenerId } from "./content";
import { canPlay, costOf, endSeason, fxQueue, gainIf, play as playCard, seasonYield, spots } from "./rules";
import { DAILY_WORLDS, goEndless, lastWorld, newVoyage, resetFx, settle, stageName, type Setup } from "./voyage";
import type { Voyage } from "./state";
import { View } from "./view3d";
import { Overlay } from "./overlay";
import { Hud } from "./hud";
import { journal } from "./feats";
import { bloomOpen, fullVault, obsNow, observatoryPanel, openNextBloom, payStarlight, starlight, vaultNow, vaultPanel } from "./meta";
import { bagPanel, bloomPanel, gardenerPanel, howPanel, stepPanel, wondersPanel } from "./panels";

/**
 * Worldseed: a calm planet-gardening roguelite. Each world is a small bare
 * planet; seed cards grow life in steps from lichen to forests and reefs,
 * neighbours feed each other, and every season the living tiles yield Life
 * toward the world's target. Nine worlds make a voyage, then the Endless.
 * Starlight from every voyage buys permanent upgrades and new seeds; wins open
 * gardeners and ten Bloom levels. Rules live in rules.ts and voyage.ts, the 3D
 * planet in view3d.ts, the hand and bars in hud.ts.
 */
const info = gameBySlug("worldseed");
const sh = shell();
const GAME = info.slug;

interface Saved {
  v: Voyage;
  mode: string;
  date: string;
  seconds: number;
}

let mode: Mode = info.modes[0]!;
let v: Voyage | null = null;
let live = false;
let runDate = todayKey();
let seconds = 0;
let endedAt = -1e9;
/** Seconds since the world bloomed or failed; -1 while it is being played. */
let settleT = -1;
/** Selected hand card, or -1. */
let sel = -1;
/** Tile the keyboard or mouse points at, or -1. */
let focus = -1;
/** Lit tiles for the selected card, best first, and what each adds. */
let order: number[] = [];
let gains: Map<number, number> | null = null;
/** Snapshots for Undo; cleared when the season ends or a card draws at random. */
let undo: string[] = [];
let shownSeed = -1;

const key = (id: string) => `save:${GAME}:${id}`;

// ---- View ----
let view: View | null = null;
try {
  view = new View(sh.canvas);
} catch {
  view = null;
}
const overlay = new Overlay(sh.stage, sh.overlay);
const hud = new Hud(sh.stage, sh.overlay, {
  pick: (k) => {
    pickCard(k);
    // A keyboard player who picked from the hand chooses the tile next, so the planet takes focus.
    if (sel >= 0 && order.length) sh.canvas.focus({ preventScroll: true });
  },
  end: () => {
    finishSeason();
    // Number keys pick cards; they are ignored while a button holds focus, so hand focus to the planet.
    if (playing() && hud.bottom.contains(document.activeElement)) sh.canvas.focus({ preventScroll: true });
  },
  undo: () => undoPlay(),
  bag: () => sidePanel((back) => v && bagPanel(sh, v, back)),
  wonders: () => sidePanel((back) => v && wondersPanel(sh, v, back)),
});
let ratioCap = Math.min(2, window.devicePixelRatio || 1);
sh.canvas.tabIndex = -1;
sh.canvas.setAttribute("aria-label", "Planet. Arrow keys or Q and E choose a lit tile, Enter plants.");
// Panels cover the HUD: its buttons leave the tab order while one is open.
new MutationObserver(() => {
  const covered = panelOpen(sh);
  hud.top.inert = covered;
  hud.bottom.inert = covered;
  if (!covered) kick();
}).observe(sh.overlay, { attributes: true, attributeFilter: ["hidden"] });

function resize(): void {
  const r = sh.stage.getBoundingClientRect();
  const w = Math.max(1, Math.round(r.width));
  const hh = Math.max(1, Math.round(r.height));
  const { top, bottom } = hud.heights();
  view?.resize(w, hh, Math.min(ratioCap, window.devicePixelRatio || 1), top, bottom);
  overlay.resize(w, hh, Math.min(2, window.devicePixelRatio || 1));
  kick();
}
new ResizeObserver(resize).observe(sh.stage);
new ResizeObserver(resize).observe(hud.bottom);

let lost = false;
sh.canvas.addEventListener("webglcontextlost", (e) => {
  e.preventDefault();
  lost = true;
});
sh.canvas.addEventListener("webglcontextrestored", () => {
  lost = false;
  if (v?.world) {
    shownSeed = -1;
    showWorld();
  }
  kick();
});

const playing = () => !!v && live && !panelOpen(sh) && v.step === "world" && !!v.world && !v.world.bloomed && !v.world.failed;

let last = performance.now();
const loop = new Loop(
  (dt) => {
    if (settleT >= 0 && !panelOpen(sh)) {
      settleT += dt;
      if (settleT > 1.5) afterWorld();
    }
  },
  () => {
    const now = performance.now();
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (!view || lost) return false;
    const moving = view.render(dt);
    const pops = overlay.draw(dt, view, v?.world ?? null, gains, focus);
    // Behind a panel one frame is enough; closing the panel wakes the loop again.
    if (panelOpen(sh)) return false;
    return moving || pops || settleT >= 0;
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

// The planet is silent to screen readers, so the state is also read out here.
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
  if (!v || !live) return;
  save(key(mode.id), { v, mode: mode.id, date: runDate, seconds } satisfies Saved);
  save(`last:${GAME}`, mode.id);
}

function savedRun(id: string): Saved | null {
  const s = load<Saved | null>(key(id), null);
  const sv = s?.v;
  if (!s || !sv || sv.v !== 1 || !Array.isArray(sv.bag) || !Array.isArray(sv.hand) || typeof sv.stage !== "number" || !GARDENERS.some((g) => g.id === sv.gardener)) return null;
  if (sv.step === "world" && !sv.world) return null;
  if (s.mode === "daily" && !dailyStillOpen(s.date)) return null;
  return s;
}

// ---- Drawing the state ----
function showWorld(): void {
  const w = v?.world;
  if (!w || !view) return;
  if (w.seed !== shownSeed) {
    shownSeed = w.seed;
    view.setWorld(w);
    overlay.clear();
  }
  view.sync(w);
  refresh();
}

function refresh(): void {
  if (!v?.world) return;
  hud.update(v, sel, undo.length > 0, settleT >= 0 || !live);
  const w = v.world;
  if (view) {
    const c = sel >= 0 ? v.bag[v.hand[sel]!] : undefined;
    view.setMarks(w, c && targets(c.id) ? order : [], gains, focus);
  }
  resize();
}

function clearPick(): void {
  sel = -1;
  focus = -1;
  order = [];
  gains = null;
}

function describeTile(i: number): string {
  const w = v?.world;
  if (!w) return "";
  const p = w.life[i];
  const ground = w.terrain[i]!;
  const life = p ? `${cardDef(p.id).name}${p.plus ? "+" : ""}${p.blight ? ", blighted" : ""}` : "bare";
  const m = w.meteors.find((x) => x.cell === i);
  return `${ground[0]!.toUpperCase()}${ground.slice(1)}, ${life}${m ? `, meteor in ${m.in}` : ""}`;
}

// ---- Playing cards ----
function pickCard(k: number): void {
  if (!v || !playing()) return;
  if (k === sel) {
    // A second tap plays a card that needs no tile, and puts a tile card down.
    const c = v.bag[v.hand[k]!]!;
    if (!targets(c.id)) doPlay(k, -1);
    else {
      clearPick();
      refresh();
    }
    return;
  }
  const idx = v.hand[k];
  if (idx === undefined) return;
  const c = v.bag[idx]!;
  if (costOf(v, c) > v.sun) {
    toast(sh, `${cardDef(c.id).name} needs ${costOf(v, c)} sun`, 1400);
    return;
  }
  sel = k;
  if (targets(c.id)) {
    const s = spots(v, c);
    if (!s.length) {
      clearPick();
      toast(sh, `No place for ${cardDef(c.id).name} yet`, 1400);
      refresh();
      return;
    }
    gains = new Map(s.map((i) => [i, gainIf(v!, c, i)]));
    const seen = view ? new Set(view.facing(s)) : new Set<number>();
    order = s.slice().sort((a, b) => gains!.get(b)! - gains!.get(a)! || Number(seen.has(b)) - Number(seen.has(a)));
    focus = order.find((i) => seen.has(i)) ?? order[0]!;
    // Every lit tile is on the far side: turn the planet so Enter never plants out of sight.
    if (!seen.has(focus)) view?.focusOn(focus);
    // Enter plants on the focused tile, so name that one and its own yield.
    say(`${cardDef(c.id).name} picked. ${s.length} places. ${describeTile(focus)}: adds ${gains.get(focus)} Life a season. Best adds ${gains.get(order[0]!)}.`);
  } else {
    order = [];
    gains = null;
    focus = -1;
    say(`${cardDef(c.id).name} picked. Press Enter or tap it again to play.`);
  }
  tone(700, 0.05, { type: "triangle", vol: 0.08 });
  refresh();
}

/** Cards whose result is random cannot be undone, or Undo would reroll the draw. */
const random = (id: string, plus: boolean) => id === "sprout" || id === "seedwind" || (id === "compost" && plus);

function doPlay(k: number, i: number): void {
  if (!v || !playing()) return;
  const c = v.bag[v.hand[k]!];
  if (!c || !canPlay(v, c, i) || costOf(v, c) > v.sun) return;
  const snap = JSON.stringify(v);
  if (!playCard(v, k, i)) return;
  if (random(c.id, c.plus)) undo = [];
  else undo.push(snap);
  if (undo.length > 20) undo.shift();
  clearPick();
  drain();
  showWorld();
  persist();
  const w = v.world!;
  say(`${cardDef(c.id).name} played${i >= 0 ? ` on ${describeTile(i)}` : ""}. ${v.sun} sun left. Next season adds about ${seasonYield(v, w).total} Life.`);
  if (i >= 0) view?.focusOn(i);
  kick();
}


function undoPlay(): void {
  if (!v || !playing() || !undo.length) return;
  const snap = undo.pop()!;
  try {
    v = JSON.parse(snap) as Voyage;
  } catch {
    return;
  }
  clearPick();
  shownSeed = -1;
  fxQueue.length = 0;
  showWorld();
  persist();
  say("Undone.");
  tone(400, 0.06, { type: "triangle", vol: 0.08 });
}

function finishSeason(): void {
  if (!v || !playing()) return;
  const w = v.world!;
  // Compost adds Life during the season, before End season is pressed.
  const before = w.startTotal ?? w.total;
  clearPick();
  undo = [];
  endSeason(v);
  drain();
  showWorld();
  persist();
  const got = w.total - before;
  if (got > 0) journal.add("life", got);
  if (w.bloomed) {
    settleT = 0;
    say(`The world blooms with ${w.total} Life.`);
  } else if (w.failed) {
    settleT = 0;
    say(`The seasons ran out at ${w.total} of ${w.target} Life.`);
  } else {
    say(`+${got} Life. Season ${w.season} of ${w.seasons}. ${w.total} of ${w.target}.`);
  }
  refresh();
  kick();
}

/** Turns queued rule effects into flashes, rising numbers and sounds. */
function drain(): void {
  const w = v?.world;
  let lag = 0;
  let yields = 0;
  for (const f of fxQueue) {
    if (w && view) view.fx(f, w);
    switch (f.k) {
      case "yield":
        overlay.pop(f.cell, `+${f.v}`, "#c8ff8a", Math.min(0.6, lag));
        lag += 0.02;
        yields++;
        break;
      case "life":
        overlay.pop(f.cell, `+${f.v}`, "#ffe27a");
        break;
      case "plant":
      case "sow":
        tone(520, 0.07, { type: "sine", vol: 0.1, vary: 0.06 });
        break;
      case "grow":
        tone(660, 0.09, { type: "triangle", vol: 0.1, to: 880 });
        break;
      case "terrain":
        noise(0.12, 0.08, 1400);
        break;
      case "impact":
        noise(0.5, 0.3, 500);
        buzz(60);
        break;
      case "warn":
        tone(300, 0.2, { type: "square", vol: 0.05, to: 240 });
        break;
      case "frost":
      case "drought":
      case "blight":
        tone(220, 0.18, { type: "sawtooth", vol: 0.05, to: 160 });
        break;
      case "bloom":
        chime(523, 5, 0.09);
        break;
      case "fail":
        tone(260, 0.6, { type: "triangle", vol: 0.12, to: 130 });
        break;
      default:
        break;
    }
  }
  if (yields) chime(660, 2, 0.05);
  fxQueue.length = 0;
}

// ---- Between worlds ----
function afterWorld(): void {
  if (!v) return;
  settleT = -1;
  const w = v.world!;
  const bloomed = w.bloomed;
  const dust = v.dust;
  settle(v);
  if (bloomed) {
    toast(sh, `${w.wild ? wildDef(w.wild).name : biomeDef(w.biome).name} bloomed · +${v.dust - dust} Stardust`, 2200);
    journal.add("worlds");
    // The win counts when the last world blooms, even if a Wonder choice comes before the victory panel.
    if (!v.endless && v.bloomed === lastWorld(v)) countWin();
  }
  feats();
  enterStep();
}

function countWin(): void {
  if (!v) return;
  if (v.mode === "daily") return;
  journal.add("wins");
  journal.add(`win:${v.gardener}`);
  const top = openNextBloom(v.bloomLv);
  if (top) toast(sh, `Bloom level ${top} is open`, 2600);
}

function feats(): void {
  if (!v) return;
  journal.check(sh, {
    v,
    bloomed: v.bloomed,
    won: v.bloomed >= lastWorld(v),
    daily: v.mode === "daily",
    gardenerWins: (g) => journal.stat(`win:${g}`),
  });
}

/** Shows whatever the voyage is waiting for: the planet or a choice. */
function enterStep(): void {
  if (!v || !live) return;
  persist();
  if (v.step === "world") {
    hidePanel(sh);
    hud.show(true);
    clearPick();
    const fresh = v.world!.seed !== shownSeed;
    // Coming back from Pause keeps this season's Undo history.
    if (fresh) undo = [];
    showWorld();
    if (fresh) {
      const w = v.world!;
      const name = w.wild ? wildDef(w.wild).name : biomeDef(w.biome).name;
      toast(sh, `${stageName(v)} · ${name} · ${w.target} Life in ${w.seasons} seasons`, 2600);
      say(`${stageName(v)}, ${name}. Gather ${w.target} Life in ${w.seasons} seasons.`);
    }
    kick();
    return;
  }
  if (v.step === "lost") {
    finish();
    return;
  }
  if (v.step === "won") {
    wonPanel();
    return;
  }
  stepPanel(sh, v, enterStep);
}

function wonPanel(): void {
  if (!v) return;
  const cv = v;
  const daily = cv.mode === "daily";
  showPanel(sh, {
    kicker: `${cv.score.toLocaleString()} points`,
    title: daily ? "Daily complete" : "Voyage complete",
    body: [h3(daily ? `All ${DAILY_WORLDS} worlds bloomed.` : `All ${VOYAGE} worlds bloomed. Past the last chart the Endless goes on: bigger targets, more Wonders, no end. Your score keeps counting.`)],
    actions: daily
      ? [{ label: "See the result", primary: true, onClick: () => finish() }]
      : [
          { label: "Sail into the Endless", primary: true, onClick: () => (goEndless(cv), enterStep()) },
          { label: "Finish the voyage", sub: "Bank your score and Starlight", onClick: () => finish() },
        ],
  });
}

function h3(text: string): HTMLElement {
  const p = document.createElement("p");
  p.className = "gx-blurb";
  p.textContent = text;
  return p;
}

/** Opens a side panel (bag, Wonders) from the HUD and comes back to the planet. */
function sidePanel(open: (back: () => void) => void): void {
  if (!v || !live || panelOpen(sh)) return;
  open(() => {
    hidePanel(sh);
    refresh();
  });
}

// ---- Run lifecycle ----
function begin(m: Mode, s: Setup): void {
  mode = m;
  resetFx();
  v = newVoyage(s);
  seconds = 0;
  runDate = todayKey();
  live = true;
  settleT = -1;
  shownSeed = -1;
  setLive(true);
  focusStage(sh);
  if (s.mode === "daily") toast(sh, `Daily: ${gardenerDef(s.gardener).name}, ${DAILY_WORLDS} worlds`, 2400);
  enterStep();
}

function resume(s: Saved): void {
  mode = info.modes.find((m) => m.id === s.mode) ?? info.modes[0]!;
  resetFx();
  v = s.v;
  seconds = s.seconds || 0;
  runDate = s.date;
  live = true;
  shownSeed = -1;
  settleT = -1;
  setLive(true);
  focusStage(sh);
  const w = v.world;
  // A world saved after it bloomed or failed settles now.
  if (v.step === "world" && w && (w.bloomed || w.failed)) {
    hidePanel(sh);
    showWorld();
    hud.show(true);
    settleT = 1.4;
    kick();
    return;
  }
  enterStep();
}

function play(m: Mode): void {
  if (m.id === "daily") {
    const seed = dailySeed(GAME);
    const g = new Rand(seed ^ 0x5eed).pick(GARDENERS).id;
    begin(m, { mode: m.id, seed, gardener: g, bloomLv: 0, obs: {}, vault: fullVault() });
    return;
  }
  const start = (g: GardenerId, lv: number) => begin(m, { mode: m.id, seed: randomSeed() || 1, gardener: g, bloomLv: lv, obs: obsNow(), vault: vaultNow() });
  const pickGardener = () =>
    gardenerPanel(
      sh,
      (g) => {
        const open = bloomOpen();
        if (open === 0) start(g, 0);
        else bloomPanel(sh, open, (lv) => start(g, lv), pickGardener);
      },
      showMenu,
    );
  pickGardener();
}

function result(won: boolean, paid: number): Omit<EndOpts, "onAgain" | "onMenu"> {
  const cv = v!;
  const g = gardenerDef(cv.gardener).name;
  const where = cv.endless ? `Endless · ${cv.bloomed} worlds` : `${cv.bloomed} of ${lastWorld(cv)} worlds`;
  return {
    mode,
    modes: info.modes,
    score: Math.round(cv.score),
    seconds,
    detail: `${g} · ${cv.bloomed} worlds${cv.bloomLv ? ` · B${cv.bloomLv}` : ""}`,
    title: won ? (cv.endless ? `Endless voyage · ${cv.bloomed} worlds` : "Every world in bloom") : `Voyage over · ${stageName(cv)}`,
    facts: [
      ["Gardener", g],
      ["Worlds bloomed", where],
      ["Wonders", String(cv.wonders.length)],
      ["Bag", `${cv.bag.length} cards`],
      ["Biggest forest", String(cv.best.forest)],
      ["Best season", `${cv.best.season} Life`],
      ["Bloom level", String(cv.bloomLv)],
      ...(paid > 0 ? [["Starlight earned", `+${paid} (${starlight()} to spend)`] as [string, string]] : []),
    ],
    started: mode.id === "daily" ? dayOf(runDate) : undefined,
  };
}

function finish(): void {
  const cv = v;
  if (!cv || !live) return;
  endedAt = performance.now();
  live = false;
  setLive(false);
  hud.show(false);
  remove(key(mode.id));
  const won = cv.bloomed >= lastWorld(cv);
  const paid = payStarlight(cv.seed, cv.bloomed, won, cv.bloomLv, cv.mode === "daily");
  journal.add("runs");
  journal.max("bestWorlds", cv.bloomed);
  feats();
  endRun(sh, { ...result(won, paid), onAgain: () => play(mode), onMenu: showMenu });
}

function showMenu(): void {
  live = false;
  setLive(false);
  hud.show(false);
  settleT = -1;
  if (!view) {
    showPanel(sh, {
      title: "3D graphics are off",
      body: ["Worldseed needs WebGL, and this browser could not start it. Try another browser, or turn on hardware acceleration."],
      actions: [{ label: "Try again", primary: true, onClick: () => location.reload() }],
    });
    return;
  }
  if (!v) {
    // A quiet planet behind the menu.
    v = newVoyage({ mode: "run", seed: 7, gardener: "wren", bloomLv: 0, obs: {}, vault: [] });
    fxQueue.length = 0;
  }
  if (v.world) {
    showWorld();
    view.rotateBy(30, 0, true);
  }
  journal.sync();
  menu(sh, {
    blurb: "A calm planet-gardening roguelite. Grow life on bare little worlds with seed cards: lichen to moss to forests, algae to reefs. Neighbours feed each other, the seasons bring frost and meteors, and nine worlds make a voyage. Then the Endless.",
    modes: info.modes,
    best: (m) => best(GAME, m.id),
    onPlay: play,
    saved: (m) => {
      const s = savedRun(m.id);
      return s ? `${gardenerDef(s.v.gardener).name} · ${stageName(s.v)} · ${Math.round(s.v.score).toLocaleString()} points` : null;
    },
    onResume: (m) => {
      const s = savedRun(m.id);
      if (s) resume(s);
      else play(m);
    },
    extra: [
      { label: "Observatory", sub: `${starlight()} Starlight · permanent upgrades`, onClick: () => observatoryPanel(sh, showMenu) },
      { label: "Seed Vault", sub: "New seeds for every voyage", onClick: () => vaultPanel(sh, showMenu) },
      { label: "How to play", onClick: () => howPanel(sh, showMenu) },
      { label: "Achievements", sub: `${journal.earned}/${journal.feats.length} · Bloom ${bloomOpen()} open`, onClick: () => journal.panel(sh, showMenu) },
    ],
  });
  kick();
}

const setLive = bindPause(sh, () => {
  if (!v || !live || (panelOpen(sh) && v.step === "world")) return;
  const cv = v;
  const back = () => {
    hidePanel(sh);
    enterStep();
    refresh();
  };
  const pause = () =>
    showPanel(sh, {
      kicker: `${mode.label} · ${stageName(cv)} · ${gardenerDef(cv.gardener).name}`,
      title: "Paused",
      actions: [
        { label: "Resume", primary: true, onClick: back },
        { label: "Bag", sub: `${cv.bag.length} cards`, onClick: () => bagPanel(sh, cv, pause) },
        { label: "Wonders", sub: String(cv.wonders.length), onClick: () => wondersPanel(sh, cv, pause) },
        { label: "How to play", onClick: () => howPanel(sh, pause) },
        { label: "New Game", sub: "Overwrites the saved voyage", onClick: () => { live = false; play(mode); } },
        { label: "Menu", sub: "Your voyage is saved", onClick: () => showMenu() },
      ],
    });
  pause();
});

onLeave(() => {
  if (playing() && !panelOpen(sh)) sh.pause.click();
});

setInterval(() => {
  if (live && !document.hidden && !panelOpen(sh) && v) {
    seconds++;
    v.seconds = seconds;
  }
}, 1000);

// ---- Pointer: tap a tile, drag to turn, pinch or wheel to zoom ----
const touches = new Map<number, [number, number]>();
let pinchD = 0;
let pinching = false;
const spread = () => {
  const [a, b] = [...touches.values()];
  return a && b ? Math.hypot(a[0] - b[0], a[1] - b[1]) : 0;
};
sh.canvas.addEventListener("pointerdown", (e) => {
  touches.set(e.pointerId, [e.clientX, e.clientY]);
  if (touches.size === 2) {
    pinching = true;
    pinchD = spread();
  }
});
sh.canvas.addEventListener("pointermove", (e) => {
  if (!touches.has(e.pointerId)) return;
  touches.set(e.pointerId, [e.clientX, e.clientY]);
  if (pinching && touches.size === 2 && view) {
    const d = spread();
    if (pinchD > 0 && d > 0) view.zoomBy(d / pinchD);
    pinchD = d;
    kick();
  }
});
for (const t of ["pointerup", "pointercancel"] as const) {
  sh.canvas.addEventListener(t, (e) => {
    touches.delete(e.pointerId);
    if (touches.size === 0) window.setTimeout(() => (pinching = touches.size > 0 ? pinching : false), 0);
  });
}
sh.canvas.addEventListener(
  "wheel",
  (e) => {
    if (!view || !v?.world) return;
    e.preventDefault();
    view.zoomBy(Math.exp(-e.deltaY * 0.0015));
    kick();
  },
  { passive: false },
);

let downAt: [number, number] | null = null;
let lastAt: [number, number] = [0, 0];
let dragged = false;
let lastMove = 0;
let vel: [number, number] = [0, 0];
pointer(sh.canvas, {
  down: (x, y) => {
    downAt = [x, y];
    lastAt = [x, y];
    dragged = false;
    vel = [0, 0];
    view?.stopSpin();
  },
  move: (x, y, e) => {
    if (!view) return;
    if (!downAt) {
      // A mouse hovering over a lit tile shows its number large.
      if (e.pointerType === "mouse" && gains) {
        const t = view.pick(x, y);
        if (t >= 0 && gains.has(t) && t !== focus) {
          focus = t;
          refresh();
        }
      }
      return;
    }
    if (pinching) return;
    if (!dragged && Math.hypot(x - downAt[0], y - downAt[1]) > 8) dragged = true;
    if (dragged) {
      const dx = x - lastAt[0];
      const dy = y - lastAt[1];
      view.rotateBy(dx, dy);
      vel = [dx, dy];
      lastMove = performance.now();
      kick();
    }
    lastAt = [x, y];
  },
  up: (x, y) => {
    const was = downAt;
    downAt = null;
    if (!view || !was || pinching) return;
    if (dragged) {
      if (performance.now() - lastMove < 80) view.rotateBy(vel[0] * 0.5, vel[1] * 0.5, true);
      kick();
      return;
    }
    tapTile(view.pick(x, y));
  },
  cancel: () => {
    downAt = null;
  },
});

function tapTile(t: number): void {
  if (!v || !playing() || t < 0) return;
  if (sel >= 0 && gains?.has(t)) {
    doPlay(sel, t);
    return;
  }
  if (sel >= 0) {
    toast(sh, "That card cannot grow there. Lit tiles show where it can.", 1600);
    return;
  }
  focus = -1;
  toast(sh, describeTile(t), 1600);
}

// ---- Keyboard ----
window.addEventListener("keydown", (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey || !v || !live || panelOpen(sh) || forControl(e)) return;
  const c = e.code;
  const digit = /^(?:Digit|Numpad)([1-9])$/.exec(c);
  if (digit) {
    e.preventDefault();
    // A held key would pick, then play, a card that needs no tile.
    if (!e.repeat) pickCard(Number(digit[1]) - 1);
    return;
  }
  if (c === "Space") {
    e.preventDefault();
    if (!e.repeat) finishSeason();
    return;
  }
  if (c === "Enter" || c === "NumpadEnter") {
    if (sel < 0 || e.repeat) return;
    e.preventDefault();
    const card = v.bag[v.hand[sel]!];
    if (card && !targets(card.id)) doPlay(sel, -1);
    else if (focus >= 0) {
      // WASD may have turned the chosen tile out of sight: show it first, plant on the next Enter.
      if (view && !view.facing([focus]).length) {
        view.focusOn(focus);
        kick();
        say(`Turned to ${describeTile(focus)}. Press Enter to plant.`);
        return;
      }
      doPlay(sel, focus);
    }
    return;
  }
  if (c === "KeyU" || c === "KeyZ") {
    e.preventDefault();
    undoPlay();
    return;
  }
  if (c === "KeyB") {
    e.preventDefault();
    sidePanel((back) => v && bagPanel(sh, v, back));
    return;
  }
  if (c === "Equal" || c === "NumpadAdd" || c === "Minus" || c === "NumpadSubtract") {
    e.preventDefault();
    view?.zoomBy(c === "Equal" || c === "NumpadAdd" ? 1.15 : 1 / 1.15);
    kick();
    return;
  }
  const step = c === "ArrowRight" || c === "KeyE" || c === "ArrowDown" ? 1 : c === "ArrowLeft" || c === "KeyQ" || c === "ArrowUp" ? -1 : 0;
  if (!step) {
    // WASD turns the planet.
    const turn: Record<string, [number, number]> = { KeyA: [-40, 0], KeyD: [40, 0], KeyW: [0, -40], KeyS: [0, 40] };
    const r = turn[c];
    if (r && view) {
      e.preventDefault();
      view.rotateBy(r[0], r[1]);
      kick();
    }
    return;
  }
  e.preventDefault();
  if (order.length && view) {
    const at = Math.max(0, order.indexOf(focus));
    focus = order[(at + step + order.length) % order.length]!;
    view.focusOn(focus);
    say(`${describeTile(focus)}: adds ${gains?.get(focus) ?? 0} Life a season.`);
    refresh();
    kick();
  } else if (view) {
    view.rotateBy(step * 40, 0);
    kick();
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
