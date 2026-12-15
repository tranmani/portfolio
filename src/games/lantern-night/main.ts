import { gameBySlug } from "../catalog";
import { fitCanvas, onArt, adaptive } from "../core/canvas";
import { Loop, onLeave } from "../core/loop";
import { Rand, dailySeed, randomSeed, todayKey, dailyStillOpen, dayOf } from "../core/rng";
import { load, save, remove, buzz } from "../core/store";
import { tone, chime, noise } from "../core/audio";
import { best } from "../core/scores";
import { pointer, Keys } from "../core/input";
import { shell, boot, menu, showPanel, hidePanel, panelOpen, bindPause, endRun, renderPageBoards, toast, focusStage, h, runStart, track, type Action, type Mode } from "../core/ui";
import { KEEPERS, WEAPONS, CHARMS, ENEMIES, FEATS, MAX_MOON, lv, offers, offerName, offerText, moonScore, weaponById, embersFor, type KeeperId, type Offer } from "./content";
import { newWorld, step, takeRelic, withRng, snapshot, statsOf, baseScore, type World, type RunMode } from "./sim";
import { draw, kick, burst, clearFx, type Screen, type Stick } from "./draw";
import { loadArt, weaponIcon, charmIcon, relicIcon, url as artUrl } from "./art";
import { BONDS, RELICS, LIMIT_MAX, relicById } from "./bonds";
import { BOONS, BOON_TIME } from "./omens";
import { bossTitle } from "./bosses";
import { synergyPanel } from "./synergies";
import { loadMeta, storeMeta, unlockFeats, type Meta } from "./meta";
import { keeperPanel, workshopPanel, codexPanel, featsPanel, buildPanel } from "./menus";

/**
 * Lantern Night: walk, and your lantern's weapons fight on their own. Every
 * level offers three upgrades; five weapons and five charms fit in a pack,
 * and a full weapon with its paired charm awakens from a boss chest. Bosses
 * rise every five minutes and the Eclipse at fifteen. Beat it and dawn comes.
 */
const info = gameBySlug("lantern-night");
const sh = shell();

// The canvas is silent to screen readers, so a boss's arrival (drawn as a name card) is read out here.
const sr = document.createElement("p");
sr.className = "gx-sr";
sr.setAttribute("role", "status");
sr.setAttribute("aria-live", "polite");
sh.stage.append(sr);
const GAME = info.slug;
const SAVE = `save:${GAME}`;

interface Saved {
  w: World;
  date: string;
  /** The level-up choices on screen when the run was saved, so a reload cannot reroll them. */
  offered?: Offer[];
}

/** Daily nights spawn at one fixed distance, so every screen size plays the same night. */
const DAILY_VIEW = 700;
/**
 * Half the side of the box Flash Powder clears in the Daily: fixed, so it clears
 * the same shadows on every screen. About what a phone shows lengthwise and a
 * laptop shows across.
 */
const DAILY_FLASH = 320;
/** The first day the Daily plays with omens. Earlier dailies keep the old rules, so one board never mixes the two. */
const NEW_RULES_DAY = "2026-12-14";
/** The first day the Daily plays with boss attacks, the arena and Flash Powder (rules generation 3). */
const GEN3_DAY = "2026-12-16";

/** The rules a new run plays by: the Daily by its date, so one day's board never mixes two rule sets. */
function rulesFor(id: string, date: string): number {
  if (id !== "daily") return 3;
  return date < NEW_RULES_DAY ? 1 : date < GEN3_DAY ? 2 : 3;
}

const meta: Meta = loadMeta();
let w: World | null = null;
/** Set once a run is scored, so nothing saves or reopens it afterwards. */
let ended = false;
let mode: Mode = info.modes[0]!;
let live = false;
let runDate = todayKey();
const stick: Stick = { on: false, ox: 0, oy: 0, x: 0, y: 0 };
const keys = new Keys(["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"]);
const S: Screen = { w: 1, h: 1, dpr: 1, s: 1 };
let lastKillSound = 0;
let flash = 0;
/** Flash Powder's own flash, drawn over the box it clears (fixed in the Daily, so it can be smaller than the screen). */
let bomb = 0;
let bombBox: { hw: number; hh: number } | null = null;

// ---- Screen ----
const loop = new Loop(update, render);
const view = fitCanvas(sh.canvas, (v) => {
  S.w = v.w;
  S.h = v.h;
  S.dpr = v.dpr;
  S.s = Math.max(1, Math.min(1.6, Math.min(v.w, v.h) / 300));
  if (w) fitView(w);
  loop.wake();
});
// A phone that cannot keep up drops to fewer pixels instead of stuttering.
adaptive(loop, view);
// A picture that arrives late (after a retry on a weak connection) shows on the next frame.
onArt(() => loop.wake());
void loadArt();

// ---- Run lifecycle ----
function begin(m: Mode, keeper: KeeperId, moon: number): void {
  runStart(m.id);
  mode = m;
  runDate = todayKey();
  const seed = m.id === "daily" ? dailySeed(GAME) : randomSeed();
  warned = false;
  // The daily is a shared race, so workshop upgrades stay home for it.
  w = newWorld(m.id as RunMode, keeper, moon, seed, m.id === "daily" ? {} : meta.shop, rulesFor(m.id, runDate));
  clearFx();
  ended = false;
  fitView(w);
  start();
  toast(sh, m.id === "endless" ? "Endless: starts at minute 2 with 3 upgrades. Never ends." : "Survive 15 minutes and kill the final boss", 2000);
}

function start(): void {
  hidePanel(sh);
  live = true;
  keys.enabled = true;
  setLive(true);
  focusStage(sh);
  persist();
  loop.wake();
}

function persist(): void {
  if (!w || w.dead || ended) return;
  // Offers are saved only while their panel is up; a level not yet shown gets fresh choices on resume.
  const s: Saved = { w: snapshot(w), date: runDate, offered: w.pending > 0 && offerShown ? offered : undefined };
  save(SAVE, s);
}

function savedRun(): Saved | null {
  const s = load<Saved | null>(SAVE, null);
  if (!s || !s.w || typeof s.w.t !== "number" || !Array.isArray(s.w.enemies)) return null;
  if (s.w.mode === "daily" && !dailyStillOpen(s.date)) return null;
  // A Daily begun on an old page after the switch would put old-rules scores on the new board.
  if (s.w.mode === "daily" && (s.w.gen ?? 1) < rulesFor("daily", s.date)) return null;
  return s;
}

function resume(s: Saved): void {
  w = { ...newWorld(s.w.mode, s.w.keeper, s.w.moon, 1), ...s.w, ev: [] };
  // Saves from before omens keep playing by the rules they began with.
  if (s.w.gen === undefined) w.gen = 1;
  // Endless saves from before the clock offset was stored began at minute five.
  if (s.w.t0 === undefined) w.t0 = s.w.mode === "endless" ? 300 : 0;
  // Saves from before firstHurt existed: the last hit is the best guess.
  if (s.w.firstHurt === undefined) w.firstHurt = s.w.hurtAt ?? -1;
  ended = false;
  fitView(w);
  mode = info.modes.find((m) => m.id === s.w.mode) ?? info.modes[0]!;
  runStart(mode.id, { resumed: true });
  runDate = s.date;
  // Same order as live play: the boss relic first, then any level-ups.
  if (w.relicOffer.length) {
    setLive(true);
    relicPanel();
  } else if (w.pending > 0) {
    setLive(true);
    offered = Array.isArray(s.offered) ? s.offered : [];
    levelPanel(false);
  } else start();
}

function fitView(ww: World): void {
  const daily = ww.mode === "daily";
  ww.viewR = daily ? DAILY_VIEW : Math.hypot(S.w, S.h) / 2 / S.s;
  ww.view = daily ? { hw: DAILY_FLASH, hh: DAILY_FLASH } : { hw: S.w / 2 / S.s, hh: S.h / 2 / S.s };
}

// ---- Level-ups ----
let offered: Offer[] = [];
let offerShown = false;

function levelPanel(fresh = true): void {
  if (!w) return;
  const ww = w;
  live = false;
  keys.enabled = false;
  if (fresh || !offered.length) offered = withRng(ww, (r) => offers(r, ww.weapons, ww.charms, statsOf(ww).luck, ww.awake, ww.limit));
  offerShown = true;
  persist();
  chime(660, 3, 0.06);
  const actions: Action[] = offered.map((o, i) => ({ label: offerName(o), sub: offerText(o, ww.weapons), icon: offerIcon(o), primary: i === 0, onClick: () => take(o) }));
  if (ww.rerolls > 0) actions.push({ label: `Reroll (${ww.rerolls} left)`, sub: "Three new choices", onClick: () => { ww.rerolls--; levelPanel(true); } });
  actions.push({ label: "Skip", sub: "Restore 15 HP instead", onClick: () => { ww.hp = Math.min(statsOf(ww).maxHp, ww.hp + 15); after(); } });
  const owned = WEAPONS.filter((x) => lv(ww.weapons, x.id)).length;
  const charms = CHARMS.filter((x) => lv(ww.charms, x.id)).length;
  showPanel(sh, {
    kicker: `Level ${ww.level}${ww.pending > 1 ? ` · ${ww.pending} to pick` : ""}`,
    title: "Level Up!",
    body: [h("p", { class: "gx-blurb" }, `Weapons ${owned}/5 · Passives ${charms}/5`)],
    actions,
  });
}

function offerIcon(o: Offer): string {
  if (o.t === "weapon" || o.t === "limit") return weaponIcon(o.id);
  if (o.t === "charm") return charmIcon(o.id);
  return artUrl(o.t === "heal" ? "heart" : "chest");
}

function take(o: Offer): void {
  if (!w) return;
  // Never lower a rank, even if a stale offer slipped through.
  if (o.t === "weapon") w.weapons[o.id] = Math.max(lv(w.weapons, o.id), o.level);
  else if (o.t === "charm") {
    w.charms[o.id] = Math.max(lv(w.charms, o.id), o.level);
    if (o.id === "heart") w.hp += 20;
  } else if (o.t === "limit") w.limit[o.id] = Math.min(LIMIT_MAX, Math.max(lv(w.limit, o.id), o.level));
  else if (o.t === "heal") w.hp = Math.min(statsOf(w).maxHp, w.hp + 40);
  else w.gold += 500;
  tone(880, 0.12, { type: "triangle", vol: 0.08 });
  after();
}

function after(): void {
  if (!w) return;
  offerShown = false;
  w.pending = Math.max(0, w.pending - 1);
  checkFeats();
  proceed();
}

/** After a panel closes: a waiting relic choice first, then level-ups, then back to the night. */
function proceed(): void {
  if (!w) return;
  if (w.relicOffer.length) relicPanel();
  else if (w.pending > 0) levelPanel(true);
  else start();
}

function relicPanel(): void {
  if (!w) return;
  const ww = w;
  live = false;
  keys.enabled = false;
  persist();
  chime(587, 4, 0.07);
  showPanel(sh, {
    kicker: `Relic ${ww.relics.length + 1} of ${RELICS.length}`,
    title: "Boss Relic",
    body: [h("p", { class: "gx-blurb" }, "Pick one. Relics last the whole run.")],
    actions: ww.relicOffer.map((id, i) => {
      const r = relicById(id);
      return {
        label: r.name,
        sub: r.text,
        icon: relicIcon(id),
        primary: i === 0,
        onClick: () => {
          takeRelic(ww, id);
          tone(988, 0.14, { type: "triangle", vol: 0.08 });
          checkFeats();
          proceed();
        },
      };
    }),
  });
}

// ---- Events from the night ----
function handle(): void {
  if (!w) return;
  const ev = w.ev;
  w.ev = [];
  // Death and dawn can land in the same tick; death wins and ends the run once.
  const died = ev.some((e) => e.t === "dead");
  // The Eclipse fell in the tick the player died: the death stands, so no victory. Cleared before
  // either event runs, so finish() scores a loss; a win earned in an earlier tick is untouched.
  if (died && ev.some((e) => e.t === "dawn")) w.dawn = false;
  // A win in this tick owns the screen: an evolution that lands with it is a toast, not a panel.
  const won = !died && ev.some((e) => e.t === "dawn");
  for (const e of ev) {
    switch (e.t) {
      case "kill": {
        const now = performance.now();
        if (now - lastKillSound > 70) {
          lastKillSound = now;
          tone(300 + Math.random() * 200, 0.05, { type: "square", vol: 0.025 });
        }
        break;
      }
      case "hurt":
        kick(5);
        buzz(25);
        tone(140, 0.12, { type: "sawtooth", vol: 0.05 });
        break;
      case "boss":
        // The name card is drawn on the canvas (boss-draw.ts), so no toast covers the fight.
        sr.textContent = w.gen >= 3 ? `Boss: ${ENEMIES[e.k].name}, ${bossTitle(e.k)}. Stay in the ring.` : `Boss: ${ENEMIES[e.k].name}.`;
        kick(10);
        burst(w.x, w.y, "#c44dff", 220);
        tone(110, 0.8, { type: "sawtooth", vol: 0.09, to: 70 });
        buzz([60, 40, 60]);
        break;
      case "arena":
        if (e.up) {
          tone(196, 0.5, { type: "triangle", vol: 0.06, to: 147 });
          chime(392, 3, 0.04);
        } else {
          chime(659, 4, 0.06);
          burst(w.x, w.y, "#ffd36b", 240);
        }
        break;
      case "enrage":
        toast(sh, `${ENEMIES[e.k].name} is enraged!`, 1800);
        kick(9);
        tone(90, 0.6, { type: "sawtooth", vol: 0.08, to: 140 });
        buzz([40, 30, 40]);
        break;
      case "slam":
        kick(e.big ? 9 : 3);
        noise(e.big ? 0.25 : 0.12, e.big ? 0.12 : 0.05, e.big ? 500 : 900);
        if (e.big) buzz(30);
        break;
      case "bomb":
        bomb = 1;
        bombBox = w.view ? { ...w.view } : null;
        kick(12);
        burst(w.x, w.y, "#ffffff", 320);
        noise(0.5, 0.16, 1400);
        chime(880, 3, 0.06);
        buzz(50);
        break;
      case "bossdown":
        chime(523, 5, 0.09);
        toast(sh, `${ENEMIES[e.k].name} falls. It dropped a chest.`, 2400);
        flash = 0.6;
        kick(14);
        burst(w.x, w.y, "#ffd36b", 260);
        break;
      case "elite":
        toast(sh, "Treasure enemy spawned!", 1800);
        break;
      case "event":
        toast(sh, e.text, 1800);
        break;
      case "shrine":
        toast(sh, "A lantern shrine appeared. Stand in its circle to light it", 2400);
        chime(587, 3, 0.05);
        break;
      case "boon": {
        const b = BOONS[e.id];
        toast(sh, `Shrine lit: ${b.name}! ${b.text} for ${BOON_TIME}s`, 2400);
        burst(w.x, w.y, b.color, 200);
        chime(784, 4, 0.07);
        checkFeats();
        break;
      }
      case "heart":
        tone(660, 0.15, { type: "sine", vol: 0.07 });
        break;
      case "chest":
        burst(w.x, w.y, "#ffd36b", 120);
        chime(784, 3, 0.06);
        toast(sh, e.text, 2200);
        break;
      case "wind":
        toast(sh, "Revived!", 2000);
        noise(0.6, 0.18, 900);
        flash = 0.8;
        kick(8);
        break;
      case "awake":
        if (died) break;
        if (won) {
          toast(sh, `${weaponById(e.id).awake} evolved!`, 2200);
          checkFeats();
        } else awakened(e.id);
        break;
      case "dawn":
        if (!died) dawn();
        break;
      case "dead":
        finish();
        break;
      case "level":
        burst(w.x, w.y, "#8fe3ff", 90);
        break;
      case "bond": {
        const b = BONDS.find((x) => x.id === e.id);
        if (!b) break;
        toast(sh, `Bond: ${b.name}! ${b.text}`, 3000);
        burst(w.x, w.y, "#ffb3f0", 200);
        chime(698, 4, 0.07);
        break;
      }
    }
  }
}

function awakened(id: string): void {
  const wp = weaponById(id);
  live = false;
  keys.enabled = false;
  chime(523, 6, 0.08);
  flash = 1;
  checkFeats();
  showPanel(sh, {
    kicker: "Evolution!",
    title: wp.awake,
    body: [h("p", { class: "gx-blurb" }, `${wp.name} evolved. ${wp.awakeText}`)],
    actions: [{ label: "Continue", primary: true, onClick: proceed }],
  });
}

function dawn(): void {
  if (!w) return;
  live = false;
  keys.enabled = false;
  meta.dawns[w.keeper] = (meta.dawns[w.keeper] ?? 0) + 1;
  let unlocked = false;
  if (w.mode === "dusk" && w.moon >= meta.moon && meta.moon < MAX_MOON) {
    meta.moon = w.moon + 1;
    unlocked = true;
  }
  storeMeta(meta);
  checkFeats();
  chime(392, 8, 0.1);
  flash = 1.2;
  persist();
  showPanel(sh, {
    kicker: "Final boss defeated",
    title: "Victory!",
    body: [
      h("p", { class: "gx-blurb" }, `You survived ${Math.floor(w.t / 60)} minutes. ${unlocked ? `Difficulty ${meta.moon} unlocked.` : ""}`),
      h("p", { class: "gx-blurb" }, "Overtime: keep scoring, but bosses respawn stronger."),
    ],
    actions: [
      { label: "Overtime", primary: true, sub: "A boss every five minutes", onClick: proceed },
      { label: "End run", onClick: finish },
    ],
  });
}

function finish(): void {
  if (!w || ended) return;
  ended = true;
  const ww = w;
  live = false;
  keys.enabled = false;
  setLive(false);
  remove(SAVE);
  for (const [k, n] of Object.entries(ww.codex)) meta.codex[k] = (meta.codex[k] ?? 0) + (n ?? 0);
  // Endless starts its clock at 5:00 for difficulty; records and results use real time played.
  const played = Math.max(0, ww.t - ww.t0);
  meta.bestTime = Math.max(meta.bestTime, played);
  const score = moonScore(baseScore(ww), ww.moon);
  const embers = embersFor(score);
  meta.embers += embers;
  checkFeats(true);
  storeMeta(meta);
  const keeper = KEEPERS.find((k) => k.id === ww.keeper)!;
  const build = [
    ...WEAPONS.filter((x) => lv(ww.weapons, x.id)).map((x) => `${ww.awake.includes(x.id) ? x.awake : x.name} ${lv(ww.weapons, x.id)}`),
    ...CHARMS.filter((x) => lv(ww.charms, x.id)).map((x) => `${x.name} ${lv(ww.charms, x.id)}`),
  ];
  const t = Math.floor(played);
  endRun(sh, {
    mode,
    modes: info.modes,
    score,
    seconds: t,
    started: dayOf(runDate),
    detail: `${keeper.name} · ${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}${ww.dawn ? " · win" : ""}`,
    outcome: ww.dawn ? "win" : "loss",
    title: ww.dawn ? "Victory!" : "Game Over",
    facts: [
      ["Hero", `${keeper.name}, ${keeper.title}`],
      ["Time survived", `${Math.floor(t / 60)} min ${t % 60} s`],
      ["Kills", ww.kills.toLocaleString("en")],
      ["Bosses", String(ww.bosses)],
      ["Level", String(ww.level)],
      ["Difficulty", String(ww.moon)],
      ["Gold earned", `${embers} (total ${meta.embers})`],
      ["Build", build.join(", ")],
    ],
    onAgain: () => (ww.mode === "daily" ? play(mode) : begin(mode, ww.keeper, ww.moon)),
    onMenu: showMenu,
  });
}

function checkFeats(end = false): void {
  if (!w) return;
  const got = unlockFeats(meta, w);
  if (!got.length) return;
  for (const id of got) track("feat", { id });
  storeMeta(meta);
  if (!end) toast(sh, `Achievement: ${got.map((id) => FEATS.find((f) => f.id === id)?.name ?? id).join(", ")}`, 2400);
}

// ---- Menus ----
function showMenu(): void {
  live = false;
  keys.enabled = false;
  setLive(false);
  const s = savedRun();
  const resumeAct: Action | null = s
    ? {
        label: "Continue",
        sub: `${info.modes.find((m) => m.id === s.w.mode)?.label ?? ""} · ${KEEPERS.find((k) => k.id === s.w.keeper)?.name ?? ""} · ${Math.floor(s.w.t / 60)} min · level ${s.w.level}`,
        onClick: () => resume(s),
      }
    : null;
  menu(sh, {
    reopen: showMenu,
    blurb: "Move, and your weapons auto-attack. Level up, pick upgrades, evolve weapons, and survive until the final boss.",
    modes: info.modes,
    best: (m) => best(GAME, m.id),
    onPlay: play,
    resume: resumeAct,
    extra: [
      { label: "Upgrades", sub: `${meta.embers} gold to spend`, icon: artUrl("w-flare"), onClick: () => workshopPanel(sh, meta, showMenu) },
      { label: "Synergies", sub: "Evolutions, bonds and relics", icon: relicIcon("star"), onClick: () => synergyPanel(sh, showMenu) },
      { label: "Bestiary", sub: "Every enemy you have met", icon: artUrl("shade"), onClick: () => codexPanel(sh, meta, showMenu) },
      { label: "Achievements", sub: `${meta.feats.length}/${FEATS.length}`, onClick: () => featsPanel(sh, meta, showMenu) },
    ],
  });
  loop.wake();
}

function play(m: Mode): void {
  if (savedRun() && !confirmReplace()) return;
  if (m.id === "daily") {
    const r = new Rand(dailySeed(GAME) ^ 0x2545f491);
    const k = KEEPERS[r.int(0, KEEPERS.length - 1)]!;
    begin(m, k.id, 3);
    toast(sh, `Daily: ${k.name}, Difficulty 3`, 2200);
    return;
  }
  keeperPanel(sh, meta, m, begin, showMenu);
}

/** A started run is saved; starting another replaces it, so say so once. */
let warned = false;
function confirmReplace(): boolean {
  if (warned) return true;
  warned = true;
  toast(sh, "This overwrites your saved run. Tap again to start.", 2600);
  return false;
}

function pausePanel(): void {
  if (!w) return;
  const t = Math.floor(w.t);
  showPanel(sh, {
    kicker: `${mode.label} · ${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`,
    title: "Paused",
    actions: [
      { label: "Resume", primary: true, onClick: start },
      { label: "Inventory", onClick: () => w && buildPanel(sh, w, pausePanel) },
      { label: "Quit", sub: "End game, keep score", onClick: finish },
      { label: "Menu", sub: "Run is saved", onClick: showMenu },
    ],
  });
}

const setLive = bindPause(sh, () => {
  if (!live || panelOpen(sh) || !w) return;
  live = false;
  keys.enabled = false;
  stick.on = false;
  persist();
  pausePanel();
});
onLeave(() => {
  if (live && !panelOpen(sh)) sh.pause.click();
});
window.addEventListener("pagehide", persist);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) persist();
});

// ---- Input: a floating stick under the thumb ----
pointer(sh.canvas, {
  down: (x, y) => {
    if (!live) return;
    stick.on = true;
    stick.ox = stick.x = x;
    stick.oy = stick.y = y;
  },
  move: (x, y) => {
    if (!stick.on) return;
    const dx = x - stick.ox;
    const dy = y - stick.oy;
    const d = Math.hypot(dx, dy);
    if (d > 44) {
      // The base follows a thumb that drifts too far, so the stick never runs out.
      stick.ox = x - (dx / d) * 44;
      stick.oy = y - (dy / d) * 44;
    }
    stick.x = x;
    stick.y = y;
  },
  up: () => {
    stick.on = false;
  },
  cancel: () => {
    stick.on = false;
  },
});

setInterval(() => {
  if (live && w && !document.hidden && !panelOpen(sh)) {
    checkFeats();
    // A full save is a synchronous write; leaving the page saves too, so keep these rare.
    if (Math.floor(w.t) % 60 === 0) persist();
  }
}, 1000);

// ---- Loop ----
function update(dt: number): void {
  flash = Math.max(0, flash - dt);
  bomb = Math.max(0, bomb - dt);
  if (!live || !w || panelOpen(sh)) return;
  let [mx, my] = keys.axis();
  if (stick.on) {
    const dx = stick.x - stick.ox;
    const dy = stick.y - stick.oy;
    const d = Math.hypot(dx, dy);
    if (d > 6) {
      const m = Math.min(1, d / 40);
      mx = (dx / d) * m;
      my = (dy / d) * m;
    }
  }
  step(w, dt, mx, my);
  handle();
  if (live && w && !w.dead && (w.pending > 0 || w.relicOffer.length)) proceed();
}

function render(): boolean {
  const c = view.ctx;
  if (!w) {
    c.setTransform(S.dpr, 0, 0, S.dpr, 0, 0);
    c.fillStyle = "#151126";
    c.fillRect(0, 0, S.w, S.h);
    const g = c.createRadialGradient(S.w / 2, S.h / 2, 0, S.w / 2, S.h / 2, Math.min(S.w, S.h) * 0.45);
    g.addColorStop(0, "rgba(255,200,110,0.35)");
    g.addColorStop(1, "rgba(255,200,110,0)");
    c.fillStyle = g;
    c.fillRect(0, 0, S.w, S.h);
    return false;
  }
  draw(c, w, S, stick, 0);
  if (flash > 0) {
    c.setTransform(S.dpr, 0, 0, S.dpr, 0, 0);
    c.fillStyle = `rgba(255,236,190,${Math.min(0.6, flash * 0.5)})`;
    c.fillRect(0, 0, S.w, S.h);
  }
  if (bomb > 0) {
    c.setTransform(S.dpr, 0, 0, S.dpr, 0, 0);
    c.fillStyle = `rgba(255,248,232,${Math.min(0.65, bomb * 0.55)})`;
    if (bombBox) {
      const bw = bombBox.hw * S.s;
      const bh = bombBox.hh * S.s;
      c.fillRect(S.w / 2 - bw, S.h / 2 - bh, bw * 2, bh * 2);
    } else c.fillRect(0, 0, S.w, S.h);
  }
  return live || flash > 0 || bomb > 0;
}

renderPageBoards(GAME, info.modes);
boot(sh, showMenu);
