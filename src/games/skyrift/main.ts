import { gameBySlug } from "../catalog";
import { Loop, onLeave } from "../core/loop";
import { Rand, dailySeed, dailyStillOpen, dayOf, randomSeed, todayKey } from "../core/rng";
import { load, save, remove, buzz } from "../core/store";
import { tone, chime, noise } from "../core/audio";
import { best, type Result } from "../core/scores";
import { Keys, pointer } from "../core/input";
import { shell, boot, menu, showPanel, hidePanel, panelOpen, bindPause, endRun, recordRun, renderPageBoards, toast, focusStage, type EndOpts, type Mode } from "../core/ui";
import { SECTORS, SHIPS, XL, YL, biomeOf, bossFor, isBossSector, shipDef, type ShipId } from "./content";
import { step } from "./sim";
import { carryOf, newCarry, newWorld, type Carry, type Fx, type World } from "./world";
import { buy, fitOffers, goEndless, launch, openHangar, pickCard, pickMod, reroll, skipCard, type Hangar } from "./hangar";
import { View } from "./view3d";
import { usesLock } from "./weapons";
import { applyPerk } from "./academy";
import { academyPanel, flux, payFlux, startPerk } from "./academyui";
import { riftDef } from "./rifts";
import { dealSay } from "./contracts";
import { Hud } from "./hud";
import { journal, diffOpen, shipOpen } from "./feats";
import { diffPanel, hangarPanel, howPanel, loadoutPanel, recipes, shipPanel } from "./panels";

/**
 * Skyrift: a 3D rail shooter roguelite. Fly through sixteen sectors of
 * canyon, crystal caves, storm and void; weapons fire on their own while you
 * dodge, graze bullets and fly through rings. Between sectors the hangar
 * offers upgrade cards, weapon evolutions, boss mods and a scrap shop. Four
 * bosses, then the Endless. Rules live in sim.ts and friends, the 3D view in
 * view3d.ts, the 2D HUD in hud.ts.
 */
const info = gameBySlug("skyrift");
const sh = shell();
const GAME = info.slug;

interface Saved {
  /** The carry at the start of the current sector, or in the hangar. */
  c: Carry;
  hg: Hangar | null;
  mode: string;
  date: string;
  seconds: number;
  banked: boolean;
}

let mode: Mode = info.modes[0]!;
let w: World | null = null;
let carry: Carry | null = null;
let hg: Hangar | null = null;
let live = false;
let banked = false;
let runDate = todayKey();
let seconds = 0;
let endedAt = -1e9;
let deadT = -1;
let lastPhase = "";
let recorded: { c: Carry; res: Result } | null = null;

const key = (id: string) => `save:${GAME}:${id}`;

// ---- View ----
let view: View | null = null;
try {
  view = new View(sh.canvas);
} catch {
  view = null;
}
const hud = new Hud(sh.canvas);
let ratioCap = Math.min(2, window.devicePixelRatio || 1);
let cssW = 1;
let cssH = 1;

function resize(): void {
  const r = sh.stage.getBoundingClientRect();
  cssW = Math.max(1, Math.round(r.width));
  cssH = Math.max(1, Math.round(r.height));
  const dpr = Math.min(ratioCap, window.devicePixelRatio || 1);
  view?.resize(cssW, cssH, dpr);
  hud.resize(cssW, cssH, Math.min(2, window.devicePixelRatio || 1));
  kick();
}
new ResizeObserver(resize).observe(sh.stage);

/** The GPU dropped the scene: flight freezes until the browser restores it. */
let lost = false;
sh.canvas.addEventListener("webglcontextlost", (e) => {
  e.preventDefault();
  lost = true;
  if (flying() && !panelOpen(sh)) sh.pause.click();
});
sh.canvas.addEventListener("webglcontextrestored", () => {
  lost = false;
  kick();
});

const flying = () => !!w && live && w.phase !== "done" && w.phase !== "dead";

const loop = new Loop(
  (dt) => {
    if (!w || !live || lost || panelOpen(sh)) return;
    if (w.phase === "dead") {
      deadT += dt;
      if (deadT > 1.4) finish(false);
      return;
    }
    if (w.phase === "done") return;
    controls(w);
    step(w, dt);
    drain(w);
    phases(w);
  },
  () => {
    if (!view || !w || lost) return false;
    const dt = view.render(w);
    hud.draw(w, dt, (x, y, z) => view!.project(x, y, z, cssW, cssH));
    return live && !panelOpen(sh) && (flying() || w.phase === "dead" || !hg);
  },
);
loop.onSlow = () => {
  if (!view) return;
  if (ratioCap > 1) ratioCap = Math.max(1, ratioCap - 0.25);
  view.sparks.budget = Math.max(0.35, view.sparks.budget * 0.75);
  resize();
};

function kick(): void {
  loop.wake();
}

// The canvas is silent to screen readers, so the state is also read out here.
const sr = document.createElement("p");
sr.className = "gx-sr";
sr.setAttribute("role", "status");
sr.setAttribute("aria-live", "polite");
sh.stage.append(sr);
let srT = 0;

// Overdrive as a real button for screen readers and switch access; the canvas ring is the touch target.
const odBtn = document.createElement("button");
odBtn.type = "button";
odBtn.className = "gx-sr sr-od";
// In the tab order only while Overdrive can fire; focus goes back to the stage after a press, so WASD keeps working.
odBtn.tabIndex = -1;
odBtn.textContent = "Overdrive";
odBtn.setAttribute("aria-disabled", "true");
odBtn.addEventListener("click", () => {
  if (flying() && w && w.od >= 100) odAsk = true;
  focusStage(sh);
});
sh.stage.append(odBtn);
let odReady = false;

function say(text: string): void {
  if (sr.textContent !== text) sr.textContent = text;
}

// ---- Saving ----
function persist(): void {
  if (!carry || !live) return;
  save(key(mode.id), { c: carry, hg, mode: mode.id, date: runDate, seconds, banked } satisfies Saved);
  save(`last:${GAME}`, mode.id);
}

function savedRun(id: string): Saved | null {
  const s = load<Saved | null>(key(id), null);
  if (!s || !s.c || typeof s.c.sector !== "number" || !s.c.weapons || !SHIPS.some((x) => x.id === s.c.ship)) return null;
  if (s.mode === "daily" && !dailyStillOpen(s.date)) return null;
  return s;
}

// ---- Run lifecycle ----
function begin(m: Mode, c: Carry): void {
  mode = m;
  c.uid ??= randomSeed() || 1;
  // Academy ranks go with every run but the Daily, where everyone flies the same ship.
  if (m.id !== "daily") applyPerk(c, startPerk());
  seconds = 0;
  runDate = todayKey();
  banked = false;
  recorded = null;
  live = true;
  fly(c);
  focusStage(sh);
}

function play(m: Mode): void {
  if (m.id === "daily") {
    const seed = dailySeed(GAME);
    const ship = new Rand(seed ^ 0x2545f491).pick(SHIPS).id;
    begin(m, newCarry(m.id, seed, ship, 3));
    toast(sh, `Daily: ${shipDef(ship).name}, Difficulty 3`, 2400);
    return;
  }
  const pickDiff = (ship: ShipId) => {
    if (diffOpen() === 0) begin(m, newCarry(m.id, randomSeed(), ship, 0));
    else diffPanel(sh, diffOpen(), (d) => begin(m, newCarry(m.id, randomSeed(), ship, d)), pickShip);
  };
  const pickShip = () =>
    shipPanel(
      sh,
      (id) => {
        if (shipOpen(id)) pickDiff(id as ShipId);
      },
      showMenu,
    );
  if (SHIPS.some((s) => s.feat && shipOpen(s.id))) pickShip();
  else pickDiff("wisp");
}

function resume(s: Saved): void {
  mode = info.modes.find((x) => x.id === s.mode) ?? info.modes[0]!;
  seconds = s.seconds || 0;
  runDate = s.date || todayKey();
  banked = !!s.banked;
  recorded = null;
  live = true;
  // Saves from before run ids get one from their seed, the same in every tab.
  s.c.uid ??= (s.c.seed ^ 0x51ed270b) >>> 0 || 1;
  if (s.hg) {
    carry = s.c;
    hg = s.hg;
    fitOffers(carry, hg);
    w = newWorld(carry);
    w.phase = "done";
    view?.reset();
    hud.reset(w);
    sync();
  } else fly(s.c);
  focusStage(sh);
}

/** Starts the carry's sector. */
function fly(c: Carry): void {
  carry = c;
  hg = null;
  w = newWorld(c);
  deadT = -1;
  lastPhase = "";
  view?.reset();
  hud.reset(w);
  const fresh = journal.stat("runs") < 3;
  const steer = matchMedia("(pointer: coarse)").matches ? "Drag anywhere to fly" : "WASD, arrows or drag to fly";
  // The second lesson: homing guns only lock onto foes lined up ahead of the ship.
  hud.hint = c.sector === 1 && fresh ? steer : "";
  // The Lock-on lesson comes with the first homing weapon, once per page visit (after the steering hint in sector 1).
  const teach = fresh && !hud.taught && usesLock(c.weapons);
  hud.lesson = "Line up: guns lock onto foes right ahead of you";
  hud.lessonT = teach ? 7 : 0;
  const b = biomeOf(c.sector);
  const rf = c.rift ? riftDef(c.rift) : null;
  hud.banner(`SECTOR ${c.sector}`, isBossSector(c.sector) ? `${b.name} · Boss: ${bossFor(c.sector).name}` : rf ? `${b.name} · ${rf.name}` : b.name, rf ? rf.color : "#ffffff", 2.2);
  noise(0.5, 0.12, 700);
  persist();
  hidePanel(sh);
  setLive(true);
  keys.take();
  odAsk = false;
  keys.enabled = true;
  kick();
}

/** Shows the hangar screen for the current step. */
function sync(): void {
  const c = carry;
  const h = hg;
  if (!c || !h || !live) return;
  setLive(false);
  keys.enabled = false;
  hangarPanel(sh, c, h, {
    mod: (id) => {
      pickMod(c, h, id);
      if (id) chime(392, 4, 0.07);
      after();
    },
    card: (i) => {
      const card = pickCard(c, h, i);
      if (!card) return;
      if (card.kind === "evo") {
        chime(330, 6, 0.08);
        toast(sh, `${card.title.replace("Evolve: ", "")} online!`, 2200);
      } else {
        tone(880, 0.08, { type: "square", vol: 0.12 });
        tone(1320, 0.1, { type: "triangle", vol: 0.16 });
      }
      after();
    },
    skip: () => {
      skipCard(c, h);
      tone(660, 0.06, { type: "triangle", vol: 0.12 });
      after();
    },
    reroll: () => {
      if (!reroll(c, h)) return;
      for (let i = 0; i < 3; i++) noise(0.04, 0.1, 2400 + i * 400, i * 0.05);
      after();
    },
    buy: (id) => {
      if (!buy(c, h, id)) return;
      tone(1320, 0.06, { type: "triangle", vol: 0.14 });
      tone(990, 0.1, { type: "sine", vol: 0.12 });
      after();
    },
    launch: (rift) => {
      launch(c, rift);
      fly(c);
    },
    endless: () => {
      goEndless(c, h);
      chime(262, 6, 0.1);
      after();
    },
    land: () => finish(true),
    loadout: () => loadoutPanel(sh, c, sync),
    menu: () => {
      persist();
      showMenu();
    },
  });
  say(`Hangar. Sector ${c.sector} clear. HP ${Math.ceil(c.hp)}. Scrap ${c.scrap}.`);
  kick();
}

function after(): void {
  feats(false);
  persist();
  sync();
}

// ---- The flying ----
const keys = new Keys(["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space", "KeyW", "KeyA", "KeyS", "KeyD"]);
let drag = false;
let ax = 0;
let ay = 0;
let sx = 0;
let sy = 0;
let tx = NaN;
let ty = NaN;
let odAsk = false;

function controls(cw: World): void {
  const [kx, ky] = keys.axis();
  cw.input.dx = kx;
  cw.input.dy = -ky;
  cw.input.tx = tx;
  cw.input.ty = ty;
  for (const k of keys.take()) if (k === "Space" || k === "ShiftLeft" || k === "ShiftRight" || k === "KeyE") odAsk = true;
  cw.input.od = odAsk;
  odAsk = false;
  if (hud.hint && (kx || ky || drag)) hud.hint = "";
}

/** Finger travel to field units: half the screen width crosses the whole field. */
const perPx = () => (XL * 2) / Math.max(200, Math.min(cssW, cssH * 1.2) * 0.6);

// The Overdrive button takes its own touch, so a second finger can press it while the first one steers.
sh.canvas.addEventListener(
  "pointerdown",
  (e) => {
    if (!flying() || !w || w.od < 100 || w.odT > 0) return;
    const r = sh.canvas.getBoundingClientRect();
    if (!hud.odHit(e.clientX - r.left, e.clientY - r.top)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    odAsk = true;
  },
  true,
);

pointer(sh.canvas, {
  down: (x, y) => {
    if (!w || !flying()) return;
    drag = true;
    ax = x;
    ay = y;
    sx = w.x;
    sy = w.y;
    tx = w.x;
    ty = w.y;
  },
  move: (x, y) => {
    if (!drag) return;
    const k = perPx();
    tx = Math.max(-XL, Math.min(XL, sx + (x - ax) * k));
    ty = Math.max(-YL, Math.min(YL, sy - (y - ay) * k));
    // Past the edge the anchor slides, so moving back responds at once.
    sx = tx - (x - ax) * k;
    sy = ty + (y - ay) * k;
  },
  up: () => stopDrag(),
  cancel: () => stopDrag(),
});

function stopDrag(): void {
  drag = false;
  tx = NaN;
  ty = NaN;
}

let hitTick = 0;
let pickTick = 0;
let grazeTick = 0;

function drain(cw: World): void {
  for (const f of cw.fx) {
    view?.fx(f, cw);
    hud.fx(f);
    sound(f);
  }
  cw.fx.length = 0;
}

function sound(f: Fx): void {
  const now = performance.now();
  if (f.k === "hit") {
    if (now - hitTick < 45) return;
    hitTick = now;
    tone(f.crit ? 1400 : 900, 0.03, { type: "square", vol: f.crit ? 0.06 : 0.035 });
  } else if (f.k === "kill") {
    noise(f.elite ? 0.35 : 0.12, f.elite ? 0.22 : 0.1, f.elite ? 700 : 1600);
    if (f.elite) buzz(25);
  } else if (f.k === "hurt") {
    if (f.shield) tone(1200, 0.08, { type: "sine", vol: 0.12 });
    else {
      tone(110, 0.22, { type: "sawtooth", vol: 0.25 });
      noise(0.2, 0.2, 600);
      buzz(60);
    }
  } else if (f.k === "pick") {
    if (now - pickTick < 60) return;
    pickTick = now;
    tone(f.p === "scrap" ? 1760 : 990, 0.05, { type: "triangle", vol: 0.07 });
  } else if (f.k === "graze") {
    if (now - grazeTick < 90) return;
    grazeTick = now;
    tone(2200, 0.03, { type: "sine", vol: 0.05 });
  } else if (f.k === "ring") chime(784, 2, 0.04);
  else if (f.k === "od") {
    chime(523, 5, 0.04);
    noise(0.5, 0.2, 3000);
    buzz(40);
  } else if (f.k === "boss") {
    tone(70, 1.2, { type: "sawtooth", vol: 0.2 });
    tone(73, 1.2, { type: "sawtooth", vol: 0.15 });
  } else if (f.k === "bossDown") {
    noise(1.2, 0.3, 500);
    chime(262, 6, 0.1);
    buzz(120);
  } else if (f.k === "part") noise(0.4, 0.2, 900);
  else if (f.k === "revive") chime(392, 5, 0.06);
  else if (f.k === "deal") {
    say(f.paid ? `Contract paid: ${f.paid}.` : f.ok ? "Contract met." : "Contract lost.");
    if (f.ok) chime(523, 4, 0.06);
    else tone(196, 0.3, { type: "triangle", vol: 0.06 });
  }
  else if (f.k === "beam") tone(f.evo ? 330 : 440, 0.2, { type: "sawtooth", vol: 0.06 });
}

function phases(cw: World): void {
  if (cw.phase !== lastPhase) {
    // The contract result comes at the gate, once the last shot of the sector is done.
    if (cw.phase === "clear" && lastPhase === "fly") hud.banner("SECTOR CLEAR", cw.hurt ? "" : "No hits: x2 clear bonus", "#5dff8a", 2);
    lastPhase = cw.phase;
  }
  const ready = cw.od >= 100 && cw.odT <= 0;
  if (ready !== odReady) {
    odReady = ready;
    odBtn.setAttribute("aria-disabled", String(!ready));
    odBtn.tabIndex = ready ? 0 : -1;
    if (ready) say("Overdrive ready.");
  }
  srT += 1;
  if (srT >= 180) {
    srT = 0;
    say(`Sector ${cw.sector}. HP ${Math.ceil(cw.hp)} of ${cw.st.maxHp}. Score ${Math.round(cw.score)}.${cw.boss && cw.boss.hp > 0 ? ` Boss ${Math.round((cw.boss.hp / cw.boss.max) * 100)}%.` : ""} ${dealSay(cw)}`);
  }
  if (cw.phase === "done") sectorDone(cw);
  else if (cw.phase === "dead") died(cw);
}

function sectorDone(cw: World): void {
  const c = carryOf(cw);
  const flawless = isBossSector(cw.sector) && !cw.hurt;
  carry = c;
  hg = openHangar(c, cw.cores);
  stopDrag();
  // Presses made after the clear must not fire Overdrive at the next launch.
  keys.enabled = false;
  keys.take();
  odAsk = false;
  if (c.sector >= SECTORS && !banked) bank(c);
  feats(flawless);
  journal.max("sector", c.sector);
  persist();
  window.setTimeout(() => {
    if (carry === c && live) sync();
  }, 500);
}

function bank(c: Carry): void {
  banked = true;
  journal.add("wins");
  journal.add(`win:${c.ship}`);
  if (mode.id !== "daily" && c.diff >= diffOpen()) {
    journal.max("diffOpen", c.diff + 1);
    if (diffOpen() > c.diff) toast(sh, `Difficulty ${diffOpen()} unlocked`, 2600);
  }
}

function died(cw: World): void {
  if (deadT >= 0) return;
  deadT = 0;
  stopDrag();
  keys.enabled = false;
  const c = carryOf(cw);
  carry = c;
  hg = null;
  remove(key(mode.id));
  feats(false);
  lifetime(c, c.sector - 1);
  recorded = { c, res: recordRun(sh, result(c, false)) };
  noise(1, 0.35, 400);
  buzz(200);
}

// ---- Feats and records ----
function feats(flawlessBoss: boolean): void {
  const c = carry;
  if (!c) return;
  const cleared = hg ? c.sector : c.sector - 1;
  journal.check(sh, { c, cleared, daily: mode.id === "daily", flawlessBoss, shipWins: (s) => journal.stat(`win:${s}`) });
}

/** Flux paid by the run that just ended, for the result screen. */
let paid = 0;

function lifetime(c: Carry, cleared: number): void {
  paid = payFlux(c, cleared);
  journal.add("runs");
  journal.add("kills", c.run.kills);
  journal.add("bosses", c.run.bosses);
  journal.add("grazes", c.run.grazes);
  journal.max("bestCombo", c.run.bestCombo);
  journal.max("sector", c.sector);
}

function result(c: Carry, won: boolean): Omit<EndOpts, "onAgain" | "onMenu"> {
  const ship = shipDef(c.ship).name;
  const where = c.sector > SECTORS ? `Endless ${c.sector - SECTORS}` : `Sector ${c.sector}`;
  return {
    mode,
    modes: info.modes,
    score: Math.round(c.score),
    seconds,
    detail: `${ship} · ${where}${c.diff ? ` · D${c.diff}` : ""}`,
    title: won ? "Rift cleared!" : `Shot down · ${where}`,
    facts: [
      ["Ship", ship],
      ["Reached", where],
      ["Enemies destroyed", String(c.run.kills)],
      ["Bosses", String(c.run.bosses)],
      ["Best combo", String(c.run.bestCombo)],
      ["Grazes", String(c.run.grazes)],
      ["Evolutions", String(c.evo.length)],
      ["Difficulty", String(c.diff)],
      ...(paid > 0 ? [["Flux earned", `+${paid} (${flux()} banked)`] as [string, string]] : []),
    ],
    started: mode.id === "daily" ? dayOf(runDate) : undefined,
  };
}

function finish(won: boolean): void {
  const c = carry;
  if (!c || !live) return;
  endedAt = performance.now();
  live = false;
  keys.enabled = false;
  setLive(false);
  remove(key(mode.id));
  const done = recorded?.c === c ? recorded.res : undefined;
  // Landing happens in the hangar, after the carry's sector was cleared.
  if (!done) lifetime(c, hg ? c.sector : c.sector - 1);
  recorded = null;
  endRun(sh, { ...result(c, won), recorded: done, onAgain: () => play(mode), onMenu: showMenu });
}

function showMenu(): void {
  live = false;
  keys.enabled = false;
  setLive(false);
  if (!view) {
    showPanel(sh, {
      title: "3D graphics are off",
      body: ["Skyrift needs WebGL, and this browser could not start it. Try another browser, or turn on hardware acceleration."],
      actions: [{ label: "Try again", primary: true, onClick: () => location.reload() }],
    });
    return;
  }
  if (!w) {
    // A quiet flight behind the menu.
    w = newWorld(newCarry("run", 1, "wisp", 0));
    w.phase = "done";
  }
  menu(sh, {
    blurb: "A 3D rail shooter roguelite. Your guns fire on their own: steer through canyons, crystal caves, storms and the void, graze bullets for Overdrive, and build an arsenal of evolving weapons across sixteen sectors and four bosses. Then the Endless.",
    modes: info.modes,
    best: (m) => best(GAME, m.id),
    onPlay: play,
    saved: (m) => {
      const s = savedRun(m.id);
      return s ? `${shipDef(s.c.ship).name} · Sector ${s.c.sector} · ${Math.round(s.c.score).toLocaleString()} points` : null;
    },
    onResume: (m) => {
      const s = savedRun(m.id);
      if (s) resume(s);
      else play(m);
    },
    extra: [
      { label: "Academy", sub: `${flux()} Flux · permanent upgrades`, onClick: () => academyPanel(sh, showMenu) },
      { label: "How to play", onClick: () => howPanel(sh, showMenu) },
      { label: "Achievements", sub: `${journal.earned}/${journal.feats.length} · Difficulty ${diffOpen()} unlocked`, onClick: () => journal.panel(sh, showMenu) },
    ],
  });
  kick();
}

const setLive = bindPause(sh, () => {
  if (!flying() || panelOpen(sh) || !w) return;
  const cw = w;
  keys.enabled = false;
  stopDrag();
  const back = () => {
    if (lost) {
      showPanel(sh, {
        kicker: "3D graphics",
        title: "Waiting for graphics",
        body: ["The browser paused the 3D view. Your run is saved at the start of this sector."],
        actions: [
          { label: "Try again", primary: true, onClick: back },
          { label: "Reload", sub: "Restart this sector", onClick: () => location.reload() },
        ],
      });
      return;
    }
    hidePanel(sh);
    keys.enabled = true;
    kick();
  };
  const pause = () =>
    showPanel(sh, {
      kicker: `${mode.label} · Sector ${cw.sector} · ${shipDef(cw.ship).name}`,
      title: "Paused",
      body: recipes(carryOf(cw)) ? [`Evolve: ${recipes(carryOf(cw))}`] : [],
      actions: [
        { label: "Resume", primary: true, onClick: back },
        { label: "Loadout", onClick: () => loadoutPanel(sh, carryOf(cw), pause) },
        { label: "How to play", onClick: () => howPanel(sh, pause) },
        { label: "New Game", sub: "Overwrites the saved run", onClick: () => { live = false; play(mode); } },
        { label: "Menu", sub: "Saved: you restart this sector", onClick: () => showMenu() },
      ],
    });
  pause();
});

onLeave(() => {
  if (flying() && !panelOpen(sh)) sh.pause.click();
});

setInterval(() => {
  if (live && !document.hidden && !panelOpen(sh)) seconds++;
}, 1000);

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
