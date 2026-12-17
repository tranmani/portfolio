import { gameBySlug } from "../catalog";
import { adaptive, fitCanvas, type View } from "../core/canvas";
import { Loop, onLeave } from "../core/loop";
import { Rand, dailySeed, dailyStillOpen, dayOf, randomSeed, todayKey } from "../core/rng";
import { load, save, remove, buzz } from "../core/store";
import { tone, chime, noise } from "../core/audio";
import { best, type Result } from "../core/scores";
import { forControl, pointer } from "../core/input";
import { shell, boot, menu, showPanel, hidePanel, panelOpen, bindPause, endRun, recordRun, renderPageBoards, toast, focusStage, runStart, type EndOpts, type Mode } from "../core/ui";
import { ACTS, CHARMS, KITS, POTIONS, ROOM_INFO, ROOMS_PER_ACT, handById, modInfo, type HandId } from "./content";
import { dailyRules, bestScore, faceOf, intentOf, enter, ensureMap, isChained, nextNodes, goEndless, moveOn, newRun, reroll, rest, skip, strike, take, toggleHold, usePotion, actName, type Ev, type Pick, type Run } from "./logic";
import { shrine } from "./events";
import { bountyLine } from "./bounty";
import { A, draw, hitTest, layout, potionRect, resetAnim, startRoll, tick } from "./draw";
import { card, cardHit, cardOpen, closeCard, drinkBlock, flying, launch, openCard } from "./itemcard";
import { M, mapCancel, mapDown, mapHit, mapMove, mapPage, mapUp, mapWheel, resetMap, roomText, stepMap } from "./mapdraw";
import { floorsOf } from "./map";
import { boostsAt, clearBoosts } from "./boosts";
import { feed, heroChest, owe } from "./feed";
import { calm, later } from "./vfx";
import { demo, frame, muted, setDemo } from "../core/demo";
import { RollBot } from "./demo-bot";
import { journal, perilOpen, kitOpen } from "./feats";
import { applyTalents } from "./meta";
import { payShards, rank, shards, talentPanel } from "./talents";
import {
  bagPanel,
  facePicker,
  foePanel,
  handPicker,
  howPanel,
  kitPanel,
  perilPanel,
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
let recorded: { r: Run; res: Result } | null = null;

const key = (id: string) => `save:${GAME}:${id}`;

// ---- Layout and loop ----
let busy = false;
const loop = new Loop(
  (dt) => {
    if (demo()) dt *= 0.8;
    if (demo() && run && live && !hold) robot.step(run, dt, botHost);
    busy = tick(dt, run) && live && (!panelOpen(sh) || demo());
    // The walk waits while a panel (pause, bag) covers the map; the title screen demo walks on.
    if (live && (!panelOpen(sh) || demo()) && stepMap(dt) && M.walk) {
      const to = M.walk.to;
      M.walk = null;
      enterNode(to);
    }
  },
  () => {
    clearBoosts();
    draw(view.ctx, run);
    // Room buttons leave the tab order while Pause or the bag covers the map.
    if (roomKeys && panelOpen(sh)) roomButtons();
    return busy || demo();
  },
);
function kick(): void {
  busy = true;
  loop.wake();
  say();
  roomButtons();
}

// The canvas is silent to screen readers, so the fight state is also read out here.
const sr = document.createElement("p");
sr.className = "gx-sr";
sr.setAttribute("role", "status");
sr.setAttribute("aria-live", "polite");
sh.stage.append(sr);

// The map is drawn on the canvas, so screen readers get real buttons for the rooms in reach.
const roomList = document.createElement("div");
roomList.className = "gx-sr";
roomList.setAttribute("role", "group");
roomList.setAttribute("aria-label", "Rooms you can reach");
sh.stage.append(roomList);
let roomKeys = "";
/** One name per room, shared by the room buttons and the map reader: "floor 3 Battle 2". */
function nodeLabel(r: Run, i: number): string {
  const n = r.map[i]!;
  const row = r.map.filter((m) => m.r === n.r).sort((a, z) => a.c - z.c);
  return `floor ${n.r + 1} ${ROOM_INFO[n.room].name}${row.length > 1 ? ` ${row.indexOf(n) + 1}` : ""}`;
}

/** The rooms a path leads on to, two floors deep, so routes can be told apart without the drawing. */
function routeText(r: Run, i: number): string {
  const name = (n: number) => nodeLabel(r, n);
  const next = r.map[i]!.next;
  if (!next.length) return "";
  const parts = next.map((n) => {
    const after = [...new Set(r.map[n]!.next.map(name))];
    return after.length && r.map[n]!.room !== "boss" ? `${name(n)}, then ${after.join(" or ")}` : name(n);
  });
  return `Leads to ${parts.join("; or ")}.`;
}
function roomButtons(): void {
  const r = run;
  const reach = r && live && r.phase === "doors" && !M.walk && !panelOpen(sh) ? nextNodes(r) : [];
  const keys = reach.map((i) => `${i}:${r!.map[i]!.room}:${r!.hunted}`).join(",");
  if (keys === roomKeys) return;
  roomKeys = keys;
  roomList.replaceChildren(
    ...reach.map((i, k) => {
      const b = document.createElement("button");
      b.type = "button";
      const [, body] = roomText(r!, r!.map[i]!, true);
      b.textContent = `Path ${k + 1} of ${reach.length}: ${nodeLabel(r!, i)}. ${body} ${routeText(r!, i)}`;
      b.addEventListener("click", () => walkTo(i));
      // Held Enter stays used until release, as with the map shortcut.
      // Space activates a button on release, so only Enter needs the guard.
      b.addEventListener("keydown", (e) => {
        if (e.code === "Enter") strikeKey = e.code;
      });
      // Focus shows on the canvas map which room Enter will take.
      b.addEventListener("focus", () => pick(i));
      return b;
    }),
  );
  reader.hidden = !reach.length;
}

/** A button that reads out the whole act: every room, floor by floor, and where it leads. */
const reader = mapReader();
function mapReader(): HTMLButtonElement {
  const b = document.createElement("button");
  b.type = "button";
  // Hidden until it has keyboard focus, then shown over the map so focus is never lost.
  b.className = "rb-reader";
  b.hidden = true;
  b.textContent = "Read the whole map";
  sh.stage.append(b);
  b.addEventListener("click", () => {
    const r = run;
    if (!r) return;
    const label = (i: number) => nodeLabel(r, i);
    const order = r.map.map((_, i) => i).sort((a, z) => r.map[a]!.r - r.map[z]!.r || r.map[a]!.c - r.map[z]!.c);
    const lines = order
      .filter((i) => r.map[i]!.r >= Math.min(r.room, floorsOf(r.map) - 1))
      .map((i) => `${label(i)}${r.map[i]!.next.length ? ` leads to ${r.map[i]!.next.map(label).join(" or ")}` : ""}.`);
    sr.textContent = `Map of ${actName(r)}. ${lines.join(" ")}`;
  });
  return b;
}

/** A one-off line, read before the fight state until the player's next action. */
let srNote = "";

function say(): void {
  // The title screen demo is not read out: only the player's own run is.
  if (demo()) return;
  const r = run;
  if (r && live && r.phase === "doors") {
    const opts = nextNodes(r).map((i, k) => `${k + 1} ${ROOM_INFO[r.map[i]!.room].name}`).join(", ");
    const text = `Map, ${actName(r)}, floor ${r.room + 1}. HP ${r.hp} of ${r.max}, ${r.gold} gold. Rooms you can reach: ${opts}. Press a number to pick, Enter to go.${r.hunted ? " You are hunted: your next Battle is an Elite." : ""}${bountyLine(r) ? ` ${bountyLine(r)}` : ""}`;
    if (sr.textContent !== text) sr.textContent = text;
    return;
  }
  const f = r?.fight;
  if (!r || !f || r.phase !== "fight" || !live) return;
  // Under the Fog rule the faces still show; the foe info explains they do nothing.
  const dice = r.dice
    .map((_, i) => {
      const fc = faceOf(r, i);
      return `${fc.n}${fc.mod ? ` ${modInfo(fc.mod).name}` : ""}${f.held[i] ? (isChained(f, i) ? " chained" : " held") : ""}`;
    })
    .join(", ");
  const s = bestScore(r);
  const m = intentOf(r);
  const specials = s?.boosts.length ? `, specials: ${s.boosts.map((b) => `${b.name} ${b.effect}`).join(", ")}` : "";
  const hand = s ? `${handById(s.hand).name}, ${s.dmg} DMG, crit ${Math.round((s.forced ? 1 : s.crit) * 100)}%${specials}` : "";
  const foe = `${f.foe.name}${f.foe.phase === 2 ? ", enraged: new attacks and a harsher passive," : ""} ${Math.max(0, f.foe.hp)} of ${f.foe.max} HP${m ? `, next: ${m.kind} ${m.n}${m.hits && m.hits > 1 ? ` times ${m.hits}` : ""}` : ""}`;
  const fs = [f.foe.guard && `Shield ${f.foe.guard}`, f.foe.armor && `Armor ${f.foe.armor}`, f.foe.str && `ATK +${f.foe.str}`, f.foe.burn && `Burn ${f.foe.burn}`, f.foe.chill && "Frozen"].filter(Boolean).join(", ");
  const ps = [r.armor && `Armor ${r.armor}`, r.burn && `Burn ${r.burn}`].filter(Boolean).join(", ");
  const text = `${srNote}Dice ${dice}. Best hand ${hand}. ${f.rerolls} rerolls left. You ${r.hp} of ${r.max} HP${ps ? `, ${ps}` : ""}. ${foe}${fs ? `. Enemy ${fs}` : ""}.`;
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
  if (!run || !live || demo()) return;
  save(key(mode.id), { run, mode: mode.id, date: runDate, seconds } satisfies Saved);
  save(`last:${GAME}`, mode.id);
}

function savedRun(id: string): Saved | null {
  const s = load<Saved | null>(key(id), null);
  if (!s || !s.run || s.run.v !== 1 || !Array.isArray(s.run.dice) || !s.run.dice.length) return null;
  if (s.mode === "daily" && !dailyStillOpen(s.date)) return null;
  if (s.run.phase === "dead") return null;
  ensureMap(s.run);
  // A Daily saved before acts grew to twelve floors plays a different map than
  // today's fresh attempts, and both would post to one board; deal it again instead.
  if (s.mode === "daily" && s.run.map && floorsOf(s.run.map) !== ROOMS_PER_ACT) return null;
  // Same for a Daily dealt before the foe pools changed.
  if (s.mode === "daily" && (s.run.rules ?? 1) !== dailyRules(s.date)) return null;
  return s;
}

// ---- Run lifecycle ----
function begin(m: Mode, r: Run, day = todayKey(), show = false): void {
  if (!show) {
    setDemo(false);
    runStart(m.id);
  }
  mode = m;
  r.uid ??= randomSeed() || 1;
  run = r;
  seconds = 0;
  runDate = day;
  live = true;
  hold = false;
  shownFight = null;
  recorded = null;
  srNote = "";
  resetAnim();
  resetMap();
  relayout();
  if (show) return robot.reset();
  persist();
  sync();
  focusStage(sh);
}

function play(m: Mode): void {
  if (m.id === "daily") {
    // One clock read for seed, rules and saved date, so a start at midnight UTC cannot mix two days.
    const now = new Date();
    const seed = dailySeed(GAME, now);
    const kit = new Rand(seed ^ 0x5bd1e995).pick(KITS).id;
    const day = todayKey(now);
    begin(m, newRun(seed, kit, 3, dailyRules(day)), day);
    toast(sh, `Daily: ${KITS.find((x) => x.id === kit)!.name} class, Ascension 3`, 2400);
    return;
  }
  // Talents apply to every run but the Daily.
  const fresh = (kit: string, p: number) => {
    const r = newRun(randomSeed(), kit, p);
    // Another tab may have bought or refunded talents since this one loaded.
    journal.sync();
    applyTalents(r, rank);
    begin(m, r);
  };
  const pickKit = () =>
    kitPanel(
      sh,
      (kit) => {
        if (!kitOpen(kit)) return;
        if (perilOpen() === 0) fresh(kit, 0);
        else perilPanel(sh, perilOpen(), (p) => fresh(kit, p), pickKit);
      },
      showMenu,
    );
  journal.sync();
  if (journal.stat("runs") > 0 || KITS.some((k) => k.id !== "wanderer" && kitOpen(k.id))) pickKit();
  else if (perilOpen() > 0) perilPanel(sh, perilOpen(), (p) => fresh("wanderer", p), showMenu);
  else fresh("wanderer", 0);
}

function resume(s: Saved): void {
  setDemo(false);
  mode = info.modes.find((x) => x.id === s.mode) ?? info.modes[0]!;
  runStart(mode.id, { resumed: true });
  // Saves from before run ids get one from their seed, the same in every tab.
  s.run.uid ??= (s.run.seed ^ 0x51ed270b) >>> 0 || 1;
  run = s.run;
  seconds = s.seconds || 0;
  runDate = s.date || todayKey();
  live = true;
  hold = false;
  shownFight = null;
  recorded = null;
  srNote = "";
  resetAnim();
  resetMap();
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
      startRoll(r.dice.map((_, i) => 0.58 + i * 0.06), 0, r.fight?.held);
      tone(180, 0.1, { type: "triangle", vol: 0.15 });
      if (journal.stat("runs") === 0 && r.kills === 0) toast(sh, "Tap dice to lock them. Reroll the rest, then Attack.", 4200);
    }
    if (!demo()) hidePanel(sh), setLive(true);
    kick();
    return;
  }
  if (r.phase === "doors") {
    if (!demo()) hidePanel(sh), setLive(true);
    const reach = nextNodes(r);
    if (!reach.includes(M.sel)) M.sel = reach.length === 1 ? reach[0]! : -1;
    kick();
    return;
  }
  // The demo makes its own choices; the lobby stays up.
  if (demo()) return kick();
  setLive(false);
  if (r.phase === "reward")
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
  openBag(back);
}

const toFight = (): void => {
  hidePanel(sh);
  kick();
};

/** The inventory, with Drink and Discard wired to this run. */
function openBag(onBack: () => void, pick?: { kind: "potion" | "charm"; i: number }): void {
  const r = run;
  if (!r) return;
  bagPanel(
    sh,
    r,
    onBack,
    {
      block: (id) => (r.phase === "fight" && !fightReady() ? "Wait for the roll" : drinkBlock(r, id)),
      drink: (i) => {
        closeCard();
        if (r.phase === "fight" && r.fight) {
          if (!fightReady()) return toast(sh, "Wait for the roll", 1000);
          // Back to the fight, then the bottle flies from the belt like a belt tap.
          onBack();
          if (canAct()) drink(i);
          return;
        }
        const id = r.potions[i];
        const before = r.hp;
        if (!usePotion(r, i, [])) return toast(sh, "Not now", 1000);
        tone(720, 0.15, { type: "sine", vol: 0.18 });
        toast(sh, `${POTIONS.find((x) => x.id === id)?.name ?? "Potion"}: HP ${before} to ${r.hp}`, 1800);
        persist();
        openBag(onBack);
      },
      drop: (i) => {
        // Slots shift after a discard, so a card left open would point at another potion.
        closeCard();
        r.potions.splice(i, 1);
        persist();
        openBag(onBack);
      },
    },
    pick,
  );
}

/** Map tap: the first tap selects a room, a second tap (or Go) walks there. */
function mapTap(i: number): void {
  const r = run;
  if (!r || M.walk) return;
  if (M.sel === i && nextNodes(r).includes(i)) return walkTo(i);
  pick(i);
}

/** Selects a room without entering it (keyboard browsing, first tap). */
function pick(i: number): void {
  const r = run;
  if (!r || M.walk) return;
  M.sel = i;
  M.follow = true;
  M.pop = 0.25;
  tone(nextNodes(r).includes(i) ? 560 : 300, 0.05, { type: "triangle", vol: 0.12 });
  say();
  kick();
}

function walkTo(i: number): void {
  const r = run;
  if (!r || M.walk || !live || (panelOpen(sh) && !muted()) || r.phase !== "doors" || !nextNodes(r).includes(i)) return;
  M.sel = i;
  M.walk = { to: i, k: 0 };
  tone(330, 0.08, { type: "triangle", vol: 0.15 });
  tone(440, 0.08, { type: "triangle", vol: 0.12 });
  kick();
}

function enterNode(i: number): void {
  const r = run;
  if (!r || !live) return;
  const room = r.map[i]?.room;
  enter(r, i);
  resetMap();
  if (room === "boss") noise(0.6, 0.25, 400);
  else chime(392, 2, 0.06);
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

/** Soul Shards the run that just ended actually banked, for the result screen. */
let paidShards = 0;

function lifetime(r: Run): void {
  paidShards = payShards(r);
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
    // The Endless comes only after the last boss: a run that reached it was won.
    outcome: won || r.endless ? "win" : "loss",
    title: won ? "You won!" : r.endless ? `Game Over · ${actName(r)}` : `Game Over · ${actName(r)}, room ${r.room + 1}`,
    facts: [
      ["Class", kit],
      ["Reached", actName(r)],
      ["Enemies slain", String(r.kills)],
      ["Bosses", String(r.bosses)],
      ["Best attack", String(r.bestHit)],
      ["Ascension", String(r.peril)],
      ["Soul Shards", `+${paidShards} (${shards()} total)`],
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
  // Back from a sub-menu the demo carries on; after a real run it starts over.
  if (!demo()) {
    live = false;
    setLive(false);
    setDemo(true);
    frame(demoRun);
  }
  menu(sh, {
    reopen: showMenu,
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
      { label: "Talents", sub: `${shards()} Soul Shards · permanent upgrades`, onClick: () => talentPanel(sh, showMenu) },
      { label: "Achievements", sub: `${journal.earned}/${journal.feats.length} · Ascension ${perilOpen()} unlocked`, onClick: () => journal.panel(sh, showMenu) },
    ],
  });
  kick();
}

// ---- The title screen demo ----
const robot = new RollBot();
const demoRun = () => begin(info.modes[0]!, newRun(randomSeed(), "wanderer", 0), todayKey(), true);
const botHost = { ready: fightReady, hold: hold1, reroll: doReroll, strike: doStrike, walk: walkTo, after, restart: demoRun };

/** The whole bounty, on the pause screen, so it can be read at any time. */
function bountyPara(r: Run): HTMLElement[] {
  const line = bountyLine(r);
  if (!line) return [];
  const p = document.createElement("p");
  p.className = "rb-stat";
  p.textContent = line;
  return [p];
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
    body: bountyPara(r),
    actions: [
      { label: "Resume", primary: true, onClick: resumeFight },
      { label: "Inventory", onClick: () => openBag(resumeFight) },
      { label: "How to play", onClick: () => howPanel(sh, resumeFight) },
      { label: "New Game", sub: "Overwrites the saved run", onClick: () => { persist(); live = false; play(mode); } },
      { label: "Menu", onClick: () => { persist(); showMenu(); } },
    ],
  });
});
onLeave(() => {
  if (live && !panelOpen(sh) && (run?.phase === "fight" || run?.phase === "doors")) sh.pause.click();
});

setInterval(() => {
  if (live && !document.hidden && !panelOpen(sh)) seconds++;
}, 1000);

// ---- Fight actions ----
function canAct(): boolean {
  return (!panelOpen(sh) || muted()) && fightReady();
}

/** The fight takes input: no foe turn playing, and no dice still tumbling (they show the wrong faces). */
function fightReady(): boolean {
  return !!run && live && !hold && run.phase === "fight" && !!run.fight && !A.roll.some((t) => t > 0) && !flying();
}

function hold1(i: number): void {
  const r = run;
  if (!r || !canAct() || i >= r.dice.length) return;
  if (!toggleHold(r, i)) {
    if (isChained(r.fight!, i)) toast(sh, "Chained: this die cannot be rerolled this turn", 1600);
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
  srNote = "";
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
  srNote = "";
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
  if (r.phase === "dead" && !demo()) {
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
  else if (e.t === "steal") tone(520, 0.12, { type: "triangle", vol: 0.12 });
  else if (e.t === "heal") tone(720, 0.15, { type: "sine", vol: 0.18 });
  else if (e.t === "burn") noise(0.2, 0.12, 900);
  else if (e.t === "chill") tone(1800, 0.1, { type: "sine", vol: 0.1 });
  else if (e.t === "roll") rollSound();
  else if (e.t === "dead") noise(0.6, 0.3, 500);
  else if (e.t === "rage") {
    tone(70, 0.5, { type: "sawtooth", vol: 0.28 });
    noise(0.5, 0.2, 300);
    buzz(80);
    srNote = "The boss is enraged: new attacks and a harsher passive. ";
    say();
  } else if (e.t === "bounty") {
    chime(659, 5, 0.07);
    srNote = `Bounty met: +${e.gold} gold and +${e.hp} max HP. `;
    say();
  }
}

/** Tapping a belt item opens its card; tapping the same potion again drinks it. */
function tapItem(kind: "potion" | "charm", i: number): void {
  const r = run;
  if (!r || !canAct()) return;
  const id = kind === "potion" ? r.potions[i] : r.charms[i];
  if (!id) return;
  if (kind === "potion" && cardOpen("potion", i)) return drink(i);
  if (cardOpen(kind, i)) return closeCard();
  openCard(kind, i);
  tone(kind === "potion" ? 880 : 1040, 0.05, { type: "triangle", vol: 0.08 });
  kick();
  // After kick, whose fight summary would otherwise replace it at once.
  const item = kind === "potion" ? POTIONS.find((x) => x.id === id) : CHARMS.find((x) => x.id === id);
  if (item) sr.textContent = `${item.name}: ${item.text}${kind === "potion" ? " Tap Drink to use it." : ""}`;
}

function drink(i: number): void {
  const r = run;
  if (!r || !canAct()) return;
  const id = r.potions[i];
  if (!id) return;
  const why = drinkBlock(r, id);
  if (why) {
    toast(sh, why, 1000);
    return;
  }
  const before = r.hp;
  const foeBefore = r.fight?.foe.hp ?? 0;
  const ev: Ev[] = [];
  if (!usePotion(r, i, ev)) {
    toast(sh, "Not now", 1000);
    return;
  }
  closeCard();
  // The bottle flies from the belt to the hero; its effect lands on arrival.
  const [px, py, ps] = potionRect(i);
  const [hx, hy] = heroChest();
  if (!calm()) {
    launch(id, px + ps / 2, py + ps / 2, hx, hy);
    // Bars hold until this bottle lands. A bottle still in the air keeps the bars it already holds.
    const shown = { h: A.heroShow, f: A.foeShow };
    owe(ev, foeBefore, r.fight?.foe.max ?? 1, before, r.max);
    if (shown.h != null) A.heroShow = shown.h;
    if (shown.f != null) A.foeShow = shown.f;
  }
  feed(r, ev, undefined, calm() ? 0 : 0.3);
  tone(520, 0.08, { type: "sine", vol: 0.18 });
  later(calm() ? 0 : 0.3, () => tone(780, 0.12, { type: "sine", vol: 0.15 }));
  persist();
  kick();
}

// ---- Input ----
const onMap = (): boolean => !!run && live && run.phase === "doors" && !panelOpen(sh);
pointer(sh.canvas, {
  down: (x, y) => {
    if (onMap()) mapDown(run!, x, y);
  },
  move: (_x, y) => mapMove(y),
  cancel: () => mapCancel(),
  up: (x, y) => {
    const r = run;
    // A drag scrolled the map; it is not a tap on a room.
    if (mapUp()) return;
    if (r && live && r.phase === "doors" && !panelOpen(sh) && !M.walk) {
      const m = mapHit(r, x, y);
      if (m?.k === "node") mapTap(m.i);
      else if (m?.k === "page") mapPage(r, m.d);
      else if (m?.k === "go" && M.sel >= 0) walkTo(M.sel);
      else if (m?.k === "stats") openBag(back);
      return;
    }
    if (!r || !canAct()) return;
    if (card.kind) {
      const c = cardHit(x, y);
      if (c === "use") return drink(card.i);
      if (c === "inside") return;
      const t0 = hitTest(r, x, y);
      const same = t0 && (t0.k === "potion" || t0.k === "charm") && cardOpen(t0.k, t0.i);
      // A tap away puts the card back first; tapping the open potion again still drinks.
      if (!same) {
        closeCard();
        kick();
        if (c === "close" || !t0 || (t0.k !== "potion" && t0.k !== "charm")) return;
      }
    }
    // The specials row can drop effects or hide entries behind "+N more" on narrow screens.
    // It is drawn over the dice's tap padding, so it is tested first.
    const sp = boostsAt(x, y);
    if (sp) return toast(sh, `Specials: ${sp.map((b) => `${b.name} ${b.effect}`).join(", ")}`, 3600);
    const t = hitTest(r, x, y);
    if (!t) return;
    if (t.k === "die") hold1(t.i);
    else if (t.k === "reroll") doReroll();
    else if (t.k === "strike") doStrike();
    else if (t.k === "potion" || t.k === "charm") tapItem(t.k, t.i);
    else if (t.k === "foe") foePanel(sh, r, () => { hidePanel(sh); kick(); });
    else if (t.k === "stats") openBag(toFight);
  },
});

sh.canvas.addEventListener(
  "wheel",
  (e) => {
    // Ctrl+wheel is the browser's zoom (and a trackpad pinch); leave it alone.
    if (!onMap() || e.ctrlKey) return;
    if (mapWheel(e.deltaMode === 1 ? e.deltaY * 32 : e.deltaY)) e.preventDefault();
  },
  { passive: false },
);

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
  // A key the shell already used (F for full screen) leaves the game alone.
  if (!run || !live || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
  if (forControl(e)) return;
  if (panelOpen(sh)) return;
  if (e.code === "Space" || e.code === "Enter") e.preventDefault();
  if (run.phase === "doors" && e.code.startsWith("Arrow")) e.preventDefault();
  if (e.repeat) return;
  // Any fight key puts an open item card away first.
  if (card.kind) {
    closeCard();
    kick();
  }
  if (run.phase === "doors") {
    // Page Up and Page Down look along the trail without picking a room.
    if (e.code === "PageUp" || e.code === "PageDown") {
      e.preventDefault();
      return mapPage(run, e.code === "PageUp" ? 1 : -1);
    }
    const reach = nextNodes(run);
    const n = /^(?:Digit|Numpad)([1-9])$/.exec(e.code);
    const k = reach.indexOf(M.sel);
    const arrow = /^Arrow(Right|Up|Left|Down)$/.exec(e.code);
    const fwd = arrow?.[1] === "Right" || arrow?.[1] === "Up";
    if (!reach.length) return;
    if (n && reach[Number(n[1]) - 1] !== undefined) pick(reach[Number(n[1]) - 1]!);
    else if (arrow) pick(reach[k < 0 ? (fwd ? 0 : reach.length - 1) : (k + (fwd ? 1 : reach.length - 1)) % reach.length]!);
    else if (e.code === "Space" || e.code === "Enter") {
      // The key is swallowed until release, so a held Enter cannot also press the next room's first button.
      strikeKey = e.code;
      walkTo(M.sel >= 0 ? M.sel : reach.length === 1 ? reach[0]! : -1);
    }
    else if (e.code === "KeyB") openBag(back);
    return;
  }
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
  else if (e.code === "KeyB" && canAct()) openBag(toFight);
  else if (e.code === "KeyI" && canAct()) foePanel(sh, run, () => { hidePanel(sh); kick(); });
});

// ---- Start ----
renderPageBoards(GAME, info.modes);
boot(sh, showMenu);
