import { gameBySlug } from "../catalog";
import { adaptive, fitCanvas, onArt, roundRect, shortNum, type View } from "../core/canvas";
import { COLORS, spriteFor, ballSprite, setArtScale } from "./art";
import { pillWidth, statPill } from "../core/hudkit";
import { Loop, onLeave } from "../core/loop";
import { Rand, dailySeed, dailyStillOpen, dayOf, hashString, randomSeed, todayKey } from "../core/rng";
import { load, save, remove, buzz } from "../core/store";
import { tone, chime, noise } from "../core/audio";
import { best } from "../core/scores";
import { showPause } from "../core/pause";
import { pointer, Keys } from "../core/input";
import { demo, fitDemo, frame, setDemo } from "../core/demo";
import { shell, boot, menu, showPanel, hidePanel, panelOpen, bindPause, endRun, renderPageBoards, toast, focusStage, h, runStart, type Mode } from "../core/ui";
import {
  W,
  H,
  TOP,
  grid as G,
  setGrid,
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
import { Fx } from "../core/fx";
import { BOSSES, bossKind, backdrop, drawBall, drawBoss, drawDrop, drawOrb, loadArt, upgradeIcon } from "./paint";
import type { Ball, Boss, Fall, Orb, Saved, Shot } from "./types";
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
// Ball and paddle shrink with the bricks: 12 columns is full size, 24 columns about 0.7.
let gridK = 1;
let PADDLE_H = 12;
let BALL_R = 5.5;

function sizeToGrid(): void {
  gridK = Math.sqrt(12 / G.cols);
  BALL_R = 5.5 * gridK;
  PADDLE_H = Math.round(12 * Math.max(0.8, gridK));
}
const WALL_TOP = 44;
const MAX_BALLS = 40;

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
const grid: (Brick | null)[] = [];
let boss: Boss | null = null;
let balls: Ball[] = [];
const shots: Shot[] = [];
let falls: Fall[] = [];
let orbs: Orb[] = [];
const fx = new Fx(240);
/** Seconds since the wall appeared, for the bricks' drop-in. */
let enterT = 9;
let clock = 0;

const paddle = { x: W / 2, target: W / 2, w: 70, stun: 0, squash: 0 };
const timers = { wide: 0, slow: 0, fire: 0, laser: 0, laserCd: 0 };
let net = 0;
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
adaptive(loop, view);

const toWorldX = (x: number) => (x - L.ox) / L.s;

// ---- Run lifecycle ----
/** Starts a run; `show` is the demo the title screen plays by itself (run inside a frame, so muted). */
function fresh(m: Mode, ht = 0, show = false): void {
  if (!show) setDemo(false);
  resetPaddle();
  runStart(m.id);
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

function resetPaddle(): void {
  paddle.x = paddle.target = W / 2;
  paddle.stun = paddle.squash = timers.laserCd = botWait = botAim = 0;
  paddle.w = 70;
}

function clearField(): void {
  setGrid(stage);
  sizeToGrid();
  grid.length = shots.length = falls.length = orbs.length = 0;
  timers.wide = timers.slow = timers.fire = timers.laser = combo = net = 0;
  fx.clear();
}

function beginStage(): void {
  live = true;
  persist();
  clearField();
  bricks = makeStage(runSeed === undefined ? rng : new Rand(hashString(`${runSeed}:${stage}`)), stage);
  hardenWall(bricks, new Rand(hashString(`${runSeed ?? 0}:${stage}:heat${heat}`)), heat);
  hurt = false;
  for (const b of bricks) grid[b.r * G.cols + b.c] = b;
  boss = isBoss(stage) ? { kind: bossKind(stage), x: W / 2 - 60, y: TOP + 6, w: 120, h: 38, hp: Math.round(bossHp(stage) * heatBossHp(heat)), max: Math.round(bossHp(stage) * heatBossHp(heat)), vx: 40 + stage * 3, flash: 0, shoot: 2.5 } : null;
  net = lvl(levels, "net");
  serve();
  if (!demo()) {
    hidePanel(sh);
    setLive(true);
    keys.enabled = true;
    focusStage(sh);
  }
  enterT = demo() ? 1 : 0;
  if (boss) toast(sh, `Stage ${stage}: ${BOSSES[boss.kind]!.name}!`, 1800);
  else toast(sh, `Stage ${stage}`, 1100);
  loop.wake();
}

function serve(): void {
  phase = "serve";
  combo = 0;
  const n = 1 + lvl(levels, "twin");
  balls = [];
  for (let i = 0; i < n; i++) balls.push({ x: paddle.x, y: PADDLE_Y - BALL_R, vx: 0, vy: 0, stuck: true, off: (i - (n - 1) / 2) * 12 * gridK, held: 0 });
}

function ballSpeed(): number {
  let v = Math.min(520, 300 * (1 + 0.025 * (stage - 1)));
  v *= heatSpeed(heat);
  v *= 0.92 ** lvl(levels, "calm");
  if (timers.slow > 0) v *= 0.72;
  return v;
}

function paddleW(): number {
  return 70 * gridK * (1 + 0.15 * lvl(levels, "wide")) * (timers.wide > 0 ? 1.35 : 1);
}

function launch(): void {
  // A stage-clear or game-over animation must not restart play (that paid the stage bonus twice).
  if (phase !== "serve" && phase !== "play") return;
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

const saveKey = (id: string) => `save:${GAME}:${id}`;

/** Saved at the start of each stage, before the wall is built, so a resume rebuilds the same wall. */
function persist(pick = false): void {
  if (!live || demo()) return;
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

/** `restart` replays the current stage of a run that is still going, so it is not a new run. */
function resume(s: Saved, restart = false): void {
  setDemo(false);
  resetPaddle();
  mode = info.modes.find((m) => m.id === s.mode) ?? info.modes[0]!;
  if (!restart) runStart(mode.id, { resumed: true });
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
    clearField();
    bricks.length = balls.length = 0;
    boss = null;
    phase = "clear";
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
    toast(sh, `Boss defeated! +${bonus} and 1UP`, 1800);
  } else toast(sh, `Stage clear +${bonus}`, 1400);
  for (const b of bricks) if (b.hp > 0) burst(b.c * G.bw + G.bw / 2, b.r * G.bh + TOP + G.bh / 2, 6, COLORS[b.c % COLORS.length]!);
  record(stage);
  persist(true);
}

/** Lifetime records, heat unlocks and feats after a cleared stage or a finished run. */
function record(cleared: number): void {
  if (demo()) return;
  journal.add("bricks", broken - logged);
  logged = broken;
  journal.max("stage", stage);
  if (mode.id !== "daily" && cleared >= HEAT_GATE && heat >= journal.stat("heat") && heat < MAX_HEAT) {
    journal.max("heat", heat + 1);
    setTimeout(() => toast(sh, `Difficulty ${heat + 1} unlocked: ${HEAT_RULES[heat + 1]!.toLowerCase()}`, 2600), 1900);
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
    icon: upgradeIcon(u.id),
    onClick: () => {
      levels[u.id] = lvl(levels, u.id) + 1;
      if (u.id === "heart") hearts++;
      stage++;
      beginStage();
    },
  });
  showPanel(sh, {
    modal: { kind: "upgrade" },
    kicker: `Stage ${stage} cleared`,
    title: "Pick an upgrade",
    body: [h("p", { class: "gx-blurb" }, `${hearts} ${hearts === 1 ? "life" : "lives"} · ${shortNum(score)} points`)],
    actions: opts.length ? opts.map(act) : [{ label: "Next stage", primary: true, onClick: () => { stage++; beginStage(); } }],
  });
}

function loseBall(): void {
  hearts--;
  hurt = true;
  fx.kick(9);
  buzz(80);
  tone(200, 0.4, { to: 70, type: "sawtooth", vol: 0.09 });
  if (hearts <= 0) {
    if (demo()) fresh(info.modes[0]!, 0, true);
    else finish();
    return;
  }
  toast(sh, hearts === 1 ? "Last life!" : `${hearts} lives left`, 1300);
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
    detail: `${heat ? `Difficulty ${heat} · ` : ""}Stage ${stage} · ${broken} bricks`,
    title: "Game Over",
    facts: [
      ["Stage reached", String(stage)],
      ...(heat ? [["Difficulty", `${heat}: ${HEAT_RULES[heat]}`] as [string, string]] : []),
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
  // Back from a sub-menu the demo carries on; after a real run it starts over.
  if (!demo()) {
    live = false;
    keys.enabled = false;
    setLive(false);
    setDemo(true);
    frame(() => fresh(info.modes[0]!, 0, true));
  }
  menu(sh, {
    reopen: showMenu,
    blurb: journal.stat("heat")
      ? `Break every brick, pick an upgrade, and keep going. Difficulty ${journal.stat("heat")} of ${MAX_HEAT} unlocked.`
      : `Break every brick, pick an upgrade, and keep going. Clear stage ${HEAT_GATE} to unlock higher difficulty.`,
    modes: info.modes,
    best: (m) => best(GAME, m.id),
    onPlay: (m) => (m.id !== "daily" && journal.stat("heat") > 0 ? heatPanel(m) : fresh(m)),
    extra: [{ label: "Achievements", sub: `${journal.earned}/${FEATS.length} unlocked`, onClick: () => journal.panel(sh, showMenu) }],
    saved: (m) => {
      const s = savedRun(m.id);
      return s ? `Stage ${s.stage} · ${s.hearts} ${s.hearts === 1 ? "life" : "lives"} · ${shortNum(s.score)} points` : null;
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
      label: i ? `Difficulty ${i}` : "Normal",
      sub: i ? `${HEAT_RULES[i]}${i > 1 ? ", and all below" : ""} · stage pay x${heatPay(i).toFixed(2)}` : HEAT_RULES[0]!,
      primary: i === open,
      onClick: () => fresh(m, i),
    });
  showPanel(sh, {
    kicker: `Difficulty ${open} of ${MAX_HEAT} unlocked`,
    title: "Select difficulty",
    body: [h("p", { class: "gx-blurb" }, `Clear stage ${HEAT_GATE} on your highest difficulty to unlock the next one.`)],
    actions: [...acts, { label: "Back", onClick: showMenu }],
  });
}

const setLive = bindPause(sh, () => {
  if (!live || panelOpen(sh)) return;
  live = false;
  keys.enabled = false;
  // A cleared wall already saved the reward. A restart would pay it twice.
  const checkpoint = phase === "clear" ? null : savedRun(mode.id);
  showPause(sh, {
    kicker: `${mode.label} · Stage ${stage}`,
    resume: () => { live = keys.enabled = true; hidePanel(sh); },
    restart: checkpoint ? { label: "Restart stage", sub: "Keep your upgrades and return to the start of this stage.", onClick: () => resume(checkpoint, true) } : undefined,
    saved: phase === "clear" ? "Upgrade saved" : "Stage start saved",
    menu: showMenu,
  });
}, loop);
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
  fx.burst(x, y, n, color, { speed, grav: 320, kind: 2, size: 4.5, life: 0.7 });
}

function brickAt(c: number, r: number): Brick | null {
  if (c < 0 || c >= G.cols || r < 0) return null;
  const b = grid[r * G.cols + c];
  return b && b.hp > 0 ? b : null;
}

function damage(b: Brick, n: number, depth = 0): boolean {
  if (b.hp <= 0) return false;
  b.hp = Math.max(0, b.hp - n);
  b.flash = 0.12;
  const x = b.c * G.bw + G.bw / 2;
  const y = b.r * G.bh + TOP + G.bh / 2;
  if (b.hp > 0) {
    tone(b.kind === "steel" ? 880 : 640, 0.04, { type: "square", vol: 0.04, vary: 0.05 });
    return false;
  }
  broken++;
  combo++;
  bestCombo = Math.max(bestCombo, combo);
  score += Math.floor(brickPoints(b) * (1 + combo * 0.1));
  burst(x, y, b.kind === "gold" ? 16 : 8, b.kind === "gold" ? "#ffe08a" : COLORS[(b.r + b.max * 3) % COLORS.length]!);
  if (b.kind === "gold") fx.burst(x, y, 8, "#ffe08a", { speed: 70, kind: 1, size: 4, life: 0.8, grav: -40 });
  if (combo >= 5 && combo % 5 === 0) fx.text(x, y, `${combo} combo!`, "#ffe08a", 13 + Math.min(combo, 40) / 4);
  tone(420 + Math.min(combo, 24) * 30, 0.07, { type: "triangle", vol: 0.08 });
  if (b.kind === "gold") chime(880, 3, 0.04);
  const luck = (0.07 + 0.04 * lvl(levels, "lucky")) * heatLuck(heat) + (b.kind === "gold" ? 1 : 0);
  if (rng.chance(luck)) falls.push({ x, y, kind: rng.weighted(DROPS) });
  const blow = b.kind === "bomb" || rng.chance(0.12 * lvl(levels, "blast"));
  if (blow && depth < 6) {
    fx.kick(6);
    noise(0.25, 0.12, 900);
    burst(x, y, 14, "#ffb35c", 200);
    fx.burst(x, y, 10, "#ffb35c", { speed: 90, kind: 1, size: 5, life: 0.5 });
    // The blast covers about the same area on every grid: two cells each way once bricks are small.
    const reach = G.cols >= 18 ? 2 : 1;
    fx.ring(x, y, "#ffd08a", G.bw * (0.6 + reach), 0.35, 3);
    for (let dc = -reach; dc <= reach; dc++)
      for (let dr = -reach; dr <= reach; dr++) {
        const nb = brickAt(b.c + dc, b.r + dr);
        if (nb) damage(nb, nb.kind === "steel" ? 2 : 99, depth + 1);
      }
  }
  return true;
}

/** One reward for a boss, whether a ball or a laser landed the last hit. */
function bossDefeated(): void {
  if (!boss) return;
  const glowC = BOSSES[boss.kind]!.glow;
  burst(boss.x + boss.w / 2, boss.y + boss.h / 2, 60, glowC, 260);
  fx.burst(boss.x + boss.w / 2, boss.y + boss.h / 2, 30, glowC, { speed: 160, kind: 1, size: 6, life: 1 });
  fx.ring(boss.x + boss.w / 2, boss.y + boss.h / 2, glowC, 160, 0.6, 5);
  fx.kick(16);
  fx.stop(0.12);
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
  const names: Record<Drop, string> = { multi: "Multiball", wide: "Wide paddle", slow: "Slow balls", fire: "Fireball", laser: "Lasers", life: "1UP" };
  toast(sh, names[f.kind], 900);
  fx.ring(f.x, PADDLE_Y, "#fff2d8", 34, 0.35, 3);
  fx.burst(f.x, PADDLE_Y, 10, "#ffe9a8", { speed: 110, dir: -Math.PI / 2, spread: 2.4, kind: 1, size: 4, life: 0.5 });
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
      paddle.squash = 1;
      fx.burst(b.x, PADDLE_Y, 4, "#fff2d8", { speed: 80, dir: -Math.PI / 2, spread: 2, kind: 1, size: 3, life: 0.3 });
      tone(330, 0.05, { type: "square", vol: 0.05 });
      buzz(5);
    }
    if (b.y > FH + 12) {
      if (net > 0) {
        net--;
        b.y = FH - 8;
        b.vy = -Math.abs(b.vy);
        toast(sh, net ? "Shield saved the ball" : "Saved! Shield used up", 900);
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
        fx.kick(3);
        tone(160, 0.08, { type: "square", vol: 0.08 });
        burst(b.x, b.y, 5, "#ffd0e0");
        fx.ring(b.x, b.y, "#ffffff", 16, 0.2, 2);
        reflect(b, nrm);
        if (boss.hp <= 0) bossDefeated();
      }
    }
    // Bricks: check the cells around the ball and react to the closest hit.
    const c0 = Math.floor((b.x - BALL_R) / G.bw);
    const c1 = Math.floor((b.x + BALL_R) / G.bw);
    const r0 = Math.floor((b.y - BALL_R - TOP) / G.bh);
    const r1 = Math.floor((b.y + BALL_R - TOP) / G.bh);
    let hit: Brick | null = null;
    let hn: [number, number] | null = null;
    for (let r = r0; r <= r1; r++)
      for (let c = c0; c <= c1; c++) {
        const br = brickAt(c, r);
        if (!br) continue;
        const nrm = hitBox(b.x, b.y, BALL_R, c * G.bw, r * G.bh + TOP, G.bw, G.bh);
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

/**
 * Each boss fights its own way. The golem drops one heavy orb; the crab throws
 * a pair outward and scuttles; the owl fans three slow orbs and swoops.
 */
function bossAttack(b: Boss): void {
  const base = Math.max(1.1, 2.6 - stage * 0.04) * heatShoot(heat);
  const cx = b.x + b.w / 2;
  const y = b.y + b.h;
  const vy = 140 + stage * 3;
  if (b.kind === 1) {
    b.shoot = base * 1.2;
    orbs.push({ x: cx - 20, y, vx: -60, vy }, { x: cx + 20, y, vx: 60, vy });
    b.vx = Math.sign(b.vx || 1) * Math.min(260, Math.abs(b.vx) * 1.8);
  } else if (b.kind === 2) {
    b.shoot = base * 1.45;
    for (const vx of [-80, 0, 80]) orbs.push({ x: cx, y, vx, vy: vy * 0.8 });
  } else {
    b.shoot = base;
    orbs.push({ x: cx, y, vx: 0, vy: vy * 1.1 });
  }
}

function update(dt: number): void {
  if (demo()) dt *= 0.72;
  fx.step(dt);
  clock += dt;
  enterT += dt;
  paddle.squash = Math.max(0, paddle.squash - dt * 5);
  shownScore += (score - shownScore) * Math.min(1, dt * 10);
  for (const b of bricks) if (b.flash > 0) b.flash -= dt;
  if (!live || fx.freeze > 0) return;

  if (phase === "clear") {
    clearT -= dt;
    if (clearT > 0) return;
    if (!demo()) return pickUpgrade();
    stage++;
    beginStage();
    return;
  }
  if (demo()) bot(dt);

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
    const from = s.y;
    s.y -= 620 * dt;
    let gone = s.y < WALL_TOP;
    // A shot can cross more than one short row per tick: check each row it passed, nearest first.
    let br: Brick | null = null;
    const col = Math.floor(s.x / G.bw);
    for (let r = Math.floor((from - TOP) / G.bh); r >= Math.floor((s.y - TOP) / G.bh) && !br; r--) br = brickAt(col, r);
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
    if (boss.kind === 1) boss.vx = Math.sign(boss.vx) * Math.max(40 + stage * 3, Math.abs(boss.vx) - 90 * dt);
    if (boss.kind === 2) boss.y = TOP + 6 + Math.sin(clock * 1.3) * 14;
    boss.shoot -= dt;
    if (boss.shoot <= 0 && phase === "play") {
      bossAttack(boss);
      tone(240, 0.12, { to: 160, vol: 0.06 });
    }
  }
  for (let i = orbs.length - 1; i >= 0; i--) {
    const o = orbs[i]!;
    o.y += o.vy * dt;
    o.x += o.vx * dt;
    if (o.x < 6 || o.x > W - 6) o.vx = -o.vx;
    if (o.y > PADDLE_Y - 4 && o.y < PADDLE_Y + PADDLE_H + 4 && Math.abs(o.x - paddle.x) < pw / 2 + 6) {
      paddle.stun = 1.2;
      fx.kick(7);
      fx.burst(o.x, o.y, 12, BOSSES[boss?.kind ?? 0]!.glow, { speed: 140, kind: 1, size: 4, life: 0.4 });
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
  const px = L.s * L.dpr;
  c.setTransform(L.dpr, 0, 0, L.dpr, 0, 0);
  c.fillStyle = "#160e0a";
  c.fillRect(0, 0, L.w, L.h);
  if (demo()) {
    backdrop(c, L.w, L.h, stage, L.dpr);
    fitDemo(c, 0, WALL_TOP, W, PADDLE_Y + PADDLE_H - WALL_TOP);
  } else {
    const [sx, sy] = fx.offset();
    c.setTransform(px, 0, 0, px, L.dpr * (L.ox + sx * L.s), L.dpr * (L.oy + sy * L.s));
    backdrop(c, W, FH, stage, px);
    drawHud(c);
  }
  drawField(c, px);
  return live || fx.busy || enterT < 1;
}

function drawHud(c: CanvasRenderingContext2D): void {
  const pill = { bg: "rgba(255,244,230,0.13)", ink: "#fff4e6", discInk: "#ffffff", label: "", size: 14 };
  const sw = statPill(c, 8, 8, 28, { ...pill, glyph: "star", value: shortNum(shownScore), disc: "#d98a2b", size: 16 });
  const hw = statPill(c, W - 8, 8, 28, { ...pill, glyph: "heart", value: String(Math.max(0, hearts)), disc: "#e0505c" }, "right");
  // The stage pill goes in the gap between the other two, in smaller type when its label is long.
  const gl = 8 + sw + 6;
  const gap = W - 8 - hw - 6 - gl;
  const st = `${heat ? `D${heat} \u00b7 ` : ""}Stage ${stage}${combo > 2 ? ` \u00b7 x${combo}` : ""}`;
  const look = { ...pill, glyph: isBoss(stage) ? ("skull" as const) : ("flag" as const), value: st, disc: isBoss(stage) ? "#b8392f" : "#4f7fc4" };
  while (look.size > 10 && pillWidth(c, 28, look) > gap) look.size--;
  if (pillWidth(c, 28, look) > gap) look.value = `${stage}${combo > 2 ? ` \u00b7 x${combo}` : ""}`;
  statPill(c, Math.min(Math.max(W / 2, gl + pillWidth(c, 28, look) / 2), gl + gap - pillWidth(c, 28, look) / 2), 8, 28, look, "center");
  c.fillStyle = "rgba(255,255,255,0.14)";
  c.fillRect(0, WALL_TOP - 2, W, 2);
}

function drawField(c: CanvasRenderingContext2D, px: number): void {
  // Bricks drop in row by row when a wall appears.
  for (const b of bricks) {
    if (b.hp <= 0) continue;
    const k = Math.max(0, Math.min(1, (enterT - b.r * G.bh * 0.0023) / 0.28));
    if (k <= 0) continue;
    const x = b.c * G.bw;
    const y = b.r * G.bh + TOP - (1 - k) * (1 - k) * 36;
    if (k < 1) c.globalAlpha = k;
    c.drawImage(spriteFor(b), x, y, G.bw, G.bh);
    c.globalAlpha = 1;
    if (b.flash > 0) {
      c.fillStyle = `rgba(255,255,255,${Math.min(0.7, b.flash * 6)})`;
      c.fillRect(x + 1, y + 1, G.bw - 2, G.bh - 2);
    }
    // Small bricks show their HP by shade only; a number would not fit.
    if (b.kind === "plain" && b.hp > 1 && G.bh >= 11) {
      c.fillStyle = "rgba(40,20,10,0.55)";
      c.font = `800 9px Nunito, system-ui, sans-serif`;
      c.textAlign = "center";
      c.fillText(String(b.hp), x + G.bw / 2, y + G.bh / 2 + 1);
    }
  }

  if (boss && boss.hp > 0) drawBoss(c, boss, boss.kind, clock, px);
  for (const f of falls) drawDrop(c, f.x, f.y, f.kind, clock, px);
  const orbC = BOSSES[boss?.kind ?? 0]!.glow;
  for (const o of orbs) drawOrb(c, o.x, o.y, clock, orbC);
  c.fillStyle = "#ff6b6b";
  for (const s of shots) c.fillRect(s.x - 1.5, s.y - 8, 3, 10);

  // Paddle and net
  if (net > 0) {
    c.strokeStyle = `rgba(127,211,255,${0.45 + Math.sin(clock * 4) * 0.15})`;
    c.setLineDash([6, 5]);
    c.beginPath();
    c.moveTo(0, FH - 6);
    c.lineTo(W, FH - 6);
    c.stroke();
    c.setLineDash([]);
  }
  const sq = paddle.squash * paddle.squash;
  const pw = paddle.w * (1 + sq * 0.1);
  const ph = PADDLE_H * (1 - sq * 0.3);
  const py = PADDLE_Y + (PADDLE_H - ph);
  const pg = c.createLinearGradient(0, py, 0, py + ph);
  pg.addColorStop(0, paddle.stun > 0 ? "#8a8a8a" : "#fff2d8");
  pg.addColorStop(1, paddle.stun > 0 ? "#555" : "#e0a35a");
  c.fillStyle = pg;
  roundRect(c, paddle.x - pw / 2, py, pw, ph, 6);
  c.fill();
  if (lvl(levels, "laser") || timers.laser > 0) {
    c.fillStyle = "#ff6b6b";
    c.fillRect(paddle.x - pw / 2 + 4, py - 3, 4, 4);
    c.fillRect(paddle.x + pw / 2 - 8, py - 3, 4, 4);
  }

  const fire = timers.fire > 0;
  for (const b of balls) drawBall(c, ballSprite, b.x, b.y, b.stuck ? 0 : b.vx, b.stuck ? 0 : b.vy, BALL_R, fire);
  if (phase === "serve" && live && !demo()) {
    c.fillStyle = `rgba(255,244,230,${0.65 + Math.sin(clock * 4) * 0.25})`;
    c.font = `700 13px Nunito, system-ui, sans-serif`;
    c.textAlign = "center";
    c.fillText("Tap or press Space to launch", W / 2, PADDLE_Y + 34);
  }

  fx.draw(c);
  if (demo()) return;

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
}

// ---- The title screen demo: the paddle follows the ball, a little late, like a calm player ----
let botWait = 0;
let botAim = 0;

function bot(dt: number): void {
  if (phase === "serve") {
    botWait += dt;
    if (botWait > 0.9) {
      botWait = 0;
      launch();
    }
    return;
  }
  let near: Ball | null = null;
  for (const b of balls) if (!b.stuck && b.vy > 0 && (!near || b.y > near.y)) near = b;
  // While the ball climbs, pick where on the paddle to meet it next, so the bounces vary.
  if (!near) botAim = (Math.random() - 0.5) * paddleW() * 0.6;
  const x = near ? near.x + botAim : W / 2;
  paddle.target += (x - paddle.target) * Math.min(1, dt * 7);
}

// A picture that arrives late (after a retry on a weak connection) shows on the next frame.
onArt(() => loop.wake());
void loadArt();
renderPageBoards(GAME, info.modes);
boot(sh, showMenu);
