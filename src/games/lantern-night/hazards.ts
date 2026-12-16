import { DAWN, moonMods } from "./content";
import { ASH, FADE, TOLL } from "./hazard-rules";
import { hit } from "./combat";
import { inArena } from "./bosses";
import { nightDef } from "./nights";
import { R, fx, type Warn, type World } from "./world";

/**
 * The rules of Nights 4 to 6, stepped once per frame from sim.ts. Each draws
 * from the run's seeded stream, so a replay or a reload falls the same way.
 *
 * - Ember Waste: ash falls round the keeper, marked first like a boss's slam.
 *   It hurts the keeper and burns the shadows standing under it.
 * - Tolling Bridge: from 1:00 a bell tolls every 75 seconds, and for 8 seconds
 *   the shadows rush in three times as fast. It waits out a boss fight.
 * - The Dark Throne: the light fails as the night goes on, and each boss
 *   felled gives back part of it, even once it is at its darkest (lightFade
 *   in hazard-rules.ts, read by lightRadius).
 */

export function stepHazards(w: World, dt: number): void {
  const hz = nightDef(w.night).hazard;
  if (hz === "ash") stepAsh(w);
  else if (hz === "toll") stepToll(w, dt);
  else if (hz === "fade") stepFade(w, dt);
}

function stepFade(w: World, dt: number): void {
  // A run that comes in with bosses already felled has had their light back already.
  w.fadeN ??= w.bosses;
  const felled = w.bosses - w.fadeN;
  w.fadeN = w.bosses;
  w.fade = Math.max(0, Math.min(FADE.max, (w.fade ?? 0) + FADE.perSec * dt) - FADE.perBoss * felled);
}

function stepAsh(w: World): void {
  w.hzAt ??= ASH.first;
  if (w.t < w.hzAt || w.dead) return;
  const late = Math.min(1, w.t / DAWN);
  w.hzAt = w.t + (ASH.slow - (ASH.slow - ASH.fast) * late) * (w.arena ? ASH.duel : 1);
  const a = R.next() * Math.PI * 2;
  const d = ASH.near + R.next() * (ASH.far - ASH.near);
  // Inside a boss ring the ash lands inside it too, where the keeper is held.
  const [x, y] = inArena(w, w.x + Math.cos(a) * d, w.y + Math.sin(a) * d, ASH.r * 0.5);
  const dmg = (ASH.dmg0 + (ASH.dmg1 - ASH.dmg0) * late) * moonMods(w.moon).dmg * nightDef(w.night).dmg;
  (w.warns ??= []).push({ k: "circle", x, y, a: 0, len: 0, r: ASH.r, t: ASH.tele, max: ASH.tele, dmg, live: 0, src: -1, burn: true });
}

/** Falling ash lands: embers, and every shadow under it burns. stepWarns hurts the keeper. */
export function ashLands(w: World, wn: Warn): void {
  fx(w, wn.x, wn.y, 12, "#ff9a4a", 160);
  w.ev.push({ t: "ash" });
  for (const e of w.enemies) {
    if (e.boss || e.hp <= 0) continue;
    if ((e.x - wn.x) ** 2 + (e.y - wn.y) ** 2 < (wn.r + e.r) ** 2) hit(w, e, e.max * ASH.burn, 0, wn.x, wn.y, false);
  }
}

function stepToll(w: World, dt: number): void {
  w.hzAt ??= TOLL.first;
  if (w.arena) {
    // A boss fight is a duel: a toll under way stops, and the next one waits for the ring to fall.
    w.toll = 0;
    w.hzAt = Math.max(w.hzAt, w.t + dt);
    return;
  }
  if (w.toll) w.toll = Math.max(0, w.toll - dt);
  if (w.t < w.hzAt || w.dead) return;
  w.hzAt = w.t + TOLL.every;
  w.toll = TOLL.len;
  w.ev.push({ t: "toll" });
}
