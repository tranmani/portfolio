import { BOSS_LEAD, CORE_CAP, SECTOR_TIME, XL, YL, diffMods, isBossSector } from "./content";
import { DEAL_REPAIR, dealScrap, dealState, rewardText } from "./contracts";
import { emit, heal } from "./combat";
import { riftDef } from "./rifts";
import { rollWave, runQueue, sendHunter, updateBullets, updateEnemies, updateObstacles, updatePickups } from "./foes";
import { spawnBoss, updateBoss } from "./boss";
import { fireWeapons, moveShots } from "./weapons";
import { hasMod, type World } from "./world";

/**
 * One fixed step of a sector. Pure: reads w.input, changes w, and leaves
 * events in w.fx for the renderer and the sound to drain.
 */

/** Seconds the gate takes to fly in once a sector is clear. */
const GATE_TIME = 2.2;
/** Seconds to the next wave once the field is clear. */
const PACE = 0.8;

export function odLength(w: World): number {
  return 6 + (hasMod(w, "battery") ? 2 : 0);
}

/** Read through a call so TypeScript does not narrow the phase across mutations. */
const over = (w: World): boolean => w.phase === "dead";

const LATE = [moveShots, updateBullets, updateObstacles, updatePickups];

export function step(w: World, dt: number): void {
  if (w.phase === "dead" || w.phase === "done") return;
  w.t += dt;
  w.run.time += dt;
  move(w, dt);
  w.inv = Math.max(0, w.inv - dt);
  w.calm += dt;
  if (w.calm > 3 && w.shield < w.st.shieldMax) w.shield = Math.min(w.st.shieldMax, w.shield + w.st.shieldMax * 0.15 * dt);
  if (w.comboT > 0) {
    w.comboT -= dt;
    if (w.comboT <= 0) w.combo = 0;
  }
  if (w.odT > 0) {
    w.odT -= dt;
    w.bullets.length = 0;
  } else if (w.input.od && w.od >= 100) {
    w.od = 0;
    w.odT = odLength(w);
    w.bullets.length = 0;
    w.lasers.length = 0;
    emit(w, { k: "od" });
  }
  w.input.od = false;

  director(w);
  if (w.phase === "fly" || w.phase === "clear") watchDeal(w);
  runQueue(w);
  updateEnemies(w, dt);
  if (over(w)) return;
  updateBoss(w, dt);
  if (over(w)) return;
  if (w.phase === "fly" || w.phase === "clear") fireWeapons(w, dt);
  // Each stage can kill the ship; nothing after a fatal hit runs on that tick.
  for (const f of LATE) {
    if (over(w)) return;
    f(w, dt);
  }
  // The clear is settled last, so a hit on this same tick still counts.
  if (w.phase === "gate" && w.t - w.gateT > GATE_TIME) finish(w);
}

function move(w: World, dt: number): void {
  const sp = w.st.speed;
  const i = w.input;
  let vx = i.dx * sp;
  let vy = i.dy * sp;
  if (!Number.isNaN(i.tx)) {
    // A drag moves the ship toward the finger's mark fast, but not instantly: it banks and feels like flight.
    const dx = i.tx - w.x;
    const dy = i.ty - w.y;
    const d = Math.hypot(dx, dy);
    const max = sp * 2.2;
    const v = Math.min(max, d * 14);
    vx = d > 1e-4 ? (dx / d) * v : 0;
    vy = d > 1e-4 ? (dy / d) * v : 0;
  }
  const k = Math.min(1, dt * 18);
  w.vx += (vx - w.vx) * k;
  w.vy += (vy - w.vy) * k;
  w.x = Math.max(-XL, Math.min(XL, w.x + w.vx * dt));
  w.y = Math.max(-YL, Math.min(YL, w.y + w.vy * dt));
}

/** Sector flow: waves until time runs out (or the boss falls), then a short clear, then the gate. */
function director(w: World): void {
  const boss = isBossSector(w.sector);
  if (w.phase === "fly") {
    if (boss) {
      if (w.t < BOSS_LEAD && w.t >= w.nextWave) rollWave(w);
      if (w.t >= BOSS_LEAD && !w.boss && !w.bossDue) {
        w.bossDue = true;
        spawnBoss(w);
      }
      if (w.boss && w.boss.hp <= 0) beginClear(w);
    } else {
      if (w.t >= w.nextWave && w.t < SECTOR_TIME - 3) rollWave(w);
      // The pace follows the guns: once the field is clear, the next wave comes at once.
      // Not in the Daily, where every attempt must meet the same seeded wave schedule.
      else if (w.mode !== "daily" && w.nextWave - w.t > pace(w) && w.t < SECTOR_TIME - 3 && calm(w)) w.nextWave = w.t + pace(w);
      // Hunting Ground: elite Brutes join at 35% and 70% of the sector.
      const hunt = riftDef(w.rift).hunters;
      if (w.hunted < hunt && w.t >= SECTOR_TIME * (0.35 + 0.35 * w.hunted)) {
        w.hunted++;
        sendHunter(w);
      }
      if (w.t >= SECTOR_TIME) beginClear(w);
    }
  } else if (w.phase === "clear") {
    const quiet = !w.enemies.some((e) => e.hp > 0 && e.z < 90) && !w.bullets.length && !w.lasers.length && !w.pickups.length;
    if (quiet || w.t - w.gateT > 6) {
      // Combat ends at the gate: what is still in the air is gone and the ship cannot be hit, so the contract settles now.
      w.phase = "gate";
      w.gateT = w.t;
      w.pickups.length = 0;
      w.bullets.length = 0;
      w.lasers.length = 0;
      w.shots.length = 0;
      w.obstacles.length = 0;
      // A gunship still on its way out at the gate has escaped; it can no longer be caught.
      for (const e of w.enemies) if (e.fled && e.hp > 0) {
        w.tally.escaped++;
        e.fled = false;
      }
      settleDeal(w);
    }
  }
}

/** Delay before the next wave once the field is clear; the route's wave speed still applies. */
const pace = (w: World): number => PACE * riftDef(w.rift).gap;

/** Nothing hostile is left or on its way. */
function calm(w: World): boolean {
  return !w.queue.length && !w.enemies.some((e) => e.hp > 0 && e.phase !== "out") && !w.obstacles.some((o) => !o.done);
}

/** Tells the HUD when the contract is met or lost during the sector. */
function watchDeal(w: World): void {
  const s = dealState(w);
  if (s !== "on" && s !== w.dealSaid) {
    w.dealSaid = s;
    emit(w, { k: "deal", ok: s === "met" });
  }
}

/** The contract settles at the gate, after the last shot of the sector: elite cores are capped, and a met contract pays. */
function settleDeal(w: World): void {
  const ok = dealState(w, true) === "met";
  const was = w.dealSaid;
  w.dealSaid = ok ? "met" : "lost";
  w.cores = Math.min(CORE_CAP, w.cores);
  if (!ok) {
    if (was !== "lost") emit(w, { k: "deal", ok: false });
    return;
  }
  emit(w, { k: "deal", ok: true, paid: rewardText(w.deal, w.sector) });
  if (w.deal.reward === "pick") w.cores++;
  else if (w.deal.reward === "scrap") w.scrap += dealScrap(w.sector);
  else heal(w, w.st.maxHp * DEAL_REPAIR);
}

function beginClear(w: World): void {
  w.phase = "clear";
  w.gateT = w.t;
  w.queue.length = 0;
  // Everything on screen leaves; scrap still in the air is pulled in at once.
  for (const e of w.enemies) {
    if (e.phase !== "in" || e.z > 60) {
      // A gunship still holding its post when the sector ends gets away too.
      if (e.phase === "hold" && e.hp > 0 && !e.minion) e.fled = true;
      e.phase = "out";
    }
  }
  for (const p of w.pickups) p.z = Math.min(p.z, 10);
}

function finish(w: World): void {
  w.phase = "done";
  if (!w.hurt) w.run.clean++;
  w.score += 500 * w.sector * (w.hurt ? 1 : 2) * diffMods(w.diff).pay * (w.odT > 0 ? 2 : 1) * w.st.scoreMul;
}

export function gateProgress(w: World): number {
  return w.phase === "gate" ? Math.min(1, (w.t - w.gateT) / GATE_TIME) : 0;
}

/** 0..1 through the sector, for the HUD bar. */
export function sectorProgress(w: World): number {
  if (isBossSector(w.sector)) {
    if (!w.boss) return Math.min(1, w.t / BOSS_LEAD) * 0.2;
    return 0.2 + 0.8 * (1 - Math.max(0, w.boss.hp) / w.boss.max);
  }
  return Math.min(1, w.t / SECTOR_TIME);
}
