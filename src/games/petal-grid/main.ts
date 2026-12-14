import { gameBySlug } from "../catalog";
import { adaptive, fitCanvas, roundRect, shortNum, sprite, type View } from "../core/canvas";
import { Loop, onLeave } from "../core/loop";
import { Rand, dailySeed, dailyStillOpen, dayOf, hashString, randomSeed, todayKey } from "../core/rng";
import { load, save, remove, buzz } from "../core/store";
import { tone, chime, noise } from "../core/audio";
import { best } from "../core/scores";
import { forControl, pointer } from "../core/input";
import { Journal } from "../core/journal";
import { GARDENS, GOLD, garden, goldLeft, starsFor, FEATS, RECORDS, type Ctx } from "./trail";
import { shell, boot, h, menu, showPanel, hidePanel, panelOpen, bindPause, endRun, renderPageBoards, toast, focusStage, runStart, track, type Mode, type Action } from "../core/ui";
import { N, type Grid, type Piece, type Cells, emptyGrid, size, rotate, fits, fitsAnywhere, fitsTurned, place, gain, deal, isEmpty, makePiece } from "./logic";
import { Fx } from "../core/fx";
import { backdrop, loadArt, onArtFrame, tileArt } from "./paint";

/**
 * Petal Grid: drag shapes from a tray of three onto an 8 by 8 garden; full
 * rows and columns clear. Turn based, so the loop sleeps while nobody touches it.
 */
const info = gameBySlug("petal-grid");
const sh = shell();
const GAME = info.slug;
const FREE = 999;

interface Charges {
  rotate: number;
  refresh: number;
  undo: number;
}
interface Snap {
  grid: Grid;
  tray: (Piece | null)[];
  score: number;
  streak: number;
  miss: number;
  rng: number;
  placed: number;
  lines: number;
  charges: Charges;
  milestone: number;
  earn?: number;
  cleans?: number;
  /** The trail garden being played, or 0 outside the trail. */
  level?: number;
}
interface Saved extends Snap {
  mode: string;
  date: string;
  seconds: number;
  hist?: Snap[];
}

const PAL = ["", "#e98aa5", "#f2b35c", "#8cc084", "#6fb3c9", "#a993d8", "#f08a6e", "#5fa39a", "#e6b422"];
const PAGE = 12;

let mode: Mode = info.modes[0]!;
let rng = new Rand(1);
let grid: Grid = emptyGrid();
let tray: (Piece | null)[] = [null, null, null];
let score = 0;
let shown = 0;
let streak = 0;
let miss = 0;
let placed = 0;
let lines = 0;
let milestone = 0;
let charges: Charges = { rotate: 0, refresh: 0, undo: 0 };
let history: Snap[] = [];
let live = false;
let seconds = 0;
let sel: number | null = null;
let cursor: [number, number] = [0, 0];
let earnTurn = 0;
let runDate = todayKey();
let cleans = 0;
let level = 0;
let par = 0;
const journal = new Journal<Ctx>(GAME, FEATS, RECORDS);
const TRAIL_KEY = `${GAME}:trail`;
/** Trail gardens keep stars, not scores, so they stay off the score tables. */
const BOARD_MODES = info.modes.filter((m) => !m.unranked);
function trailStars(): number[] {
  const raw = load<unknown>(TRAIL_KEY, []);
  return Array.from({ length: GARDENS }, (_, i) => {
    const v = Array.isArray(raw) ? raw[i] : 0;
    return typeof v === "number" && v >= 0 && v <= 3 ? v : 0;
  });
}
const gardenOpen = (n: number, st: number[]) => n === 1 || (st[n - 2] ?? 0) > 0;
/** Counts runs, so a timer left over from an earlier run cannot end the current one. */
let runId = 0;
/** How many undo steps travel with a saved run. */
const SAVED_UNDO = 10;

// Drag state: which tray slot, where the finger is, and where the shape would land.
let drag: { i: number; x: number; y: number; sx: number; sy: number; touch: boolean; moved: boolean } | null = null;
let ghost: { x: number; y: number; ok: boolean } | null = null;

// Effects
const pop = new Float32Array(N * N);
interface Dying {
  i: number;
  color: number;
  t: number;
}
let dying: Dying[] = [];
const fx = new Fx(240);
interface Float {
  t: string;
  x: number;
  y: number;
  a: number;
  s: number;
}
let floats: Float[] = [];
let shake = 0;

// ---- Layout ----
const L = { w: 0, h: 0, cell: 40, bx: 0, by: 0, px: 0, pw: 0, hud: 60, toolY: 0, toolH: 44, trayY: 0, trayH: 120, tools: [] as { k: keyof Charges; x: number; w: number }[] };
let tiles: HTMLCanvasElement[] = [];
let mini: HTMLCanvasElement[] = [];

const loop = new Loop(update, render);
const view: View = fitCanvas(sh.canvas, layout);
adaptive(loop, view);
function layout(v: View): void {
  L.w = v.w;
  L.h = v.h;
  L.hud = Math.min(76, Math.max(58, v.h * 0.09));
  L.toolH = 44;
  const trayH = Math.min(150, Math.max(96, v.h * 0.17));
  const avail = v.h - L.hud - L.toolH - trayH - 28;
  const tall = Math.floor(Math.min((v.w - 20) / N, avail / N, 64));
  // A short, wide screen (a phone on its side) puts the tools and tray beside the board.
  const sideAvail = v.h - L.hud - 12;
  const side = Math.floor(Math.min(sideAvail / N, (v.w - 340) / N, 64));
  let tw: number;
  if (v.w > v.h * 1.25 && side > tall + 3) {
    L.cell = side;
    const gap = Math.max(16, (v.w - side * N - 340) / 3);
    L.bx = Math.round(gap);
    L.by = Math.round(L.hud + Math.max(0, (sideAvail - side * N) / 2));
    L.px = L.bx + side * N + gap;
    L.pw = Math.min(420, v.w - L.px - gap);
    L.toolY = L.by;
    L.trayY = L.toolY + L.toolH + 10;
    L.trayH = Math.max(80, Math.min(L.by + side * N, v.h - 6) - L.trayY);
    tw = Math.min(120, (L.pw - 16) / 3);
  } else {
    L.cell = tall;
    L.bx = Math.round((v.w - L.cell * N) / 2);
    L.by = Math.round(L.hud + Math.max(0, (avail - L.cell * N) / 2));
    L.toolY = L.by + L.cell * N + 12;
    L.trayY = L.toolY + L.toolH + 8;
    L.trayH = Math.max(80, v.h - L.trayY - 6);
    L.pw = Math.min(v.w, L.cell * N + 60);
    L.px = (v.w - L.pw) / 2;
    // A short screen shrinks the board, not the buttons: their labels need about 100px each.
    tw = Math.min(120, (Math.min(v.w, Math.max(L.cell * N + 40, 340)) - 24) / 3);
  }
  const tx = L.px + (L.pw - tw * 3 - 16) / 2;
  L.tools = (["rotate", "refresh", "undo"] as const).map((k, i) => ({ k, x: tx + i * (tw + 8), w: tw }));
  tiles = PAL.map((c, i) => (c ? sprite(L.cell, (g, s) => tile(g, s, c, i), v.dpr) : document.createElement("canvas")));
  const m = trayCell();
  mini = PAL.map((c, i) => (c ? sprite(m, (g, s) => tile(g, s, c, i), v.dpr) : document.createElement("canvas")));
  loop.wake();
}

function tile(g: CanvasRenderingContext2D, s: number, c: string, i: number): void {
  const p = Math.max(1, s * 0.05);
  const art = tileArt(i);
  if (art) {
    g.fillStyle = "rgba(90,40,50,0.22)";
    roundRect(g, p, p + s * 0.04, s - p * 2, s - p * 2, s * 0.22);
    g.fill();
    g.save();
    roundRect(g, p, p, s - p * 2, s - p * 2 - s * 0.03, s * 0.22);
    g.clip();
    g.imageSmoothingQuality = "high";
    g.drawImage(art, p, p, s - p * 2, s - p * 2 - s * 0.03);
    g.restore();
    return;
  }
  g.fillStyle = "rgba(90,40,50,0.22)";
  roundRect(g, p, p + s * 0.04, s - p * 2, s - p * 2, s * 0.22);
  g.fill();
  g.fillStyle = c;
  roundRect(g, p, p, s - p * 2, s - p * 2 - s * 0.03, s * 0.22);
  g.fill();
  g.fillStyle = "rgba(255,255,255,0.35)";
  g.beginPath();
  g.ellipse(s * 0.38, s * 0.34, s * 0.16, s * 0.1, -0.6, 0, Math.PI * 2);
  g.fill();
}

/** Tray cell size for a three-cell-wide piece; wider or taller pieces shrink to fit their slot. */
function trayCell(): number {
  return Math.max(10, Math.floor(Math.min((L.pw / 3 - 14) / 3, (L.trayH - 16) / 3, L.cell * 0.72)));
}

/** Cell size for piece cells w by h in a tray slot. */
function trayFit(w: number, h: number): number {
  const m = trayCell();
  return Math.min(m, (L.pw / 3 - 14) / Math.max(3, w), (L.trayH - 16) / Math.max(3, h));
}

function slotCenter(i: number): [number, number] {
  const sw = L.pw / 3;
  return [L.px + sw * (i + 0.5), L.trayY + L.trayH / 2];
}

// ---- Run lifecycle ----
function fresh(m: Mode, n = 0): void {
  runStart(m.id);
  mode = m;
  level = m.id === "trail" ? Math.max(1, Math.min(GARDENS, n || 1)) : 0;
  // A trail garden deals the same shapes to everyone, so its stars compare fairly.
  rng = new Rand(m.id === "daily" ? dailySeed(GAME) : level ? hashString(`petal-grid:deal:${level}`) : randomSeed());
  const gd = level ? garden(level) : null;
  grid = gd ? [...gd.grid] : emptyGrid();
  par = gd?.par ?? 0;
  score = shown = streak = miss = placed = lines = milestone = earnTurn = cleans = 0;
  seconds = 0;
  runDate = todayKey();
  if (!level) journal.add("games");
  charges = m.id === "zen" ? { rotate: FREE, refresh: 2, undo: FREE } : level ? { rotate: 2, refresh: 1, undo: 2 } : { rotate: 3, refresh: 1, undo: 1 };
  history = [];
  tray = deal(rng, grid);
  start();
}

function start(): void {
  live = true;
  runId++;
  sel = null;
  drag = null;
  ghost = null;
  hidePanel(sh);
  setLive(true);
  focusStage(sh);
  persist();
  loop.wake();
}

const key = (id: string) => `save:${GAME}:${id}`;

function snap(): Snap {
  return {
    grid: [...grid],
    tray: tray.map((p) => (p ? { k: p.k, color: p.color, cells: p.cells.map((c) => [...c] as [number, number]) } : null)),
    score,
    streak,
    miss,
    rng: rng.s,
    placed,
    lines,
    charges: { ...charges },
    milestone,
    earn: earnTurn,
    cleans,
    level,
  };
}

function restore(s: Snap): void {
  grid = Array.isArray(s.grid) && s.grid.length === N * N ? s.grid.map((v) => (Number.isInteger(v) && v >= 0 && v < PAL.length ? v : 0)) : emptyGrid();
  tray = [0, 1, 2].map((i) => {
    const p = s.tray?.[i];
    return p && Array.isArray(p.cells) ? { k: p.k, color: p.color, cells: p.cells } : null;
  });
  score = s.score;
  streak = s.streak;
  miss = s.miss;
  rng.s = s.rng;
  placed = s.placed;
  lines = s.lines;
  charges = { ...s.charges };
  milestone = s.milestone ?? 0;
  earnTurn = s.earn ?? 0;
  cleans = s.cleans ?? 0;
  level = typeof s.level === "number" && s.level >= 1 && s.level <= GARDENS ? s.level : 0;
  par = level ? garden(level).par : 0;
  if (tray.every((p) => !p)) tray = deal(rng, grid);
}

function persist(): void {
  if (!live) return;
  save(key(mode.id), { ...snap(), mode: mode.id, date: runDate, seconds, hist: history.slice(-SAVED_UNDO) } satisfies Saved);
  save(`last:${GAME}`, mode.id);
}

function savedRun(id: string): Saved | null {
  const s = load<Saved | null>(key(id), null);
  if (!s || !Array.isArray(s.grid)) return null;
  if (s.mode === "daily" && !dailyStillOpen(s.date)) return null;
  return s;
}

function resume(s: Saved): void {
  mode = info.modes.find((m) => m.id === s.mode) ?? info.modes[0]!;
  runStart(mode.id, { resumed: true });
  rng = new Rand(1);
  restore(s);
  seconds = s.seconds || 0;
  runDate = s.date || todayKey();
  shown = score;
  history = Array.isArray(s.hist) ? s.hist.filter((h) => h && Array.isArray(h.grid)).slice(-SAVED_UNDO) : [];
  start();
  checkStuck();
}

function finish(): void {
  live = false;
  setLive(false);
  remove(key(mode.id));
  if (level) {
    trailEnd(false);
    return;
  }
  endRun(sh, {
    mode,
    modes: BOARD_MODES,
    score,
    seconds,
    detail: `${lines} lines · ${placed} shapes`,
    title: "Game Over",
    facts: [
      ["Lines cleared", String(lines)],
      ["Shapes placed", String(placed)],
      ...(cleans ? [["Board clears", String(cleans)] as [string, string]] : []),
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
    reopen: showMenu,
    blurb: "Drag blocks onto the board. Fill a row or column to clear it. Clear lines on back-to-back turns for a combo streak.",
    modes: info.modes,
    best: (m) => (m.id === "trail" ? 0 : best(GAME, m.id)),
    onPlay: (m) => (m.id === "trail" ? trailMap() : fresh(m)),
    saved: (m) => {
      const s = savedRun(m.id);
      if (!s) return null;
      if (m.id === "trail") return `Level ${s.level ?? 1} · ${goldLeft(s.grid)} gold tiles left`;
      return `${shortNum(s.score)} points · ${s.lines} lines`;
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

/** The trail map, twelve gardens a page. */
function trailMap(page?: number): void {
  live = false;
  setLive(false);
  const st = trailStars();
  const next = st.findIndex((v) => v === 0);
  const pages = Math.ceil(GARDENS / PAGE);
  const pg = Math.max(0, Math.min(pages - 1, page ?? Math.floor((next < 0 ? GARDENS - 1 : next) / PAGE)));
  const acts: Action[] = [];
  for (let n = pg * PAGE + 1; n <= Math.min(GARDENS, (pg + 1) * PAGE); n++) {
    const s = st[n - 1] ?? 0;
    const open = gardenOpen(n, st);
    acts.push({
      label: String(n),
      sub: open ? (s ? "★".repeat(s) + "☆".repeat(3 - s) : "New") : "Locked",
      primary: open && n === next + 1,
      disabled: !open,
      onClick: () => fresh(mode.id === "trail" ? mode : info.modes.find((m) => m.id === "trail")!, n),
    });
  }
  const total = st.reduce((a, b) => a + b, 0);
  acts.push({ label: "Back", sub: "Menu", onClick: showMenu });
  const span = (p: number) => (p < 0 || p >= pages ? "None" : `${p * PAGE + 1} to ${Math.min(GARDENS, (p + 1) * PAGE)}`);
  acts.push({ label: "Earlier", sub: span(pg - 1), disabled: pg === 0, onClick: () => trailMap(pg - 1) });
  acts.push({ label: "Later", sub: span(pg + 1), disabled: pg >= pages - 1, onClick: () => trailMap(pg + 1) });
  showPanel(sh, {
    kicker: `${total} of ${GARDENS * 3} stars`,
    title: "Levels",
    body: [h("p", { class: "gx-blurb" }, "Clear every gold tile with a full row or column. Use fewer blocks for more stars.")],
    actions: acts,
    grid: true,
  });
}

/** A trail garden ends: finished when every golden petal is cleared, lost when nothing fits. */
/**
 * The result is saved at once; only the panel waits, so leaving during the
 * bloom animation never loses a finished garden.
 */
function trailEnd(won: boolean, delay = 0): void {
  live = false;
  setLive(false);
  remove(key(mode.id));
  const n = level;
  const st = trailStars();
  const stars = won ? starsFor(placed, par) : 0;
  track("run_end", { mode: mode.id, outcome: won ? "win" : "loss", score: stars, duration_s: Math.round(seconds), level: n });
  if (won) {
    st[n - 1] = Math.max(st[n - 1] ?? 0, stars);
    save(TRAIL_KEY, st);
    journal.max("trail", n);
    journal.max("stars", st.reduce((a, b) => a + b, 0));
    check(0);
  }
  const id = runId;
  const show = (late: boolean) => {
    if (id !== runId || (late && panelOpen(sh))) return;
    if (won) {
      chime(523, 6, 0.07);
      buzz([20, 40, 20, 40, 60]);
    }
    trailPanel(won, n, stars);
  };
  if (delay) setTimeout(() => show(true), delay);
  else show(false);
}

function trailPanel(won: boolean, n: number, stars: number): void {
  const acts: Action[] = [];
  if (won && n < GARDENS) acts.push({ label: `Level ${n + 1}`, primary: true, onClick: () => fresh(mode, n + 1) });
  acts.push({ label: won ? "Replay" : "Retry", primary: !won, sub: won && stars < 3 ? `${par} blocks or fewer for three stars` : undefined, onClick: () => fresh(mode, n) });
  acts.push({ label: "Level select", onClick: () => trailMap() });
  showPanel(sh, {
    kicker: `Level ${n}`,
    title: won ? "Level Complete!" : "Level Failed",
    body: [
      h("p", { class: "gx-big" }, won ? "★".repeat(stars) + "☆".repeat(3 - stars) : `${goldLeft(grid)} left`),
      h("p", { class: "gx-blurb" }, won ? `${placed} blocks, par ${par}.` : "No moves left. Retry and plan a different route."),
    ],
    actions: acts,
  });
}

function check(burst: number): void {
  const st = trailStars();
  journal.check(sh, {
    mode: mode.id,
    burst,
    lines,
    streak,
    cleans,
    score,
    trailDone: journal.stat("trail"),
    stars: st.reduce((a, b) => a + b, 0),
    threes: st.filter((v) => v === 3).length,
  });
}

const setLive = bindPause(sh, () => {
  if (!live || panelOpen(sh)) return;
  showPanel(sh, {
    kicker: mode.label,
    title: "Paused",
    actions: [
      { label: "Resume", primary: true, onClick: () => { hidePanel(sh); loop.wake(); } },
      { label: level ? "Restart level" : "New Game", onClick: () => fresh(mode, level) },
      { label: "Menu", onClick: () => { persist(); showMenu(); } },
    ],
  });
});
onLeave(() => {
  if (live && !panelOpen(sh)) sh.pause.click();
});

// ---- Playing ----
function tryPlace(i: number, cx: number, cy: number): boolean {
  const p = tray[i];
  if (!p || !fits(grid, p.cells, cx, cy)) return false;
  history.push(snap());
  if (history.length > 20) history.shift();
  const res = place(grid, p, cx, cy);
  tray[i] = null;
  sel = null;
  placed++;
  for (const [x, y] of p.cells) pop[(cy + y) * N + cx + x] = 1;
  const n = res.rows.length + res.cols.length;
  if (n) {
    streak++;
    miss = 0;
    lines += n;
  } else if (++miss >= 3) {
    streak = 0;
  }
  const g = gain(p.cells.length, n, Math.max(1, streak), n > 0 && isEmpty(grid));
  score += g;
  tone(260 + p.cells.length * 30, 0.07, { type: "triangle", vol: 0.12, vary: 0.03 });
  buzz(8);
  if (n) {
    for (const c of res.cleared) dying.push({ i: c.i, color: c.color, t: 0 });
    for (const c of res.cleared) burst(c.i, PAL[c.color]!);
    sweep(res.cleared.map((c) => c.i), n);
    const [fx, fy] = cellCenter(cx + Math.floor(size(p.cells)[0] / 2), cy);
    floats.push({ t: `+${shortNum(g)}`, x: fx, y: fy, a: 1, s: n > 1 ? 26 : 20 });
    chime(523 * 2 ** (Math.min(streak, 8) / 12), Math.min(5, 1 + n), 0.05);
    shake = Math.min(10, 3 + n * 2);
    buzz(n > 1 ? [15, 30, 20] : 15);
    if (n >= 2) earn(n);
    if (streak >= 3) toast(sh, `Combo x${streak}`, 900);
    if (isEmpty(grid)) {
      cleans++;
      toast(sh, "Board clear! +300", 1500);
    }
    const gold = res.cleared.filter((c) => c.color === GOLD).length;
    if (gold && level) {
      chime(784, 3, 0.05);
      const left = goldLeft(grid);
      if (left) toast(sh, left === 1 ? "1 gold tile left" : `${left} gold tiles left`, 1300);
    }
    if (!level) {
      journal.add("lines", n);
      journal.max("burst", n);
      journal.max("streak", streak);
    }
  }
  if (level && goldLeft(grid) === 0) {
    loop.wake();
    trailEnd(true, 650);
    return true;
  }
  if (!level) check(n);
  if (Math.floor(score / 1500) > milestone && mode.id !== "zen" && !level) {
    milestone = Math.floor(score / 1500);
    charges.rotate++;
    toast(sh, "+1 rotate", 1200);
  }
  if (tray.every((x) => !x)) tray = deal(rng, grid);
  persist();
  checkStuck();
  loop.wake();
  return true;
}

function earn(n: number): void {
  if (mode.id === "zen") {
    charges.refresh++;
    toast(sh, `${n} lines! +1 refresh`, 1300);
    return;
  }
  const k = (["rotate", "undo", "refresh"] as const)[earnTurn++ % 3]!;
  charges[k]++;
  toast(sh, `${n} lines! +1 ${k}`, 1300);
}

function checkStuck(): void {
  const left = tray.filter((p): p is Piece => !!p);
  if (left.some((p) => fitsAnywhere(grid, p.cells))) return;
  // Only the turns the player can pay for count as a way forward.
  const turnable = charges.rotate > 0 && left.some((p) => fitsTurned(grid, p.cells, charges.rotate));
  if (turnable) {
    toast(sh, "No moves. Try a Rotate.", 2200);
    return;
  }
  if (charges.refresh > 0 || (charges.undo > 0 && history.length)) offerRescue();
  else {
    const id = runId;
    setTimeout(() => {
      if (live && id === runId) finish();
    }, 500);
  }
}

function offerRescue(): void {
  const acts: Action[] = [];
  if (charges.refresh > 0) acts.push({ label: `Refresh blocks (${charges.refresh} left)`, primary: true, onClick: () => { hidePanel(sh); useCharge("refresh"); } });
  if (charges.undo > 0 && history.length) acts.push({ label: `Undo last move (${charges.undo >= FREE ? "free" : `${charges.undo} left`})`, onClick: () => { hidePanel(sh); useCharge("undo"); } });
  acts.push({ label: "End game", onClick: finish });
  showPanel(sh, { kicker: mode.label, title: "No moves left!", actions: acts });
}

function useCharge(k: keyof Charges): void {
  if (!live) return;
  if (charges[k] <= 0) {
    toast(sh, `No ${k} left. Clear two lines at once to earn one.`, 2000);
    return;
  }
  if (k === "rotate") {
    if (sel == null) {
      const only = tray.findIndex((p) => !!p);
      if (tray.filter(Boolean).length === 1) sel = only;
      else {
        toast(sh, "Select a block first, then rotate", 1500);
        return;
      }
    }
    const p = tray[sel]!;
    p.cells = rotate(p.cells as Cells);
    if (charges.rotate < FREE) charges.rotate--;
    tone(480, 0.07, { to: 720, vol: 0.1 });
    placeCursor();
  } else if (k === "refresh") {
    history.push(snap());
    if (history.length > 20) history.shift();
    tray = [makePiece(rng), makePiece(rng), makePiece(rng)];
    if (!tray.some((p) => p && fitsAnywhere(grid, p.cells))) tray = deal(rng, grid);
    charges.refresh--;
    sel = null;
    noise(0.15, 0.12, 2400);
  } else {
    const s = history.pop();
    if (!s) {
      toast(sh, "Nothing to undo yet");
      return;
    }
    const left = charges.undo >= FREE ? FREE : charges.undo - 1;
    restore(s);
    charges.undo = left;
    shown = score;
    sel = null;
    tone(520, 0.1, { to: 300, vol: 0.1 });
  }
  persist();
  checkStuck();
  loop.wake();
}

function placeCursor(): void {
  const p = sel != null ? tray[sel] : null;
  if (!p) return;
  const [w, h] = size(p.cells);
  cursor = [Math.min(cursor[0], N - w), Math.min(cursor[1], N - h)];
  if (!fits(grid, p.cells, ...cursor))
    for (let y = 0; y <= N - h; y++)
      for (let x = 0; x <= N - w; x++)
        if (fits(grid, p.cells, x, y)) {
          cursor = [x, y];
          return;
        }
}

/** A cleared line flashes as a ring per row or column, louder for more lines at once. */
function sweep(cells: number[], n: number): void {
  const rows = new Set(cells.map((i) => Math.floor(i / N)));
  const cols = new Set(cells.map((i) => i % N));
  for (const r of rows) if (cells.filter((i) => Math.floor(i / N) === r).length === N) fx.ring(L.bx + (L.cell * N) / 2, L.by + (r + 0.5) * L.cell, "#fff3f6", L.cell * N * 0.55, 0.4, 3);
  for (const k of cols) if (cells.filter((i) => i % N === k).length === N) fx.ring(L.bx + (k + 0.5) * L.cell, L.by + (L.cell * N) / 2, "#fff3f6", L.cell * N * 0.55, 0.4, 3);
  if (n >= 2) fx.text(L.bx + (L.cell * N) / 2, L.by + (L.cell * N) / 2, n >= 4 ? "Full bloom!" : n === 3 ? "Triple!" : "Double!", "#a3434b", n >= 3 ? 30 : 24, 1);
}

function cellCenter(x: number, y: number): [number, number] {
  return [L.bx + (x + 0.5) * L.cell, L.by + (y + 0.5) * L.cell];
}

function burst(i: number, c: string): void {
  const [x, y] = cellCenter(i % N, Math.floor(i / N));
  fx.burst(x, y, 4, c, { kind: 2, speed: 180, size: 6, grav: 500, life: 0.75 });
  fx.burst(x, y, 1, "#fff3f6", { kind: 1, speed: 40, size: 9, grav: -20, life: 0.6 });
}

// ---- Input ----
function slotAt(x: number, y: number): number | null {
  if (y < L.trayY - 10 || y > L.trayY + L.trayH + 10) return null;
  for (let i = 0; i < 3; i++) {
    const [cx] = slotCenter(i);
    const sw = L.pw / 3;
    if (Math.abs(x - cx) <= sw / 2 && tray[i]) return i;
  }
  return null;
}

/** Top left of the shape while dragging. On touch it floats above the finger. */
function dragOrigin(): [number, number] {
  const p = drag && tray[drag.i];
  if (!drag || !p) return [0, 0];
  const [w, h] = size(p.cells);
  let lift = drag.touch ? L.cell * 1.4 + h * L.cell * 0.5 : 0;
  // Near the bottom edge the lift shrinks, so a finger at the canvas edge still reaches the last row.
  const edge = L.h - 4;
  const room = edge - (L.by + (N - h) * L.cell + (h * L.cell) / 2);
  if (lift > room) {
    const from = edge - 3 * L.cell;
    const k = Math.min(1, Math.max(0, (drag.y - from) / (edge - from)));
    lift += (Math.max(0, room) - lift) * k;
  }
  return [drag.x - (w * L.cell) / 2, drag.y - (h * L.cell) / 2 - lift];
}

function updateGhost(): void {
  const p = drag && tray[drag.i];
  if (!p) {
    ghost = null;
    return;
  }
  const [ox, oy] = dragOrigin();
  const gx = Math.round((ox - L.bx) / L.cell);
  const gy = Math.round((oy - L.by) / L.cell);
  const [w, h] = size(p.cells);
  if (gx < -1 || gy < -1 || gx + w > N + 1 || gy + h > N + 1) {
    ghost = null;
    return;
  }
  ghost = { x: gx, y: gy, ok: fits(grid, p.cells, gx, gy) };
}

pointer(sh.canvas, {
  down: (x, y, e) => {
    if (!live || panelOpen(sh)) return;
    const i = slotAt(x, y);
    if (i != null) {
      drag = { i, x, y, sx: x, sy: y, touch: e.pointerType !== "mouse", moved: false };
      updateGhost();
      tone(300, 0.04, { vol: 0.05 });
      loop.wake();
    }
  },
  move: (x, y) => {
    if (!drag) return;
    drag.x = x;
    drag.y = y;
    if (Math.hypot(x - drag.sx, y - drag.sy) > 8) drag.moved = true;
    updateGhost();
    loop.wake();
  },
  // The browser took the pointer (a scroll, a system gesture): drop the shape back in the tray.
  cancel: () => {
    drag = null;
    ghost = null;
    loop.wake();
  },
  up: (x, y) => {
    if (!live || panelOpen(sh)) {
      drag = null;
      ghost = null;
      return;
    }
    if (drag) {
      const d = drag;
      const g = ghost;
      drag = null;
      ghost = null;
      if (!d.moved) {
        sel = sel === d.i ? null : d.i;
        placeCursor();
      } else if (g?.ok) tryPlace(d.i, g.x, g.y);
      else if (g) {
        tone(140, 0.1, { type: "square", vol: 0.05 });
        buzz(20);
      }
      loop.wake();
      return;
    }
    if (y >= L.toolY && y <= L.toolY + L.toolH) {
      const t = L.tools.find((b) => x >= b.x && x <= b.x + b.w);
      if (t) {
        useCharge(t.k);
        return;
      }
    }
    // Tap the garden with a shape picked: place it centred on the tap.
    const p = sel != null ? tray[sel] : null;
    const cx = Math.floor((x - L.bx) / L.cell);
    const cy = Math.floor((y - L.by) / L.cell);
    if (p && cx >= 0 && cy >= 0 && cx < N && cy < N) {
      const [w, h] = size(p.cells);
      const ax = cx - Math.floor((w - 1) / 2);
      const ay = cy - Math.floor((h - 1) / 2);
      if (!tryPlace(sel!, ax, ay)) {
        cursor = [Math.max(0, Math.min(N - w, ax)), Math.max(0, Math.min(N - h, ay))];
        toast(sh, "Invalid placement", 900);
        loop.wake();
      }
    }
  },
});

window.addEventListener("keydown", (e) => {
  if (!live || panelOpen(sh) || e.metaKey || e.ctrlKey || e.altKey || forControl(e)) return;
  const k = e.key;
  if (k >= "1" && k <= "3") {
    const i = Number(k) - 1;
    if (tray[i]) {
      sel = i;
      placeCursor();
    }
  } else if (k === "r" || k === "R") useCharge("rotate");
  else if (k === "u" || k === "z") useCharge("undo");
  else if (k === "n" || k === "N") useCharge("refresh");
  else if (sel != null && tray[sel] && k.startsWith("Arrow")) {
    const [w, h] = size(tray[sel]!.cells);
    const [dx, dy] = k === "ArrowLeft" ? [-1, 0] : k === "ArrowRight" ? [1, 0] : k === "ArrowUp" ? [0, -1] : [0, 1];
    cursor = [Math.max(0, Math.min(N - w, cursor[0] + dx)), Math.max(0, Math.min(N - h, cursor[1] + dy))];
  } else if ((k === "Enter" || k === " ") && sel != null) {
    if (!tryPlace(sel, ...cursor)) toast(sh, "Invalid placement", 900);
  } else return;
  e.preventDefault();
  loop.wake();
});

setInterval(() => {
  if (live && !document.hidden && !panelOpen(sh)) seconds++;
}, 1000);

// ---- Frame ----
function update(dt: number): void {
  for (let i = 0; i < pop.length; i++) if (pop[i]! > 0) pop[i] = Math.max(0, pop[i]! - dt * 5);
  for (const d of dying) d.t += dt * 3.2;
  dying = dying.filter((d) => d.t < 1);
  fx.step(dt);
  for (const f of floats) {
    f.y -= 36 * dt;
    f.a -= dt * 1.1;
  }
  floats = floats.filter((f) => f.a > 0);
  shake = Math.max(0, shake - dt * 40);
  shown += (score - shown) * Math.min(1, dt * 10);
  if (Math.abs(score - shown) < 1) shown = score;
}

function busy(): boolean {
  return !!(drag || dying.length || fx.busy || floats.length || shake > 0 || shown !== score || pop.some((v) => v > 0));
}

function drawPiece(c: CanvasRenderingContext2D, p: Piece, x: number, y: number, cs: number, img: HTMLCanvasElement[], alpha = 1): void {
  c.globalAlpha = alpha;
  for (const [px, py] of p.cells) c.drawImage(img[p.color]!, x + px * cs, y + py * cs, cs, cs);
  c.globalAlpha = 1;
}

/** A white five-petal flower marks a golden cell, so it reads without colour. */
function petal(c: CanvasRenderingContext2D, x: number, y: number, s: number): void {
  c.fillStyle = "rgba(255,255,255,0.92)";
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2 - Math.PI / 2;
    c.beginPath();
    c.ellipse(x + Math.cos(a) * s * 0.14, y + Math.sin(a) * s * 0.14, s * 0.1, s * 0.07, a, 0, Math.PI * 2);
    c.fill();
  }
  c.fillStyle = "#c0392b";
  c.beginPath();
  c.arc(x, y, s * 0.07, 0, Math.PI * 2);
  c.fill();
}

function render(): boolean {
  const c = view.ctx;
  if (!backdrop(c, L.w, L.h, view.dpr)) {
    c.fillStyle = "#fbeef0";
    c.fillRect(0, 0, L.w, L.h);
  }
  c.save();
  if (shake > 0) c.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);

  // Garden bed
  c.fillStyle = "rgba(241,214,220,0.9)";
  roundRect(c, L.bx - 6, L.by - 6, L.cell * N + 12, L.cell * N + 12, 14);
  c.fill();
  // Rows and columns the dragged shape would complete glow, so the player sees the payoff.
  const glow = new Set<number>();
  const held = drag ? tray[drag.i] : sel != null ? tray[sel] : null;
  const at = drag ? ghost : held ? { x: cursor[0], y: cursor[1], ok: fits(grid, held.cells, cursor[0], cursor[1]) } : null;
  if (held && at?.ok) {
    const g2 = [...grid];
    for (const [x, y] of held.cells) g2[(at.y + y) * N + at.x + x] = 1;
    for (let i = 0; i < N; i++) {
      let r = true;
      let col = true;
      for (let j = 0; j < N; j++) {
        if (!g2[i * N + j]) r = false;
        if (!g2[j * N + i]) col = false;
      }
      if (r) for (let j = 0; j < N; j++) glow.add(i * N + j);
      if (col) for (let j = 0; j < N; j++) glow.add(j * N + i);
    }
  }
  for (let i = 0; i < N * N; i++) {
    const x = L.bx + (i % N) * L.cell;
    const y = L.by + Math.floor(i / N) * L.cell;
    const v = grid[i]!;
    if (!v) {
      c.fillStyle = glow.has(i) ? "#f7b9c7" : (i + Math.floor(i / N)) % 2 ? "#f6e1e5" : "#f9e8eb";
      roundRect(c, x + 2, y + 2, L.cell - 4, L.cell - 4, L.cell * 0.18);
      c.fill();
    } else {
      const s = 1 + pop[i]! * 0.18;
      const o = (L.cell * (s - 1)) / 2;
      c.drawImage(tiles[v]!, x - o, y - o, L.cell * s, L.cell * s);
      if (v === GOLD) petal(c, x + L.cell / 2, y + L.cell / 2, L.cell * s);
      if (glow.has(i)) {
        c.fillStyle = "rgba(255,255,255,0.35)";
        roundRect(c, x + 2, y + 2, L.cell - 4, L.cell - 4, L.cell * 0.18);
        c.fill();
      }
    }
  }
  for (const d of dying) {
    const x = L.bx + (d.i % N) * L.cell;
    const y = L.by + Math.floor(d.i / N) * L.cell;
    const s = 1 - d.t;
    c.globalAlpha = 1 - d.t * 0.6;
    c.drawImage(tiles[d.color]!, x + (L.cell * (1 - s)) / 2, y + (L.cell * (1 - s)) / 2, L.cell * s, L.cell * s);
    c.globalAlpha = 1;
  }
  // Ghost of where the shape lands
  if (held && at && at.ok) drawPiece(c, held, L.bx + at.x * L.cell, L.by + at.y * L.cell, L.cell, tiles, 0.45);
  else if (held && at && !drag) {
    c.strokeStyle = "#a3434b";
    c.lineWidth = 2;
    for (const [px, py] of held.cells) c.strokeRect(L.bx + (at.x + px) * L.cell + 3, L.by + (at.y + py) * L.cell + 3, L.cell - 6, L.cell - 6);
  }
  c.restore();

  // HUD
  c.textBaseline = "alphabetic";
  c.textAlign = "left";
  c.fillStyle = "#7a4652";
  c.font = "800 12px Nunito, system-ui, sans-serif";
  c.fillText(level ? `LEVEL ${level}` : "SCORE", 14, 20);
  c.fillStyle = "#3a2f2a";
  const big = Math.round(Math.min(32, L.hud * 0.46));
  c.font = `800 ${big}px Fraunces, Georgia, serif`;
  c.fillText(level ? `✿ ${goldLeft(grid)}` : shortNum(shown), 14, 20 + big);
  c.textAlign = "right";
  c.fillStyle = "#7a4652";
  c.font = "800 12px Nunito, system-ui, sans-serif";
  c.fillText(level ? `MOVES ${placed} · PAR ${par}` : `BEST ${shortNum(Math.max(best(GAME, mode.id), score))}`, L.w - 14, 20);
  if (streak > 0) {
    c.fillStyle = "#a3434b";
    c.font = `800 ${Math.round(big * 0.7)}px Nunito, system-ui, sans-serif`;
    c.fillText(`Combo x${streak}`, L.w - 14, 20 + big * 0.85);
    // Grace pips: placements left before the streak fades.
    for (let i = 0; i < 3; i++) {
      c.fillStyle = i < 3 - miss ? "#a3434b" : "#e5c3ca";
      c.beginPath();
      c.arc(L.w - 18 - i * 12, 20 + big * 0.85 + 10, 4, 0, Math.PI * 2);
      c.fill();
    }
  }

  // Charges
  for (const t of L.tools) {
    const n = charges[t.k];
    c.fillStyle = n > 0 ? "#fffaf2" : "#efe3e5";
    roundRect(c, t.x, L.toolY, t.w, L.toolH, 12);
    c.fill();
    c.strokeStyle = t.k === "rotate" && sel != null ? "#a3434b" : "#e3c9cf";
    c.lineWidth = t.k === "rotate" && sel != null ? 2.5 : 1.5;
    c.stroke();
    c.fillStyle = n > 0 ? "#3a2f2a" : "#8a7072";
    c.textAlign = "center";
    c.textBaseline = "middle";
    const name = t.k === "rotate" ? "Rotate" : t.k === "refresh" ? "Refresh" : "Undo";
    const label = `${name} · ${n >= FREE ? "free" : n}`;
    c.font = "800 14px Nunito, system-ui, sans-serif";
    const fit = (t.w - 10) / c.measureText(label).width;
    if (fit < 1) c.font = `800 ${Math.max(10, Math.floor(14 * fit))}px Nunito, system-ui, sans-serif`;
    c.fillText(label, t.x + t.w / 2, L.toolY + L.toolH / 2 + 1);
  }

  // Tray
  for (let i = 0; i < 3; i++) {
    const p = tray[i];
    const [cx, cy] = slotCenter(i);
    if (sel === i && !drag) {
      c.fillStyle = "#f6d3da";
      const bw = L.pw / 3 - 6;
      const bh = Math.min(L.trayH - 6, bw);
      roundRect(c, cx - bw / 2, cy - bh / 2, bw, bh, 12);
      c.fill();
    }
    if (!p || (drag && drag.i === i)) continue;
    const [w, h] = size(p.cells);
    const fitsNow = fitsAnywhere(grid, p.cells);
    const k = trayFit(w, h);
    drawPiece(c, p, cx - (w * k) / 2, cy - (h * k) / 2, k, mini, fitsNow ? 1 : 0.35);
  }
  if (drag && tray[drag.i]) {
    const [ox, oy] = dragOrigin();
    drawPiece(c, tray[drag.i]!, ox, oy, L.cell, tiles, 0.95);
  }

  fx.draw(c, "Nunito, system-ui, sans-serif");
  c.textAlign = "center";
  c.textBaseline = "middle";
  for (const f of floats) {
    c.globalAlpha = Math.max(0, f.a);
    c.fillStyle = "#3a2f2a";
    c.font = `800 ${f.s}px Nunito, system-ui, sans-serif`;
    c.fillText(f.t, f.x, f.y);
  }
  c.globalAlpha = 1;
  return busy();
}

renderPageBoards(GAME, BOARD_MODES);
boot(sh, showMenu);
// Tile sprites are baked at layout, so each picture that arrives (even late) rebuilds them.
onArtFrame(() => layout(view));
void loadArt();
