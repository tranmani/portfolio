import { gameBySlug } from "../catalog";
import { adaptive, fitCanvas, onArt, type View } from "../core/canvas";
import { Loop, onLeave } from "../core/loop";
import { Rand, dailySeed, dailyStillOpen, dayOf, randomSeed, todayKey } from "../core/rng";
import { load, save, remove, buzz } from "../core/store";
import { tone, chime, noise } from "../core/audio";
import { best } from "../core/scores";
import { forControl, pointer } from "../core/input";
import { shell, boot, menu, showPanel, hidePanel, panelOpen, bindPause, endRun, recordRun, renderPageBoards, toast, focusStage, runStart, type EndOpts, type Mode } from "../core/ui";
import type { Result } from "../core/scores";
import { FEATS, HEROES, MAX_PRESSURE, MONS, OMENS } from "./content";
import { DIRS, GH, GW, bfs, hidden, idx, monAt, type Ev, type Phase, type Run } from "./state";
import { act, abilityAims, buy, choose, chooseShrine, enterAbyss, leaveShop, newRun, type Action } from "./logic";
import { actName } from "./ai";
import { demo, setDemo } from "../core/demo";
import { botMove } from "./demo-bot";
import { loadArt } from "./art";
import { L, draw, hitTest, layout, type Hit, type Tip, type UiState } from "./draw";
import { calm, feed, fx, fxPending, onCalmChange, resetFx, tick } from "./vfx";
import {
  announce,
  buildPanel,
  DEX,
  checkFeats,
  dexPanel,
  featsPanel,
  heroPanel,
  loadMeta,
  perkPanel,
  pressurePanel,
  relicPanel,
  saveMeta,
  shopPanel,
  shrinePanel,
  wonPanel,
} from "./panels";

/**
 * Deepwell: a turn-based dungeon dive on a 7 by 9 board. Monsters show what
 * they will do next, so every step is a small puzzle. Five acts with a boss
 * each, then the endless Abyss; pressure levels, heroes, a bestiary and feats
 * carry the long game. The rules live in logic.ts, the drawing in draw.ts.
 */
const info = gameBySlug("deepwell");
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
/** Blocks input while a death or a floor change plays out. */
let hold = false;
let seconds = 0;
/** When the last run ended: keys mashed to wait must not press the end screen's buttons. */
let endedAt = -1e9;
let shownDepth = 0;
const meta = loadMeta();
const ui: UiState = { aim: false, info: null, hover: null, hint: "", tip: null };
let hintTimer = 0;

const key = (id: string) => `save:${GAME}:${id}`;

// ---- Layout and loop ----
const loop = new Loop(
  (dt) => {
    if (demo() && inView) bot(dt);
    busy = tick(dt, run, live && inView && (!panelOpen(sh) || demo()) && !document.hidden && !calm());
  },
  () => {
    draw(view.ctx, run, ui, true);
    return busy || (demo() && inView);
  },
);
let busy = false;
/** Wakes the loop for at least one simulated frame; the first animation frame may run no steps. */
function kick(): void {
  busy = true;
  loop.wake();
}
let laidSlots = 4;
const view: View = fitCanvas(sh.canvas, (v) => {
  laidSlots = run?.p.slots ?? 4;
  layout(v, laidSlots);
  kick();
});
adaptive(loop, view);
/** Whether the board is on screen: scrolled away to the boards below, it stops breathing. */
let inView = true;
if (typeof IntersectionObserver === "function")
  new IntersectionObserver(([e]) => {
    inView = !!e?.isIntersecting;
    if (inView) kick();
  }).observe(sh.canvas);
// Turning reduced motion off while the board sits idle brings its breathing back at once.
onCalmChange(kick);
// A picture that arrives late (after a retry on a weak connection) shows on the next frame.
onArt(kick);

function relayout(): void {
  laidSlots = run?.p.slots ?? 4;
  layout(view, laidSlots);
  kick();
}

// ---- Saving ----
function persist(): void {
  if (!run || !live || demo()) return;
  save(key(mode.id), { run, mode: mode.id, date: runDate, seconds } satisfies Saved);
  save(`last:${GAME}`, mode.id);
}

/** The first Daily played with omens, shrines, kegs and mimics. */
const NEW_RULES_DAY = "2026-12-14";

function savedRun(id: string): Saved | null {
  const s = load<Saved | null>(key(id), null);
  if (!s || !s.run || !Array.isArray(s.run.tiles) || s.run.tiles.length !== GW * GH || !s.run.p) return null;
  if (s.mode === "daily" && !dailyStillOpen(s.date)) return null;
  // A Daily begun under the old rules by a tab left open past the cutover would share a board with the new rules.
  if (s.mode === "daily" && !s.run.gen && s.date >= NEW_RULES_DAY) return null;
  if (s.run.phase === "dead") return null;
  return s;
}

// ---- Run lifecycle ----
function begin(m: Mode, r: Run): void {
  setDemo(false);
  runStart(m.id);
  mode = m;
  run = r;
  seconds = 0;
  runDate = todayKey();
  live = true;
  hold = false;
  shownDepth = 0;
  ui.aim = false;
  ui.info = null;
  ui.tip = null;
  relayout();
  persist();
  sync();
  focusStage(sh);
  if (meta.dex.length === 0) hint("Swipe or tap a tile next to you to step. Red tiles get hit next turn.", 5000);
}

function play(m: Mode): void {
  if (m.id === "daily") {
    const seed = dailySeed(GAME);
    // The daily hero comes from the starting three, so nobody's daily depends on what they have unlocked.
    const hero = new Rand(seed ^ 0x5bd1e995).pick(HEROES.filter((x) => !x.unlock)).id;
    const run = newRun(seed, hero, 3);
    // Dailies before the new floor rules shipped keep the old rules, so one day's world board shares one ruleset.
    if (todayKey() < NEW_RULES_DAY) delete run.gen;
    begin(m, run);
    toast(sh, `Daily: ${HEROES.find((x) => x.id === hero)!.name}, Difficulty 3`, 2400);
    return;
  }
  heroPanel(
    sh,
    meta,
    (hero) => {
      if (meta.pressure === 0) begin(m, newRun(randomSeed(), hero, 0));
      else pressurePanel(sh, meta, (p) => begin(m, newRun(randomSeed(), hero, p)), () => play(m));
    },
    showMenu,
  );
}

function resume(s: Saved): void {
  setDemo(false);
  mode = info.modes.find((x) => x.id === s.mode) ?? info.modes[0]!;
  runStart(mode.id, { resumed: true });
  run = s.run;
  run.bought ??= {};
  seconds = s.seconds || 0;
  runDate = s.date || todayKey();
  live = true;
  hold = false;
  shownDepth = 0;
  relayout();
  sync();
  focusStage(sh);
}

/** Shows whatever the run's phase calls for: the board, a choice, the shop, or the end. */
function sync(): void {
  const r = run;
  if (!r) return;
  if (r.depth !== shownDepth && r.phase === "play") {
    const fresh = shownDepth !== 0;
    shownDepth = r.depth;
    resetFx(r);
    void loadArt(r.hero).then(() => loop.wake());
    if (fresh || r.depth > 1) {
      const boss = r.mons.find((m) => MONS[m.kind].boss);
      const where = boss ? `Floor ${r.depth}: ${MONS[boss.kind].name}` : r.abyss ? `Abyss, floor ${r.depth}` : `Floor ${r.depth} · ${actName(r.depth)}`;
      if (r.omen) toast(sh, `${where}. ${OMENS[r.omen].name}: ${OMENS[r.omen].text}`, 3200);
      else toast(sh, where, 1800);
    }
  }
  if (r.p.slots !== laidSlots) relayout();
  if (r.phase === "play") {
    hidePanel(sh);
    setLive(true);
  } else setLive(false);
  if (r.phase === "perk") perkPanel(sh, r, pick);
  else if (r.phase === "relic") relicPanel(sh, r, pick);
  else if (r.phase === "shrine") shrinePanel(sh, r, offering);
  else if (r.phase === "shop") shopPanel(sh, r, shopBuy, () => {
    leaveShop(r);
    persist();
    sync();
  });
  else if (r.phase === "won") wonPanel(sh, r, () => {
    enterAbyss(r);
    persist();
    chime(330, 5, 0.12);
    sync();
  }, () => finish(true));
  else if (r.phase === "dead") finish(false);
  kick();
}

/** A shrine bargain struck or refused; a bargain the player cannot pay keeps the panel open. */
function offering(id: string | null): void {
  const r = run;
  if (!r) return;
  const before = r.p.hp;
  const ev: Ev[] = [];
  if (!chooseShrine(r, id, ev)) return;
  feed(r, ev);
  if (id) chime(id.startsWith("blood:") ? 220 : 523, 4, 0.08);
  if (r.p.hp < before) fx.hurt = 0.3;
  announce(sh, checkFeats(meta, r, ev, "shrine"));
  saveMeta(meta);
  persist();
  sync();
}

function pick(id: string | null): void {
  if (!run) return;
  choose(run, id);
  tone(660, 0.12, { type: "triangle", vol: 0.25 });
  persist();
  sync();
}

function shopBuy(i: number): void {
  if (!run || !buy(run, i)) return;
  tone(880, 0.08, { type: "square", vol: 0.15 });
  tone(1320, 0.1, { type: "triangle", vol: 0.2 });
  announce(sh, checkFeats(meta, run, [], "shop"));
  saveMeta(meta);
  persist();
  sync();
}

let recorded: { r: Run; res: Result } | null = null;

function result(r: Run, won: boolean): Omit<EndOpts, "onAgain" | "onMenu"> {
  const hero = HEROES.find((x) => x.id === r.hero)!;
  return {
    mode,
    modes: info.modes,
    score: r.score,
    seconds,
    detail: `${hero.name} · floor ${r.depth}${r.pressure ? ` · P${r.pressure}` : ""}`,
    // The Abyss opens only after the Well Heart falls: a run that reached it was won.
    outcome: won || r.abyss ? "win" : "loss",
    title: won ? "You won!" : r.abyss ? `Game Over · Abyss floor ${r.depth}` : `Game Over · floor ${r.depth}`,
    facts: [
      ["Hero", hero.name],
      ["Deepest floor", String(r.depth)],
      ["Kills", String(r.kills)],
      ["Bosses killed", String(r.bossesBeaten)],
      ["Turns", String(r.turns)],
      ["Difficulty", String(r.pressure)],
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
  recorded = null;
  endRun(sh, { ...result(r, won), recorded: done, onAgain: () => play(mode), onMenu: showMenu });
}

function showMenu(): void {
  // Back from a sub-menu the demo carries on; after a real run it starts over.
  if (!demo()) {
    live = false;
    setLive(false);
    setDemo(true);
    demoRun();
  }
  menu(sh, {
    reopen: showMenu,
    blurb: "Turn-based: enemies move when you move. Every enemy telegraphs its next attack: dodge the red tiles, hit first, clear five acts and kill the final boss. Then the endless Abyss.",
    modes: info.modes,
    best: (m) => best(GAME, m.id),
    onPlay: play,
    saved: (m) => {
      const s = savedRun(m.id);
      return s ? `${HEROES.find((x) => x.id === s.run.hero)?.name ?? ""} · ${s.run.abyss ? "Abyss " : "floor "}${s.run.depth} · ${s.run.score} points` : null;
    },
    onResume: (m) => {
      const s = savedRun(m.id);
      if (s) resume(s);
      else play(m);
    },
    extra: [
      { label: "Bestiary", sub: `${DEX.filter((k) => meta.dex.includes(k)).length} of ${DEX.length} met`, onClick: () => dexPanel(sh, meta, showMenu) },
      { label: "Achievements", sub: `${meta.feats.length}/${FEATS.length} · Difficulty ${meta.pressure} unlocked`, onClick: () => featsPanel(sh, meta, showMenu) },
    ],
  });
  kick();
}

// ---- The title screen demo: a hero explores by itself, one calm step at a time ----
let botT = 0;

function demoRun(): void {
  const heroes = HEROES.filter((x) => !x.unlock);
  const r = newRun(randomSeed(), heroes[Math.floor(Math.random() * heroes.length)]!.id, 0);
  mode = info.modes[0]!;
  run = r;
  live = true;
  hold = false;
  ui.aim = false;
  ui.info = ui.tip = null;
  ui.hint = "";
  relayout();
  shownDepth = r.depth;
  resetFx(r);
  void loadArt(r.hero).then(() => loop.wake());
  botT = 1;
}

/** One demo turn: a step or a blow on the board; between floors it takes the first offer. */
function bot(dt: number): void {
  const r = run;
  if (!r || !live) return;
  botT -= dt;
  if (botT > 0) return;
  botT = 0.7;
  if (r.phase === "play") {
    const a = botMove(r);
    const target = a.t === "move" ? monAt(r, r.p.x + a.dx, r.p.y + a.dy) : null;
    const ev: Ev[] = [];
    if (act(r, a, ev)) {
      feed(r, ev);
      if (target && a.t === "move") fx.lunge = { dx: a.dx, dy: a.dy, t: 0.14 };
    }
    // A fall or the stairs play out before the next move.
    if (r.phase !== "play") botT = r.phase === "dead" ? 2.2 : 1 + fxPending();
    return;
  }
  if (r.phase === "perk" || r.phase === "relic") choose(r, r.offers[0] ?? null);
  else if (r.phase === "shrine") chooseShrine(r, null);
  else if (r.phase === "shop") leaveShop(r);
  else return demoRun();
  if ((r.phase as Phase) === "play" && r.depth !== shownDepth) {
    shownDepth = r.depth;
    resetFx(r);
  }
  if (r.p.slots !== laidSlots) relayout();
}

const setLive = bindPause(sh, () => {
  // No pausing mid-transition: the stairs or the fall finish first.
  if (!live || hold || panelOpen(sh) || !run) return;
  const r = run;
  showPanel(sh, {
    kicker: mode.label,
    title: "Paused",
    actions: [
      { label: "Resume", primary: true, onClick: () => { hidePanel(sh); kick(); } },
      { label: "Inventory", onClick: () => buildPanel(sh, r, () => { hidePanel(sh); kick(); }) },
      { label: "New Game", sub: "Overwrites the saved run", onClick: () => { persist(); live = false; play(mode); } },
      { label: "Menu", onClick: () => { persist(); showMenu(); } },
    ],
  });
});
onLeave(() => {
  if (live && !panelOpen(sh)) sh.pause.click();
});

setInterval(() => {
  if (live && !document.hidden && !panelOpen(sh)) seconds++;
}, 1000);

// ---- Turns ----
function canAct(): boolean {
  return !!run && live && !hold && run.phase === "play" && !panelOpen(sh);
}

function doAct(a: Action): void {
  const r = run;
  if (!r || !canAct()) return;
  const before: Phase = r.phase;
  const target = a.t === "move" ? monAt(r, r.p.x + a.dx, r.p.y + a.dy) : null;
  const ev: Ev[] = [];
  const ok = act(r, a, ev);
  feed(r, ev);
  if (!ok) {
    if (a.t === "move") tone(140, 0.06, { type: "square", vol: 0.12 });
    kick();
    return;
  }
  if (target && a.t === "move") fx.lunge = { dx: a.dx, dy: a.dy, t: 0.14 };
  ui.aim = false;
  ui.info = null;
  // A hovered item tooltip would now describe whatever slid into the used slot; other tooltips stay.
  if (a.t === "item" && !tipHeld && ui.tip?.k === "item") ui.tip = null;
  sounds(ev, a);
  const got = checkFeats(meta, r, ev, before);
  if (r.phase === "won" && before === "play") {
    meta.wins[r.hero] = (meta.wins[r.hero] ?? 0) + 1;
    if (mode.id !== "daily" && r.pressure >= meta.pressure && meta.pressure < MAX_PRESSURE) {
      meta.pressure = r.pressure + 1;
      got.push(`pressure ${meta.pressure} opened`);
    }
  }
  saveMeta(meta);
  announce(sh, got);
  persist();
  if (r.p.slots !== laidSlots) relayout();
  if (r.phase === "play") {
    kick();
    return;
  }
  // Let the last step, the stairs or the fall play out before the panel covers the board.
  hold = true;
  if (r.phase === "dead") {
    buzz(120);
    noise(0.5, 0.3, 600);
    // The score is kept now; only the panel waits for the fall to play out.
    remove(key(mode.id));
    recorded = { r, res: recordRun(sh, result(r, false)) };
  }
  // A blow still winding up (Thorns felling the Well Heart, say) gets its full moment first.
  // Effects only advance on drawn frames, so a hidden tab waits here until they have played.
  const finish = () => {
    if (run === r && live && fx.later.length) {
      window.setTimeout(finish, 120);
      return;
    }
    hold = false;
    // Skipped when the player left for the menu meanwhile; the saved run resumes from there.
    if (run === r && live) sync();
  };
  window.setTimeout(finish, (r.phase === "dead" ? 900 : 380) + Math.ceil(fxPending() * 1000));
  kick();
}

function sounds(ev: Ev[], a: Action): void {
  let hurt = false;
  // One swing sound per kind of attacker, so a crowd does not roar.
  const swung = new Set<string>();
  for (const e of ev) {
    if (e.t === "atk") {
      const s = e.kind === "archer" ? "shot" : e.kind === "mage" ? "bolt" : e.kind === "spore" || e.kind === "sporemother" ? "puff" : e.kind === "brute" || e.charge || MONS[e.kind].boss ? "heavy" : "swish";
      if (swung.has(s)) continue;
      swung.add(s);
      if (s === "shot") tone(680, 0.09, { type: "triangle", vol: 0.12, vary: 0.1 });
      else if (s === "bolt") noise(0.14, 0.12, 4200);
      else if (s === "heavy") noise(0.22, 0.22, 420);
      else if (s === "puff") noise(0.18, 0.08, 900);
      else noise(0.07, 0.08, 2600);
    } else if (e.t === "dmg" && e.who === "p") hurt = true;
    else if (e.t === "dmg") tone(260 + Math.random() * 60, 0.07, { type: "square", vol: 0.14 });
    else if (e.t === "die") tone(MONS[e.kind].boss ? 110 : 520, MONS[e.kind].boss ? 0.5 : 0.1, { type: "triangle", vol: 0.2, vary: 0.1 });
    else if (e.t === "boom") noise(0.35, 0.3, 900);
    else if (e.t === "zap") tone(1200, 0.08, { type: "sawtooth", vol: 0.08, vary: 0.2 });
    else if (e.t === "coin") tone(1320, 0.06, { type: "triangle", vol: 0.15 });
    else if (e.t === "heal") tone(720, 0.15, { type: "sine", vol: 0.2 });
    else if (e.t === "stairs") chime(392, 3, 0.08);
    else if (e.t === "block") tone(900, 0.05, { type: "square", vol: 0.1 });
    else if (e.t === "phoenix") chime(523, 5, 0.06);
    else if (e.t === "lit") noise(0.25, 0.12, 3200);
    else if (e.t === "wake") tone(150, 0.2, { type: "sawtooth", vol: 0.2, vary: 0.1 });
    else if (e.t === "spring") chime(660, 4, 0.07);
    else if (e.t === "whirl") noise(0.18, 0.18, 1800);
  }
  if (hurt) {
    tone(90, 0.18, { type: "sawtooth", vol: 0.25 });
    buzz(40);
  } else if (a.t === "move" && !ev.some((e) => e.t !== "atk" && e.t !== "warp")) tone(200, 0.03, { type: "sine", vol: 0.06, vary: 0.2 });
}

function hint(s: string, ms = 1800): void {
  ui.hint = s;
  clearTimeout(hintTimer);
  hintTimer = window.setTimeout(() => {
    ui.hint = "";
    kick();
  }, ms);
  kick();
}

function step(dx: number, dy: number): void {
  if (!run) return;
  if (ui.aim) doAct({ t: "ability", dx, dy });
  else doAct({ t: "move", dx, dy });
}

function ability(): void {
  const r = run;
  if (!r || !canAct()) return;
  if (r.p.cd > 0) {
    hint(`${HEROES.find((x) => x.id === r.hero)!.ability} is ready in ${r.p.cd} ${r.p.cd === 1 ? "turn" : "turns"}`);
    return;
  }
  if (abilityAims(r)) {
    ui.aim = !ui.aim;
    if (ui.aim) hint("Dash: swipe or tap a direction");
    else ui.hint = "";
    kick();
    return;
  }
  doAct({ t: "ability" });
}

function useItem(i: number): void {
  if (!run || !canAct()) return;
  if (!run.p.items[i]) return;
  doAct({ t: "item", i });
}

/** A tap on a far tile steps one tile along the shortest way there. */
function stepToward(x: number, y: number): void {
  const r = run!;
  const dist = bfs(r.tiles, x, y);
  let bestD = dist[idx(r.p.x, r.p.y)] ?? 999;
  let pickDir: [number, number] | null = null;
  for (const [dx, dy] of DIRS) {
    const nx = r.p.x + dx;
    const ny = r.p.y + dy;
    if (nx < 0 || ny < 0 || nx >= GW || ny >= GH) continue;
    const d = dist[idx(nx, ny)]!;
    if (d >= 0 && d < bestD && !monAt(r, nx, ny)) {
      bestD = d;
      pickDir = [dx, dy];
    }
  }
  if (pickDir) step(pickDir[0], pickDir[1]);
}

// ---- Input ----
let downAt: [number, number] | null = null;
/** Pending long press on a bar button, and whether its tooltip came up (the release then does nothing). */
let pressTimer = 0;
let tipHeld = false;
/** The bar button a touch press started on, and whether the finger then left it: letting go does nothing. */
let pressTip: Tip | null = null;
let pressSlid = false;
const HOLD_MS = 380;

function asTip(t: Hit): Tip | null {
  return t && (t.k === "ability" || t.k === "item" || t.k === "wait") ? t : null;
}

function sameTip(a: Tip | null, b: Tip | null): boolean {
  return a === b || (!!a && !!b && a.k === b.k && (a.k !== "item" || a.i === (b as { i: number }).i));
}

function setTip(t: Tip | null): void {
  if (sameTip(t, ui.tip)) return;
  ui.tip = t;
  kick();
}

function dropHold(): void {
  clearTimeout(pressTimer);
  pressTimer = 0;
  if (tipHeld) {
    tipHeld = false;
    setTip(null);
  }
}

pointer(sh.canvas, {
  down: (x, y, e) => {
    downAt = [x, y];
    pressSlid = false;
    pressTip = null;
    dropHold();
    if (e.pointerType === "mouse" || !run || panelOpen(sh)) return;
    const t = asTip(hitTest(run, x, y));
    if (!t) return;
    pressTip = t;
    pressTimer = window.setTimeout(() => {
      pressTimer = 0;
      if (!run || panelOpen(sh)) return;
      tipHeld = true;
      buzz(12);
      setTip(t);
    }, HOLD_MS);
  },
  move: (x, y, e) => {
    if (!run) return;
    if (tipHeld) {
      // Sliding the held finger along the bar reads the next button.
      const t = asTip(hitTest(run, x, y));
      if (t) setTip(t);
      return;
    }
    // A drifting finger is no long press, but it is still a tap while it stays on the button.
    if (pressTimer && downAt && Math.hypot(x - downAt[0], y - downAt[1]) > 12) {
      clearTimeout(pressTimer);
      pressTimer = 0;
    }
    // Leaving the button cancels both the tap and the pending tooltip.
    if (pressTip && !sameTip(asTip(hitTest(run, x, y)), pressTip)) {
      pressSlid = true;
      clearTimeout(pressTimer);
      pressTimer = 0;
    }
    if (e.pointerType !== "mouse") return;
    const h = hitTest(run, x, y);
    const next: [number, number] | null = h && h.k === "tile" ? [h.x, h.y] : null;
    if (next?.[0] !== ui.hover?.[0] || next?.[1] !== ui.hover?.[1]) {
      ui.hover = next;
      kick();
    }
    setTip(asTip(h));
  },
  cancel: () => {
    downAt = null;
    pressTip = null;
    dropHold();
  },
  up: (x, y) => {
    const start = downAt;
    downAt = null;
    clearTimeout(pressTimer);
    pressTimer = 0;
    // A long press only reads the button; letting go must not use it, nor letting go off the button.
    const r0 = run;
    if (pressTip && r0 && !sameTip(asTip(hitTest(r0, x, y)), pressTip)) pressSlid = true;
    pressTip = null;
    if (tipHeld || pressSlid) {
      pressSlid = false;
      dropHold();
      return;
    }
    const r = run;
    if (!start || !r || !canAct()) return;
    const dx = x - start[0];
    const dy = y - start[1];
    if (Math.hypot(dx, dy) > Math.max(22, L.T * 0.4) && start[1] > L.hudH && start[1] < L.barY - 4) {
      if (Math.abs(dx) > Math.abs(dy)) step(Math.sign(dx), 0);
      else step(0, Math.sign(dy));
      return;
    }
    const t = hitTest(r, start[0], start[1]);
    if (!t) return;
    if (t.k === "hud") buildPanel(sh, r, () => { hidePanel(sh); kick(); });
    else if (t.k === "wait") doAct({ t: "wait" });
    else if (t.k === "ability") ability();
    else if (t.k === "item") useItem(t.i);
    else {
      const ddx = t.x - r.p.x;
      const ddy = t.y - r.p.y;
      if (ui.aim) {
        if ((ddx === 0) !== (ddy === 0)) step(Math.sign(ddx), Math.sign(ddy));
        return;
      }
      if (ddx === 0 && ddy === 0) {
        doAct({ t: "wait" });
        return;
      }
      if (Math.abs(ddx) + Math.abs(ddy) === 1) {
        step(ddx, ddy);
        return;
      }
      const m = monAt(r, t.x, t.y);
      if (m && !hidden(m)) {
        ui.info = ui.info === m ? null : m;
        kick();
        return;
      }
      ui.info = null;
      stepToward(t.x, t.y);
    }
  },
});

sh.canvas.addEventListener("pointerleave", (e) => {
  if (e.pointerType !== "mouse" || tipHeld) return;
  ui.hover = null;
  setTip(null);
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

const MOVES: Record<string, [number, number]> = {
  ArrowUp: [0, -1],
  KeyW: [0, -1],
  ArrowDown: [0, 1],
  KeyS: [0, 1],
  ArrowLeft: [-1, 0],
  KeyA: [-1, 0],
  ArrowRight: [1, 0],
  KeyD: [1, 0],
};

window.addEventListener("keydown", (e) => {
  if (!run || !live || e.metaKey || e.ctrlKey || e.altKey) return;
  if (panelOpen(sh)) {
    // The inventory closes with the key that opened it, or Escape, even while its close button has focus.
    const back = sh.panel.querySelector(".dw-inv") ? sh.panel.querySelector<HTMLButtonElement>(".gx-x, .gx-acts button") : null;
    if (back && !e.repeat && (e.code === "KeyI" || e.code === "KeyB" || e.code === "Escape")) {
      e.preventDefault();
      back.click();
    }
    return;
  }
  if (forControl(e)) return;
  const mv = MOVES[e.code];
  if (mv || e.code === "Space") e.preventDefault();
  if (e.repeat && !mv) return;
  if (mv) step(mv[0], mv[1]);
  else if (e.code === "Space" || e.code === "Period") doAct({ t: "wait" });
  else if (e.code === "KeyQ" || e.code === "KeyE") ability();
  else if (e.code === "KeyI" || e.code === "KeyB") buildPanel(sh, run, () => { hidePanel(sh); kick(); });
  else if (/^Digit[1-6]$/.test(e.code)) useItem(Number(e.code.slice(5)) - 1);
});

// ---- Start ----
renderPageBoards(GAME, info.modes);
boot(sh, showMenu);

