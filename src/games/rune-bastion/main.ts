import { gameBySlug } from "../catalog";
import { adaptive, fitCanvas, type View } from "../core/canvas";
import { Loop, onLeave } from "../core/loop";
import { Rand, dailySeed, dailyStillOpen, dayOf, randomSeed, todayKey } from "../core/rng";
import { load, save, remove, buzz } from "../core/store";
import { tone, chime, noise } from "../core/audio";
import { best } from "../core/scores";
import { pointer, Keys } from "../core/input";
import { shell, boot, menu, showPanel, hidePanel, panelOpen, bindPause, endRun, recordRun, renderPageBoards, toast, focusStage, h, type Mode, type Action } from "../core/ui";
import { Journal } from "../core/journal";
import { Fx } from "../core/fx";
import { CELL, COLS, ROWS, MAPS, MODS, TOWERS, SPELLS, TARGETS, ENEMIES, BIOME_NAME, DIFF_NAME, runeCost, starsFor, type Diff, type EnemyKind, type MapDef, type Runes, type TowerKind } from "./content";
import { World, type Config, type Enemy, type Snapshot, type Tower } from "./sim";
import { FEATS, RECORDS, type Ctx } from "./feats";
import { BIOME_TINT, drawBeam, drawEnemy, drawRange, drawShot, drawTower, drawWorldFx, drawZap, loadArt, paintField } from "./paint";
import { W, HUD_H, FIELD_H, TRAY_Y, TOTAL_H, drawTop, drawTray, hitButton, trayButtons, type Btn, type UiState } from "./hud";
import { GAME as SLUG, branchPanel, cleared, codexPanel, diffPanel, loadRunes, runePanel, stagePanel, totalStars, towerPanel } from "./panels";

/**
 * Rune Bastion: a tower defense with twelve stages, six towers that each
 * split into two paths, three spells and a rune tree bought with stars.
 * The battlefield is a fixed 8 by 13 grid, scaled to fit the stage.
 */
const info = gameBySlug(SLUG);
const sh = shell();
const GAME = info.slug;
const journal = new Journal<Ctx>(GAME, FEATS, RECORDS);
const fx = new Fx(260, 24, 22);
const keys = new Keys(["Space", "Enter", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Digit1", "Digit2", "Digit3", "Digit4", "Digit5", "Digit6"]);

interface RunCfg {
  mapIdx: number;
  waves: number;
  boss: EnemyKind | null;
  tier: number;
  pool: number;
  diff: Diff;
  mods: string[];
  allowed: TowerKind[];
  endless: boolean;
  seed: number;
  runes: Runes;
}

interface Saved {
  mode: string;
  date: string;
  cfg: RunCfg;
  snap: Snapshot;
  seconds: number;
  bosses: string[];
}

let mode: Mode = info.modes[0]!;
let run: RunCfg | null = null;
let world: World | null = null;
let runDate = todayKey();
let live = false;
let seconds = 0;
let shownGold = 0;
let bosses: string[] = [];
/** Kills not yet added to the lifetime record; written at each wave break. */
let pendingKills = 0;
let dirty = false;
let wasCalm = true;
let over = false;
const ui: UiState = { armed: null, aiming: -1, sel: null, speed: 1, hint: "" };
let hintT = 0;
let hover: { x: number; y: number } | null = null;
/** Keyboard tile cursor; null until an arrow key is pressed. */
let kcur: { c: number; r: number } | null = null;
/** Highest wave already counted in the journal for this run. */
let counted = 0;
/**
 * Next Wave was pressed while the last shells landed. The world holds the quoted
 * bonus (saved with the checkpoint); the wave starts once the break is saved.
 */
let callSoon = false;
let btns: Btn[] = [];
let clock = 0;
/** Painted ground for the current map at the current scale. */
let field: HTMLCanvasElement | null = null;
let fieldKey = "";
/** True while the field was painted before all of its art had finished loading. */
let fieldWaiting = false;
let fieldRetry = 0;

// ---- Layout ----
const L = { s: 1, ox: 0, oy: 0, w: 1, h: 1, dpr: 1 };
const loop = new Loop(update, render);
const view: View = fitCanvas(sh.canvas, (v) => {
  L.w = v.w;
  L.h = v.h;
  L.dpr = v.dpr;
  L.s = Math.min(v.w / W, v.h / TOTAL_H);
  L.ox = (v.w - W * L.s) / 2;
  L.oy = (v.h - TOTAL_H * L.s) / 2;
  loop.wake();
});
adaptive(loop, view);

const toWorld = (x: number, y: number): [number, number] => [(x - L.ox) / L.s, (y - L.oy) / L.s];

// ---- Run setup ----

function campaignCfg(i: number, diff: Diff): RunCfg {
  const m = MAPS[i]!;
  return { mapIdx: i, waves: m.waves, boss: m.boss ?? null, tier: i, pool: i, diff, mods: [], allowed: [], endless: false, seed: randomSeed(), runes: loadRunes() };
}

function endlessCfg(i: number): RunCfg {
  return { mapIdx: i, waves: Infinity, boss: null, tier: i, pool: 11, diff: 0, mods: [], allowed: [], endless: true, seed: randomSeed(), runes: loadRunes() };
}

/** Today's battlefield: one map, one twist, four of the six towers, the same for everyone and played without runes. */
export function dailyCfg(date: string): RunCfg {
  const seed = dailySeed(GAME, dayOf(date));
  const rng = new Rand(seed);
  const mapIdx = rng.int(0, MAPS.length - 1);
  const mod = MODS[rng.int(0, MODS.length - 1)]!.id;
  const kinds = TOWERS.map((t) => t.kind);
  for (let i = kinds.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [kinds[i], kinds[j]] = [kinds[j]!, kinds[i]!];
  }
  const bossList: EnemyKind[] = ["golem", "wyrm", "lich"];
  return { mapIdx, waves: 20, boss: MAPS[mapIdx]!.boss ?? bossList[rng.int(0, 2)]!, tier: 5, pool: 11, diff: 0, mods: [mod], allowed: kinds.slice(0, 4), endless: false, seed, runes: {} };
}

function makeWorld(r: RunCfg): World {
  const base = MAPS[r.mapIdx]!;
  const map: MapDef = { ...base, waves: r.waves, ...(r.boss ? { boss: r.boss } : {}) };
  if (!r.boss) delete (map as { boss?: EnemyKind }).boss;
  const cfg: Config = { map, mapIdx: r.mapIdx, tier: r.tier, pool: r.pool, diff: r.diff, mods: r.mods, runes: r.runes, endless: r.endless, waves: r.waves, seed: r.seed, allowed: r.allowed };
  return new World(cfg);
}

function start(m: Mode, r: RunCfg, snap?: Snapshot): void {
  mode = m;
  run = r;
  world = makeWorld(r);
  if (snap) world.restore(snap);
  shownGold = world.gold;
  over = false;
  dirty = !snap;
  wasCalm = true;
  counted = world.wave;
  callSoon = false;
  kcur = null;
  pendingKills = 0;
  ui.armed = null;
  ui.aiming = -1;
  ui.sel = null;
  ui.speed = 1;
  fx.clear();
  fieldKey = "";
  if (!snap) {
    seconds = 0;
    bosses = [];
    journal.add("runs");
  }
  hint(snap ? `Wave ${world.wave} of ${fmtTotal()} · run resumed` : r.allowed.length ? `Today: ${r.allowed.map(name).join(", ")} only` : "Pick a tower below, then tap a free tile.", 3.5);
  hidePanel(sh);
  live = true;
  setLive(true);
  keys.enabled = true;
  focusStage(sh);
  loop.wake();
}

const name = (k: TowerKind) => TOWERS.find((t) => t.kind === k)!.name;
const fmtTotal = () => (world && Number.isFinite(world.total) ? String(world.total) : "∞");

function hint(text: string, s = 2.2): void {
  ui.hint = text;
  hintT = s;
}

// ---- Saves ----

const saveKey = (id: string) => `save:${GAME}:${id}`;

function persist(): void {
  if (!live || !world || !run || over) return;
  const s: Saved = { mode: mode.id, date: runDate, cfg: run, snap: world.snapshot(), seconds, bosses };
  save(saveKey(mode.id), s);
  save(`last:${GAME}`, mode.id);
}

function savedRun(id: string): Saved | null {
  const s = load<Saved | null>(saveKey(id), null);
  if (!s || !s.cfg || !s.snap || typeof s.cfg.mapIdx !== "number" || !MAPS[s.cfg.mapIdx]) return null;
  if (s.mode === "daily" && !dailyStillOpen(s.date)) return null;
  // JSON has no Infinity; an Endless run comes back with null waves.
  if (s.cfg.endless) s.cfg.waves = Infinity;
  return s;
}

function resume(s: Saved): void {
  const m = info.modes.find((x) => x.id === s.mode) ?? info.modes[0]!;
  runDate = s.date || todayKey();
  seconds = s.seconds || 0;
  bosses = Array.isArray(s.bosses) ? s.bosses : [];
  start(m, s.cfg, s.snap);
}

// ---- Feats and records ----

function ctx(won: boolean): Ctx {
  const w = world!;
  let maxLevel = 0;
  for (const t of w.towers) maxLevel = Math.max(maxLevel, t.lvl);
  return {
    mode: mode.id,
    stage: mode.id === "campaign" ? run!.mapIdx : -1,
    diff: run!.diff,
    won,
    wave: w.wave,
    livesLost: w.maxLives - w.lives,
    kinds: w.built.size,
    maxLevel,
    gold: w.gold,
    early: w.early,
    bosses,
    cleared: cleared(journal),
    starsSpent: runeCost(loadRunes()),
    lifetimeKills: journal.stat("kills") + pendingKills,
    endlessBest: Math.max(journal.stat("endless"), run!.endless ? w.wave - 1 : 0),
  };
}

function flushKills(): void {
  if (pendingKills > 0) journal.add("kills", pendingKills);
  pendingKills = 0;
}

/** A wave break: the field is clear and the next wave has not started. */
/** Credit every wave up to `wave` once, so re-entering calm never double counts. */
function countWave(wave: number): void {
  for (; counted < wave; counted++) journal.add("waves");
}

function waveBreak(): void {
  const w = world!;
  if (w.wave > counted) {
    countWave(w.wave);
    if (run!.endless) journal.max("endless", w.wave);
    hint(`Wave ${w.wave} cleared${w.lives === w.maxLives ? " · no lives lost" : ""}`, 2.4);
    chime(523, 2, 0.08);
  }
  flushKills();
  journal.check(sh, ctx(false));
  dirty = true;
}

// ---- End of a run ----

function finish(won: boolean): void {
  const w = world!;
  const r = run!;
  over = true;
  live = false;
  keys.enabled = false;
  setLive(false);
  remove(saveKey(mode.id));
  if (won) countWave(w.wave);
  flushKills();
  const mul = [1, 1.5, 2.2][r.diff]!;
  let bonus = 0;
  let stars = 0;
  if (won) {
    bonus = Math.round(w.lives * 40 * mul);
    w.score += bonus;
    if (mode.id === "campaign") {
      const i = r.mapIdx;
      if (r.diff === 0) {
        stars = starsFor(w.lives, w.maxLives);
        journal.max(`s${i}`, stars);
      } else journal.max(r.diff === 1 ? `h${i}` : `n${i}`, 1);
    }
  }
  if (r.endless) journal.max("endless", w.lives > 0 ? w.wave : w.wave - 1);
  journal.check(sh, ctx(won));
  const reached = r.endless ? `Wave ${w.lives > 0 ? w.wave : w.wave - 1}` : `Wave ${w.wave} of ${w.total}`;
  const where = MAPS[r.mapIdx]!.name;
  const facts: [string, string][] = [
    ["Battlefield", `${where}${mode.id === "campaign" ? ` · ${DIFF_NAME[r.diff]}` : ""}`],
    ["Reached", reached],
    ["Lives left", `${w.lives} of ${w.maxLives}`],
    ["Enemies defeated", String(w.kills)],
    ["Towers", w.towers.length ? w.towers.map((t) => `${t.branch ? t.def.branches[t.branch - 1]!.name : t.def.name} ${t.lvl}`).join(", ") : "None"],
  ];
  if (bonus) facts.push(["Lives bonus", `+${bonus}`]);
  if (stars) facts.push(["Stars", "★".repeat(stars) + "☆".repeat(3 - stars)]);
  if (r.diff > 0 && won) facts.push(["Bonus star", DIFF_NAME[r.diff]]);
  if (w.interest) facts.push(["Interest earned", `${w.interest} gold`]);
  const detail = `${where} · ${reached}`;
  const started = mode.id === "daily" ? dayOf(runDate) : undefined;
  const recorded = recordRun(sh, { mode, score: w.score, detail, seconds, started });
  if (won) {
    chime(523, 5, 0.09);
    buzz([30, 40, 30]);
  } else {
    tone(196, 0.5, { type: "sawtooth", vol: 0.12, to: 98 });
    buzz(200);
  }
  // A beat to watch the field before the panel covers it.
  setTimeout(() => {
    endRun(sh, {
      mode,
      modes: info.modes,
      score: w.score,
      seconds,
      detail,
      title: won ? (r.endless ? "Fallen" : "Victory") : r.endless ? "The gate has fallen" : "Defeat",
      facts,
      started,
      recorded,
      extra: won && mode.id === "campaign" && r.mapIdx + 1 < MAPS.length ? [{ label: `Next: ${MAPS[r.mapIdx + 1]!.name}`, primary: true, onClick: () => newRun(mode, campaignCfg(r.mapIdx + 1, 0)) }] : [],
      onAgain: () => newRun(mode, mode.id === "daily" ? dailyCfg(runDate) : r.endless ? endlessCfg(r.mapIdx) : campaignCfg(r.mapIdx, r.diff)),
      onMenu: showMenu,
    });
  }, 900);
}

function newRun(m: Mode, r: RunCfg): void {
  runDate = todayKey();
  if (m.id === "daily") r = dailyCfg(runDate);
  start(m, r);
}

// ---- Menus ----

function showMenu(): void {
  live = false;
  keys.enabled = false;
  setLive(false);
  const stars = totalStars(journal);
  const free = stars - runeCost(loadRunes());
  menu(sh, {
    blurb: "Build towers, pick their paths, and hold the gate. Twelve stages, three bosses, an endless siege and a daily battlefield.",
    modes: info.modes,
    best: (m) => best(GAME, m.id),
    onPlay: (m) => {
      if (m.id === "campaign") stagePanel(sh, journal, (i) => diffPanel(sh, journal, i, (d) => newRun(m, campaignCfg(i, d)), () => showMenu()), showMenu);
      else if (m.id === "endless") endlessPanel(m);
      else newRun(m, dailyCfg(todayKey()));
    },
    extra: [
      { label: "Rune Tree", sub: `${stars} stars earned${free > 0 ? ` · ${free} to spend` : ""}`, onClick: () => runePanel(sh, journal, showMenu) },
      { label: "Codex", sub: "Towers, paths and enemies", onClick: () => codexPanel(sh, showMenu) },
      { label: "Achievements", sub: `${journal.earned}/${FEATS.length} unlocked`, onClick: () => journal.panel(sh, showMenu) },
    ],
    saved: (m) => {
      const s = savedRun(m.id);
      if (!s) return null;
      const total = s.cfg.endless ? "" : ` of ${s.cfg.waves}`;
      return `${MAPS[s.cfg.mapIdx]!.name} · wave ${s.snap.wave}${total} · ${s.snap.lives} lives`;
    },
    onResume: (m) => {
      const s = savedRun(m.id);
      if (s) resume(s);
      else showMenu();
    },
  });
  loop.wake();
}

/** Endless: any stage cleared on Normal, plus the first. Later maps start harder and give more score. */
function endlessPanel(m: Mode): void {
  const acts: Action[] = MAPS.map((mp, i) => {
    const open = i === 0 || journal.stat(`s${i}`) > 0;
    return {
      label: mp.name,
      sub: open ? `${BIOME_NAME[mp.biome]} · starts at stage ${i + 1} strength` : "Clear this stage in the Campaign",
      disabled: !open,
      onClick: () => newRun(m, endlessCfg(i)),
    };
  });
  const bestWave = journal.stat("endless");
  showPanel(sh, {
    kicker: bestWave ? `Best: wave ${bestWave}` : "One star per 10 waves",
    title: "Endless siege",
    body: [h("p", { class: "gx-blurb" }, "Waves never stop. Enemies grow stronger every wave, and a boss comes every 10th wave.")],
    actions: [...acts, { label: "Back", primary: true, onClick: showMenu }],
  });
}

const setLive = bindPause(sh, () => {
  if (!live || panelOpen(sh)) return;
  live = false;
  keys.enabled = false;
  const r = run!;
  showPanel(sh, {
    kicker: `${MAPS[r.mapIdx]!.name} · wave ${world!.wave}`,
    title: "Paused",
    actions: [
      { label: "Resume", primary: true, onClick: unpause },
      { label: "Restart", sub: "Start this battlefield over", onClick: () => newRun(mode, mode.id === "daily" ? dailyCfg(runDate) : r.endless ? endlessCfg(r.mapIdx) : campaignCfg(r.mapIdx, r.diff)) },
      { label: "Menu", sub: "Run saved at the last wave break", onClick: showMenu },
    ],
  });
});

function unpause(): void {
  live = true;
  keys.enabled = true;
  hidePanel(sh);
  focusStage(sh);
  loop.wake();
}

onLeave(() => {
  if (live && !panelOpen(sh)) sh.pause.click();
});

setInterval(() => {
  if (live && !document.hidden && !panelOpen(sh)) seconds++;
}, 1000);

// ---- Input ----

let downAt: [number, number] | null = null;

function cellAt(x: number, y: number): [number, number] {
  return [Math.floor(x / CELL), Math.floor(y / CELL)];
}

pointer(sh.canvas, {
  down: (x, y) => {
    if (!live || panelOpen(sh)) return;
    downAt = [x, y];
    const [wx, wy] = toWorld(x, y);
    hover = wy >= HUD_H && wy < TRAY_Y ? { x: wx, y: wy - HUD_H } : null;
    kcur = null;
    loop.wake();
  },
  move: (x, y) => {
    if (!live) return;
    const [wx, wy] = toWorld(x, y);
    hover = wy >= HUD_H && wy < TRAY_Y ? { x: wx, y: wy - HUD_H } : null;
    kcur = null;
  },
  up: (x, y, e) => {
    if (!live || panelOpen(sh) || !downAt) return;
    downAt = null;
    const [wx, wy] = toWorld(x, y);
    if (e.pointerType !== "mouse") hover = null;
    if (wy >= TRAY_Y) {
      const b = hitButton(btns, wx, wy);
      if (b) press(b.id);
      return;
    }
    if (wy >= HUD_H && wx >= 0 && wx < W) tapField(wx, wy - HUD_H);
  },
  cancel: () => {
    downAt = null;
    hover = null;
  },
});

function tapField(x: number, y: number): void {
  const w = world!;
  if (ui.aiming >= 0) {
    if (w.cast(ui.aiming, x, y)) {
      dirty = true;
      tone(140, 0.4, { type: "sawtooth", vol: 0.12, to: 60 });
      ui.aiming = -1;
    }
    return;
  }
  const [c, r] = cellAt(x, y);
  if (c < 0 || r < 0 || c >= COLS || r >= ROWS) return;
  if (ui.armed) {
    const t = w.build(ui.armed, c, r);
    if (t) {
      journal.add("towers");
      fx.burst(t.x, t.y + CELL * 0.3, 14, "#d8c7a0", { speed: 80, size: 3, grav: 160, life: 0.5 });
      fx.ring(t.x, t.y + CELL * 0.3, "#ffe9a8", CELL * 0.7, 0.35, 2);
      tone(330, 0.08, { type: "square", vol: 0.08 });
      tone(494, 0.12, { type: "triangle", vol: 0.08 });
      buzz(12);
      dirty = true;
      const left = w.gold >= w.price(t.def.cost);
      if (!left) ui.armed = null;
      journal.check(sh, ctx(false));
    } else if (w.towerAt(c, r)) {
      ui.armed = null;
      ui.sel = w.towerAt(c, r);
    } else hint(w.gold < w.price(TOWERS.find((d) => d.kind === ui.armed)!.cost) ? "Not enough gold" : "That tile is taken: build on open ground.");
    return;
  }
  const t = w.towerAt(c, r);
  ui.sel = t && t !== ui.sel ? t : null;
  if (t) tone(660, 0.05, { type: "triangle", vol: 0.05 });
}

function press(id: string): void {
  const w = world!;
  tone(520, 0.04, { type: "triangle", vol: 0.05 });
  if (id.startsWith("t:")) {
    const kind = id.slice(2) as TowerKind;
    if (!w.canBuild(kind)) return hint(`${name(kind)} is not in today's arsenal.`);
    ui.sel = null;
    ui.aiming = -1;
    ui.armed = ui.armed === kind ? null : kind;
    if (ui.armed && w.gold < w.price(TOWERS.find((d) => d.kind === kind)!.cost)) hint(`${name(kind)} costs ${w.price(TOWERS.find((d) => d.kind === kind)!.cost)} gold.`);
    return;
  }
  if (id.startsWith("s:")) {
    const i = Number(id.slice(2));
    const sp = SPELLS[i]!;
    if (!w.spellReady(i)) {
      if (w.wave === 0) return hint("Spells wake once the first wave starts.");
      if (sp.id === "rush" && run!.diff === 2) return hint("No Gold Rush on Nightmare.");
      return hint(`${sp.name} is ready in ${Math.ceil(w.cds[i]!)} s.`);
    }
    ui.armed = null;
    ui.sel = null;
    if (sp.aim) {
      ui.aiming = ui.aiming === i ? -1 : i;
      return;
    }
    if (w.cast(i)) dirty = true;
    return;
  }
  if (id === "speed") {
    ui.speed = ui.speed >= 3 ? 1 : ui.speed + 1;
    return;
  }
  if (id === "wave") {
    // Right after the last kill, shells may still be landing: wait for the break and
    // its save, then start the wave.
    if (w.canCall() && !w.enemies.length && !w.calm) {
      // Keep the first quote: a repeat press while queued changes nothing.
      if (!callSoon) w.promise();
      callSoon = true;
    }
    else if (w.canCall()) {
      w.callWave();
      dirty = false;
    }
    return;
  }
  const t = ui.sel;
  if (!t) return;
  if (id === "up") {
    if (w.upgrade(t)) upgraded(t);
    else hint("Not enough gold");
  } else if (id === "branch1" || id === "branch2") {
    live = false;
    keys.enabled = false;
    branchPanel(
      sh,
      w,
      t,
      id === "branch1" ? 1 : 2,
      (b) => {
        if (w.upgrade(t, b)) upgraded(t);
        unpause();
      },
      unpause,
    );
  } else if (id === "info") {
    live = false;
    keys.enabled = false;
    towerPanel(sh, w, t, unpause);
  } else if (id === "target") {
    t.target = TARGETS[(TARGETS.indexOf(t.target) + 1) % TARGETS.length]!;
    dirty = true;
  } else if (id === "sell") {
    const n = w.sell(t);
    fx.text(t.x, t.y - CELL * 0.4, `+${n}`, "#ffd75a", 14, 0.9);
    fx.burst(t.x, t.y, 12, "#a08060", { speed: 90, size: 3, grav: 200, life: 0.5 });
    noise(0.15, 0.1, 900);
    ui.sel = null;
    dirty = true;
  }
}

function upgraded(t: Tower): void {
  fx.ring(t.x, t.y, t.def.color, CELL * 0.9, 0.45, 3);
  fx.burst(t.x, t.y - CELL * 0.3, 18, t.def.color, { speed: 110, size: 3, kind: 1, life: 0.7, grav: -40 });
  chime(t.lvl >= 4 ? 587 : 523, t.lvl >= 4 ? 4 : 3, 0.06);
  buzz(15);
  dirty = true;
  journal.check(sh, ctx(false));
}

/** Arrow keys move a tile cursor; Enter then builds, selects or aims there like a tap. */
function moveCursor(k: string): void {
  const cur = kcur ?? (ui.sel ? { c: ui.sel.c, r: ui.sel.r } : { c: COLS >> 1, r: ROWS >> 1 });
  if (kcur) {
    if (k === "ArrowLeft") cur.c--;
    else if (k === "ArrowRight") cur.c++;
    else if (k === "ArrowUp") cur.r--;
    else if (k === "ArrowDown") cur.r++;
  }
  cur.c = Math.max(0, Math.min(COLS - 1, cur.c));
  cur.r = Math.max(0, Math.min(ROWS - 1, cur.r));
  kcur = cur;
  hover = { x: (cur.c + 0.5) * CELL, y: (cur.r + 0.5) * CELL };
}

function handleKeys(): void {
  for (const k of keys.take()) {
    if (k.startsWith("Digit")) {
      const t = TOWERS[Number(k.slice(5)) - 1];
      if (t) press(`t:${t.kind}`);
    } else if (k === "KeyQ") press("s:0");
    else if (k === "KeyW") press("s:1");
    else if (k === "KeyE") press("s:2");
    else if (k.startsWith("Arrow")) moveCursor(k);
    else if (k === "Enter") {
      // Enter only confirms a tile; with no cursor showing it brings the cursor back.
      if (kcur) tapField((kcur.c + 0.5) * CELL, (kcur.r + 0.5) * CELL);
      else moveCursor(k);
    } else if (k === "Space") press("wave");
    else if (k === "KeyF") press("speed");
    else if (k === "KeyU" && ui.sel) press(ui.sel.lvl === 3 ? "branch1" : "up");
    else if (k === "KeyT" && ui.sel) press("target");
    else if ((k === "Delete" || k === "Backspace") && ui.sel) press("sell");
    else if (k === "KeyX") {
      kcur = null;
      ui.armed = null;
      ui.aiming = -1;
      ui.sel = null;
    }
  }
}

// ---- Events from the simulation ----

const ENEMY_COLOR: Record<string, string> = {
  grunt: "#7bb04a",
  runner: "#e0884a",
  brute: "#8a8f9a",
  wisp: "#a070e0",
  splitter: "#7be0c0",
  imp: "#7be0c0",
  shaman: "#e0d0a0",
  shield: "#a0b8e0",
  ghost: "#c0d8ff",
  golem: "#8a8a7a",
  wyrm: "#ff7a3a",
  lich: "#b070ff",
};
const BOOM_COLOR: Record<string, string> = { frost: "#8fd8ff", plague: "#8be05a", ball: "#ffb060", cluster: "#ff9a50" };
let sndT = 0;
let hitT = 0;

function events(): void {
  const w = world!;
  for (const e of w.ev) {
    switch (e.k) {
      case "kill": {
        pendingKills++;
        const col = ENEMY_COLOR[e.kind ?? ""] ?? "#ffffff";
        const big = ENEMIES.find((d) => d.kind === e.kind)?.boss;
        fx.burst(e.x, e.y, big ? 50 : 10, col, { speed: big ? 200 : 110, size: big ? 5 : 3, grav: 220, life: big ? 1 : 0.55 });
        if (big) {
          fx.burst(e.x, e.y, 30, "#ffe9a8", { speed: 160, size: 4, kind: 1, life: 1.2, grav: -30 });
          fx.ring(e.x, e.y, "#ffe9a8", CELL * 2.5, 0.8, 4);
          fx.text(e.x, e.y - CELL, `+${e.n} gold`, "#ffd75a", 18, 1.4);
          fx.kick(10);
          fx.stop(0.1);
          chime(392, 5, 0.09);
          buzz([40, 30, 60]);
          if (e.kind && !bosses.includes(e.kind)) bosses.push(e.kind);
          journal.add("bosses");
          journal.check(sh, ctx(false));
        } else if (sndT <= 0) {
          tone(300 + Math.random() * 120, 0.06, { type: "square", vol: 0.04, to: 160 });
          sndT = 0.05;
        }
        break;
      }
      case "leak":
        fx.kick(6);
        fx.text(e.x, e.y - 10, `-${e.n} ${e.n === 1 ? "life" : "lives"}`, "#ff7a6a", 15, 1);
        fx.ring(e.x, e.y, "#ff5a4a", CELL, 0.4, 3);
        tone(150, 0.25, { type: "sawtooth", vol: 0.1, to: 90 });
        buzz(60);
        break;
      case "crit":
        fx.text(e.x, e.y - 14, `CRIT ${e.n}`, "#ffd84a", e.kind === "storm" ? 16 : 14, 0.7);
        fx.burst(e.x, e.y, 6, "#ffd84a", { speed: 120, size: 2, kind: 2, life: 0.35 });
        break;
      case "hit":
        if (e.kind === "bolt") fx.burst(e.x, e.y, 4, "#e8d8b0", { speed: 90, size: 2, life: 0.3 });
        else if (hitT <= 0 && e.kind === "orb") {
          fx.burst(e.x, e.y, 5, "#e078ff", { speed: 70, size: 2, kind: 1, life: 0.35 });
          hitT = 0.03;
        }
        break;
      case "boom": {
        const col = BOOM_COLOR[e.kind ?? ""] ?? "#ffb060";
        fx.ring(e.x, e.y, col, e.r ?? CELL, 0.35, e.kind === "frost" ? 2 : 3);
        if (e.kind === "ball" || e.kind === "cluster") {
          fx.burst(e.x, e.y, e.kind === "ball" ? 12 : 6, "#ff9a40", { speed: 120, size: 3, kind: 1, life: 0.4, grav: -20 });
          fx.burst(e.x, e.y, 6, "#5a4a3a", { speed: 90, size: 3, grav: 260, life: 0.5 });
          if (e.kind === "ball") {
            noise(0.18, 0.12, 500);
            fx.kick(1.5);
          }
        }
        break;
      }
      case "freeze":
        if (e.n === -1) {
          fx.ring(W / 2, FIELD_H / 2, "#bdeeff", FIELD_H * 0.7, 0.7, 6);
          for (const en of w.enemies) fx.burst(en.x, en.y, 5, "#bdeeff", { speed: 60, size: 3, kind: 2, life: 0.6 });
          chime(880, 3, 0.05);
        } else fx.burst(e.x, e.y, 8, "#bdeeff", { speed: 80, size: 3, kind: 2, life: 0.5 });
        break;
      case "stomp":
        fx.ring(e.x, e.y, "#c8a070", e.r ?? CELL, 0.5, 5);
        fx.burst(e.x, e.y, 20, "#8a7050", { speed: 140, size: 4, grav: 300, life: 0.6 });
        fx.kick(8);
        noise(0.3, 0.16, 300);
        hint("The Golem stomps: towers nearby are stunned.");
        break;
      case "wave":
        fx.text(W / 2, FIELD_H * 0.4, `Wave ${e.n}${run!.boss && e.n === w.total ? " · Boss" : run!.endless && e.n! % 10 === 0 ? " · Boss" : ""}`, "#fff4e0", 26, 1.4);
        tone(220, 0.3, { type: "triangle", vol: 0.1, to: 330 });
        break;
      case "banish":
        fx.ring(e.x, e.y, "#e078ff", CELL * 0.8, 0.4, 3);
        fx.burst(e.x, e.y, 12, "#e078ff", { speed: 100, size: 3, kind: 1, life: 0.5 });
        break;
      case "heal":
        fx.ring(e.x, e.y, "#7be05a", e.r ?? CELL, 0.5, 2);
        break;
      case "meteor":
        fx.ring(e.x, e.y, "#ff9a3a", e.r ?? CELL, 0.5, 6);
        fx.burst(e.x, e.y, 40, "#ffb060", { speed: 220, size: 4, kind: 1, life: 0.8, grav: -20 });
        fx.burst(e.x, e.y, 24, "#4a3426", { speed: 180, size: 4, grav: 320, life: 0.8 });
        fx.kick(12);
        fx.stop(0.06);
        noise(0.5, 0.2, 400);
        buzz(50);
        break;
      case "boss": {
        const d = ENEMIES.find((x) => x.kind === e.kind);
        toast(sh, `Boss: ${d?.name ?? "unknown"}`, 2200);
        tone(98, 0.8, { type: "sawtooth", vol: 0.12, to: 73 });
        fx.kick(5);
        break;
      }
      case "interest":
        hint(e.kind === "rush" ? `Gold Rush: +${e.n} gold` : `Wave pay and interest: +${e.n} gold`, 2);
        if (e.kind === "rush") chime(988, 3, 0.04);
        break;
      case "summon":
        fx.ring(e.x, e.y, "#b070ff", CELL * 1.2, 0.5, 3);
        fx.burst(e.x, e.y, 16, "#b070ff", { speed: 90, size: 3, kind: 1, life: 0.7 });
        break;
    }
  }
  w.ev.length = 0;
}

// ---- Update ----

function update(dt: number): void {
  clock += dt;
  fx.step(dt);
  if (hintT > 0) {
    hintT -= dt;
    if (hintT <= 0) ui.hint = "";
  }
  const w = world;
  if (!w || !live || panelOpen(sh)) return;
  handleKeys();
  if (fx.freeze > 0) return;
  sndT -= dt;
  hitT -= dt;
  for (let i = 0; i < ui.speed; i++) {
    w.step(dt);
    if (w.lives <= 0 || w.won) break;
  }
  events();
  if (ui.sel && !w.towers.includes(ui.sel)) ui.sel = null;
  shownGold += (w.gold - shownGold) * Math.min(1, dt * 10);
  if (Math.abs(w.gold - shownGold) < 0.5) shownGold = w.gold;
  if (w.lives <= 0) return finish(false);
  if (w.won) return finish(true);
  const calm = w.calm;
  if (calm && !wasCalm) waveBreak();
  wasCalm = calm;
  if (calm && dirty) {
    dirty = false;
    persist();
  }
  if (calm && callSoon) {
    callSoon = false;
    w.callWave();
  }
  if (w.gold >= 1500) journal.check(sh, ctx(false));
}

// ---- Drawing ----

const order: (Tower | Enemy)[] = [];
const depth = (o: Tower | Enemy) => ("lvl" in o ? o.y + CELL * 0.42 : o.y + o.def.size * CELL * 0.3);

function ensureField(px: number): void {
  const idx = run ? run.mapIdx : 0;
  const key = `${idx}|${px.toFixed(2)}`;
  // A field painted while art is still loading repaints once a second until it settles.
  if (key === fieldKey && field && (!fieldWaiting || clock < fieldRetry)) return;
  const m = MAPS[idx]!;
  const w = world;
  const made = paintField(m, w ? w.blocked : new Set(), w ? w.road : roadFor(m), px);
  field = made.cv;
  fieldKey = key;
  fieldWaiting = made.waiting;
  fieldRetry = clock + 1;
}

const roads = new Map<MapDef, Set<string>>();
function roadFor(m: MapDef): Set<string> {
  let r = roads.get(m);
  if (!r) {
    r = new World({ map: m, mapIdx: 0, tier: 0, pool: 0, diff: 0, mods: [], runes: {}, endless: false, waves: 1, seed: 1, allowed: [] }).road;
    roads.set(m, r);
  }
  return r;
}

function render(): boolean {
  const c = view.ctx;
  const px = L.s * L.dpr;
  c.setTransform(L.dpr, 0, 0, L.dpr, 0, 0);
  c.fillStyle = "#120c08";
  c.fillRect(0, 0, L.w, L.h);
  ensureField(px);
  const w = world;
  const [sx, sy] = fx.offset();
  // The field shakes; the bars around it stay still.
  c.setTransform(px, 0, 0, px, L.dpr * (L.ox + sx * L.s), L.dpr * (L.oy + (HUD_H + sy) * L.s));
  c.save();
  c.beginPath();
  c.rect(-20, -20, W + 40, FIELD_H + 40);
  c.clip();
  const biome = MAPS[run ? run.mapIdx : 0]!.biome;
  c.fillStyle = BIOME_TINT[biome].sky;
  c.fillRect(-20, -20, W + 40, FIELD_H + 40);
  if (field) c.drawImage(field, 0, 0, W, FIELD_H);
  if (w) drawPlay(c, w, px);
  fx.draw(c);
  c.restore();
  c.setTransform(px, 0, 0, px, L.dpr * L.ox, L.dpr * L.oy);
  if (w) {
    drawTop(c, w, Math.round(shownGold), modeTitle(), px);
    btns = trayButtons(w, ui);
    drawTray(c, w, ui, btns, px);
  }
  return live || fx.busy || !field;
}

function modeTitle(): string {
  if (!run) return "";
  const m = MAPS[run.mapIdx]!.name;
  if (mode.id === "daily") return `Daily · ${MODS.find((x) => x.id === run!.mods[0])?.name ?? ""}`;
  if (run.endless) return `Endless · ${m}`;
  return `${m}${run.diff ? ` · ${DIFF_NAME[run.diff]}` : ""}`;
}

function drawPlay(c: CanvasRenderingContext2D, w: World, px: number): void {
  // Build preview: open tiles glow, the hovered one shows its range.
  if (ui.armed) {
    c.fillStyle = "rgba(140,255,140,0.10)";
    for (let r = 0; r < ROWS; r++) for (let col = 0; col < COLS; col++) if (w.free(col, r)) c.fillRect(col * CELL + 3, r * CELL + 3, CELL - 6, CELL - 6);
    if (hover) {
      const [hc, hr] = cellAt(hover.x, hover.y);
      if (hc >= 0 && hr >= 0 && hc < COLS && hr < ROWS) {
        const ok = w.free(hc, hr);
        const st = w.stats({ def: TOWERS.find((d) => d.kind === ui.armed)!, lvl: 1, branch: 0 } as Tower);
        drawRange(c, (hc + 0.5) * CELL, (hr + 0.5) * CELL, st.range * CELL, ok);
        c.strokeStyle = ok ? "#a0ffa0" : "#ff7a6a";
        c.lineWidth = 2;
        c.strokeRect(hc * CELL + 2, hr * CELL + 2, CELL - 4, CELL - 4);
      }
    }
  }
  if (ui.sel) drawRange(c, ui.sel.x, ui.sel.y, w.stats(ui.sel).range * CELL, true);
  if (kcur && !ui.armed) {
    c.strokeStyle = "#ffe9a8";
    c.lineWidth = 2;
    c.setLineDash([6, 4]);
    c.strokeRect(kcur.c * CELL + 2, kcur.r * CELL + 2, CELL - 4, CELL - 4);
    c.setLineDash([]);
  }
  drawWorldFx(c, w, clock);
  order.length = 0;
  for (const t of w.towers) order.push(t);
  for (const e of w.enemies) order.push(e);
  order.sort((a, b) => depth(a) - depth(b));
  for (const o of order) {
    if ("lvl" in o) drawTower(c, o, px, clock, o === ui.sel);
    else drawEnemy(c, o, px, clock);
  }
  for (const t of w.towers) if (t.beam) drawBeam(c, t, clock);
  for (const s of w.shots) drawShot(c, s);
  for (const z of w.zaps) drawZap(c, z);
  if (ui.aiming >= 0 && hover) drawRange(c, hover.x, hover.y, 1.4 * CELL, true);
  // Countdown ring at each portal before a wave.
  if (w.wave === 0 || (w.countdown > 0 && w.queue.length === 0 && w.wave < w.total)) {
    const a = 0.5 + Math.sin(clock * 4) * 0.25;
    c.strokeStyle = `rgba(255,120,200,${a})`;
    c.lineWidth = 2;
    for (const rd of w.roads) {
      c.beginPath();
      c.arc(rd.pts[0]!, rd.pts[1]!, CELL * 0.6, 0, Math.PI * 2);
      c.stroke();
    }
  }
}

void loadArt().then(() => {
  fieldKey = "";
  loop.wake();
});
renderPageBoards(GAME, info.modes);
boot(sh, showMenu);
