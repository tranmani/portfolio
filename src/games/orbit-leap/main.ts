import { gameBySlug } from "../catalog";
import { Loop, onLeave } from "../core/loop";
import { Rand, dailySeed, dailyStillOpen, dayOf, randomSeed, todayKey } from "../core/rng";
import { load, save, remove, buzz } from "../core/store";
import { tone, chime, noise } from "../core/audio";
import { best } from "../core/scores";
import { forControl, pointer } from "../core/input";
import { shortNum } from "../core/canvas";
import { shell, menu, showPanel, hidePanel, panelOpen, bindPause, endRun, recordRun, renderPageBoards, toast, focusStage, h, type Mode } from "../core/ui";
import type { Result } from "../core/scores";
import { OrbitScene, TRAILS } from "./scene";
import { Journal } from "../core/journal";
import { FEATS, RECORDS, type Ctx } from "./feats";
import { FIELD, ZONES, DEEP_START, PERFECT, catchRadius, aimLength, type Planet, makePlanet, planetX, orbitAt, speedAt, catchQuality, spinFor, zoneAt, points } from "./world";

/**
 * Orbit Leap: circle a planet, tap to let go, get caught by the next orbit.
 * The rules are 2D; three.js draws them in 3D with a tilted camera.
 */
const info = gameBySlug("orbit-leap");
const sh = shell();
const GAME = info.slug;

let scene: OrbitScene;
try {
  scene = new OrbitScene(sh.canvas);
} catch {
  showPanel(sh, {
    title: "This browser cannot draw 3D",
    body: [h("p", { class: "gx-blurb" }, "Orbit Leap needs WebGL. Try another browser, or play one of the other games.")],
    actions: [{ label: "All games", primary: true, onClick: () => (location.href = "/games") }],
  });
  throw new Error("WebGL unavailable");
}

// HUD in the DOM: sharp text for free, and the canvas stays pure 3D.
const hud = h("div", { class: "ol-hud", "aria-hidden": "true" });
const hudScore = h("b");
const hudMult = h("span", { class: "ol-mult" });
const hudInfo = h("span", { class: "ol-info" });
hud.append(hudScore, hudMult, hudInfo);
sh.stage.insertBefore(hud, sh.overlay);

let mode: Mode = info.modes[0]!;
let rng = new Rand(1);
/** The day this run was dealt, so a daily finished after midnight still counts for its own day. */
let runDate = todayKey();
let planets: Planet[] = [];
let cur = 0;
let t = 0;
let score = 0;
let mult = 1;
let perfects = 0;
let bestStreak = 0;
let stars = 0;
let secondUsed = false;
let live = false;
let dying = 0;
let seconds = 0;
let zone = 0;
let head = 0;
let skippedMax = 0;
const journal = new Journal<Ctx>(GAME, FEATS, RECORDS);
/** Difficulty index of the planet the ship is on. */
const height = () => cur + head;
let trail = Math.max(0, Math.min(TRAILS.length - 1, load<number>(`trail:${GAME}`, 0)));

const ship = { x: 0, y: 0, vx: 0, vy: 0, alive: true, scale: 1 };
let state: "orbit" | "fly" | "dead" = "orbit";
let ang = 0;
let rad = 1;
let spin = 1;
let lapsLeft = 0;
let flyT = 0;

scene.setTrail(trail);

const resize = () => {
  const r = sh.canvas.getBoundingClientRect();
  scene.resize(Math.max(1, Math.round(r.width)), Math.max(1, Math.round(r.height)));
  loop.wake();
};

const loop = new Loop(step, draw);
new ResizeObserver(resize).observe(sh.canvas);
loop.onSlow = () => void scene.lower();

/** A run saved after every catch, so closing the tab never loses the climb. */
interface Saved {
  v: 1;
  mode: string;
  rng: number;
  runDate: string;
  head: number;
  planets: Planet[];
  cur: number;
  t: number;
  score: number;
  mult: number;
  perfects: number;
  bestStreak: number;
  stars: number;
  secondUsed: boolean;
  seconds: number;
  skippedMax: number;
  ang: number;
  rad: number;
  spin: number;
  laps?: number;
}
// One save per mode, so starting a Daily never wipes a long Climb. The legacy shared key is still read.
const LEGACY_SAVE = `${GAME}:run`;
const saveKey = (id: string): string => `${GAME}:run:${id}`;

function persist(): void {
  if (!live || state !== "orbit") return;
  const s: Saved = { v: 1, mode: mode.id, rng: rng.s, runDate, head, planets, cur, t, score, mult, perfects, bestStreak, stars, secondUsed, seconds, skippedMax, ang, rad, spin, laps: lapsLeft };
  save(saveKey(mode.id), s);
  dropLegacy(mode.id);
}

function savedRun(id: string): Saved | null {
  const s = load<Saved | null>(saveKey(id), null) ?? load<Saved | null>(LEGACY_SAVE, null);
  if (!s || s.v !== 1 || s.mode !== id || !Array.isArray(s.planets) || !s.planets[s.cur]) return null;
  if (id === "daily" && !dailyStillOpen(s.runDate)) return null;
  return s;
}

function dropLegacy(id: string): void {
  const old = load<Saved | null>(LEGACY_SAVE, null);
  if (old && old.mode === id) remove(LEGACY_SAVE);
}

function clearSave(id: string): void {
  remove(saveKey(id));
  dropLegacy(id);
}

function resume(s: Saved): void {
  recorded = undefined;
  mode = info.modes.find((m) => m.id === s.mode) ?? info.modes[0]!;
  rng = new Rand(1);
  rng.s = s.rng;
  runDate = s.runDate;
  head = s.head;
  planets = s.planets;
  t = s.t;
  score = s.score;
  mult = s.mult;
  perfects = s.perfects;
  bestStreak = s.bestStreak;
  stars = s.stars;
  secondUsed = s.secondUsed;
  seconds = s.seconds;
  skippedMax = s.skippedMax;
  dying = 0;
  scene.clear();
  ensurePlanets();
  zone = zoneAt(planet(s.cur).k);
  scene.setZone(ZONES[zone]!.bg, zone);
  attach(s.cur, s.ang, s.rad, s.spin);
  if (typeof s.laps === "number" && s.laps > 0) lapsLeft = s.laps;
  scene.camY = ship.y + 2;
  scene.resetTrail(ship.x, ship.y);
  live = true;
  hidePanel(sh);
  setLive(true);
  focusStage(sh);
  paintHud();
  toast(sh, `Revived on planet ${height()}`, 1200);
  loop.wake();
}

function ensurePlanets(): void {
  while (planets.length < cur + 7) planets.push(makePlanet(rng, planets.length, planets[planets.length - 1] ?? null, head));
}

function planet(i: number): Planet {
  return planets[i]!;
}

function fresh(m: Mode): void {
  mode = m;
  recorded = undefined;
  rng = new Rand(m.id === "daily" ? dailySeed(GAME) : randomSeed());
  runDate = todayKey();
  head = m.id === "deep" ? DEEP_START : 0;
  skippedMax = 0;
  journal.add("runs");
  planets = [];
  cur = 0;
  t = 0;
  score = 0;
  mult = 1;
  perfects = bestStreak = stars = 0;
  secondUsed = false;
  seconds = 0;
  zone = zoneAt(head);
  dying = 0;
  scene.clear();
  scene.setZone(ZONES[zone]!.bg, zone);
  ensurePlanets();
  attach(0, -Math.PI / 2, planet(0).orbit, 1);
  scene.camY = ship.y + 2;
  scene.resetTrail(ship.x, ship.y);
  live = true;
  hidePanel(sh);
  setLive(true);
  focusStage(sh);
  paintHud();
  persist();
  loop.wake();
}

function attach(i: number, a: number, r: number, s: number): void {
  const p = planet(i);
  cur = i;
  ang = a;
  rad = r;
  spin = s;
  lapsLeft = p.laps * Math.PI * 2;
  state = "orbit";
  ship.alive = true;
  ship.scale = 1;
  place();
}

function place(): void {
  const p = planet(cur);
  const cx = planetX(p, t);
  ship.x = cx + Math.cos(ang) * rad;
  ship.y = p.y + Math.sin(ang) * rad;
  const v = speedAt(height());
  ship.vx = -Math.sin(ang) * spin * v;
  ship.vy = Math.cos(ang) * spin * v;
}

function release(auto = false): void {
  if (state !== "orbit") return;
  state = "fly";
  flyT = 0;
  noise(0.12, 0.08, 3000);
  tone(520, 0.08, { to: 780, vol: 0.06 });
  buzz(6);
  if (auto) toast(sh, "Auto-launch!", 1200);
}

function capture(p: Planet, d: number): void {
  const q = catchQuality(ship.x, ship.y, ship.vx, ship.vy, planetX(p, t), p.y, orbitAt(p, t));
  const perfect = q < PERFECT;
  const skipped = p.i - cur - 1;
  if (perfect) {
    perfects++;
    mult = Math.min(9, mult + 1);
    bestStreak = Math.max(bestStreak, mult - 1);
  } else mult = 1;
  const gain = points(p.k, mult) * (1 + skipped);
  skippedMax = Math.max(skippedMax, skipped);
  score += gain;
  // The way the ship was already turning, read before attach() resets its velocity.
  const incoming = spinFor(ship.x, ship.y, ship.vx, ship.vy, planetX(p, t), p.y);
  const s = p.spin || incoming;
  attach(p.i, Math.atan2(ship.y - p.y, ship.x - planetX(p, t)), d, s);
  if (perfect) {
    chime(440 * 2 ** (Math.min(mult, 9) / 12), 3, 0.05);
    scene.burst(ship.x, ship.y, 18, 3.2);
    scene.shake = 0.12;
    buzz([10, 20, 10]);
    if (mult >= 3) toast(sh, `Perfect x${mult}`, 800);
  } else {
    tone(330, 0.12, { type: "triangle", vol: 0.12 });
    buzz(10);
  }
  if (skipped > 0) toast(sh, skipped > 1 ? `Skipped ${skipped} planets!` : "Skipped a planet!", 1100);
  if (p.spin && p.spin !== incoming) toast(sh, "It spins the other way!", 900);
  const z = zoneAt(p.k);
  if (z !== zone) {
    zone = z;
    scene.setZone(ZONES[z]!.bg, z);
    toast(sh, ZONES[z]!.name, 1800);
    chime(392, 5, 0.09);
  }
  ensurePlanets();
  scene.prune(cur - 2);
  paintHud();
  journal.add("leaps");
  check();
  persist();
}

function check(): void {
  journal.max("height", height());
  journal.max("chain", bestStreak);
  journal.check(sh, { mode: mode.id, height: height(), chain: bestStreak, stars, score, clean: !secondUsed && mode.id !== "deep", skipped: skippedMax });
}

function die(): void {
  // Closing the tab now cannot undo the fall: the save either spends the second chance or ends.
  const s = savedRun(mode.id);
  if (secondUsed || !s) {
    clearSave(mode.id);
    // The run is over for good: file the score now, so leaving during the fall cannot lose it.
    recorded = recordRun(sh, runResult());
  } else {
    save(saveKey(mode.id), { ...s, secondUsed: true, mult: 1 });
    dropLegacy(mode.id);
  }
  state = "dead";
  dying = 1;
  scene.burst(ship.x, ship.y, 30, 4);
  scene.shake = 0.25;
  tone(180, 0.4, { to: 60, type: "sawtooth", vol: 0.1 });
  buzz(60);
}

function afterDeath(): void {
  live = false;
  setLive(false);
  // A run already filed at the fall (no Revive left, or no checkpoint to revive from) is over.
  if (!secondUsed && !recorded) {
    showPanel(sh, {
      kicker: mode.label,
      title: "Continue?",
      body: [h("p", { class: "gx-blurb" }, `Planet ${height()}, ${shortNum(score)} points. You have 1 free Revive this run.`)],
      actions: [
        { label: "Revive (free)", primary: true, onClick: secondChance },
        { label: "Game Over", onClick: finish },
      ],
    });
    return;
  }
  finish();
}

function secondChance(): void {
  secondUsed = true;
  mult = 1;
  attach(cur, Math.PI / 2, orbitAt(planet(cur), t), 1);
  scene.resetTrail(ship.x, ship.y);
  live = true;
  hidePanel(sh);
  setLive(true);
  persist();
  toast(sh, "Revived! Make it count.", 1400);
  paintHud();
  loop.wake();
}

let recorded: Result | undefined;

function runResult() {
  return { mode, score, seconds, detail: `Planet ${height()} · ${stars} stars`, started: mode.id === "daily" ? dayOf(runDate) : undefined };
}

function finish(): void {
  clearSave(mode.id);
  live = false;
  setLive(false);
  const done = recorded;
  recorded = undefined;
  endRun(sh, {
    ...runResult(),
    recorded: done,
    modes: info.modes,
    title: "Game Over",
    facts: [
      ["Planets", String(cur)],
      ...(head ? [["Highest planet", String(height())] as [string, string]] : []),
      ["Perfect catches", String(perfects)],
      ["Best perfect streak", String(bestStreak)],
      ["Stars", String(stars)],
      ["Furthest world", ZONES[zone]!.name],
    ],
    onAgain: () => fresh(mode),
    onMenu: showMenu,
  });
}

function showMenu(): void {
  live = false;
  setLive(false);
  menu(sh, {
    blurb: deepOpen()
      ? "You orbit a planet automatically. Tap to launch, and get caught by the next orbit. Checkpoint mode starts you at planet 60."
      : "You orbit a planet automatically. Tap to launch, and get caught by the next orbit. Reach planet 60 to unlock Checkpoint mode.",
    modes: modes(),
    best: (m) => best(GAME, m.id),
    onPlay: fresh,
    saved: (m) => {
      const s = savedRun(m.id);
      return s ? `Planet ${s.cur + s.head} · ${shortNum(s.score)} points` : null;
    },
    onResume: (m) => {
      const s = savedRun(m.id);
      if (s) resume(s);
      else fresh(m);
    },
    extra: [
      { label: `Skin: ${TRAILS[trail]!.name}`, sub: "All skins free. Tap to change.", onClick: nextTrail },
      { label: "Achievements", sub: `${journal.earned}/${FEATS.length} unlocked`, onClick: () => journal.panel(sh, showMenu) },
    ],
  });
  loop.wake();
}

function nextTrail(): void {
  trail = (trail + 1) % TRAILS.length;
  save(`trail:${GAME}`, trail);
  scene.setTrail(trail);
  showMenu();
  sh.panel.querySelectorAll<HTMLButtonElement>(".gx-act")[modes().length]?.focus();
}

const deepOpen = () => journal.has("p60");
function modes(): Mode[] {
  return info.modes.filter((m) => m.id !== "deep" || deepOpen());
}

const setLive = bindPause(sh, () => {
  if (!live || panelOpen(sh)) return;
  // Save the exact spot first: persist() does nothing once the run is no longer live.
  persist();
  live = false;
  showPanel(sh, {
    kicker: mode.label,
    title: "Paused",
    actions: [
      { label: "Resume", primary: true, onClick: () => { live = true; hidePanel(sh); loop.wake(); } },
      { label: "New Game", onClick: () => fresh(mode) },
      { label: "End game", onClick: finish },
    ],
  });
});
onLeave(() => {
  persist();
  if (live && !panelOpen(sh)) sh.pause.click();
});

function paintHud(): void {
  hudScore.textContent = shortNum(score);
  hudMult.textContent = mult > 1 ? `x${mult}` : "";
  hudInfo.textContent = `Planet ${height()} · best ${shortNum(Math.max(best(GAME, mode.id), score))}`;
}

pointer(sh.canvas, {
  down: () => {
    if (live && !panelOpen(sh)) release();
  },
});
window.addEventListener("keydown", (e) => {
  if (!live || panelOpen(sh) || forControl(e)) return;
  if (e.code === "Space" || e.code === "Enter" || e.code === "ArrowUp") {
    e.preventDefault();
    if (!e.repeat) release();
  }
});
setInterval(() => {
  if (live && !document.hidden) seconds++;
}, 1000);

function step(dt: number): void {
  if (dying > 0) {
    dying -= dt * 1.4;
    ship.scale = Math.max(0, dying);
    if (dying <= 0) {
      ship.alive = false;
      afterDeath();
    }
    return;
  }
  if (!live) return;
  t += dt;
  const p = planet(cur);
  if (state === "orbit") {
    const target = orbitAt(p, t);
    rad += (target - rad) * Math.min(1, dt * 5);
    const w = speedAt(height()) / rad;
    ang += spin * w * dt;
    lapsLeft -= w * dt;
    place();
    if (lapsLeft <= 0) release(true);
  } else if (state === "fly") {
    flyT += dt;
    ship.x += ship.vx * dt;
    ship.y += ship.vy * dt;
    for (let i = cur; i < Math.min(planets.length, cur + 6); i++) {
      const q = planets[i]!;
      if (q.star && Math.hypot(ship.x - q.star.x, ship.y - q.star.y) < 0.42) {
        q.star = null;
        scene.takeStar(i);
        stars++;
        journal.add("stars");
        score += 25 * mult;
        scene.burst(ship.x, ship.y, 10, 2.5);
        tone(1320, 0.1, { type: "sine", vol: 0.12 });
        tone(1760, 0.12, { type: "sine", vol: 0.08, delay: 0.05 });
        paintHud();
      }
    }
    for (let i = cur + 1; i < Math.min(planets.length, cur + 5); i++) {
      const q = planets[i]!;
      const d = Math.hypot(ship.x - planetX(q, t), ship.y - q.y);
      if (d < catchRadius(q, t)) {
        capture(q, d);
        return;
      }
    }
    // Falling back into the planet just left counts as a catch too, with no points.
    const back = Math.hypot(ship.x - planetX(p, t), ship.y - p.y);
    if (flyT > 0.5 && back < orbitAt(p, t) * 1.1) {
      attach(cur, Math.atan2(ship.y - p.y, ship.x - planetX(p, t)), back, spinFor(ship.x, ship.y, ship.vx, ship.vy, planetX(p, t), p.y));
      lapsLeft = Math.PI;
      mult = 1;
      paintHud();
      persist();
      return;
    }
    // World-space bounds, so the same leap lives or dies the same way on every screen.
    if (flyT > 3.5 || Math.abs(ship.x) > FIELD + 2.2 || ship.y < p.y - 8 || ship.y > p.y + 30) die();
  }
}

let lastT = performance.now();
function draw(): boolean {
  const now = performance.now();
  const dt = Math.min(0.05, (now - lastT) / 1000);
  lastT = now;
  const p = planets[cur];
  if (ship.alive && state !== "dead") scene.pushTrail(ship.x, ship.y, t);
  scene.sync(
    {
      planets: planets.slice(Math.max(0, cur - 2), cur + 7),
      xs: (q) => planetX(q, t),
      orbits: (q) => (q.i > cur ? catchRadius(q, t) : orbitAt(q, t)),
      cur,
      ship,
      arc: p ? { x: planetX(p, t), y: p.y, r: rad + 0.12, frac: Math.max(0, lapsLeft / (p.laps * Math.PI * 2)), on: state === "orbit" && live } : { x: 0, y: 0, r: 1, frac: 0, on: false },
      aim: state === "orbit" && live ? aimLength(height()) : 0,
      t,
      focusY: (p?.y ?? 0) + (state === "fly" ? (ship.y - (p?.y ?? 0)) * 0.6 : 0) + scene.halfView() * 0.22,
    },
    dt,
  );
  return live || dying > 0 || scene.shake > 0;
}

ensurePlanets();
attach(0, -Math.PI / 2, planets[0]!.orbit, 1);
resize();
renderPageBoards(GAME, info.modes);
showMenu();

// Leaving mid-flight keeps the last catch; leaving in orbit keeps this exact spot.
window.addEventListener("pagehide", persist);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) persist();
});
