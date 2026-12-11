import { gameBySlug } from "../catalog";
import { fitCanvas, roundRect, shortNum, type View } from "../core/canvas";
import { COLORS, spriteFor, ballSprite, setArtScale } from "./art";
import { Loop, onLeave } from "../core/loop";
import { Rand, dailySeed, dailyStillOpen, dayOf, hashString, randomSeed, todayKey } from "../core/rng";
import { load, save, remove, buzz } from "../core/store";
import { tone, chime, noise } from "../core/audio";
import { best } from "../core/scores";
import { pointer, Keys } from "../core/input";
import { shell, menu, showPanel, hidePanel, panelOpen, bindPause, endRun, renderPageBoards, toast, focusStage, h, type Mode } from "../core/ui";
import {
  W,
  H,
  BCOLS,
  BW,
  BH,
  TOP,
  type Brick,
  type Drop,
  type Levels,
  type Upgrade,
  DROPS,
  UPGRADES,
  makeStage,
  isBoss,
  bossHp,
  offers,
  lvl,
  brickPoints,
  bounceAngle,
  hitBox,
} from "./levels";
import { Journal } from "../core/journal";
import { FEATS, RECORDS, MAX_HEAT, HEAT_GATE, HEAT_RULES, heatSpeed, heatBossHp, heatLuck, heatHearts, heatShoot, heatPay, hardenWall, type Ctx } from "./heat";

/**
 * Brickwild: a brick breaker where every cleared stage adds an upgrade. The
 * field is a fixed 360 by 600 world, scaled to fit the stage, so the same run
 * plays the same on a phone and on a laptop.
 */
const info = gameBySlug("brickwild");
const sh = shell();
const GAME = info.slug;

/** Field height: at least the design height, taller on tall phones so the play area fills the screen. */
let FH = H;
let PADDLE_Y = FH - 52;
const PADDLE_H = 12;
const BALL_R = 5.5;
const WALL_TOP = 44;
const MAX_BALLS = 40;

interface Ball {
  x: number;
  y: number;
  vx: number;
  vy: number;
  stuck: boolean;
  off: number;
  /** Seconds stuck on a magnet paddle; it lets go on its own after a while. */
  held: number;
}
interface Shot {
  x: number;
  y: number;
}
interface Fall {
  x: number;
  y: number;
  kind: Drop;
}
interface Orb {
  x: number;
  y: number;
  vy: number;
}
interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
}
interface Boss {
  x: number;
  y: number;
  w: number;
  h: number;
  hp: number;
  max: number;
  vx: number;
  flash: number;
  shoot: number;
}
interface Saved {
  mode: string;
  date: string;
  rng: number;
  stage: number;
  hearts: number;
  score: number;
  levels: Levels;
  seconds: number;
  broken: number;
  bestCombo: number;
  /** True when the stage was cleared and the upgrade is still to be picked. */
  pick?: boolean;
  /** The run seed. Each wall is built from it and the stage number, so a daily wall is the same for everyone. */
  seed?: number;
  heat?: number;
  bosses?: number;
}

const journal = new Journal<Ctx>(GAME, FEATS, RECORDS);
let mode: Mode = info.modes[0]!;
let rng = new Rand(1);
let runSeed: number | undefined;
let runDate = todayKey();
let stage = 1;
let hearts = 3;
let score = 0;
let levels: Levels = {};
let seconds = 0;
let broken = 0;
let combo = 0;
let bestCombo = 0;
let heat = 0;
let bossesBeat = 0;
/** True once a heart is lost on the current stage. */
let hurt = false;
/** Bricks already added to the lifetime count. */
let logged = 0;
let live = false;
let phase: "serve" | "play" | "clear" | "over" = "serve";
let clearT = 0;

let bricks: Brick[] = [];
let grid: (Brick | null)[] = [];
let boss: Boss | null = null;
let balls: Ball[] = [];
let shots: Shot[] = [];
let falls: Fall[] = [];
let orbs: Orb[] = [];
const sparks: Spark[] = [];

const paddle = { x: W / 2, target: W / 2, w: 70, stun: 0 };
const timers = { wide: 0, slow: 0, fire: 0, laser: 0, laserCd: 0 };
let net = 0;
let shake = 0;
let shownScore = 0;

const keys = new Keys();

// ---- Layout ----
const L = { s: 1, ox: 0, oy: 0, w: 1, h: 1, dpr: 1 };
const loop = new Loop(update, render);
const view: View = fitCanvas(sh.canvas, (v) => {
  L.w = v.w;
  L.h = v.h;
  L.dpr = v.dpr;
  const was = FH;
  FH = Math.max(H, Math.min(800, (W * v.h) / v.w));
  PADDLE_Y = FH - 52;
  // A rotation changes the field height: keep moving things at the same
  // relative height, so a ball low on a tall field is not lost off a short one.
  if (FH !== was) {
    const k = FH / was;
    for (const b of balls) b.y = b.stuck ? PADDLE_Y - BALL_R : Math.min(b.y * k, FH - 8);
    for (const f of falls) f.y *= k;
    for (const o of orbs) o.y *= k;
  }
  L.s = Math.min(v.w / W, v.h / FH);
  L.ox = (v.w - W * L.s) / 2;
  L.oy = (v.h - FH * L.s) / 2;
  setArtScale(L.s, L.dpr);
  loop.wake();
});

const toWorldX = (x: number) => (x - L.ox) / L.s;

// ---- Run lifecycle ----
function fresh(m: Mode, ht = 0): void {
  mode = m;
  heat = m.id === "daily" ? 0 : Math.max(0, Math.min(ht, journal.stat("heat")));
  bossesBeat = logged = 0;
  journal.add("runs");
  runSeed = m.id === "daily" ? dailySeed(GAME) : randomSeed();
  rng = new Rand(runSeed);
  runDate = todayKey();
  stage = 1;
  hearts = heatHearts(heat);
  score = shownScore = 0;
  levels = {};
  seconds = broken = bestCombo = 0;
  beginStage();
}

function beginStage(): void {
  live = true;
  persist();
  bricks = makeStage(runSeed === undefined ? rng : new Rand(hashString(`${runSeed}:${stage}`)), stage);
  hardenWall(bricks, new Rand(hashString(`${runSeed ?? 0}:${stage}:heat${heat}`)), heat);
  hurt = false;
  grid = [];
  for (const b of bricks) grid[b.r * BCOLS + b.c] = b;
  boss = isBoss(stage) ? { x: W / 2 - 60, y: TOP + 6, w: 120, h: 38, hp: Math.round(bossHp(stage) * heatBossHp(heat)), max: Math.round(bossHp(stage) * heatBossHp(heat)), vx: 40 + stage * 3, flash: 0, shoot: 2.5 } : null;
  shots = [];
  falls = [];
  orbs = [];
  timers.wide = timers.slow = timers.fire = timers.laser = 0;
  net = lvl(levels, "net");
  serve();
  hidePanel(sh);
  setLive(true);
  keys.enabled = true;
  focusStage(sh);
  if (boss) toast(sh, `Stage ${stage}: a boss!`, 1800);
  else toast(sh, `Stage ${stage}`, 1100);
  loop.wake();
}

function serve(): void {
  phase = "serve";
  combo = 0;
  const n = 1 + lvl(levels, "twin");
  balls = [];
  for (let i = 0; i < n; i++) balls.push({ x: paddle.x, y: PADDLE_Y - BALL_R, vx: 0, vy: 0, stuck: true, off: (i - (n - 1) / 2) * 12, held: 0 });
}

function ballSpeed(): number {
  let v = Math.min(520, 300 * (1 + 0.025 * (stage - 1)));
  v *= heatSpeed(heat);
  v *= 0.92 ** lvl(levels, "calm");
  if (timers.slow > 0) v *= 0.72;
  return v;
}

function paddleW(): number {
  return 70 * (1 + 0.15 * lvl(levels, "wide")) * (timers.wide > 0 ? 1.35 : 1);
}

function launch(): void {
  let any = false;
  for (const b of balls) {
    if (!b.stuck) continue;
    any = true;
    b.stuck = false;
    const a = bounceAngle((b.off / (paddleW() / 2)) * 0.8 + (balls.length === 1 && phase === "serve" ? rng.range(-0.15, 0.15) : 0));
    const v = ballSpeed();
    b.vx = Math.sin(a) * v;
    b.vy = -Math.cos(a) * v;
  }
  if (any) {
    phase = "play";
    tone(520, 0.06, { type: "square", vol: 0.05 });
  }
}

function saveKey(id: string): string {
  return `save:${GAME}:${id}`;
}

/** Saved at the start of each stage, before the wall is built, so a resume rebuilds the same wall. */
function persist(pick = false): void {
  if (!live) return;
  const s: Saved = { mode: mode.id, date: runDate, rng: rng.s, stage, hearts, score, levels, seconds, broken, bestCombo, pick, seed: runSeed, heat, bosses: bossesBeat };
  save(saveKey(mode.id), s);
  save(`last:${GAME}`, mode.id);
}

function savedRun(id: string): Saved | null {
  const s = load<Saved | null>(saveKey(id), null);
  if (!s || typeof s.stage !== "number") return null;
  if (s.mode === "daily" && !dailyStillOpen(s.date)) return null;
  return s;
}

function resume(s: Saved): void {
  mode = info.modes.find((m) => m.id === s.mode) ?? info.modes[0]!;
  rng = new Rand(1);
  rng.s = s.rng;
  runSeed = s.seed;
  runDate = s.date || todayKey();
  stage = s.stage;
  hearts = s.hearts;
  score = shownScore = s.score;
  levels = { ...s.levels };
  seconds = s.seconds || 0;
  broken = s.broken || 0;
  bestCombo = s.bestCombo || 0;
  heat = Math.max(0, Math.min(MAX_HEAT, s.heat ?? 0));
  bossesBeat = s.bosses ?? 0;
  logged = broken;
  if (s.pick) {
    bricks = [];
    boss = null;
    balls = [];
    setLive(true);
    pickUpgrade();
  } else beginStage();
}

function wallDone(): boolean {
  return boss ? boss.hp <= 0 : !bricksLeft();
}

function stageClear(): void {
  phase = "clear";
  clearT = 1.1;
  const bonus = Math.round((100 * stage + hearts * 50) * heatPay(heat));
  score += bonus;
  chime(523, 5, 0.08);
  buzz([20, 40, 20]);
  if (isBoss(stage)) {
    bossesBeat++;
    journal.add("bosses");
    hearts++;
    toast(sh, `Boss down! +${bonus} and a heart`, 1800);
  } else toast(sh, `Stage clear +${bonus}`, 1400);
  for (const b of bricks) if (b.hp > 0) burst(b.c * BW + BW / 2, b.r * BH + TOP + BH / 2, 6, COLORS[b.c % COLORS.length]!);
  record(stage);
  persist(true);
}

/** Lifetime records, heat unlocks and feats after a cleared stage or a finished run. */
function record(cleared: number): void {
  journal.add("bricks", broken - logged);
  logged = broken;
  journal.max("stage", stage);
  if (mode.id !== "daily" && cleared >= HEAT_GATE && heat >= journal.stat("heat") && heat < MAX_HEAT) {
    journal.max("heat", heat + 1);
    setTimeout(() => toast(sh, `Heat ${heat + 1} is open: ${HEAT_RULES[heat + 1]!.toLowerCase()}`, 2600), 1900);
  }
  journal.check(sh, {
    stage,
    cleared,
    heat,
    bestCombo,
    score,
    upgrades: Object.keys(levels).filter((id) => id !== "heart").length,
    bosses: bossesBeat,
    cleanBoss: phase === "clear" && isBoss(cleared) && !hurt,
    daily: mode.id === "daily",
    lifetimeBricks: journal.stat("bricks"),
  });
}

function pickUpgrade(): void {
  live = false;
  keys.enabled = false;
  // Seeded runs draw offers from the run seed and stage, so bounces never change them.
  const opts = offers(runSeed === undefined ? rng : new Rand(hashString(`${runSeed}:${stage}:offer`)), levels);
  const act = (u: Upgrade) => ({
    label: lvl(levels, u.id) > 0 && u.id !== "heart" ? `${u.name} ${lvl(levels, u.id) + 1}` : u.name,
    sub: u.text,
    onClick: () => {
      levels[u.id] = lvl(levels, u.id) + 1;
      if (u.id === "heart") hearts++;
      stage++;
      beginStage();
    },
  });
  showPanel(sh, {
    kicker: `Stage ${stage} cleared`,
    title: "Pick an upgrade",
    body: [h("p", { class: "gx-blurb" }, `${hearts} ${hearts === 1 ? "heart" : "hearts"} · ${shortNum(score)} points`)],
    actions: opts.length ? opts.map(act) : [{ label: "On to the next stage", primary: true, onClick: () => { stage++; beginStage(); } }],
  });
}

function loseBall(): void {
  hearts--;
  hurt = true;
  shake = 8;
  buzz(80);
  tone(200, 0.4, { to: 70, type: "sawtooth", vol: 0.09 });
  if (hearts <= 0) {
    finish();
    return;
  }
  toast(sh, hearts === 1 ? "Last heart!" : `${hearts} hearts left`, 1300);
  falls = [];
  orbs = [];
  serve();
}

function finish(): void {
  live = false;
  phase = "over";
  keys.enabled = false;
  setLive(false);
  remove(saveKey(mode.id));
  record(stage - 1);
  const picked = Object.entries(levels)
    .filter(([id]) => id !== "heart")
    .map(([id, n]) => `${UPGRADES.find((u) => u.id === id)?.name ?? id}${n > 1 ? ` ${n}` : ""}`);
  endRun(sh, {
    mode,
    modes: info.modes,
    score,
    seconds,
    detail: `${heat ? `Heat ${heat} · ` : ""}Stage ${stage} · ${broken} bricks`,
    title: "Out of hearts",
    facts: [
      ["Stage reached", String(stage)],
      ...(heat ? [["Heat", `${heat}: ${HEAT_RULES[heat]}`] as [string, string]] : []),
      ["Bricks broken", String(broken)],
      ["Best combo", String(bestCombo)],
      ["Upgrades", picked.length ? picked.join(", ") : "None"],
    ],
    started: mode.id === "daily" ? dayOf(runDate) : undefined,
    onAgain: () => fresh(mode, heat),
    onMenu: showMenu,
  });
}

function showMenu(): void {
  live = false;
  keys.enabled = false;
  setLive(false);
  menu(sh, {
    blurb: journal.stat("heat")
      ? `Break every brick, pick an upgrade, and keep going. Heat ${journal.stat("heat")} of ${MAX_HEAT} is open.`
      : `Break every brick, pick an upgrade, and keep going. Clear stage ${HEAT_GATE} to turn up the heat.`,
    modes: info.modes,
    best: (m) => best(GAME, m.id),
    onPlay: (m) => (m.id !== "daily" && journal.stat("heat") > 0 ? heatPanel(m) : fresh(m)),
    extra: [{ label: "Journal", sub: `${journal.earned} of ${FEATS.length} feats`, onClick: () => journal.panel(sh, showMenu) }],
    saved: (m) => {
      const s = savedRun(m.id);
      return s ? `Stage ${s.stage} · ${s.hearts} ${s.hearts === 1 ? "heart" : "hearts"} · ${shortNum(s.score)} points` : null;
    },
    onResume: (m) => {
      const s = savedRun(m.id);
      if (s) resume(s);
      else fresh(m);
    },
  });
  loop.wake();
}

/** Pick a heat. Each one keeps every rule below it and pays more per stage. */
function heatPanel(m: Mode): void {
  const open = journal.stat("heat");
  const acts = [];
  for (let i = open; i >= 0; i--)
    acts.push({
      label: i ? `Heat ${i}` : "No heat",
      sub: i ? `${HEAT_RULES[i]}${i > 1 ? ", and all below" : ""} · stage pay x${heatPay(i).toFixed(2)}` : HEAT_RULES[0]!,
      primary: i === open,
      onClick: () => fresh(m, i),
    });
  showPanel(sh, {
    kicker: `Heat ${open} of ${MAX_HEAT} open`,
    title: "Turn up the heat",
    body: [h("p", { class: "gx-blurb" }, `Clear stage ${HEAT_GATE} at your highest heat to open the next one.`)],
    actions: [...acts, { label: "Back", onClick: showMenu }],
  });
}

const setLive = bindPause(sh, () => {
  if (!live || panelOpen(sh)) return;
  live = false;
  keys.enabled = false;
  showPanel(sh, {
    kicker: `${mode.label} · stage ${stage}`,
    title: "Paused",
    actions: [
      { label: "Resume", primary: true, onClick: () => { live = true; keys.enabled = true; hidePanel(sh); loop.wake(); } },
      // Once the wall is down the save already holds the reward, so a restart would pay it twice.
      ...(phase === "clear"
        ? []
        : [{ label: "Restart this stage", sub: "Your upgrades stay", onClick: () => { const s = savedRun(mode.id); if (s) resume({ ...s, pick: false }); } }]),
      { label: "Menu", sub: phase === "clear" ? "The run is kept, upgrade pick next" : "The run is kept from the start of this stage", onClick: showMenu },
    ],
  });
});
onLeave(() => {
  if (live && !panelOpen(sh)) sh.pause.click();
});

// ---- Input ----
let tapX = 0;
pointer(sh.canvas, {
  // Drag moves the paddle; only a tap that stays put launches, so a serve can be lined up first.
  down: (x) => {
    if (!live || panelOpen(sh)) return;
    tapX = x;
    paddle.target = toWorldX(x);
  },
  up: (x) => {
    if (live && !panelOpen(sh) && Math.abs(x - tapX) < 12) launch();
  },
  move: (x) => {
    if (!live || panelOpen(sh)) return;
    paddle.target = toWorldX(x);
    loop.wake();
  },
});

setInterval(() => {
  if (live && !document.hidden && !panelOpen(sh)) seconds++;
}, 1000);

// ---- Simulation ----
function burst(x: number, y: number, n: number, color: string, speed = 120): void {
  for (let i = 0; i < n; i++) {
    if (sparks.length > 260) sparks.shift();
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.3 + Math.random());
    sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, life: 0.4 + Math.random() * 0.4, color });
  }
}

function brickAt(c: number, r: number): Brick | null {
  if (c < 0 || c >= BCOLS || r < 0) return null;
  const b = grid[r * BCOLS + c];
  return b && b.hp > 0 ? b : null;
}

function damage(b: Brick, n: number, depth = 0): boolean {
  if (b.hp <= 0) return false;
  b.hp = Math.max(0, b.hp - n);
  b.flash = 0.12;
  const x = b.c * BW + BW / 2;
  const y = b.r * BH + TOP + BH / 2;
  if (b.hp > 0) {
    tone(b.kind === "steel" ? 880 : 640, 0.04, { type: "square", vol: 0.04, vary: 0.05 });
    return false;
  }
  broken++;
  combo++;
  bestCombo = Math.max(bestCombo, combo);
  score += Math.floor(brickPoints(b) * (1 + combo * 0.1));
  burst(x, y, b.kind === "gold" ? 16 : 8, b.kind === "gold" ? "#ffe08a" : COLORS[(b.r + b.max * 3) % COLORS.length]!);
  tone(420 + Math.min(combo, 24) * 30, 0.07, { type: "triangle", vol: 0.08 });
  if (b.kind === "gold") chime(880, 3, 0.04);
  const luck = (0.07 + 0.04 * lvl(levels, "lucky")) * heatLuck(heat) + (b.kind === "gold" ? 1 : 0);
  if (rng.chance(luck)) falls.push({ x, y, kind: rng.weighted(DROPS) });
  const blow = b.kind === "bomb" || rng.chance(0.12 * lvl(levels, "blast"));
  if (blow && depth < 6) {
    shake = Math.max(shake, 5);
    noise(0.25, 0.12, 900);
    burst(x, y, 14, "#ffb35c", 200);
    for (let dc = -1; dc <= 1; dc++)
      for (let dr = -1; dr <= 1; dr++) {
        const nb = brickAt(b.c + dc, b.r + dr);
        if (nb) damage(nb, nb.kind === "steel" ? 2 : 99, depth + 1);
      }
  }
  return true;
}

/** One reward for a boss, whether a ball or a laser landed the last hit. */
function bossDefeated(): void {
  if (!boss) return;
  burst(boss.x + boss.w / 2, boss.y + boss.h / 2, 60, "#ff9ac4", 260);
  shake = 14;
  noise(0.6, 0.2, 700);
  score += 500 * Math.ceil(stage / 5);
  for (const br of bricks) if (br.hp > 0) damage(br, 99);
}

function bricksLeft(): boolean {
  for (const b of bricks) if (b.hp > 0) return true;
  return false;
}

function addBalls(from: Ball, n: number): void {
  const v = Math.hypot(from.vx, from.vy) || ballSpeed();
  const a0 = Math.atan2(from.vy, from.vx);
  for (let i = 0; i < n && balls.length < MAX_BALLS; i++) {
    const a = a0 + (i % 2 ? 1 : -1) * (0.35 + 0.2 * Math.floor(i / 2));
    balls.push({ x: from.x, y: from.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, stuck: false, off: 0, held: 0 });
  }
}

function catchDrop(f: Fall): void {
  chime(660, 2, 0.05);
  buzz(12);
  const names: Record<Drop, string> = { multi: "Multiball", wide: "Wide paddle", slow: "Slow balls", fire: "Fireball", laser: "Lasers", life: "Extra heart" };
  toast(sh, names[f.kind], 900);
  if (f.kind === "multi") {
    // Balls held on a magnet paddle are let go first, so the new balls have a direction to split from.
    if (!balls.some((b) => !b.stuck)) launch();
    const src = balls.filter((b) => !b.stuck);
    for (const b of src.slice(0, 8)) addBalls(b, 2);
  } else if (f.kind === "wide") timers.wide = 12;
  else if (f.kind === "slow") timers.slow = 9;
  else if (f.kind === "fire") timers.fire = 7;
  else if (f.kind === "laser") timers.laser = 8;
  else hearts++;
}

/** Keeps a ball from settling into a flat, endless side-to-side line. */
function steepen(b: Ball, v: number): void {
  const min = v * 0.32;
  if (Math.abs(b.vy) < min) {
    b.vy = (b.vy < 0 ? -1 : 1) * min;
    b.vx = Math.sign(b.vx || 1) * Math.sqrt(Math.max(0, v * v - min * min));
  }
}

function moveBall(b: Ball, dt: number): boolean {
  const v = ballSpeed();
  const cur = Math.hypot(b.vx, b.vy) || v;
  b.vx = (b.vx / cur) * v;
  b.vy = (b.vy / cur) * v;
  const n = Math.max(1, Math.ceil((v * dt) / 4));
  const sdt = dt / n;
  const fire = timers.fire > 0;
  const pw = paddleW();
  for (let i = 0; i < n; i++) {
    b.x += b.vx * sdt;
    b.y += b.vy * sdt;
    if (b.x < BALL_R) {
      b.x = BALL_R;
      b.vx = Math.abs(b.vx);
    } else if (b.x > W - BALL_R) {
      b.x = W - BALL_R;
      b.vx = -Math.abs(b.vx);
    }
    if (b.y < WALL_TOP + BALL_R) {
      b.y = WALL_TOP + BALL_R;
      b.vy = Math.abs(b.vy);
    }
    // Paddle
    if (b.vy > 0 && b.y + BALL_R >= PADDLE_Y && b.y - BALL_R <= PADDLE_Y + PADDLE_H && Math.abs(b.x - paddle.x) <= pw / 2 + BALL_R) {
      const off = (b.x - paddle.x) / (pw / 2);
      combo = 0;
      if (lvl(levels, "magnet") && phase === "play") {
        b.stuck = true;
        b.off = b.x - paddle.x;
        b.held = 0;
        b.y = PADDLE_Y - BALL_R;
        tone(300, 0.05, { vol: 0.05 });
        return true;
      }
      const a = bounceAngle(off);
      b.vx = Math.sin(a) * v;
      b.vy = -Math.cos(a) * v;
      b.y = PADDLE_Y - BALL_R;
      tone(330, 0.05, { type: "square", vol: 0.05 });
      buzz(5);
    }
    if (b.y > FH + 12) {
      if (net > 0) {
        net--;
        b.y = FH - 8;
        b.vy = -Math.abs(b.vy);
        toast(sh, net ? "Saved by the net" : "Saved! The net is used up", 900);
        tone(500, 0.1, { to: 900, vol: 0.08 });
      } else return false;
    }
    // Boss
    if (boss && boss.hp > 0) {
      const nrm = hitBox(b.x, b.y, BALL_R, boss.x, boss.y, boss.w, boss.h);
      if (nrm) {
        boss.hp -= 1 + lvl(levels, "power") + (fire ? 1 : 0);
        boss.flash = 0.1;
        score += 15;
        shake = Math.max(shake, 3);
        tone(160, 0.08, { type: "square", vol: 0.08 });
        burst(b.x, b.y, 5, "#ffd0e0");
        reflect(b, nrm);
        if (boss.hp <= 0) bossDefeated();
      }
    }
    // Bricks: check the cells around the ball and react to the closest hit.
    const c0 = Math.floor((b.x - BALL_R) / BW);
    const c1 = Math.floor((b.x + BALL_R) / BW);
    const r0 = Math.floor((b.y - BALL_R - TOP) / BH);
    const r1 = Math.floor((b.y + BALL_R - TOP) / BH);
    let hit: Brick | null = null;
    let hn: [number, number] | null = null;
    for (let r = r0; r <= r1; r++)
      for (let c = c0; c <= c1; c++) {
        const br = brickAt(c, r);
        if (!br) continue;
        const nrm = hitBox(b.x, b.y, BALL_R, c * BW, r * BH + TOP, BW, BH);
        if (nrm && !hit) {
          hit = br;
          hn = nrm;
        }
      }
    if (hit && hn) {
      const dead = damage(hit, 1 + lvl(levels, "power") + (fire ? 2 : 0));
      const through = dead && (fire || rng.chance(0.15 * lvl(levels, "pierce")));
      if (!through) reflect(b, hn);
      if (rng.chance(0.06 * lvl(levels, "split"))) addBalls(b, 1);
    }
  }
  steepen(b, v);
  return true;
}

function reflect(b: Ball, n: [number, number]): void {
  if (n[0] !== 0) b.vx = Math.abs(b.vx) * n[0];
  if (n[1] !== 0) b.vy = Math.abs(b.vy) * n[1];
  // A touch of randomness stops balls repeating one path forever.
  b.vx += rng.range(-6, 6);
}

function update(dt: number): void {
  for (let i = sparks.length - 1; i >= 0; i--) {
    const s = sparks[i]!;
    s.life -= dt;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.vy += 300 * dt;
    if (s.life <= 0) sparks.splice(i, 1);
  }
  shake = Math.max(0, shake - dt * 30);
  shownScore += (score - shownScore) * Math.min(1, dt * 10);
  for (const b of bricks) if (b.flash > 0) b.flash -= dt;
  if (!live) return;

  if (phase === "clear") {
    clearT -= dt;
    if (clearT <= 0) pickUpgrade();
    return;
  }

  // Paddle: keys move it, a finger or mouse sets a target it slides to.
  const [ax] = keys.axis();
  const speedP = paddle.stun > 0 ? 220 : 520;
  if (ax) paddle.target = paddle.x + ax * speedP * dt * 2;
  for (const k of keys.take()) if (k === "Space" || k === "Enter" || k === "ArrowUp" || k === "KeyW") launch();
  const pw = paddleW();
  paddle.w += (pw - paddle.w) * Math.min(1, dt * 10);
  const tx = Math.max(pw / 2, Math.min(W - pw / 2, paddle.target));
  const dx = tx - paddle.x;
  const maxStep = (paddle.stun > 0 ? 260 : 1600) * dt;
  paddle.x += Math.max(-maxStep, Math.min(maxStep, dx));
  paddle.stun = Math.max(0, paddle.stun - dt);

  timers.wide = Math.max(0, timers.wide - dt);
  timers.slow = Math.max(0, timers.slow - dt);
  timers.fire = Math.max(0, timers.fire - dt);
  timers.laser = Math.max(0, timers.laser - dt);

  // Lasers: an upgrade fires slowly forever, a drop fires fast for a while.
  const lv = lvl(levels, "laser");
  if ((lv || timers.laser > 0) && phase === "play") {
    timers.laserCd -= dt;
    if (timers.laserCd <= 0) {
      timers.laserCd = timers.laser > 0 ? 0.25 : [1.5, 1.0, 0.65][lv - 1] ?? 0.65;
      shots.push({ x: paddle.x - pw / 2 + 6, y: PADDLE_Y }, { x: paddle.x + pw / 2 - 6, y: PADDLE_Y });
      tone(1200, 0.03, { type: "square", vol: 0.025 });
    }
  }
  for (let i = shots.length - 1; i >= 0; i--) {
    const s = shots[i]!;
    s.y -= 620 * dt;
    let gone = s.y < WALL_TOP;
    const br = brickAt(Math.floor(s.x / BW), Math.floor((s.y - TOP) / BH));
    if (br) {
      damage(br, 1);
      gone = true;
    } else if (boss && boss.hp > 0 && s.x > boss.x && s.x < boss.x + boss.w && s.y < boss.y + boss.h && s.y > boss.y) {
      boss.hp -= 1;
      boss.flash = 0.06;
      gone = true;
      if (boss.hp <= 0) bossDefeated();
    }
    if (gone) shots.splice(i, 1);
  }

  // Balls
  for (let i = balls.length - 1; i >= 0; i--) {
    const b = balls[i]!;
    if (b.stuck) {
      b.x = Math.max(BALL_R, Math.min(W - BALL_R, paddle.x + b.off));
      b.y = PADDLE_Y - BALL_R;
      if (phase === "play") {
        b.held += dt;
        if (b.held > 3) launch();
      }
      continue;
    }
    if (!moveBall(b, dt)) balls.splice(i, 1);
  }
  // A last ball that broke the last brick on its way out still clears the stage.
  if (phase === "play" && balls.length === 0 && !wallDone()) {
    loseBall();
    return;
  }

  // Drops
  for (let i = falls.length - 1; i >= 0; i--) {
    const f = falls[i]!;
    f.y += 130 * dt;
    if (f.y > PADDLE_Y - 6 && f.y < PADDLE_Y + PADDLE_H + 6 && Math.abs(f.x - paddle.x) < pw / 2 + 8) {
      catchDrop(f);
      falls.splice(i, 1);
    } else if (f.y > FH + 10) falls.splice(i, 1);
  }

  // Boss moves, flashes and throws orbs at the paddle.
  if (boss && boss.hp > 0) {
    boss.x += boss.vx * dt;
    if (boss.x < 8 || boss.x + boss.w > W - 8) {
      boss.vx = -boss.vx;
      boss.x = Math.max(8, Math.min(W - 8 - boss.w, boss.x));
    }
    boss.flash = Math.max(0, boss.flash - dt);
    boss.shoot -= dt;
    if (boss.shoot <= 0 && phase === "play") {
      boss.shoot = Math.max(1.1, 2.6 - stage * 0.04) * heatShoot(heat);
      orbs.push({ x: boss.x + boss.w / 2, y: boss.y + boss.h, vy: 140 + stage * 3 });
      tone(240, 0.12, { to: 160, vol: 0.06 });
    }
  }
  for (let i = orbs.length - 1; i >= 0; i--) {
    const o = orbs[i]!;
    o.y += o.vy * dt;
    if (o.y > PADDLE_Y - 4 && o.y < PADDLE_Y + PADDLE_H + 4 && Math.abs(o.x - paddle.x) < pw / 2 + 6) {
      paddle.stun = 1.2;
      shake = 6;
      buzz(40);
      tone(140, 0.2, { type: "sawtooth", vol: 0.08 });
      toast(sh, "Stunned!", 700);
      orbs.splice(i, 1);
    } else if (o.y > FH + 10) orbs.splice(i, 1);
  }

  if (phase === "play" && wallDone()) stageClear();
}

// ---- Drawing ----
function render(): boolean {
  const c = view.ctx;
  c.setTransform(L.dpr, 0, 0, L.dpr, 0, 0);
  c.fillStyle = "#21160f";
  c.fillRect(0, 0, L.w, L.h);
  const sx = shake ? (Math.random() - 0.5) * shake : 0;
  const sy = shake ? (Math.random() - 0.5) * shake : 0;
  c.setTransform(L.dpr * L.s, 0, 0, L.dpr * L.s, L.dpr * (L.ox + sx * L.s), L.dpr * (L.oy + sy * L.s));

  const bg = c.createLinearGradient(0, 0, 0, FH);
  bg.addColorStop(0, "#3a2418");
  bg.addColorStop(1, "#1a1210");
  c.fillStyle = bg;
  c.fillRect(0, 0, W, FH);
  c.strokeStyle = "rgba(255,255,255,0.05)";
  c.lineWidth = 1;
  for (let y = WALL_TOP; y < FH; y += 30) {
    c.beginPath();
    c.moveTo(0, y);
    c.lineTo(W, y);
    c.stroke();
  }

  // HUD
  c.fillStyle = "#fff4e6";
  c.font = `700 22px Fraunces, Georgia, serif`;
  c.textBaseline = "middle";
  c.textAlign = "left";
  c.fillText(shortNum(shownScore), 12, 22);
  c.font = `700 12px Nunito, system-ui, sans-serif`;
  c.textAlign = "center";
  c.fillStyle = "rgba(255,244,230,0.75)";
  c.fillText(`${heat ? `H${heat} · ` : ""}Stage ${stage}${isBoss(stage) ? " · Boss" : ""}${combo > 2 ? ` · combo ${combo}` : ""}`, W / 2, 22);
  c.textAlign = "right";
  c.fillStyle = "#ff8a8a";
  c.font = `700 15px Nunito, system-ui, sans-serif`;
  c.fillText(hearts > 5 ? `♥ x${hearts}` : "♥".repeat(Math.max(0, hearts)), W - 12, 22);
  c.fillStyle = "rgba(255,255,255,0.12)";
  c.fillRect(0, WALL_TOP - 2, W, 2);

  // Bricks
  for (const b of bricks) {
    if (b.hp <= 0) continue;
    const x = b.c * BW;
    const y = b.r * BH + TOP;
    c.drawImage(spriteFor(b), x, y, BW, BH);
    if (b.flash > 0) {
      c.fillStyle = `rgba(255,255,255,${Math.min(0.7, b.flash * 6)})`;
      c.fillRect(x + 1, y + 1, BW - 2, BH - 2);
    }
    if (b.kind === "plain" && b.hp > 1) {
      c.fillStyle = "rgba(40,20,10,0.55)";
      c.font = `800 9px Nunito, system-ui, sans-serif`;
      c.textAlign = "center";
      c.fillText(String(b.hp), x + BW / 2, y + BH / 2 + 1);
    }
  }

  // Boss
  if (boss && boss.hp > 0) {
    c.fillStyle = boss.flash > 0 ? "#ffffff" : "#c2457a";
    roundRect(c, boss.x, boss.y, boss.w, boss.h, 10);
    c.fill();
    c.fillStyle = "#2a1020";
    const ey = boss.y + boss.h * 0.45;
    const look = Math.max(-4, Math.min(4, (paddle.x - (boss.x + boss.w / 2)) / 30));
    for (const ex of [boss.x + boss.w * 0.32, boss.x + boss.w * 0.68]) {
      c.fillStyle = "#fff";
      c.beginPath();
      c.arc(ex, ey, 7, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = "#2a1020";
      c.beginPath();
      c.arc(ex + look, ey + 2, 3.5, 0, Math.PI * 2);
      c.fill();
    }
    c.fillStyle = "rgba(0,0,0,0.35)";
    c.fillRect(boss.x, boss.y - 8, boss.w, 4);
    c.fillStyle = "#ff9ac4";
    c.fillRect(boss.x, boss.y - 8, (boss.w * Math.max(0, boss.hp)) / boss.max, 4);
  }

  // Drops, orbs and shots
  for (const f of falls) {
    c.fillStyle = f.kind === "life" ? "#ff7a8a" : f.kind === "fire" ? "#ff9a3c" : f.kind === "laser" ? "#ff5a5a" : f.kind === "slow" ? "#7fd3ff" : f.kind === "wide" ? "#9be27a" : "#ffd36b";
    roundRect(c, f.x - 13, f.y - 6, 26, 12, 6);
    c.fill();
    c.fillStyle = "#2a1a10";
    c.font = `800 8px Nunito, system-ui, sans-serif`;
    c.textAlign = "center";
    c.fillText({ multi: "x3", wide: "<->", slow: "slow", fire: "fire", laser: "zap", life: "♥" }[f.kind], f.x, f.y + 0.5);
  }
  c.fillStyle = "#ff6b9a";
  for (const o of orbs) {
    c.beginPath();
    c.arc(o.x, o.y, 6, 0, Math.PI * 2);
    c.fill();
  }
  c.fillStyle = "#ff6b6b";
  for (const s of shots) c.fillRect(s.x - 1.5, s.y - 8, 3, 10);

  // Paddle and net
  if (net > 0) {
    c.strokeStyle = "rgba(127,211,255,0.6)";
    c.setLineDash([6, 5]);
    c.beginPath();
    c.moveTo(0, FH - 6);
    c.lineTo(W, FH - 6);
    c.stroke();
    c.setLineDash([]);
  }
  const pw = paddle.w;
  const pg = c.createLinearGradient(0, PADDLE_Y, 0, PADDLE_Y + PADDLE_H);
  pg.addColorStop(0, paddle.stun > 0 ? "#8a8a8a" : "#fff2d8");
  pg.addColorStop(1, paddle.stun > 0 ? "#555" : "#e0a35a");
  c.fillStyle = pg;
  roundRect(c, paddle.x - pw / 2, PADDLE_Y, pw, PADDLE_H, 6);
  c.fill();
  if (lvl(levels, "laser") || timers.laser > 0) {
    c.fillStyle = "#ff6b6b";
    c.fillRect(paddle.x - pw / 2 + 4, PADDLE_Y - 3, 4, 4);
    c.fillRect(paddle.x + pw / 2 - 8, PADDLE_Y - 3, 4, 4);
  }

  // Balls
  const fire = timers.fire > 0;
  for (const b of balls) {
    if (fire) {
      c.fillStyle = "rgba(255,140,50,0.45)";
      c.beginPath();
      c.arc(b.x - b.vx * 0.02, b.y - b.vy * 0.02, BALL_R * 1.4, 0, Math.PI * 2);
      c.fill();
    }
    c.drawImage(ballSprite, b.x - BALL_R, b.y - BALL_R, BALL_R * 2, BALL_R * 2);
  }
  if (phase === "serve" && live) {
    c.fillStyle = "rgba(255,244,230,0.85)";
    c.font = `700 13px Nunito, system-ui, sans-serif`;
    c.textAlign = "center";
    c.fillText("Tap or press Space to launch", W / 2, PADDLE_Y + 34);
  }

  // Sparks
  for (const s of sparks) {
    c.globalAlpha = Math.max(0, Math.min(1, s.life * 2));
    c.fillStyle = s.color;
    c.fillRect(s.x - 1.5, s.y - 1.5, 3, 3);
  }
  c.globalAlpha = 1;

  // Timed effects as small bars under the HUD.
  let bx = 10;
  for (const [v, max, col] of [
    [timers.wide, 12, "#9be27a"],
    [timers.slow, 9, "#7fd3ff"],
    [timers.fire, 7, "#ff9a3c"],
    [timers.laser, 8, "#ff5a5a"],
  ] as const) {
    if (v <= 0) continue;
    c.fillStyle = col;
    c.fillRect(bx, WALL_TOP - 9, 40 * (v / max), 4);
    bx += 46;
  }

  return live || sparks.length > 0 || shake > 0;
}

renderPageBoards(GAME, info.modes);
showMenu();
