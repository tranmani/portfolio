import { gameBySlug } from "../catalog";
import { adaptive, fitCanvas, type View } from "../core/canvas";
import { Loop, onLeave } from "../core/loop";
import { Rand, dailySeed, dailyStillOpen, dayOf, randomSeed, todayKey } from "../core/rng";
import { load, save, remove, buzz } from "../core/store";
import { tone, chime, noise } from "../core/audio";
import { best, type Result } from "../core/scores";
import { forControl, pointer } from "../core/input";
import { shell, boot, menu, showPanel, hidePanel, panelOpen, bindPause, endRun, recordRun, renderPageBoards, toast, focusStage, type EndOpts, type Mode } from "../core/ui";
import { ACTS, KITS, handById, modInfo, type HandId, type Room } from "./content";
import { bestScore, faceOf, intentOf, enter, goEndless, moveOn, newRun, reroll, rest, shrine, skip, strike, take, toggleHold, usePotion, actName, type Ev, type Pick, type Run } from "./logic";
import { A, draw, hitTest, layout, resetAnim, tick } from "./draw";
import { feed, owe } from "./feed";
import { later } from "./vfx";
import { journal, perilOpen, kitOpen } from "./feats";
import {
  bagPanel,
  charmToast,
  doorsPanel,
  facePicker,
  foePanel,
  handPicker,
  howPanel,
  kitPanel,
  perilPanel,
  potionToast,
  restPanel,
  rewardPanel,
  shopPanel,
  shrinePanel,
  wonPanel,
} from "./panels";

/**
 * Rollbound: a dice roguelite. Roll five dice, hold and reroll for poker
 * hands, strike the foe and read what it does next. Between fights, pick
 * doors: shops, campfires and shrines grow the dice, charms and Tomes into a
 * build. Three acts with a boss each, then the Endless; Peril levels, kits
 * and achievements carry the long game. Rules in logic.ts, drawing in draw.ts.
 */
const info = gameBySlug("rollbound");
const sh = shell();
const GAME = info.slug;

interface Saved {
  run: Run;
  mode: string;
  date: string;
  seconds: number;
}

let mode: Mode = info.modes[0]!;
let run: Run | null = null;
let live = false;
let runDate = todayKey();
/** Blocks input while the foe answers or a fight ends. */
let hold = false;
let seconds = 0;
let endedAt = -1e9;
let shownFight: unknown = null;
/** Potion slot tapped once: a second tap drinks it. */
let armed = -1;
let armedTimer = 0;
let recorded: { r: Run; res: Result } | null = null;

const key = (id: string) => `save:${GAME}:${id}`;

// ---- Layout and loop ----
let busy = false;
const loop = new Loop(
  (dt) => {
    busy = tick(dt, run) && live && !panelOpen(sh);
  },
  () => {
    draw(view.ctx, run);
    return busy;
  },
);
function kick(): void {
  busy = true;
  loop.wake();
  say();
}

// The canvas is silent to screen readers, so the fight state is also read out here.
const sr = document.createElement("p");
sr.className = "gx-sr";
sr.setAttribute("role", "status");
sr.setAttribute("aria-live", "polite");
sh.stage.append(sr);

function say(): void {
  const r = run;
  const f = r?.fight;
  if (!r || !f || r.phase !== "fight" || !live) return;
  // Under the Fog rule the faces still show; the foe info explains they do nothing.
  const dice = r.dice
    .map((_, i) => {
      const fc = faceOf(r, i);
      return `${fc.n}${fc.mod ? ` ${modInfo(fc.mod).name}` : ""}${f.held[i] ? " held" : ""}`;
    })
    .join(", ");
  const s = bestScore(r);
  const m = intentOf(r);
  const hand = s ? `${handById(s.hand).name}, ${s.dmg} DMG, crit ${Math.round((s.forced ? 1 : s.crit) * 100)}%` : "";
  const foe = `${f.foe.name} ${Math.max(0, f.foe.hp)} of ${f.foe.max} HP${m ? `, next: ${m.kind} ${m.n}${m.hits && m.hits > 1 ? ` times ${m.hits}` : ""}` : ""}`;
  const fs = [f.foe.guard && `Shield ${f.foe.guard}`, f.foe.armor && `Armor ${f.foe.armor}`, f.foe.str && `ATK +${f.foe.str}`, f.foe.burn && `Burn ${f.foe.burn}`, f.foe.chill && "Frozen"].filter(Boolean).join(", ");
  const ps = [r.armor && `Armor ${r.armor}`, r.burn && `Burn ${r.burn}`].filter(Boolean).join(", ");
  const text = `Dice ${dice}. Best hand ${hand}. ${f.rerolls} rerolls left. You ${r.hp} of ${r.max} HP${ps ? `, ${ps}` : ""}. ${foe}${fs ? `. Enemy ${fs}` : ""}.`;
  if (sr.textContent !== text) sr.textContent = text;
}
let laidDice = 5;
const view: View = fitCanvas(sh.canvas, (v) => {
  laidDice = run?.dice.length ?? 5;
  layout(v, laidDice);
  kick();
});
adaptive(loop, view);

function relayout(): void {
  laidDice = run?.dice.length ?? 5;
  layout(view, laidDice);
  kick();
}

// ---- Saving ----
function persist(): void {
  if (!run || !live) return;
  save(key(mode.id), { run, mode: mode.id, date: runDate, seconds } satisfies Saved);
  save(`last:${GAME}`, mode.id);
}

function savedRun(id: string): Saved | null {
  const s = load<Saved | null>(key(id), null);
  if (!s || !s.run || s.run.v !== 1 || !Array.isArray(s.run.dice) || !s.run.dice.length) return null;
  if (s.mode === "daily" && !dailyStillOpen(s.date)) return null;
  if (s.run.phase === "dead") return null;
  return s;
}

// ---- Run lifecycle ----
function begin(m: Mode, r: Run): void {
  mode = m;
  run = r;
  seconds = 0;
  runDate = todayKey();
  live = true;
  hold = false;
  shownFight = null;
  recorded = null;
  resetAnim();
  relayout();
  persist();
  sync();
  focusStage(sh);
}

function play(m: Mode): void {
  if (m.id === "daily") {
    const seed = dailySeed(GAME);
    const kit = new Rand(seed ^ 0x5bd1e995).pick(KITS).id;
    begin(m, newRun(seed, kit, 3));
    toast(sh, `Daily: ${KITS.find((x) => x.id === kit)!.name} class, Ascension 3`, 2400);
    return;
  }
  const pickKit = () =>
    kitPanel(
      sh,
      (kit) => {
        if (!kitOpen(kit)) return;
        if (perilOpen() === 0) begin(m, newRun(randomSeed(), kit, 0));
        else perilPanel(sh, perilOpen(), (p) => begin(m, newRun(randomSeed(), kit, p)), pickKit);
      },
      showMenu,
    );
  if (KITS.some((k) => k.feat && kitOpen(k.id))) pickKit();
  else if (perilOpen() > 0) perilPanel(sh, perilOpen(), (p) => begin(m, newRun(randomSeed(), "wanderer", p)), showMenu);
  else begin(m, newRun(randomSeed(), "wanderer", 0));
}

function resume(s: Saved): void {
  mode = info.modes.find((x) => x.id === s.mode) ?? info.modes[0]!;
  run = s.run;
  seconds = s.seconds || 0;
  runDate = s.date || todayKey();
  live = true;
  hold = false;
  shownFight = null;
  recorded = null;
  resetAnim();
  relayout();
  sync();
  focusStage(sh);
}

const back = () => sync();

/** Shows whatever the run's phase calls for. */
function sync(): void {
  const r = run;
  if (!r || !live) return;
  if (r.dice.length !== laidDice) relayout();
  if (r.phase === "fight") {
    if (r.fight !== shownFight) {
      shownFight = r.fight;
      resetAnim();
      A.roll = r.dice.map((_, i) => 0.45 + i * 0.05);
      tone(180, 0.1, { type: "triangle", vol: 0.15 });
      if (journal.stat("runs") === 0 && r.kills === 0) toast(sh, "Tap dice to lock them. Reroll the rest, then Attack.", 4200);
    }
    hidePanel(sh);
    setLive(true);
    kick();
    return;
  }
  setLive(false);
  if (r.phase === "doors")
    doorsPanel(sh, r, pickDoor, bag, () => {
      persist();
      showMenu();
    });
  else if (r.phase === "reward")
    rewardPanel(sh, r, (i) => takeOffer(i), () => {
      skip(r);
      after();
    }, bag);
  else if (r.phase === "shop")
    shopPanel(sh, r, (i) => takeOffer(i), () => {
      moveOn(r);
      after();
    }, bag);
  else if (r.phase === "rest")
    restPanel(
      sh,
      r,
      () => {
        rest(r, "heal");
        tone(720, 0.2, { type: "sine", vol: 0.2 });
        after();
      },
      () => facePicker(sh, r, "Forge a face", "Pick a face, then its new number", true, (p) => {
        rest(r, "forge", p);
        forgeSound();
        after();
      }, back),
      () => handPicker(sh, r, "Study a hand", 1, (id) => {
        rest(r, "study", id);
        chime(523, 3, 0.06);
        after();
      }, back),
    );
  else if (r.phase === "shrine") shrinePanel(sh, r, shrineChoice);
  else if (r.phase === "won")
    wonPanel(sh, r, () => {
      goEndless(r);
      chime(330, 5, 0.12);
      after();
    }, () => finish(true));
  else if (r.phase === "dead") finish(false);
  kick();
}

/** After any choice: feats, save, next screen. */
function after(): void {
  if (!run) return;
  feats();
  persist();
  sync();
}

function bag(): void {
  if (run) bagPanel(sh, run, back);
}

function pickDoor(room: Room): void {
  const r = run;
  if (!r) return;
  enter(r, room);
  if (room === "boss") noise(0.6, 0.25, 400);
  else tone(330, 0.08, { type: "triangle", vol: 0.15 });
  after();
}

function takeOffer(i: number): void {
  const r = run;
  if (!r) return;
  const o = r.offers[i];
  if (!o) return;
  const done = (at?: Pick) => {
    if (!take(r, i, at)) return;
    tone(880, 0.08, { type: "square", vol: 0.12 });
    tone(1320, 0.1, { type: "triangle", vol: 0.18 });
    after();
  };
  if (o.kind === "face") facePicker(sh, r, "Enchant a face", "Pick the face to enchant", false, done, back);
  else if (o.kind === "forge") facePicker(sh, r, "Forge a face", "Pick a face, then its new number", true, done, back);
  else done();
}

function shrineChoice(yes: boolean): void {
  const r = run;
  if (!r) return;
  const say = (line: string | null) => {
    if (line === null) return;
    toast(sh, line, 2600);
    chime(392, 3, 0.08);
    after();
  };
  if (yes && r.shrine === "forge") facePicker(sh, r, "Pip Forge", "-10 HP: this face turns Wild", false, (p) => say(shrine(r, true, p)), back);
  else if (yes && r.shrine === "scribe") handPicker(sh, r, "The scribe's Skill Book", 2, (id: HandId) => say(shrine(r, true, id)), back);
  else say(shrine(r, yes));
}

function forgeSound(): void {
  tone(1500, 0.05, { type: "square", vol: 0.12 });
  tone(900, 0.12, { type: "triangle", vol: 0.15 });
}

// ---- Feats and records ----
function feats(): void {
  const r = run;
  if (!r) return;
  if (r.bosses >= ACTS && !r.banked && (r.phase === "won" || r.endless)) {
    r.banked = true;
    journal.add("wins");
    journal.add(`win:${r.kit}`);
    if (mode.id !== "daily" && r.peril >= perilOpen()) {
      journal.max("perilOpen", r.peril + 1);
      if (perilOpen() > r.peril) toast(sh, `Ascension ${perilOpen()} unlocked`, 2400);
    }
  }
  journal.check(sh, { r, daily: mode.id === "daily", kitWins: (k) => journal.stat(`win:${k}`) });
}

function lifetime(r: Run): void {
  journal.add("runs");
  journal.add("kills", r.kills);
  journal.add("bosses", r.bosses);
  journal.add("dealt", r.dealt);
  journal.add("fives", r.fives);
  journal.max("bestHit", r.bestHit);
  if (r.endless) journal.max("endless", Math.max(1, r.act - ACTS + 1));
}

function result(r: Run, won: boolean): Omit<EndOpts, "onAgain" | "onMenu"> {
  const kit = KITS.find((x) => x.id === r.kit)?.name ?? r.kit;
  return {
    mode,
    modes: info.modes,
    score: r.score,
    seconds,
    detail: `${kit} · ${actName(r)}${r.peril ? ` · A${r.peril}` : ""}`,
    title: won ? "You won!" : r.endless ? `Game Over · ${actName(r)}` : `Game Over · ${actName(r)}, room ${r.room + 1}`,
    facts: [
      ["Class", kit],
      ["Reached", actName(r)],
      ["Enemies slain", String(r.kills)],
      ["Bosses", String(r.bosses)],
      ["Best attack", String(r.bestHit)],
      ["Ascension", String(r.peril)],
    ],
    started: mode.id === "daily" ? dayOf(runDate) : undefined,
  };
}

function finish(won: boolean): void {
  const r = run;
  if (!r) return;
  endedAt = performance.now();
  live = false;
  hold = false;
  setLive(false);
  remove(key(mode.id));
  const done = recorded?.r === r ? recorded.res : undefined;
  if (!done) lifetime(r);
  recorded = null;
  endRun(sh, { ...result(r, won), recorded: done, onAgain: () => play(mode), onMenu: showMenu });
}

function showMenu(): void {
  live = false;
  setLive(false);
  menu(sh, {
    blurb: "A dice roguelite. Roll, lock and reroll for poker hands, attack, and read the enemy's next move. Build your dice with relics, enchanted faces and Skill Books across three acts, then the Endless.",
    modes: info.modes,
    best: (m) => best(GAME, m.id),
    onPlay: play,
    saved: (m) => {
      const s = savedRun(m.id);
      return s ? `${KITS.find((x) => x.id === s.run.kit)?.name ?? ""} · ${actName(s.run)} · ${s.run.score} points` : null;
    },
    onResume: (m) => {
      const s = savedRun(m.id);
      if (s) resume(s);
      else play(m);
    },
    extra: [
      { label: "How to play", onClick: () => howPanel(sh, showMenu) },
      { label: "Achievements", sub: `${journal.earned}/${journal.feats.length} · Ascension ${perilOpen()} unlocked`, onClick: () => journal.panel(sh, showMenu) },
    ],
  });
  kick();
}

const setLive = bindPause(sh, () => {
  if (!live || hold || panelOpen(sh) || !run) return;
  const r = run;
  const resumeFight = () => {
    hidePanel(sh);
    kick();
  };
  showPanel(sh, {
    kicker: `${mode.label} · ${actName(r)}`,
    title: "Paused",
    actions: [
      { label: "Resume", primary: true, onClick: resumeFight },
      { label: "Inventory", onClick: () => bagPanel(sh, r, resumeFight) },
      { label: "How to play", onClick: () => howPanel(sh, resumeFight) },
      { label: "New Game", sub: "Overwrites the saved run", onClick: () => { persist(); live = false; play(mode); } },
      { label: "Menu", onClick: () => { persist(); showMenu(); } },
    ],
  });
});
onLeave(() => {
  if (live && !panelOpen(sh) && run?.phase === "fight") sh.pause.click();
});

setInterval(() => {
  if (live && !document.hidden && !panelOpen(sh)) seconds++;
}, 1000);

// ---- Fight actions ----
function canAct(): boolean {
  // Dice still tumbling show the wrong faces, so wait until they land.
  return !!run && live && !hold && run.phase === "fight" && !!run.fight && !panelOpen(sh) && !A.roll.some((t) => t > 0);
}

function hold1(i: number): void {
  const r = run;
  if (!r || !canAct() || i >= r.dice.length) return;
  if (!toggleHold(r, i)) {
    if (i === r.fight!.chained) toast(sh, "Chained: this die cannot be rerolled this turn", 1600);
    return;
  }
  tone(r.fight!.held[i] ? 620 : 420, 0.05, { type: "triangle", vol: 0.12 });
  persist();
  kick();
}

function doReroll(): void {
  const r = run;
  if (!r || !canAct()) return;
  const ev: Ev[] = [];
  if (!reroll(r, ev)) {
    toast(sh, r.fight!.rerolls <= 0 ? "No rerolls left: Attack!" : "Every die is locked", 1400);
    return;
  }
  feed(r, ev);
  rollSound();
  persist();
  kick();
}

function rollSound(): void {
  for (let i = 0; i < 4; i++) noise(0.04, 0.12, 2400 + i * 300, i * 0.06);
}

function doStrike(): void {
  const r = run;
  if (!r || !canAct()) return;
  const f = r.fight!;
  const frozen = { faces: f.faces.slice(), held: f.held.slice() };
  const foeHp = f.foe.hp;
  const heroHp = r.hp;
  const ev: Ev[] = [];
  if (!strike(r, ev)) return;
  // The strike lands now; the foe's answer and the next roll a beat later.
  // A kill ends the turn, so everything (Thorny prick included) plays with the strike.
  const cut = ev.some((e) => e.t === "kill")
    ? -1
    : ev.findIndex((e) => e.t === "foe" || e.t === "hurt" || e.t === "roll" || (e.t === "burn" && e.who === "p"));
  const mine = cut < 0 ? ev : ev.slice(0, cut);
  const theirs = cut < 0 ? [] : ev.slice(cut);
  // HP bars hold until each hit lands, including the enemy's answer fed later.
  owe(ev, foeHp, f.foe.max, heroHp, r.max);
  const landed = feed(r, mine, sound);
  A.frozen = frozen;
  hold = true;
  feats();
  persist();
  if (r.phase === "dead") {
    remove(key(mode.id));
    lifetime(r);
    recorded = { r, res: recordRun(sh, result(r, false)) };
  }
  kick();
  // Both waits run on the animation clock, so hit-stop pauses them too and
  // the enemy never answers before the last player hit (Echo) has landed.
  later(Math.max(r.phase === "fight" || r.phase === "dead" ? 0.42 : 0.25, landed + 0.08), () => {
    if (run !== r || !live) return;
    A.frozen = null;
    if (theirs.length) {
      feed(r, theirs, sound);
    }
    kick();
    if (r.phase === "fight") {
      hold = false;
      return;
    }
    later(r.phase === "dead" ? 0.9 : 0.65, () => {
      hold = false;
      // A panel pauses the loop; let the bars show the rules values behind it.
      A.foeShow = A.heroShow = null;
      if (run === r && live) sync();
    });
  });
}

/** One event's sound and haptics, played when its hit lands on screen. */
function sound(e: Ev): void {
  if (e.t === "strike") {
    tone(e.crit ? 220 : 160, 0.16, { type: "sawtooth", vol: 0.22 });
    noise(0.12, 0.25, 1400);
    if (e.crit) chime(784, 3, 0.05);
    buzz(e.crit ? 40 : 20);
  } else if (e.t === "kill") chime(e.boss ? 262 : 523, e.boss ? 6 : 4, 0.07);
  else if (e.t === "hurt" && e.n > 0) {
    tone(90, 0.2, { type: "sawtooth", vol: 0.25 });
    buzz(50);
  } else if (e.t === "hurt") tone(900, 0.06, { type: "square", vol: 0.1 });
  else if (e.t === "gold") tone(1320, 0.06, { type: "triangle", vol: 0.12 });
  else if (e.t === "heal") tone(720, 0.15, { type: "sine", vol: 0.18 });
  else if (e.t === "burn") noise(0.2, 0.12, 900);
  else if (e.t === "chill") tone(1800, 0.1, { type: "sine", vol: 0.1 });
  else if (e.t === "roll") rollSound();
  else if (e.t === "dead") noise(0.6, 0.3, 500);
}

function tapPotion(i: number): void {
  const r = run;
  if (!r || !canAct()) return;
  const id = r.potions[i];
  if (!id) return;
  if (armed !== i) {
    armed = i;
    potionToast(sh, id, " · Tap again to drink");
    clearTimeout(armedTimer);
    armedTimer = window.setTimeout(() => (armed = -1), 2600);
    return;
  }
  drink(i);
}

function drink(i: number): void {
  const r = run;
  if (!r || !canAct()) return;
  armed = -1;
  const ev: Ev[] = [];
  if (!usePotion(r, i, ev)) {
    toast(sh, "Not now", 1000);
    return;
  }
  feed(r, ev);
  tone(520, 0.08, { type: "sine", vol: 0.18 });
  tone(780, 0.12, { type: "sine", vol: 0.15 });
  persist();
  kick();
}

// ---- Input ----
pointer(sh.canvas, {
  down: () => {},
  move: () => {},
  up: (x, y) => {
    const r = run;
    if (!r || !canAct()) return;
    const t = hitTest(r, x, y);
    if (!t) return;
    if (t.k === "die") hold1(t.i);
    else if (t.k === "reroll") doReroll();
    else if (t.k === "strike") doStrike();
    else if (t.k === "potion") tapPotion(t.i);
    else if (t.k === "charm") {
      const id = r.charms[t.i];
      if (id) charmToast(sh, id);
    } else if (t.k === "foe") foePanel(sh, r, () => { hidePanel(sh); kick(); });
    else if (t.k === "stats") bagPanel(sh, r, () => { hidePanel(sh); kick(); });
  },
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

// A Space or Enter that struck stays used until it is released, so holding it
// through a kill cannot click the first reward when that panel takes focus.
let strikeKey = "";
window.addEventListener(
  "keydown",
  (e) => {
    if (strikeKey && e.code === strikeKey) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  },
  true,
);
window.addEventListener(
  "keyup",
  (e) => {
    if (e.code !== strikeKey) return;
    // Space clicks a focused button on release, so the release is swallowed too.
    e.preventDefault();
    e.stopImmediatePropagation();
    strikeKey = "";
  },
  true,
);

window.addEventListener("keydown", (e) => {
  if (!run || !live || e.metaKey || e.ctrlKey || e.altKey) return;
  if (forControl(e)) return;
  if (panelOpen(sh)) return;
  if (e.code === "Space" || e.code === "Enter") e.preventDefault();
  if (e.repeat) return;
  const d = /^(?:Digit|Numpad)([1-6])$/.exec(e.code);
  if (d) hold1(Number(d[1]) - 1);
  else if (e.code === "KeyR") doReroll();
  else if (e.code === "Space" || e.code === "Enter") {
    if (canAct()) strikeKey = e.code;
    doStrike();
  }
  else if (e.code === "KeyQ") drink(0);
  else if (e.code === "KeyW") drink(1);
  else if (e.code === "KeyE") drink(2);
  else if (e.code === "KeyB" && canAct()) bagPanel(sh, run, () => { hidePanel(sh); kick(); });
  else if (e.code === "KeyI" && canAct()) foePanel(sh, run, () => { hidePanel(sh); kick(); });
});

// ---- Start ----
renderPageBoards(GAME, info.modes);
boot(sh, showMenu);
