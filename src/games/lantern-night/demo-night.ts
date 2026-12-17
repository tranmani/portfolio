/**
 * The night behind the title screen: a keeper drifts through the dark and fights by itself.
 * It runs on its own world, never the player's run, and drops every event (chests, feats, sounds).
 */
import { randomSeed, todayKey } from "../core/rng";
import { lv, offers, type KeeperId, type Offer } from "./content";
import { LIMIT_MAX } from "./bonds";
import { starSlots } from "./constellations";
import { rulesFor } from "./rules";
import { draftBanned, newWorld, statsOf, step, withRng, type World } from "./sim";

let heading = Math.random() * Math.PI * 2;
export function demoWorld(keeper: KeeperId, night: number, fit: (w: World) => void): World {
  const w = newWorld("dusk", keeper, 1, randomSeed() || 1, {}, rulesFor("dusk", todayKey()), 1, night);
  fit(w);
  // Give the first wave time to reach the lantern before the menu opens.
  for (let i = 0; i < 360 && demoStep(w, 1 / 60); i++) {}
  return w;
}

/** Plays one frame of the demo night. False when it should start over (the keeper fell, or it ran long). */
export function demoStep(w: World, dt: number): boolean {
  // Wander slowly, step away from foes that come close, and stay near the middle of the field.
  heading += (Math.random() - 0.5) * dt * 1.6;
  let mx = Math.cos(heading) * 0.55 - w.x / 900;
  let my = Math.sin(heading) * 0.55 - w.y / 900;
  for (const e of w.enemies) {
    const dx = w.x - e.x;
    const dy = w.y - e.y;
    const d2 = dx * dx + dy * dy;
    if (d2 > 1 && d2 < 110 * 110) {
      mx += (dx / d2) * 40;
      my += (dy / d2) * 40;
    }
  }
  const m = Math.hypot(mx, my);
  if (m > 0.85) {
    mx = (mx / m) * 0.85;
    my = (my / m) * 0.85;
  }
  step(w, dt, mx, my);
  w.ev = [];
  // Level-ups take the first card; boss choices are skipped.
  for (; w.pending > 0; w.pending--) {
    const o = withRng(w, (r) => offers(r, w.weapons, w.charms, statsOf(w).luck, w.awake, w.limit, draftBanned(w), w.gen, starSlots(w)))[0];
    if (o) take(w, o);
  }
  w.relicOffer = [];
  w.starOffer = [];
  return !w.dead && !w.over && w.t < 150;
}

function take(w: World, o: Offer): void {
  if (o.t === "weapon") w.weapons[o.id] = Math.max(lv(w.weapons, o.id), o.level);
  else if (o.t === "charm") w.charms[o.id] = Math.max(lv(w.charms, o.id), o.level);
  else if (o.t === "limit") w.limit[o.id] = Math.min(LIMIT_MAX, Math.max(lv(w.limit, o.id), o.level));
  else if (o.t === "heal") w.hp = Math.min(statsOf(w).maxHp, w.hp + 40);
}
