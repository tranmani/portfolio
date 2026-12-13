/**
 * Turns Rollbound's rule events into motion, numbers and sparks on the
 * fight screen. Kept apart from draw.ts so neither file grows past a screenful
 * of concerns.
 */
import { POTIONS, handById, isHit } from "./content";
import type { Ev, Run } from "./logic";
import { A, HERO_SWING, IMPACT, L, dieRect, fx, scoringNow, startRoll } from "./draw";
import { banner, calm, claw, later, orb, slash, speedLines } from "./vfx";

/** Plays an event's sound and haptics; called when its hit lands on screen. */
export type Beat = (e: Ev) => void;
const quiet: Beat = () => {};

/** Screen shake, skipped for players who asked for reduced motion. */
const shake = (n: number): void => {
  if (!calm()) fx.kick(n);
};

/** HP to show once an event has played: f for the foe, h for the hero, mid for an Echo's first impact. */
type Mark = { f?: number; h?: number; mid?: number };
const marks = new WeakMap<Ev, Mark>();

/**
 * Holds the HP bars at their values from before the turn, and works out what
 * each bar shows once each event lands. Starting from the real HP and clamping
 * at every step keeps overkill, lethal hits and capped heals exact.
 */
export function owe(ev: Ev[], foe0: number, foeMax: number, hero0: number, heroMax: number): void {
  let f = foe0;
  let h = hero0;
  const down = (v: number, n: number): number => Math.max(0, v - n);
  for (const e of ev) {
    if (e.t === "strike") {
      const mid = down(f, e.n - e.second);
      f = down(mid, e.second);
      marks.set(e, { f, mid });
    } else if (e.t === "thorns" || (e.t === "burn" && e.who === "f" && e.tick)) {
      f = down(f, e.n);
      marks.set(e, { f });
    } else if (e.t === "kill") {
      f = 0;
      marks.set(e, { f });
    } else if (e.t === "heal" && e.who === "f") {
      f = Math.min(foeMax, f + e.n);
      marks.set(e, { f });
    } else if (e.t === "heal") {
      h = Math.min(heroMax, h + e.n);
      marks.set(e, { h });
    } else if (e.t === "bounty") {
      // The bounty raises max HP and heals by the same amount; heroMax already counts the raise.
      h = Math.min(heroMax, h + e.hp);
      marks.set(e, { h });
    } else if (e.t === "hurt" || (e.t === "burn" && e.who === "p")) {
      h = down(h, e.n);
      marks.set(e, { h });
    }
  }
  A.foeShow = foe0;
  A.heroShow = hero0;
  A.ragePending = ev.some((e) => e.t === "rage");
  if (ev.some((e) => e.t === "kill")) A.stage = true;
}

/** Moves the bars to what this event leaves; each mark only touches the side it hits. */
function pay(e: Ev, first = false): void {
  const m = marks.get(e);
  if (!m) return;
  const f = first ? m.mid : m.f;
  if (f !== undefined && A.foeShow !== null) A.foeShow = f;
  if (m.h !== undefined && A.heroShow !== null) A.heroShow = m.h;
}

/** Centres a hero-side label but keeps it inside the canvas on narrow layouts. */
function heroLabelX(x: number, label: string, size: number): number {
  const half = label.length * size * 0.3 + 6;
  return Math.max(half, Math.min(L.w - half, x));
}

const heroHead = (): [number, number] => [L.heroX, L.foeY - L.heroR * 2.1];
export const heroChest = (): [number, number] => [L.heroX, L.foeY - L.heroR * 1.2];
const foeChest = (): [number, number] => [L.foeX, L.foeY - L.foeR * 1.1];

/**
 * Turns rule events into motion, numbers and sparks. A strike plays as a
 * swing that lands a beat later; anything it causes (burn, kill, gold) waits
 * for the impact, and each enemy hit lands in turn.
 */
export function feed(r: Run, ev: Ev[], play: Beat = quiet, start = 0): number {
  let d = start;
  for (const e of ev) {
    if (e.t === "roll") {
      // The roll starts now (so no tap can slip in), but tumbles until the hits have landed.
      // A new turn throws every die; a reroll leaves locked dice where they are.
      startRoll(r.dice.map((_, i) => (!e.fresh && r.fight?.held[i] ? 0 : 0.56 + i * 0.06)), d, r.fight?.held);
      A.shown = r.dice.map(() => 0);
      // The rattle plays when the dice leave the hand, not while hits still land.
      if (d > 0) later(d, () => play(e));
      else play(e);
      continue;
    }
    if (d > 0) later(d, () => one(r, e, play));
    else one(r, e, play);
    // An Echo's second hit lands 0.16 s after the first; leave a tick of margin so a kill never beats it.
    if (e.t === "strike") d += IMPACT + (e.echo ? 0.22 : 0.04);
    else if (e.t === "hurt") d += 0.18;
    else if (e.t === "foe" && !isHit(e.kind)) d += 0.12;
  }
  return d;
}

function one(r: Run, e: Ev, play: Beat): void {
  const [fx0, fy] = foeChest();
  const [hx, hy] = heroHead();
  const [cx, cy] = heroChest();
  const R = L.foeR;
  // Strikes and enemy hits sound and cost HP at impact; everything else lands now.
  if (e.t !== "strike" && e.t !== "hurt") {
    play(e);
    pay(e);
  }
  if (e.t === "strike") {
    A.heroAtk = HERO_SWING;
    A.strikeGlow = 0.6;
    for (const [k, i] of scoringNow.entries()) {
      const [x, y, s] = dieRect(i, r.dice.length);
      orb(x + s / 2, y + s / 2, fx0, fy, e.crit ? "#ffd75a" : "#9fe8ff", k * 0.025, Math.max(5, s * 0.12), IMPACT - k * 0.02);
    }
    const h = handById(e.hand);
    const lv = e.lv;
    banner(h.name.toUpperCase(), L.sceneTop + 30, "#fff6dc", Math.min(26, L.w * 0.065), lv ? `Lv ${lv + 1}` : "", 0.85);
    later(IMPACT, () => {
      play(e);
      pay(e, true);
      A.hit = 0.35;
      const big = e.crit || e.n >= 60;
      shake(Math.min(16, 4 + e.n / 25 + (e.crit ? 5 : 0)));
      fx.stop(e.crit ? 0.11 : big ? 0.07 : 0.04);
      slash(fx0, fy, R * 0.95, e.crit ? "#ffd75a" : "#bfe9ff", -0.5);
      const first = e.n - e.second;
      const label = first > 0 ? `${first}` : "BLOCKED";
      fx.text(fx0, fy - R * 0.5, label, e.n > 0 && e.crit ? "#ffd75a" : e.n > 0 ? "#fff6dc" : "#8cc8ff", e.crit ? 36 : 28, 1);
      fx.burst(fx0, fy, e.crit ? 34 : 18, e.crit ? "#ffd75a" : "#ffffff", { speed: 240, kind: 2, size: 4 });
      fx.ring(fx0, fy, e.crit ? "#ffd75a" : "#fff6dc", R * 1.5, 0.35, 4);
      if (e.crit) {
        speedLines(fx0, fy, "#ffe9a8");
        banner("CRITICAL!", L.sceneTop + 74, "#ffd75a", Math.min(36, L.w * 0.09), "", 0.8);
      }
      if (e.echo)
        later(0.16, () => {
          A.hit = 0.3;
          pay(e);
          slash(fx0, fy + R * 0.1, R * 0.85, "#c9a6ff", 0.7);
          fx.text(fx0 - R * 0.3, fy - R * 0.2, `${e.second}`, "#d8c0ff", e.crit ? 30 : 24, 1);
          fx.text(fx0 + R * 0.6, fy - R * 0.1, "DOUBLE HIT", "#d8c0ff", 15, 0.9);
          fx.burst(fx0, fy, 12, "#c9a6ff", { speed: 180, kind: 2 });
        });
    });
  } else if (e.t === "burn") {
    if (e.who === "f") {
      fx.text(fx0 + R * 0.8, fy, e.tick ? `Burn -${e.n}` : `+${e.n} Burn`, "#ff9a5a", 15, 0.9);
      fx.burst(fx0, fy + R * 0.4, 12, "#f07a3c", { speed: 90, grav: -160, kind: 1 });
    } else {
      fx.text(heroLabelX(hx, `Burn -${e.n}`, 16), hy - 12, `Burn -${e.n}`, "#ff9a5a", 16, 0.9);
      fx.burst(cx, cy, 12, "#f07a3c", { speed: 90, grav: -160, kind: 1 });
    }
  } else if (e.t === "gold") {
    fx.text(L.cx, L.diceY - 8, `+${e.n} Gold`, "#f4c542", 16, 0.9);
    fx.burst(fx0, fy, 10, "#f4c542", { speed: 160, grav: 300, kind: 2, size: 3 });
  } else if (e.t === "armor") {
    fx.text(cx + L.heroR, cy - 10, `+${e.n} Armor`, "#8cc8ff", 15, 0.9);
    fx.ring(cx, cy, "#8cc8ff", L.heroR * 1.5, 0.4, 3);
  } else if (e.t === "heal") {
    if (e.who === "p") {
      fx.text(heroLabelX(hx, `+${e.n} HP`, 17), hy - 12, `+${e.n} HP`, "#8fe08f", 17, 0.9);
      fx.burst(cx, cy + L.heroR * 0.5, 14, "#8fe08f", { speed: 60, grav: -140, kind: 1 });
    } else {
      fx.text(fx0 - R, fy, `+${e.n} HP`, "#8fe08f", 16, 0.9);
      fx.burst(fx0, fy, 10, "#8fe08f", { speed: 60, grav: -140, kind: 1 });
    }
  } else if (e.t === "chill") {
    fx.burst(fx0, fy, 16, "#bff3ff", { speed: 130, kind: 2 });
    fx.ring(fx0, fy, "#bff3ff", R * 1.3, 0.4, 3);
    fx.text(fx0 - R * 0.9, fy - 20, "FROZEN", "#bff3ff", 15, 0.9);
  } else if (e.t === "hurt") {
    // Retaliation lands without a foe lunge: the foe took no action.
    if (!e.back) A.lunge = A.swing = 0.3;
    later(e.back ? 0.04 : 0.12, () => {
      play(e);
      pay(e);
      if (e.n > 0) {
        A.hurt = 0.35;
        shake(6 + e.n / 4);
        fx.stop(e.n >= 20 ? 0.06 : 0.03);
        if (e.back) fx.burst(cx, cy - L.heroR * 0.4, 10, "#a6d86a", { speed: 120, kind: 2 });
        else claw(cx, cy, L.heroR * 1.1, "#ff5a6a");
        fx.text(heroLabelX(hx, `-${e.n}`, 24), hy - 8, `-${e.n}`, "#ff6a6a", 24, 0.9);
        fx.burst(cx, cy, 12, "#ff6a6a", { speed: 170, kind: 2 });
      }
      if (e.blocked > 0) {
        fx.text(heroLabelX(hx + L.heroR * 1.2, `Blocked ${e.blocked}`, 14), hy + 14, `Blocked ${e.blocked}`, "#8cc8ff", 14, 0.9);
        fx.ring(cx, cy, "#8cc8ff", L.heroR * 1.3, 0.3, 3);
      }
    });
  } else if (e.t === "thorns") {
    slash(fx0, fy + R * 0.2, R * 0.6, "#a6d86a", 0.4);
    fx.text(fx0 + R, fy + 16, `Thorns ${e.n}`, "#a6d86a", 14, 0.8);
  } else if (e.t === "steal") {
    orb(cx, cy, fx0, fy, "#f4c542", 0, 7, 0.3);
    fx.text(heroLabelX(hx, `-${e.n} Gold`, 16), hy - 30, `-${e.n} Gold`, "#f4c542", 16, 1);
  } else if (e.t === "foe" && !isHit(e.kind)) {
    A.lunge = 0.2;
    if (e.kind === "guard") {
      fx.ring(fx0, fy, "#8cc8ff", R * 1.4, 0.45, 4);
      fx.text(fx0, fy - R * 1.1, `+${e.n} Shield`, "#bfe2ff", 16, 0.9);
    } else if (e.kind === "buff") {
      fx.burst(fx0, fy + R * 0.6, 16, "#f0a24b", { speed: 80, grav: -200, kind: 1 });
      fx.text(fx0, fy - R * 1.1, "ATK UP", "#ffc58a", 16, 0.9);
    } else if (e.kind === "jinx") {
      orb(fx0, fy, L.cx, L.diceY, "#c58cf0", 0, 8, 0.3);
      fx.text(L.cx, L.previewY - 10, "Debuff: -1 Reroll", "#e2c2ff", 15, 1);
    } else if (e.kind === "burn") {
      orb(fx0, fy, cx, cy, "#f07a3c", 0, 9, 0.28);
      later(0.28, () => fx.burst(cx, cy, 14, "#f07a3c", { speed: 110, grav: -150, kind: 1 }));
      fx.text(heroLabelX(hx, "Burn on you", 15), hy - 12, "Burn on you", "#ffb08a", 15, 0.9);
    } else if (e.kind === "heal") fx.burst(fx0, fy, 10, "#8fe08f", { speed: 60, grav: -140, kind: 1 });
  } else if (e.t === "kill") {
    A.die = 0.01;
    shake(e.boss ? 14 : 8);
    fx.stop(e.boss ? 0.12 : 0.06);
    fx.burst(fx0, fy, e.boss ? 60 : 32, r.fight?.foe.color ?? "#fff", { speed: 260, kind: 2, size: 5 });
    fx.burst(fx0, fy, e.boss ? 30 : 14, "#fff6dc", { speed: 120, grav: -60, kind: 1 });
    fx.ring(fx0, fy, "#fff6dc", R * 2.4, 0.6, 5);
    if (e.boss) banner("BOSS SLAIN", L.sceneTop + 74, "#ffd75a", Math.min(34, L.w * 0.085), "", 1.2);
  } else if (e.t === "dead") {
    A.heroDie = 0.01;
    fx.burst(cx, cy, 20, "#ef5b6b", { speed: 120, kind: 2 });
  } else if (e.t === "rage") {
    A.ragePending = false;
    shake(12);
    fx.stop(0.1);
    fx.ring(fx0, fy, "#ff3a1c", R * 2.6, 0.7, 6);
    fx.burst(fx0, fy, 34, "#ff5a3c", { speed: 220, grav: -120, kind: 1 });
    banner("ENRAGED", L.sceneTop + 74, "#ff6a4a", Math.min(34, L.w * 0.085), "New attacks, harsher passive", 1.4);
  } else if (e.t === "bounty") {
    fx.burst(cx, cy, 22, "#f4c542", { speed: 140, grav: -160, kind: 1 });
    fx.text(heroLabelX(hx, `+${e.hp} max HP`, 15), hy - 30, `+${e.hp} max HP`, "#8fe08f", 15, 1.1);
    banner("BOUNTY MET", L.sceneTop + 118, "#f4c542", Math.min(28, L.w * 0.07), `+${e.gold} gold`, 1.3);
  } else if (e.t === "potion") {
    const p = POTIONS.find((x) => x.id === e.id);
    if (p) {
      fx.text(heroLabelX(hx, p.name, 16), hy - 12, p.name, p.color, 16, 0.9);
      fx.ring(cx, cy, p.color, L.heroR * 1.4, 0.4, 4);
      fx.burst(cx, cy, 14, p.color, { speed: 70, grav: -150, kind: 1 });
    }
  }
}

