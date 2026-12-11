import { gameBySlug } from "../catalog";
import { adaptive, fitCanvas, roundRect, shortNum, type View } from "../core/canvas";
import { Loop, onLeave } from "../core/loop";
import { Rand, dailySeed, dailyStillOpen, dayOf, randomSeed, todayKey } from "../core/rng";
import { load, save, remove, buzz } from "../core/store";
import { tone, chime, noise } from "../core/audio";
import { best } from "../core/scores";
import { forControl, pointer } from "../core/input";
import { shell, boot, menu, showPanel, hidePanel, panelOpen, bindPause, endRun, renderPageBoards, toast, focusStage, type Mode } from "../core/ui";
import {
  COLS,
  ROWS,
  type Board,
  type Merge,
  type Tile,
  makeTile,
  emptyBoard,
  canDrop,
  stuck,
  drop,
  step,
  roll,
  maxE,
  label,
  serialize,
  deserialize,
  find,
  sprout,
  weedEvery,
  WEED,
} from "./logic";
import { Journal } from "../core/journal";
import { Fx } from "../core/fx";
import { backdrop, flower, loadArt, weed } from "./paint";
import { FEATS, RECORDS, type Ctx } from "./feats";

/**
 * Bloom Drop: drop seeds into five columns, matching neighbours merge, merges
 * chain. Turn based, so the loop sleeps whenever nothing is moving.
 */
const info = gameBySlug("bloom-drop");
const sh = shell();
const GAME = info.slug;

interface Tools {
  undo: number;
  swap: number;
  shovel: number;
}
interface Snap {
  board: number[][];
  cur: number;
  next: number;
  score: number;
  top: number;
  rng: number;
  drops: number;
  tools: Tools;
  st?: Stats;
}
/** Run numbers the journal reads. They live in each snapshot, so undo rolls them back too. */
interface Stats {
  chain: number;
  gulp: number;
  weeds: number;
  used: number;
  /** The drop count when the last weed grew, so one drop never grows two. */
  sprout: number;
}
const noStats = (): Stats => ({ chain: 0, gulp: 0, weeds: 0, used: 0, sprout: 0 });
interface Saved extends Snap {
  mode: string;
  date: string;
  seconds: number;
  hist?: Snap[];
}

const PAL = ["#f4b6a0", "#f6d77d", "#9fd49a", "#8cc7d6", "#c6a4e3", "#f29bb4", "#f0a24b", "#5fb58a", "#5a9bd8", "#9b7ad6", "#e0607e", "#d49a22", "#2f8f6f", "#3a6fc0", "#7b4cc0", "#c43b5c"];
const ZEN_UNDO = 99;

let mode: Mode = info.modes[0]!;

// The high score for the HUD, read from storage once per run instead of every frame.
let bestFor = "";
let bestVal = 0;
function shownBest(): number {
  if (bestFor !== mode.id) {
    bestFor = mode.id;
    bestVal = best(GAME, mode.id);
  }
  return bestVal;
}
let board: Board = emptyBoard();
let rng = new Rand(1);
let cur = 1;
let next = 1;
let score = 0;
let topE = 0;
let drops = 0;
let tools: Tools = { undo: 0, swap: 0, shovel: 0 };
let st: Stats = noStats();
const journal = new Journal<Ctx>(GAME, FEATS, RECORDS);
let history: Snap[] = [];
/** How many undo steps travel with a saved run. */
const SAVED_UNDO = 10;
let live = false;
let busy = false;
let aim = 2;
let shovelMode = false;
let seconds = 0;
let runDate = todayKey();
let shownScore = 0;

// Animation state: where each tile is drawn, and pieces that are only drawn.
const disp = new Map<number, { x: number; y: number; s: number }>();
interface Ghost {
  e: number;
  x: number;
  y: number;
  tx: number;
  ty: number;
  a: number;
}
let ghosts: Ghost[] = [];
interface Float {
  t: string;
  x: number;
  y: number;
  a: number;
  big: boolean;
}
let floats: Float[] = [];
const fx = new Fx(220);
/** Running clock for the idle sway. */
let clock = 0;

// Chain resolution runs as timed steps so the player can watch it happen.
let chainLive: Tile[] = [];
let chainN = 0;
let chainTimer = 0;

// ---- Layout ----
const L = { cell: 40, bx: 0, by: 0, hud: 0, toolY: 0, toolH: 56, w: 0, h: 0, tools: [] as { k: keyof Tools; x: number; w: number }[] };

const loop = new Loop(update, render);
const view: View = fitCanvas(sh.canvas, layout);
adaptive(loop, view);
function layout(v: View): void {
  L.w = v.w;
  L.h = v.h;
  L.toolH = Math.min(64, Math.max(52, v.h * 0.08));
  const hud = Math.min(96, Math.max(70, v.h * 0.12));
  const availH = v.h - hud - L.toolH - 16;
  const cell = Math.floor(Math.min((v.w - 24) / COLS, availH / (ROWS + 1.1), 92));
  L.cell = cell;
  L.bx = Math.round((v.w - cell * COLS) / 2);
  L.hud = hud;
  L.by = Math.round(hud + cell * 1.1 + Math.max(0, (availH - cell * (ROWS + 1.1)) / 2));
  L.toolY = v.h - L.toolH - 6;
  const tw = Math.min(110, (v.w - 32) / 3);
  const tx = (v.w - tw * 3 - 16) / 2;
  L.tools = (["undo", "swap", "shovel"] as const).map((k, i) => ({ k, x: tx + i * (tw + 8), w: tw }));
  loop.wake();
}

const cellX = (c: number) => L.bx + c * L.cell;
const cellY = (r: number) => L.by + (ROWS - 1 - r) * L.cell;
const dropY = () => L.by - L.cell * 1.1;

// ---- Run lifecycle ----
function fresh(m: Mode): void {
  mode = m;
  bestFor = "";
  rng = new Rand(m.id === "daily" ? dailySeed(GAME) : randomSeed());
  board = emptyBoard();
  score = shownScore = 0;
  topE = 3;
  drops = 0;
  seconds = 0;
  tools = m.id === "zen" ? { undo: ZEN_UNDO, swap: 3, shovel: 2 } : m.id === "wild" ? { undo: 2, swap: 2, shovel: 2 } : { undo: 2, swap: 2, shovel: 1 };
  st = noStats();
  journal.add("games");
  history = [];
  runDate = todayKey();
  cur = roll(rng, topE);
  next = roll(rng, topE);
  disp.clear();
  ghosts = [];
  floats = [];
  start();
}

function start(): void {
  live = true;
  busy = false;
  shovelMode = false;
  hidePanel(sh);
  setLive(true);
  focusStage(sh);
  persist();
  loop.wake();
}

function saveKey(id: string): string {
  return `save:${GAME}:${id}`;
}

function snap(): Snap {
  return { board: serialize(board), cur, next, score, top: topE, rng: rng.s, drops, tools: { ...tools }, st: { ...st } };
}

function restore(s: Snap): void {
  board = deserialize(s.board);
  cur = s.cur;
  next = s.next;
  score = s.score;
  topE = s.top;
  rng.s = s.rng;
  drops = s.drops;
  tools = { ...s.tools };
  st = { ...noStats(), ...s.st };
  disp.clear();
}

/** Saves only a settled board: a save taken halfway through a merge chain would lose the rest of it. */
function persist(): void {
  if (!live || busy) return;
  const s: Saved = { ...snap(), mode: mode.id, date: runDate, seconds, hist: history.slice(-SAVED_UNDO) };
  save(saveKey(mode.id), s);
  save(`last:${GAME}`, mode.id);
}

function savedRun(id: string): Saved | null {
  const s = load<Saved | null>(saveKey(id), null);
  if (!s || !Array.isArray(s.board)) return null;
  if (s.mode === "daily" && !dailyStillOpen(s.date)) return null;
  return s;
}

function resume(s: Saved): void {
  mode = info.modes.find((m) => m.id === s.mode) ?? info.modes[0]!;
  bestFor = "";
  rng = new Rand(1);
  restore(s);
  seconds = s.seconds || 0;
  runDate = s.date || todayKey();
  shownScore = score;
  history = Array.isArray(s.hist) ? s.hist.filter((h) => h && Array.isArray(h.board)).slice(-SAVED_UNDO) : [];
  start();
  checkStuck();
}

function finish(): void {
  live = false;
  busy = false;
  setLive(false);
  remove(saveKey(mode.id));
  endRun(sh, {
    mode,
    modes: info.modes,
    score,
    seconds,
    detail: `Biggest ${label(topE)} · ${drops} drops`,
    title: "Game Over",
    facts: [
      ["Highest tile", label(topE)],
      ["Tiles dropped", String(drops)],
      ["Best combo", String(st.chain)],
      ...(mode.id === "wild" ? [["Blockers broken", String(st.weeds)] as [string, string]] : []),
    ],
    started: mode.id === "daily" ? dayOf(runDate) : undefined,
    onAgain: () => fresh(mode),
    onMenu: showMenu,
  });
}

function showMenu(): void {
  live = false;
  setLive(false);
  menu(sh, {
    blurb: journal.has("b512")
      ? "Drop tiles into five columns. Matching neighbours merge into a bigger tile, and merges combo."
      : "Drop tiles into five columns. Matching neighbours merge and merges combo. Make a 512 to unlock Hard mode.",
    modes: info.modes.filter((m) => m.id !== "wild" || journal.has("b512")),
    best: (m) => best(GAME, m.id),
    onPlay: (m) => fresh(m),
    saved: (m) => {
      const s = savedRun(m.id);
      return s ? `${shortNum(s.score)} points · ${s.drops} seeds dropped` : null;
    },
    extra: [{ label: "Achievements", sub: `${journal.earned}/${FEATS.length} unlocked`, onClick: () => journal.panel(sh, showMenu) }],
    onResume: (m) => {
      const s = savedRun(m.id);
      if (s) resume(s);
      else fresh(m);
    },
  });
  loop.wake();
}

const setLive = bindPause(sh, () => {
  if (!live || panelOpen(sh)) return;
  showPanel(sh, {
    kicker: mode.label,
    title: "Paused",
    body: [],
    actions: [
      { label: "Resume", primary: true, onClick: () => { hidePanel(sh); loop.wake(); } },
      { label: "New game", onClick: () => fresh(mode) },
      { label: "Menu", onClick: () => { settleNow(); persist(); showMenu(); } },
    ],
  });
});

/** Plays out a running merge chain at once, so leaving mid-chain saves the finished board. */
function settleNow(): void {
  quiet = true;
  for (let guard = 0; busy && guard < 200; guard++) runChainStep();
  quiet = false;
}
let quiet = false;

// ---- Playing ----
function playAt(c: number): void {
  if (!live || busy || panelOpen(sh)) return;
  if (!canDrop(board, c, cur)) {
    toast(sh, "Column full");
    tone(150, 0.12, { type: "square", vol: 0.06 });
    buzz(20);
    return;
  }
  pushHistory();
  const t = makeTile(cur);
  const res = drop(board, c, t);
  if (!res.topMerge) disp.set(t.id, { x: cellX(c), y: dropY(), s: 1 });
  else bump(res.live, 1.25);
  drops++;
  journal.add("drops");
  cur = next;
  next = roll(rng, topE);
  tone(330 + cur * 20, 0.06, { type: "triangle", vol: 0.1, vary: 0.04 });
  buzz(8);
  // Tiles that fell into a cleared weed's place may now touch a match.
  chainLive = [res.live, ...res.weeds.flatMap((w) => board[w.c]!.slice(w.r))];
  chainN = res.topMerge ? 2 : 1;
  if (res.topMerge) {
    score += 2 ** res.live.e + res.weeds.length * 25;
  }
  clearWeeds(res.weeds);
  chainTimer = 0.11;
  busy = true;
  loop.wake();
}

function pushHistory(): void {
  history.push(snap());
  if (history.length > 30) history.shift();
}

function bump(t: Tile, s: number): void {
  const d = disp.get(t.id);
  if (d) d.s = s;
}

function clearWeeds(list: Merge["weeds"]): void {
  for (const w of list) {
    const d = disp.get(w.tile.id);
    burst((d?.x ?? cellX(w.c)) + L.cell / 2, (d?.y ?? cellY(w.r)) + L.cell / 2, "#4f7a3a", 10);
    disp.delete(w.tile.id);
  }
  if (!list.length) return;
  st.weeds += list.length;
  journal.add("weeds", list.length);
  noise(0.12, 0.12, 1400);
}

function runChainStep(): void {
  const res = step(board, chainLive, chainN);
  if (!res) {
    settle();
    return;
  }
  let gain = 0;
  st.chain = Math.max(st.chain, chainN);
  for (const m of res.merges) {
    gain += m.gain;
    st.gulp = Math.max(st.gulp, m.eaten.length);
    clearWeeds(m.weeds);
    const p = find(board, m.into);
    if (!p) continue;
    const tx = cellX(p[0]);
    const ty = cellY(p[1]);
    for (const x of m.eaten) {
      const d = disp.get(x.tile.id);
      ghosts.push({ e: x.tile.e, x: d?.x ?? cellX(x.c), y: d?.y ?? cellY(x.r), tx, ty, a: 1 });
      disp.delete(x.tile.id);
    }
    bump(m.into, 1.3);
    const col = PAL[(m.into.e - 1) % PAL.length]!;
    burst(tx + L.cell / 2, ty + L.cell / 2, col, 6 + m.eaten.length * 4);
    fx.ring(tx + L.cell / 2, ty + L.cell / 2, col, L.cell * (0.9 + chainN * 0.15), 0.45, 4);
    if (m.into.e >= 8) fx.ring(tx + L.cell / 2, ty + L.cell / 2, "#fff1b8", L.cell * 1.6, 0.6, 2);
    floats.push({ t: `+${shortNum(m.gain)}`, x: tx + L.cell / 2, y: ty, a: 1, big: chainN > 2 });
  }
  score += gain;
  const pitch = 392 * 2 ** ((chainN - 1) / 6);
  tone(pitch, 0.14, { type: "triangle", vol: 0.16 });
  tone(pitch * 1.5, 0.12, { type: "sine", vol: 0.08, delay: 0.04 });
  buzz(chainN > 2 ? [12, 30, 12] : 12);
  if (chainN >= 3) fx.kick(Math.min(12, chainN * 2));
  if (chainN >= 2) fx.text(L.w / 2, L.by + L.cell * 1.2, `Chain x${chainN}`, "#c43b5c", chainN > 3 ? 28 : 22, 0.9);
  if (chainN === 3) toast(sh, "Combo!", 900);
  if (chainN === 5) toast(sh, "Mega combo!", 1100);
  chainN++;
  chainLive = res.next;
  chainTimer = 0.17;
}

function settle(): void {
  busy = false;
  const m = maxE(board);
  if (m > topE) {
    const reward = m >= 6 ? (["shovel", "undo", "swap"] as const)[m % 3]! : null;
    topE = m;
    if (reward && mode.id !== "zen") {
      tools[reward]++;
      toast(sh, `${label(m)} bloomed! +1 ${reward}`, 1800);
      chime(523, 3);
    } else if (m >= 7) {
      toast(sh, `${label(m)} bloomed!`, 1400);
      chime(523, 3);
    }
  }
  if (mode.id === "wild" && drops > 0 && drops % weedEvery(drops) === 0 && st.sprout !== drops) {
    st.sprout = drops;
    const c = sprout(board, rng);
    if (c >= 0) {
      const w = board[c]![0]!;
      disp.set(w.id, { x: cellX(c), y: cellY(0) + L.cell, s: 0.4 });
      noise(0.3, 0.1, 500);
      buzz(15);
      if (drops <= weedEvery(0)) toast(sh, "Blocker! Merge next to it to break it", 2200);
      // The bed moved up a row, so its tiles may now touch matches.
      chainLive = board[c]!.slice(1);
      chainN = 1;
      chainTimer = 0.22;
      busy = true;
      loop.wake();
      return;
    }
  }
  journal.max("top", topE);
  journal.max("chain", st.chain);
  journal.check(sh, { mode: mode.id, top: topE, chain: st.chain, gulp: st.gulp, score, drops, weeds: st.weeds, toolsUsed: st.used });
  persist();
  if (!quiet) checkStuck();
}

function checkStuck(): void {
  if (!stuck(board, cur)) return;
  if (tools.shovel > 0 || tools.undo > 0 || tools.swap > 0) offerRescue();
  else finish();
}

function offerRescue(): void {
  const acts = [];
  if (tools.shovel > 0) acts.push({ label: `Hammer: remove a tile (${tools.shovel} left)`, primary: true, onClick: () => { hidePanel(sh); useTool("shovel"); } });
  if (tools.undo > 0) acts.push({ label: `Undo last move (${tools.undo === ZEN_UNDO ? "free" : `${tools.undo} left`})`, onClick: () => { hidePanel(sh); useTool("undo"); } });
  if (tools.swap > 0 && canSwapHelp()) acts.push({ label: `Swap with next tile (${tools.swap} left)`, onClick: () => { hidePanel(sh); useTool("swap"); } });
  acts.push({ label: "End game", onClick: finish });
  showPanel(sh, { kicker: mode.label, title: "No space left!", body: [], actions: acts });
}

function canSwapHelp(): boolean {
  return !stuck(board, next);
}

function useTool(k: keyof Tools): void {
  if (!live || busy) return;
  if (tools[k] <= 0) {
    toast(sh, k === "undo" ? "No undos left. Make a bigger tile to earn one." : `No ${k === "shovel" ? "hammers" : `${k}s`} left. Make a bigger tile to earn one.`);
    return;
  }
  if (k === "undo") {
    const s = history.pop();
    if (!s) {
      toast(sh, "Nothing to undo yet");
      return;
    }
    const left = tools.undo - (mode.id === "zen" ? 0 : 1);
    const used = st.used + 1;
    restore(s);
    tools.undo = left;
    st.used = used;
    shownScore = score;
    tone(500, 0.1, { to: 300, vol: 0.1 });
  } else if (k === "swap") {
    pushHistory();
    [cur, next] = [next, cur];
    tools.swap--;
    st.used++;
    tone(440, 0.08, { to: 660, vol: 0.1 });
  } else {
    if (shovelMode) return putAway();
    shovelMode = true;
    toast(sh, lastKey ? "Pick a column and press Enter to smash its top tile" : "Tap a tile to smash it", 1400);
    loop.wake();
    return;
  }
  persist();
  loop.wake();
  if (!stuck(board, cur)) return;
  settle();
}

/** Puts the shovel away. On a full board the rescue panel comes back, so the run never strands. */
function putAway(): void {
  shovelMode = false;
  toast(sh, "Hammer cancelled", 1000);
  loop.wake();
  checkStuck();
}

function dig(c: number, r: number): void {
  const col = board[c]!;
  const t = col[r];
  if (!t) return;
  pushHistory();
  col.splice(r, 1);
  const d = disp.get(t.id);
  burst((d?.x ?? cellX(c)) + L.cell / 2, (d?.y ?? cellY(r)) + L.cell / 2, "#8a6a4a", 14);
  disp.delete(t.id);
  tools.shovel--;
  st.used++;
  shovelMode = false;
  noise(0.18, 0.2, 900);
  buzz(15);
  chainLive = col.slice(r);
  chainN = 1;
  chainTimer = 0.15;
  busy = true;
  loop.wake();
}

function burst(x: number, y: number, c: string, n: number): void {
  fx.burst(x, y, n, c, { kind: 2, speed: 200, size: 5, grav: 420, life: 0.7 });
  fx.burst(x, y, Math.ceil(n / 3), "#fff6d8", { kind: 1, speed: 70, size: 7, grav: -30, life: 0.8 });
}

// ---- Input ----
function colAt(x: number): number {
  return Math.max(0, Math.min(COLS - 1, Math.floor((x - L.bx) / L.cell)));
}

let downX = 0;
let downY = 0;
pointer(sh.canvas, {
  down: (x, y) => {
    downX = x;
    downY = y;
    if (y < L.toolY - 4) aim = colAt(x);
    loop.wake();
  },
  move: (x, y) => {
    if (y < L.toolY - 4 && live) {
      const c = colAt(x);
      if (c !== aim) {
        aim = c;
        loop.wake();
      }
    }
  },
  up: (x, y) => {
    if (!live || panelOpen(sh)) return;
    if (Math.abs(y - downY) > 80 && Math.abs(x - downX) < 30) return;
    if (y >= L.toolY - 4) {
      const t = L.tools.find((b) => x >= b.x && x <= b.x + b.w);
      if (t) useTool(t.k);
      return;
    }
    if (shovelMode) {
      const c = Math.floor((x - L.bx) / L.cell);
      const r = ROWS - 1 - Math.floor((y - L.by) / L.cell);
      if (c >= 0 && c < COLS && r >= 0 && r < ROWS && board[c]![r]) dig(c, r);
      else putAway();
      return;
    }
    playAt(colAt(x));
  },
});

/** True while the player is using the keyboard, so hints name keys instead of taps. */
let lastKey = false;
window.addEventListener("pointerdown", () => (lastKey = false), { capture: true, passive: true });
window.addEventListener("keydown", (e) => {
  if (!e.metaKey && !e.ctrlKey && !e.altKey) lastKey = true;
  if (!live || panelOpen(sh) || e.metaKey || e.ctrlKey || e.altKey || forControl(e)) return;
  const k = e.key;
  if (shovelMode && (k === " " || k === "Enter" || k === "ArrowDown" || k === "Escape" || (k >= "1" && k <= "5"))) {
    // With the shovel out, the aimed bed's top tile is the one dug up.
    if (k >= "1" && k <= "5") aim = Number(k) - 1;
    const top = board[aim]!.length - 1;
    if (k !== "Escape" && top >= 0) dig(aim, top);
    else putAway();
    e.preventDefault();
    loop.wake();
    return;
  }
  if (k === "ArrowLeft" || k === "a") aim = Math.max(0, aim - 1);
  else if (k === "ArrowRight" || k === "d") aim = Math.min(COLS - 1, aim + 1);
  else if (k === " " || k === "Enter" || k === "ArrowDown") playAt(aim);
  else if (k >= "1" && k <= "5") {
    aim = Number(k) - 1;
    playAt(aim);
  } else if (k === "u" || k === "z") useTool("undo");
  else if (k === "x") useTool("swap");
  else if (k === "s") useTool("shovel");
  else return;
  e.preventDefault();
  loop.wake();
});

onLeave(() => {
  if (live && !panelOpen(sh)) sh.pause.click();
});

// Closing or leaving the page mid-chain saves the settled board, not the one before the drop.
window.addEventListener("pagehide", () => {
  if (!live || !busy) return;
  settleNow();
  persist();
});

setInterval(() => {
  if (live && !document.hidden && !panelOpen(sh)) seconds++;
}, 1000);

// ---- Simulation and drawing ----
function update(dt: number): void {
  if (busy) {
    chainTimer -= dt;
    if (chainTimer <= 0) runChainStep();
  }
  const k = Math.min(1, dt * 16);
  for (let c = 0; c < COLS; c++)
    board[c]!.forEach((t, r) => {
      let d = disp.get(t.id);
      if (!d) {
        d = { x: cellX(c), y: cellY(r), s: 0.4 };
        disp.set(t.id, d);
      }
      d.x += (cellX(c) - d.x) * k;
      d.y += (cellY(r) - d.y) * Math.min(1, dt * 20);
      d.s += (1 - d.s) * Math.min(1, dt * 12);
    });
  for (const g of ghosts) {
    g.x += (g.tx - g.x) * Math.min(1, dt * 18);
    g.y += (g.ty - g.y) * Math.min(1, dt * 18);
    g.a -= dt * 5;
  }
  ghosts = ghosts.filter((g) => g.a > 0);
  for (const f of floats) {
    f.y -= dt * 40;
    f.a -= dt * 1.2;
  }
  floats = floats.filter((f) => f.a > 0);
  fx.step(dt);
  clock += dt;
  shownScore += (score - shownScore) * Math.min(1, dt * 10);
  if (Math.abs(score - shownScore) < 1) shownScore = score;
}

function settled(): boolean {
  if (busy || ghosts.length || floats.length || fx.busy || shownScore !== score) return false;
  for (let c = 0; c < COLS; c++)
    for (let r = 0; r < board[c]!.length; r++) {
      const d = disp.get(board[c]![r]!.id);
      if (!d || Math.abs(d.y - cellY(r)) > 0.5 || Math.abs(d.x - cellX(c)) > 0.5 || Math.abs(d.s - 1) > 0.01) return false;
    }
  return true;
}

function ink(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const l = 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
  return l > 150 ? "#3a2f2a" : "#ffffff";
}

/** A painted flower on a soft round bed in its tier colour, with its value on a small tag. */
function paintedTile(c: CanvasRenderingContext2D, art: HTMLCanvasElement, e: number, fill: string, cx: number, cy: number, sz: number, sway: number): void {
  c.fillStyle = "rgba(60,40,30,0.16)";
  roundRect(c, cx - sz / 2, cy - sz / 2 + 3, sz, sz, sz * 0.3);
  c.fill();
  c.fillStyle = fill;
  c.globalAlpha *= 0.55;
  roundRect(c, cx - sz / 2, cy - sz / 2, sz, sz, sz * 0.3);
  c.fill();
  c.globalAlpha /= 0.55;
  if (e >= 10) {
    // The rarest blooms shine.
    c.save();
    c.globalCompositeOperation = "lighter";
    c.globalAlpha *= 0.25 + 0.1 * Math.sin(clock * 3 + e);
    c.fillStyle = "#fff1b8";
    roundRect(c, cx - sz / 2, cy - sz / 2, sz, sz, sz * 0.3);
    c.fill();
    c.restore();
  }
  const h = sz * 1.05;
  const w = (art.width / art.height) * h;
  c.save();
  c.translate(cx, cy + sz * 0.45);
  c.rotate(sway * 0.06);
  c.drawImage(art, -w / 2, -h, w, h);
  c.restore();
  const t = label(e);
  const fs = Math.round(sz * (t.length > 3 ? 0.2 : 0.24));
  c.font = `900 ${fs}px Nunito, system-ui, sans-serif`;
  const tw = c.measureText(t).width + fs * 0.7;
  c.fillStyle = "rgba(255,250,242,0.92)";
  roundRect(c, cx + sz / 2 - tw - 2, cy + sz / 2 - fs * 1.25 - 2, tw, fs * 1.25, fs * 0.6);
  c.fill();
  c.fillStyle = "#3a2f2a";
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillText(t, cx + sz / 2 - tw / 2 - 2, cy + sz / 2 - fs * 0.62 - 2);
}

function drawTile(c: CanvasRenderingContext2D, e: number, x: number, y: number, s: number, alpha = 1, sway = 0): void {
  const size = L.cell - 6;
  const sz = size * s;
  const cx = x + L.cell / 2;
  const cy = y + L.cell / 2;
  c.globalAlpha = alpha;
  if (e === WEED) {
    const art = weed(sz * view.dpr);
    if (art) {
      c.fillStyle = "rgba(40,50,30,0.3)";
      roundRect(c, cx - sz / 2, cy - sz / 2, sz, sz, sz * 0.2);
      c.fill();
      c.drawImage(art, cx - sz / 2, cy - sz / 2, sz, sz);
    } else drawWeed(c, cx, cy, sz);
    c.globalAlpha = 1;
    return;
  }
  const fill = PAL[(e - 1) % PAL.length]!;
  const art = flower(e, sz * 1.05 * view.dpr);
  if (art) {
    paintedTile(c, art, e, fill, cx, cy, sz, sway);
    c.globalAlpha = 1;
    return;
  }
  c.fillStyle = "rgba(60,40,30,0.18)";
  roundRect(c, cx - sz / 2, cy - sz / 2 + 3, sz, sz, sz * 0.24);
  c.fill();
  c.fillStyle = fill;
  roundRect(c, cx - sz / 2, cy - sz / 2, sz, sz, sz * 0.24);
  c.fill();
  c.fillStyle = "rgba(255,255,255,0.28)";
  roundRect(c, cx - sz / 2 + 3, cy - sz / 2 + 3, sz - 6, sz * 0.36, sz * 0.18);
  c.fill();
  if (e >= 7) {
    // Big blooms grow petals in the corner, one more for each doubling.
    const petals = Math.min(8, e - 5);
    c.fillStyle = "rgba(255,255,255,0.75)";
    for (let i = 0; i < petals; i++) {
      const a = (i / petals) * Math.PI * 2;
      c.beginPath();
      c.arc(cx - sz * 0.3 + Math.cos(a) * sz * 0.07, cy - sz * 0.3 + Math.sin(a) * sz * 0.07, sz * 0.045, 0, Math.PI * 2);
      c.fill();
    }
  }
  const t = label(e);
  c.fillStyle = ink(fill);
  c.font = `800 ${Math.round(sz * (t.length > 3 ? 0.3 : t.length > 2 ? 0.36 : 0.44))}px Nunito, system-ui, sans-serif`;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillText(t, cx, cy + 1);
  c.globalAlpha = 1;
}

/** A bramble: dark, thorny and clearly not a seed. */
function drawWeed(c: CanvasRenderingContext2D, cx: number, cy: number, sz: number): void {
  c.fillStyle = "rgba(40,50,30,0.25)";
  roundRect(c, cx - sz / 2, cy - sz / 2 + 3, sz, sz, sz * 0.18);
  c.fill();
  c.fillStyle = "#3f5f32";
  roundRect(c, cx - sz / 2, cy - sz / 2, sz, sz, sz * 0.18);
  c.fill();
  c.strokeStyle = "#a7c98a";
  c.lineWidth = Math.max(1.5, sz * 0.06);
  c.lineCap = "round";
  for (let i = 0; i < 3; i++) {
    const x = cx + (i - 1) * sz * 0.24;
    c.beginPath();
    c.moveTo(x, cy + sz * 0.32);
    c.quadraticCurveTo(x + sz * 0.12 * (i % 2 ? 1 : -1), cy, x, cy - sz * 0.3);
    c.stroke();
    c.beginPath();
    c.moveTo(x, cy - sz * 0.02);
    c.lineTo(x + sz * 0.1, cy - sz * 0.1);
    c.stroke();
  }
}

function render(): boolean {
  const c = view.ctx;
  if (!backdrop(c, L.w, L.h, view.dpr)) {
    c.fillStyle = "#eef3df";
    c.fillRect(0, 0, L.w, L.h);
  }
  const [sx, sy] = fx.offset();
  c.save();
  c.translate(sx, sy);

  // Beds
  for (let i = 0; i < COLS; i++) {
    const on = live && i === aim;
    c.fillStyle = on ? (shovelMode ? "rgba(227,211,184,0.85)" : "rgba(211,226,179,0.85)") : "rgba(223,232,200,0.7)";
    roundRect(c, cellX(i) + 2, L.by - 2, L.cell - 4, L.cell * ROWS + 4, 10);
    c.fill();
  }
  if (shovelMode) {
    c.strokeStyle = "#8a6a4a";
    c.lineWidth = 3;
    c.setLineDash([8, 6]);
    roundRect(c, L.bx - 4, L.by - 6, L.cell * COLS + 8, L.cell * ROWS + 12, 12);
    c.stroke();
    c.setLineDash([]);
  }

  for (let col = 0; col < COLS; col++)
    for (const t of board[col]!) {
      const d = disp.get(t.id);
      if (d) drawTile(c, t.e, d.x, d.y, d.s, 1, Math.sin(clock * 1.6 + t.id * 0.9));
    }
  for (const g of ghosts) drawTile(c, g.e, g.x, g.y, 0.9, Math.max(0, g.a));

  // The seed in hand, over the aimed bed, with a guide line.
  if (live && !busy) {
    const ok = canDrop(board, aim, cur);
    c.strokeStyle = ok ? "rgba(58,47,42,0.25)" : "rgba(163,67,75,0.5)";
    c.lineWidth = 2;
    c.setLineDash([4, 6]);
    c.beginPath();
    c.moveTo(cellX(aim) + L.cell / 2, dropY() + L.cell);
    c.lineTo(cellX(aim) + L.cell / 2, cellY(Math.min(ROWS - 1, board[aim]!.length)) + L.cell / 2);
    c.stroke();
    c.setLineDash([]);
    drawTile(c, cur, cellX(aim), dropY(), 1, ok ? 1 : 0.5);
  }

  fx.draw(c, "Nunito, system-ui, sans-serif");
  c.restore();
  for (const f of floats) {
    c.globalAlpha = Math.max(0, f.a);
    c.fillStyle = "#3a2f2a";
    c.font = `800 ${f.big ? 22 : 16}px Nunito, system-ui, sans-serif`;
    c.textAlign = "center";
    c.fillText(f.t, f.x, f.y);
  }
  c.globalAlpha = 1;

  // HUD
  c.textAlign = "left";
  c.textBaseline = "alphabetic";
  c.fillStyle = "#6b5a50";
  c.font = "800 12px Nunito, system-ui, sans-serif";
  c.fillText("SCORE", 16, 24);
  c.fillStyle = "#3a2f2a";
  c.font = `800 ${Math.round(Math.min(34, L.hud * 0.4))}px Fraunces, Georgia, serif`;
  c.fillText(shortNum(shownScore), 16, 24 + Math.min(34, L.hud * 0.4));
  c.fillStyle = "#6b5a50";
  c.font = "700 12px Nunito, system-ui, sans-serif";
  c.fillText(`Best ${shortNum(Math.max(shownBest(), score))}`, 16, Math.min(L.hud - 8, 24 + Math.min(34, L.hud * 0.4) + 18));

  c.textAlign = "right";
  c.fillStyle = "#6b5a50";
  c.font = "800 12px Nunito, system-ui, sans-serif";
  c.fillText("NEXT", L.w - 16 - L.cell * 0.95 - 10, 24);
  const nx = L.w - 16 - L.cell * 0.7;
  c.save();
  c.translate(nx, 10);
  c.scale(0.7, 0.7);
  drawTile(c, next, 0, 0, 1);
  c.restore();
  if (mode.id === "wild" && live) {
    const every = weedEvery(drops);
    const left = every - (drops % every);
    c.textAlign = "right";
    c.fillStyle = left <= 2 ? "#a3434b" : "#6b5a50";
    c.font = "800 12px Nunito, system-ui, sans-serif";
    c.fillText(left === 1 ? "Blocker next" : `Blocker in ${left}`, L.w - 16, 10 + L.cell * 0.7 + 16);
  }

  // Tools
  for (const t of L.tools) {
    const n = tools[t.k];
    const on = (t.k === "shovel" && shovelMode) || false;
    c.fillStyle = on ? "#2f6d78" : n > 0 ? "#fffaf2" : "#e6e2d6";
    roundRect(c, t.x, L.toolY, t.w, L.toolH, 14);
    c.fill();
    c.strokeStyle = "#d8cbb8";
    c.lineWidth = 1.5;
    c.stroke();
    c.fillStyle = on ? "#ffffff" : n > 0 ? "#3a2f2a" : "#8a7d72";
    c.textAlign = "center";
    c.font = "800 15px Nunito, system-ui, sans-serif";
    const name = t.k === "undo" ? "Undo" : t.k === "swap" ? "Swap" : "Hammer";
    c.textBaseline = "middle";
    c.fillText(name, t.x + t.w / 2, L.toolY + L.toolH / 2 - 8);
    c.font = "700 12px Nunito, system-ui, sans-serif";
    c.fillText(n === ZEN_UNDO ? "free" : `${n} left`, t.x + t.w / 2, L.toolY + L.toolH / 2 + 10);
  }

  // The flowers sway gently while a run is open; a still screen lets the loop sleep.
  return !settled() || (live && !panelOpen(sh) && !document.hidden);
}

renderPageBoards(GAME, info.modes);
boot(sh, showMenu);
void loadArt().then(() => loop.wake());
