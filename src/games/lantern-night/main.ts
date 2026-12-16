import { gameBySlug } from "../catalog";
import { fitCanvas, onArt, adaptive, preload } from "../core/canvas";
import { Loop, onLeave } from "../core/loop";
import { dailySeed, hashString, randomSeed, todayKey, dayOf, weekKey } from "../core/rng";
import { load, save, remove, buzz } from "../core/store";
import { tone, chime, noise } from "../core/audio";
import { best } from "../core/scores";
import { pointer, Keys } from "../core/input";
import { shell, boot, menu, showPanel, hidePanel, panelOpen, bindPause, hapticsAction, endRun, renderPageBoards, toast, focusStage, h, runStart, track, type Action, type Mode } from "../core/ui";
import { boardOpen, closedText } from "../core/online";
import { KEEPERS, WEAPONS, CHARMS, ENEMIES, FEATS, MAX_MOON, lv, offers, offerFor, offerKey, offerName, offerText, type KeeperId, type Offer } from "./content";
import { applyEdicts, newWorld, step, withRng, snapshot, statsOf, type World, type RunMode } from "./sim";
import { draw, kick, burst, clearFx, setFlameSource, type Screen, type Stick } from "./draw";
import { DEFAULT_FLAME, wornFlame } from "./looks";
import { keeperArt, loadArt, loadNightArt, weaponIcon, awakeIcon, charmIcon, relicIcon, gearIcon, url as artUrl } from "./art";
import { chestReveal, prizeText, reduced } from "./chest-reveal";
import { RACE_VIEW, draftBanned, raceView, type Ev } from "./world";
import { BONDS, LIMIT_MAX } from "./bonds";
import { bossChoice } from "./boss-choice";
import { bossOwed, starSlots, weaponSlots } from "./constellations";
import { BOONS, BOON_TIME, boonText } from "./omens";
import { bossTitle } from "./bosses";
import { synergyPanel } from "./synergies";
import { followOtherTabs, freshTasks, lanternText, lightLanterns, loadMeta, storeMeta, syncMeta, unlockFeats, type Meta } from "./meta";
import { keeperPanel, codexPanel, featsPanel, buildPanel, nightPanel, otherTabPanel, weeklyPanel } from "./menus";
import { dailyDraw, rulesFor, stillPlayable } from "./rules";
import { EDICTS, WEEKLY_MOON, awakeNote, cleanEdicts, edictNames, weekLabel, weeklyDraw } from "./weekly";
import { NIGHTS, nightArt, nightDef, nightMode, nightOfMode, nightsOpen } from "./nights";
import { skillButton } from "./skill-button";
import { skillReady } from "./skills";
import { SKILLS, skillLevel } from "./skill-data";
import { SHADOW_BOSS, SHADOW_EVERY, SHADOW_PICKS, newShadow } from "./shadow";
import { goldParts, runScore, scoreGold } from "./score";
import { gainMastery, runXp } from "./mastery";
import { heroesLine, heroesPanel, masteryFact } from "./mastery-menu";
import { calendarLine, calendarPanel } from "./calendar-menu";
import { payDepth } from "./payouts";
import { seasonLine, seasonPanel } from "./season-menu";
import { chestFact } from "./stages";
import { TRINKET_MAX } from "./trinkets";
import { endFacts } from "./end-facts";
import { runFacts, settle } from "./tasks";
import { featToast, loadout } from "./loadout";
import { workshopPanel } from "./workshop-menu";
import { followRunTabs, markReplaced, newRunId, replacedSince, saveSlots, savedId } from "./run-tabs";
import { trinketPanel, trinketsLine } from "./trinket-menu";
import { tasksLine, tasksPanel } from "./tasks-menu";

/**
 * Lantern Night: walk, and your lantern's weapons fight on their own. Every
 * level offers three upgrades; five weapons and five charms fit in a pack,
 * and a full weapon with its paired charm awakens from a boss chest. Bosses
 * rise every five minutes and the Eclipse at fifteen. Beat it and dawn comes.
 */
const info = gameBySlug("lantern-night");
const sh = shell();

// The canvas is silent to screen readers, so a boss's arrival (drawn as a name card) is read out here.
const sr = h("p", { class: "gx-sr", role: "status", "aria-live": "polite" });
sh.stage.append(sr);
const GAME = info.slug;
const { all: SLOTS, of: slotOf } = saveSlots(GAME);

interface Saved {
  w: World;
  date: string;
  /** The level-up choices on screen when the run was saved, so a reload cannot reroll them. */
  offered?: Offer[];
  /** Chests opened but not yet shown (the one on screen first), so a reload still shows what they held. */
  reveals?: ChestEv[];
  /** Which run this is, so a tab can tell its own run from another tab's. */
  id?: string;
  /** When it was written, so every save differs and another tab always hears of it. */
  at?: number;
}

type ChestEv = Extract<Ev, { t: "chest" }>;

/** Every leaderboard: Survival once per Night, the Daily and Endless. */
const BOARD_MODES: Mode[] = [...NIGHTS.map((d) => nightMode(d.n)), ...info.modes.filter((m) => !nightOfMode(m.id))];

/** The menu mode a run belongs to: a Survival run's Night picks its board. */
function modeOf(ww: World): Mode {
  if (ww.mode === "dusk") return nightMode(ww.night ?? 1);
  return info.modes.find((m) => m.id === ww.mode) ?? info.modes[0]!;
}

const meta: Meta = loadMeta();
// The worn flame colours the lantern (looks.ts); Lamplight draws as before.
setFlameSource((k) => ((f) => (f.id === DEFAULT_FLAME ? null : f.color))(wornFlame(meta, k as KeeperId)));
followOtherTabs(meta);
let w: World | null = null;
/** Set once a run is scored, so nothing saves or reopens it afterwards. */
let ended = false;
/** The live run's id; a save carrying it in another tab means that tab now plays this run. */
let runId = "";
/** When this tab took up its run, so a later replaced mark from another tab can be told apart. */
let runAt = 0;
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
/** Chests opened but not yet shown, in the order they were picked up. */
let reveals: ChestEv[] = [];
/** The chest on screen right now. */
let showing: ChestEv | null = null;
/**
 * Real seconds left of the held breath before an evolution's chest opens. The
 * night stands still for it (no steps at all), so the moment never changes the
 * run: a reload in the middle simply opens the chest straight away.
 */
let hold = 0;
const HOLD_TIME = 0.8;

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
  // The Weekly is dealt by the week of the day the run begins, which is also the board it posts to.
  const week = m.id === "weekly" ? weeklyDraw(weekKey(dayOf(runDate))) : null;
  const seed = m.id === "daily" ? dailySeed(GAME) : week ? hashString(`${GAME}:weekly:${week.week}`) : randomSeed();
  warned = false;
  // The Daily and the Weekly are shared races, so workshop upgrades stay home, and every skill plays at level 1.
  const daily = m.id === "daily";
  const race = daily || !!week;
  const gen = rulesFor(m.id, runDate);
  // Survival modes carry their Night in the id (dusk, dusk2, ...); all of them run as "dusk".
  const night = daily ? dailyDraw(gen).night : week ? week.night : nightOfMode(m.id) || 1;
  const run: RunMode = nightOfMode(m.id) ? "dusk" : (m.id as RunMode);
  const skill = race ? 1 : skillLevel(meta.dawns[keeper] ?? 0);
  // Workshop ranks, fork paths and worn trinkets travel as one table (loadout.ts).
  // Long Shadow is ranked, so it leaves the mastery stat home and plays starred trinkets at rank 3.
  const gear = run === "shadow" ? loadout(meta, undefined, TRINKET_MAX) : loadout(meta, keeper);
  w = run === "shadow" ? newShadow(keeper, seed, gear, gen, skill) : newWorld(run, keeper, moon, seed, race ? {} : gear, gen, skill, night);
  if (week) applyEdicts(w, week.edicts);
  if (night > 1) void loadNightArt(nightArt(night));
  clearFx();
  ended = false;
  runId = newRunId();
  runAt = Date.now();
  // The run this one replaces may sit in another slot: mark it replaced so it never comes back as Continue.
  // A mark, not a removal: as with one slot, a run still live in another tab plays on there (run-tabs.ts).
  for (const k of SLOTS) if (k !== slotOf(run, night, gen)) markReplaced(k, Date.now());
  calm();
  fitView(w);
  start();
  const rule = nightDef(w.night).rule;
  const intro = week
    ? `${weekLabel(week.week)}: ${nightDef(w.night).name}. ${edictNames(week.edicts)}.`
    : m.id === "endless"
      ? "Endless: starts at minute 2 with 3 upgrades. Never ends."
      : m.id === "shadow"
        ? "Long Shadow: the Eclipse cannot fall. Your damage is your score."
        : rule
          ? `${nightDef(w.night).name}. ${rule}`
          : "Survive 15 minutes and kill the final boss";
  const ms = week ? 3600 : rule || m.id === "shadow" ? 3200 : 2000;
  // A run that opens on owed picks (Endless, Long Shadow) shows its intro once the draft
  // closes, so the toast never covers the first pick.
  introLater = w.pending > 0 ? [intro, ms] : null;
  if (!introLater) toast(sh, intro, ms);
}

/** The intro toast held back until the opening draft is done. */
let introLater: [string, number] | null = null;

function start(): void {
  hidePanel(sh);
  live = true;
  keys.enabled = true;
  // A Space pressed in a menu is not a cast.
  keys.take();
  setLive(true);
  focusStage(sh);
  persist();
  loop.wake();
  // A Daily or Weekly paused past its board's close plays on, but only for this device.
  if (w && !boardOpen(w.mode, dayOf(runDate))) toast(sh, closedText(w.mode), 3200);
}

function persist(): void {
  if (!w || w.dead || ended) return;
  // Offers are saved only while their panel is up; a level not yet shown gets fresh choices on resume.
  const s: Saved = { w: snapshot(w), date: runDate, offered: w.pending > 0 && offerShown ? offered : undefined, id: runId, at: Date.now() };
  const queued = showing ? [showing, ...reveals] : reveals;
  if (queued.length) s.reveals = queued;
  const key = slotOf(w.mode, w.night, w.gen);
  if (!replacedSince(key, runAt)) save(key, s);
}

/** The run to continue: the newest of the slots that hold one. */
function savedRun(): Saved | null {
  // A page from before Nights 4 to 6 never marks their slot replaced, so a late run stays here to continue.
  const runs = SLOTS.map((k) => usable(load<Saved | null>(k, null)));
  return runs.reduce<Saved | null>((a, b) => (b && (!a || (b.at ?? 0) >= (a.at ?? 0)) ? b : a), null);
}

function usable(s: Saved | null): Saved | null {
  if (!s || !s.w || typeof s.w.t !== "number" || !Array.isArray(s.w.enemies)) return null;
  return stillPlayable(s.w, s.date) ? s : null;
}

function resume(s: Saved): void {
  w = { ...newWorld(s.w.mode, s.w.keeper, s.w.moon, 1), ...s.w, ev: [] };
  // Saves from before omens keep playing by the rules they began with.
  if (s.w.gen === undefined) w.gen = 1;
  // Endless saves from before the clock offset was stored began at minute five.
  if (s.w.t0 === undefined) w.t0 = s.w.mode === "endless" ? 300 : 0;
  // Saves from before firstHurt existed: the last hit is the best guess.
  if (s.w.firstHurt === undefined) w.firstHurt = s.w.hurtAt ?? -1;
  if (s.w.edicts !== undefined) w.edicts = cleanEdicts(s.w.edicts);
  ended = false;
  runId = savedId(s);
  runAt = Date.now();
  introLater = null;
  calm();
  fitView(w);
  mode = modeOf(w);
  if ((w.night ?? 1) > 1) void loadNightArt(nightArt(w.night!));
  runStart(mode.id, { resumed: true });
  runDate = s.date;
  const chests = Array.isArray(s.reveals) ? s.reveals.filter((e) => e && e.t === "chest" && Array.isArray(e.prizes)) : [];
  // Same order as live play: unopened chests, the boss choices, then any level-ups.
  if (chests.length) {
    setLive(true);
    reveals = chests;
    proceed();
  } else if (bossOwed(w)) {
    setLive(true);
    bossPick();
  } else if (w.pending > 0) {
    setLive(true);
    offered = Array.isArray(s.offered) ? s.offered : [];
    levelPanel(false);
  } else start();
  // Claims the run: another tab still showing it stops there (run-tabs.ts).
  persist();
}

/** Forgets chest reveals and an evolution's held moment that belonged to another run. */
function calm(): void {
  reveals = [];
  showing = null;
  hold = 0;
  banishing = false;
}

function fitView(ww: World): void {
  // The Daily and Long Shadow are ranked races, so aim and reach never depend on the screen size.
  const fixed = ww.mode === "daily" || ww.mode === "weekly" || ww.mode === "shadow";
  ww.viewR = fixed ? RACE_VIEW : Math.hypot(S.w, S.h) / 2 / S.s;
  ww.view = fixed ? raceView() : { hw: S.w / 2 / S.s, hh: S.h / 2 / S.s };
}

// ---- Level-ups ----
let offered: Offer[] = [];
let offerShown = false;
/** The level-up panel is waiting for the choice to banish. */
let banishing = false;

/** Heal and gold are the fallbacks for an empty pool, so they cannot be banished. */
const banishable = (o: Offer) => o.t !== "heal" && o.t !== "gold";
/** Long Shadow scores only damage, so the score filler is never offered there. */
const paysHere = (ww: World, o: Offer) => ww.mode !== "shadow" || o.t !== "gold";

/**
 * The level-up choices. fresh draws new ones; otherwise the ones on screen stay
 * (a reload, a banish, or cancelling one). swapped marks a slot a banish refilled.
 */
function levelPanel(fresh = true, swapped = -1): void {
  if (!w) return;
  const ww = w;
  live = false;
  keys.enabled = false;
  if (fresh || !offered.length) offered = withRng(ww, (r) => offers(r, ww.weapons, ww.charms, statsOf(ww).luck, ww.awake, ww.limit, draftBanned(ww), ww.gen, starSlots(ww))).filter((o) => paysHere(ww, o));
  offerShown = true;
  persist();
  if (fresh) chime(660, 3, 0.06);
  // Banishing is a rules generation 4 feature: older saves and dailies have no count.
  const left = ww.banish ?? 0;
  const actions: Action[] = offered.map((o, i) =>
    banishing
      ? { label: offerName(o), sub: banishable(o) ? "Banish this" : "Cannot be banished", icon: offerIcon(o), disabled: !banishable(o), onClick: () => banish(i) }
      : { label: offerName(o), sub: offerText(o, ww.weapons), icon: offerIcon(o), primary: i === 0, onClick: () => take(o) },
  );
  if (banishing) actions.push({ label: "Cancel", sub: "Keep every choice", primary: true, onClick: () => { banishing = false; levelPanel(false); } });
  else {
    if (ww.rerolls > 0) actions.push({ label: `Reroll (${ww.rerolls} left)`, sub: "Three new choices", onClick: () => { ww.rerolls--; levelPanel(true); } });
    if (left > 0 && offered.some(banishable)) actions.push({ label: `Banish (${left} left)`, sub: "Remove a choice for the rest of the run", onClick: () => { banishing = true; levelPanel(false); } });
    actions.push({ label: "Skip", sub: "Restore 15 HP instead", onClick: () => { ww.hp = Math.min(statsOf(ww).maxHp, ww.hp + 15); after(); } });
  }
  const owned = weaponSlots(ww);
  const charms = CHARMS.filter((x) => lv(ww.charms, x.id)).length;
  showPanel(sh, {
    kicker: banishing
      ? `Banish · ${left} left`
      : ww.mode === "shadow"
        ? `Pick ${ww.level - ww.pending} of ${SHADOW_PICKS} · one every ${SHADOW_EVERY} s`
        : `Level ${ww.level}${ww.pending > 1 ? ` · ${ww.pending} to pick` : ""}`,
    title: banishing ? "Banish a Choice" : ww.mode === "shadow" ? "Draft" : "Level Up!",
    body: [
      banishing
        ? h("p", { class: "gx-blurb ln-banish-note" }, "Pick one to banish. It will not be offered again this run, and a new choice takes its place.")
        : h("p", { class: "gx-blurb" }, `Weapons ${owned}/5 · Passives ${charms}/5`),
    ],
    actions,
  });
  const buttons = sh.panel.querySelectorAll<HTMLButtonElement>(".gx-acts > .gx-act");
  if (banishing) buttons[offered.length]?.classList.add("ln-keep");
  if (swapped >= 0) buttons[swapped]?.classList.add("ln-new");
}

/** Banishes the choice in slot i: gone for the rest of the run, and only that slot is drawn again. */
function banish(i: number): void {
  if (!w) return;
  const ww = w;
  const o = offered[i];
  banishing = false;
  if (!o || !banishable(o) || !ww.banned || !((ww.banish ?? 0) > 0)) return levelPanel(false);
  ww.banned.push(offerKey(o));
  ww.banish = (ww.banish ?? 0) - 1;
  const rest = offered.filter((_, j) => j !== i);
  const drawn = withRng(ww, (r) => offerFor(r, rest, ww.weapons, ww.charms, ww.awake, ww.limit, draftBanned(ww), ww.gen, starSlots(ww)));
  const next = drawn && paysHere(ww, drawn) ? drawn : null;
  if (next) offered[i] = next;
  else offered.splice(i, 1);
  noise(0.3, 0.07, 700);
  tone(330, 0.25, { type: "sine", vol: 0.07, to: 150 });
  levelPanel(false, next ? i : -1);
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

/** After a panel closes: unopened chests first, then a waiting boss choice, then level-ups, then back to the night. */
function proceed(): void {
  if (!w) return;
  if (reveals.length) revealChest(reveals.shift()!);
  else if (bossOwed(w)) bossPick();
  else if (w.pending > 0) levelPanel(true);
  else start();
}

/** Opens the next chest on screen; collecting it carries on to whatever else is waiting. */
function revealChest(e: ChestEv): void {
  if (!w) return;
  const ww = w;
  live = false;
  keys.enabled = false;
  stick.on = false;
  showing = e;
  persist();
  // The reels spin through what the keeper carries, so the near misses are real choices.
  const pool = [...WEAPONS.filter((x) => lv(ww.weapons, x.id)).map((x) => (ww.awake.includes(x.id) ? awakeIcon(x.id) : weaponIcon(x.id))), ...CHARMS.filter((x) => lv(ww.charms, x.id)).map((x) => charmIcon(x.id))];
  chestReveal(sh, e.prizes, e.big, pool.length ? pool : [artUrl("chest")], () => {
    showing = null;
    persist();
    checkFeats();
    proceed();
  }, (id) => awakeNote(ww, id));
}

/** A boss's choice: a constellation to fuse, then its relic (boss-choice.ts). */
function bossPick(): void {
  if (!w) return;
  live = false;
  keys.enabled = false;
  persist();
  bossChoice(sh, w, () => {
    checkFeats();
    proceed();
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
      case "skill":
        skillBtn.cast();
        castFx(e.id);
        break;
      case "skillReady":
        skillBtn.ready();
        chime(784, 2, 0.035);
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
        toast(sh, `${ENEMIES[e.k].name} falls. It dropped a chest.${nightDef(w.night).hazard === "fade" ? " The light rekindles." : ""}`, 2400);
        flash = 0.6;
        kick(14);
        burst(w.x, w.y, "#ffd36b", 260);
        buzz([40, 40, 90]);
        break;
      case "elite":
        toast(sh, "Treasure enemy spawned!", 1800);
        break;
      case "ash":
        noise(0.12, 0.05, 700);
        break;
      case "toll":
        // Three slow strokes of a low bell.
        for (let i = 0; i < 3; i++) tone(196, 1.3, { type: "triangle", vol: 0.13, delay: i * 0.55 });
        toast(sh, "The bell tolls. Shadows rush in", 2200);
        kick(4);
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
        toast(sh, `Shrine lit: ${b.name}! ${boonText(w, e.id)} for ${BOON_TIME}s`, 2400);
        burst(w.x, w.y, b.color, 200);
        chime(784, 4, 0.07);
        checkFeats();
        break;
      }
      case "heart":
        tone(660, 0.15, { type: "sine", vol: 0.07 });
        break;
      case "guard":
        tone(988, 0.12, { type: "triangle", vol: 0.06, to: 1319 });
        break;
      case "prop":
        noise(0.12, 0.06, e.k === "urn" ? 600 : 2200);
        break;
      case "coin":
        tone(1320, 0.06, { type: "triangle", vol: 0.04 });
        break;
      case "chest": {
        burst(w.x, w.y, "#ffd36b", 120);
        if (died) break;
        // A win owns the screen, so a chest opened in the same tick is a toast.
        if (won) {
          toast(sh, `Chest: ${prizeText(e.prizes)}`, 2600);
          break;
        }
        reveals.push(e);
        const evo = e.prizes.find((p) => p.k === "awake");
        if (evo && evo.k === "awake") {
          // An evolution gets a moment first: the night holds still and turns gold, then the chest opens.
          // With reduced motion there is no shake and no swelling edge: the still reveal opens at once.
          void preload([awakeIcon(evo.id)]);
          tone(196, HOLD_TIME, { type: "triangle", vol: 0.09, to: 784 });
          noise(HOLD_TIME, 0.04, 2400);
          buzz([30, 60, 30]);
          if (!reduced()) {
            hold = HOLD_TIME;
            kick(6);
          }
        } else chime(784, 3, 0.06);
        break;
      }
      case "wind":
        toast(sh, "Revived!", 2000);
        buzz([80, 40, 80]);
        noise(0.6, 0.18, 900);
        flash = 0.8;
        kick(8);
        break;
      case "awake":
        // Shown by the chest that holds it (or its toast after a win).
        if (!died) checkFeats();
        break;
      case "dawn":
        if (!died) dawn();
        break;
      case "dead":
      case "timeup":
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

function dawn(): void {
  if (!w) return;
  live = false;
  keys.enabled = false;
  syncMeta(meta);
  const openBefore = nightsOpen(meta.miles, meta.night1);
  meta.dawns[w.keeper] = (meta.dawns[w.keeper] ?? 0) + 1;
  let unlocked = false;
  if (w.mode === "dusk" && w.moon >= meta.moon && meta.moon < MAX_MOON) {
    meta.moon = w.moon + 1;
    unlocked = true;
  }
  const lit = lightLanterns(meta, w);
  const opened = nightsOpen(meta.miles, meta.night1) > openBefore ? NIGHTS[openBefore] : undefined;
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
      opened ? h("p", { class: "gx-blurb" }, `Night ${opened.n}, ${opened.name}, is open.`) : null,
      lit.length ? h("p", { class: "gx-blurb" }, `Lanterns lit: ${lanternText(lit)}.`) : null,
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
  calm();
  syncMeta(meta);
  // Another run (begun in another tab) may hold the slot now; only this run's own save is cleared.
  const own = slotOf(ww.mode, ww.night, ww.gen);
  const id = load<Saved | null>(own, null)?.id;
  if (!id || id === runId) remove(own);
  for (const [k, n] of Object.entries(ww.codex)) meta.codex[k] = (meta.codex[k] ?? 0) + (n ?? 0);
  if (ww.mode === "shadow" && !meta.met.includes(SHADOW_BOSS)) meta.met.push(SHADOW_BOSS);
  // Endless starts its clock at 5:00 for difficulty; records and results use real time played.
  const played = Math.max(0, ww.t - ww.t0);
  // Long Shadow ends at three minutes whatever happens, so it says nothing about lasting the night.
  const shadow = ww.mode === "shadow";
  if (!shadow) meta.bestTime = Math.max(meta.bestTime, played);
  const score = runScore(ww);
  // Ember coins picked up in the night are paid on top of the score's gold (generation 7).
  const { total: embers, coins, ledger } = goldParts(ww);
  meta.embers += embers;
  // Every run, of every mode, counts toward the tasks; a finished task pays at once.
  const now = new Date();
  freshTasks(meta, now);
  const tasks = settle(meta.tasks, meta.week, runFacts(ww));
  meta.embers += tasks.gold;
  // The hero's mastery XP comes from the score's gold, coins and the Ledger left out (mastery.ts).
  const mastery = gainMastery(meta.mxp, ww.keeper, runXp(scoreGold(ww), played));
  meta.embers += mastery.gold;
  // Today's lamp, season points and boss shards live in the depth record (payouts.ts).
  const deep = payDepth(meta, ww, played, tasks.done.length, todayKey(now));
  const lit = lightLanterns(meta, ww);
  checkFeats(true);
  // If the depth record cannot be stored, the run's gold, tasks and XP still are, and the results say so.
  const kept = storeMeta(meta) || deep.none;
  if (!kept) {
    deep.undo();
    storeMeta(meta);
  }
  const daily = kept ? deep.gold : 0;
  const keeper = KEEPERS.find((k) => k.id === ww.keeper)!;
  const t = Math.floor(played);
  const clock = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
  // The leading figure is everything this run paid; the parts after it say where some of it came from.
  const parts = [coins ? `${coins} from coins` : "", ledger ? `${ledger} from the Ledger` : "", tasks.gold ? `${tasks.gold} from tasks` : "", mastery.gold ? `${mastery.gold} from mastery` : "", ...(kept ? deep.parts : [])].filter(Boolean);
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}` : parts.join("");
  const gold: [string, string] = ["Gold earned", `${embers + tasks.gold + mastery.gold + daily}${list ? `, of which ${list}` : ""} (total ${meta.embers})`];
  const done: [string, string][] = tasks.done.length ? [["Tasks done", tasks.done.map((d) => `${d.text} (+${d.gold})`).join(", ")]] : [];
  const extra = [masteryFact(mastery), ...deep.facts(kept), chestFact(meta, ww)].filter((f): f is [string, string] => !!f);
  endRun(sh, {
    mode,
    modes: BOARD_MODES,
    score,
    seconds: t,
    started: dayOf(runDate),
    rules: ww.gen,
    detail: shadow ? `${keeper.name}${ww.over ? "" : ` · ${ww.dead ? "fell" : "left"} at ${clock}`}` : `${keeper.name} · ${clock}${ww.dawn ? " · win" : ""}`,
    // Long Shadow is a damage race: lasting the three minutes is its win.
    outcome: (shadow ? ww.over : ww.dawn) ? "win" : "loss",
    title: shadow ? (ww.over ? "Time's up" : ww.dead ? "Fallen in the shadow" : "Left the shadow") : ww.dawn ? "Victory!" : "Game Over",
    facts: endFacts(ww, { score, played, gold, won: [...done, ...extra], lit }),
    // Again deals a fresh Daily (it may be a new day); the Weekly keeps the hero and deals this week's edicts.
    // A Weekly whose week has turned shows the new card first, so its edicts are seen before a hero is chosen.
    onAgain: () => (ww.mode === "daily" || (ww.mode === "weekly" && weeklyDraw().week !== weekKey(dayOf(runDate))) ? play(mode) : begin(mode, ww.keeper, ww.mode === "weekly" ? WEEKLY_MOON : ww.moon)),
    onMenu: showMenu,
  });
}

function checkFeats(end = false): void {
  if (!w) return;
  // At a run's end the profile was synced before the run's rewards were added; syncing again would drop them.
  if (!end) syncMeta(meta);
  const got = unlockFeats(meta, w);
  if (!got.length) return;
  for (const id of got) track("feat", { id });
  (w.feats ??= []).push(...got);
  storeMeta(meta);
  if (!end) toast(sh, featToast(got), 3000);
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
        sub: `${modeOf(s.w).label} · ${KEEPERS.find((k) => k.id === s.w.keeper)?.name ?? ""} · ${Math.floor(s.w.t / 60)} min · level ${s.w.level}`,
        // Another tab may have finished or replaced this run since the menu was drawn.
        onClick: () => {
          const now = savedRun();
          if (now && savedId(now) === savedId(s)) return resume(now);
          toast(sh, "That run ended or changed in another tab.", 2200);
          showMenu();
        },
      }
    : null;
  menu(sh, {
    reopen: showMenu,
    blurb: "Move, and your weapons auto-attack. Level up, pick upgrades, evolve weapons, and survive until the final boss.",
    // The Weekly's line names this week's edicts.
    modes: info.modes.map((m) => (m.id === "weekly" ? { ...m, blurb: `${weekLabel(weekKey())}: ${edictNames(weeklyDraw().edicts)}` } : m)),
    best: (m) => best(GAME, m.id),
    onPlay: play,
    resume: resumeAct,
    extra: [
      { label: "Heroes", sub: heroesLine(meta), icon: keeperArt("wren"), onClick: () => heroesPanel(sh, meta, showMenu) },
      { label: "Upgrades", sub: `${meta.embers} gold to spend`, icon: artUrl("w-flare"), onClick: () => workshopPanel(sh, meta, showMenu) },
      { label: "Trinkets", sub: trinketsLine(meta), icon: gearIcon("t-thimble"), onClick: () => trinketPanel(sh, meta, showMenu) },
      { label: "Tasks", sub: tasksLine(meta), icon: artUrl("chest"), onClick: () => tasksPanel(sh, meta, showMenu) },
      { label: "Calendar", sub: calendarLine(meta), icon: artUrl("prop-lantern"), onClick: () => calendarPanel(sh, meta, showMenu) },
      { label: "Season", sub: seasonLine(meta), icon: artUrl("s-sunburst"), onClick: () => seasonPanel(sh, meta, showMenu) },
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
    const d = dailyDraw(rulesFor("daily", todayKey()));
    const k = KEEPERS.find((x) => x.id === d.keeper)!;
    begin(m, k.id, 3);
    toast(sh, `Daily: ${k.name}, Difficulty 3${d.night > 1 ? `, ${nightDef(d.night).name}. ${nightDef(d.night).rule}` : ""}`, d.night > 1 ? 3600 : 2400);
    return;
  }
  if (m.id === "weekly") {
    const d = weeklyDraw();
    void loadNightArt(nightArt(d.night));
    weeklyPanel(sh, meta, m, d, begin, showMenu);
  } else if (nightOfMode(m.id)) nightPanel(sh, meta, begin, showMenu);
  else keeperPanel(sh, meta, m, begin, showMenu);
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
    // A Weekly run keeps its edicts in view, since they change how the night plays.
    body: w.edicts?.length ? [h("ul", { class: "ln-list" }, ...w.edicts.map((e) => h("li", null, h("b", null, EDICTS[e].name), ` ${EDICTS[e].text}`)))] : undefined,
    actions: [
      { label: "Resume", primary: true, onClick: start },
      { label: "Inventory", onClick: () => w && buildPanel(sh, w, pausePanel) },
      hapticsAction(),
      { label: "Quit", sub: "End game, keep score", onClick: finish },
      { label: "Menu", sub: "Run is saved", onClick: showMenu },
    ].filter((a): a is Action => a !== null),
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
followRunTabs(SLOTS, () => (w && !ended ? runId : null), () => {
  ended = true;
  live = false;
  keys.enabled = false;
  setLive(false);
  calm();
  otherTabPanel(sh, showMenu);
});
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

// ---- Lantern skill (rules generation 5) ----
const skillBtn = skillButton(sh.canvas, trySkill);

/** A press of the skill button or Space: the cast happens inside the next step, so replays match. */
function trySkill(): void {
  if (!live || !w?.sk || panelOpen(sh) || hold > 0) return;
  if (skillReady(w)) w.sk.want = true;
  else {
    skillBtn.denied();
    tone(160, 0.08, { type: "triangle", vol: 0.04 });
  }
}

/** The sound and screen kick of each skill. */
function castFx(id: keyof typeof SKILLS): void {
  if (!w) return;
  const color = SKILLS[id].color;
  // The camera stays still for players who ask for reduced motion; light and sound still mark the cast.
  const shake = (n: number) => {
    if (!reduced()) kick(n);
  };
  buzz(20);
  if (id === "sunburst") {
    shake(8);
    flash = Math.max(flash, 0.35);
    burst(w.x, w.y, color, 300);
    chime(523, 5, 0.06);
  } else if (id === "vault") {
    shake(3);
    noise(0.18, 0.06, 2400);
    tone(520, 0.15, { type: "triangle", vol: 0.05, to: 880 });
  } else if (id === "ward") {
    shake(5);
    burst(w.x, w.y, color, 160);
    chime(392, 4, 0.06);
    tone(196, 0.9, { type: "sine", vol: 0.05 });
  } else if (id === "overgrowth") {
    shake(4);
    burst(w.x, w.y, color, 240);
    tone(220, 0.5, { type: "triangle", vol: 0.05, to: 330 });
    chime(659, 3, 0.04);
  } else {
    shake(3);
    burst(w.x, w.y, color, 220);
    chime(880, 5, 0.035);
  }
}

// ---- Loop ----
function update(dt: number): void {
  flash = Math.max(0, flash - dt);
  bomb = Math.max(0, bomb - dt);
  if (!live || !w || panelOpen(sh)) return;
  if (introLater && !w.pending && !reveals.length) {
    toast(sh, ...introLater);
    introLater = null;
  }
  const pressed = keys.take();
  if (hold > 0) {
    // The night holds still while the gold edge swells, then the chest opens.
    hold = Math.max(0, hold - dt);
    if (hold <= 0 && !w.dead) proceed();
    return;
  }
  // Picks owed before the first step (the Long Shadow and Endless openings) come first,
  // so the opening volley already fires the chosen build.
  if (!w.dead && (reveals.length || w.pending > 0 || bossOwed(w))) {
    proceed();
    return;
  }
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
  if (pressed.includes("Space")) trySkill();
  step(w, dt, mx, my);
  handle();
  if (live && w && !w.dead && hold <= 0 && (reveals.length || w.pending > 0 || bossOwed(w))) proceed();
}

function render(): boolean {
  const c = view.ctx;
  if (!w) {
    skillBtn.sync(null, false);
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
  skillBtn.sync(w, live && !panelOpen(sh));
  S.avoid = skillBtn.box();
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
  if (hold > 0) {
    // A gold edge that swells in and lets go, around the stilled night.
    c.setTransform(S.dpr, 0, 0, S.dpr, 0, 0);
    const k = Math.min(1, (HOLD_TIME - hold) / 0.15, hold / 0.25 + 0.4);
    const g = c.createRadialGradient(S.w / 2, S.h / 2, Math.min(S.w, S.h) * 0.22, S.w / 2, S.h / 2, Math.hypot(S.w, S.h) / 2);
    g.addColorStop(0, "rgba(255,200,90,0)");
    g.addColorStop(1, `rgba(255,190,80,${(0.6 * k).toFixed(3)})`);
    c.fillStyle = g;
    c.fillRect(0, 0, S.w, S.h);
  }
  return live || flash > 0 || bomb > 0;
}

renderPageBoards(GAME, BOARD_MODES);
boot(sh, showMenu);
