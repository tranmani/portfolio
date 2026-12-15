import { compact } from "../core/canvas";
import { lv, type WeaponId } from "./content";
import { near, nearest, aliveLife, aliveT } from "./grid";
import { K, R, fx, weaponNow, type Patch, type Shot, type World } from "./world";
import { hit, hurt } from "./combat";
import { drought } from "./weekly";
import { POOL_HOLD, chargedSpark, fireArsenal, starPool, stepSeals, templeBell } from "./arsenal";

/** Every weapon firing, and everything it leaves in flight: shots, rings, falling stars and ember patches. */

export function fire(w: World, id: WeaponId, dt: number): void {
  const level = lv(w.weapons, id);
  if (!level) return;
  const awake = w.awake.includes(id);
  const s = weaponNow(w, id, K.st);
  if (id === "seal") {
    stepSeals(w, s, dt);
    return;
  }
  if (id === "thorns") {
    w.thornA += s.speed * dt;
    for (let i = 0; i < s.count; i++) {
      const a = w.thornA + (i / s.count) * Math.PI * 2;
      const x = w.x + Math.cos(a) * s.area;
      const y = w.y + Math.sin(a) * s.area;
      near(w, x, y, 9, (e) => {
        if (e.thorn > 0) return;
        e.thorn = s.cd;
        hit(w, e, s.dmg, 10, w.x, w.y);
        if (K.bp.briar) e.mark = 3;
      });
    }
    return;
  }
  const cd = (w.cds[id] ?? 0) - dt;
  if (cd > 0) {
    w.cds[id] = cd;
    return;
  }
  w.cds[id] = cd + s.cd;
  switch (id) {
    case "flare": {
      w.rings.push({ k: "flare", x: w.x, y: w.y, r: s.area * 0.4, max: s.area, spd: s.area * 5, dmg: 0, knock: 0, hits: [], life: 1 });
      const kindle = K.bp.kindle ?? 0;
      let n = 0;
      near(w, w.x, w.y, s.area, (e) => {
        n++;
        hit(w, e, s.dmg, s.knock);
        if (kindle) {
          e.burn = 3;
          e.bd = Math.max(e.bd ?? 0, s.dmg * 0.3 * kindle);
        }
      });
      if (K.bp.moths) flies(w, w.x, w.y, Math.min(3, Math.floor(n / 4)) * K.bp.moths);
      // Under Drought nothing heals over time, so Sunrise heals only when its pulse hits.
      if (awake && (n > 0 || !drought(w))) w.hp = Math.min(K.st.maxHp, w.hp + 1);
      break;
    }
    case "arrows": {
      const taken: number[] = [];
      for (let i = 0; i < s.count; i++) {
        const t = nearest(w, w.x, w.y, 420, taken);
        let a: number;
        if (t) {
          taken.push(t.id);
          a = Math.atan2(t.y - w.y, t.x - w.x);
        } else a = Math.atan2(w.fy0, w.fx0) + (i - (s.count - 1) / 2) * 0.2;
        shoot(w, "arrow", a, s.speed, s.dmg, s.dur, s.pierce, 4);
      }
      if (awake) for (let i = 0; i < 8; i++) shoot(w, "arrow", (i / 8) * Math.PI * 2 + w.t, s.speed, s.dmg, s.dur, s.pierce, 4);
      break;
    }
    case "bell": {
      for (let i = 0; i < s.count; i++) {
        w.rings.push({ k: "bell", x: w.x, y: w.y, r: -i * 60, max: s.area, spd: s.speed, dmg: s.dmg, knock: s.knock, hits: [], life: 1 });
      }
      bellWave(w, w.x, w.y);
      break;
    }
    case "fireflies": {
      for (let i = 0; i < s.count; i++) {
        const a = R.next() * Math.PI * 2;
        const sh = shoot(w, "fly", a, s.speed, s.dmg, s.dur, 0, 4);
        const t = nearest(w, w.x + Math.cos(a) * 80, w.y + Math.sin(a) * 80, 380);
        sh.tgt = t ? t.id : -1;
      }
      break;
    }
    case "comet": {
      const pool = w.enemies.filter((e) => e.hp > 0 && Math.abs(e.x - w.x) < w.viewR * 0.8 && Math.abs(e.y - w.y) < w.viewR * 0.9);
      for (let i = 0; i < s.count; i++) {
        const e = pool.length ? pool[Math.floor(R.next() * pool.length)]! : null;
        const x = e ? e.x : w.x + (R.next() - 0.5) * 300;
        const y = e ? e.y : w.y + (R.next() - 0.5) * 300;
        w.strikes.push({ x, y, r: s.area, dmg: s.dmg, t: 0.4 + i * 0.08 });
      }
      break;
    }
    case "kite": {
      const base = Math.atan2(w.fy0, w.fx0);
      const n = awake ? s.count + 4 : s.count;
      for (let i = 0; i < n; i++) {
        const a = awake ? base + (i / n) * Math.PI * 2 : base + (i - (n - 1) / 2) * 0.35;
        shoot(w, "kite", a, s.speed, s.dmg, 1.3 * K.st.dur, 99, s.area);
      }
      break;
    }
    case "embers": {
      w.patches.push({ x: w.x + (R.next() - 0.5) * 6, y: w.y + (R.next() - 0.5) * 6, r: s.area, dmg: s.dmg, life: s.dur, tick: 0 });
      capPatches(w, "em", 140);
      break;
    }
    case "storm":
    case "beam":
    case "pool":
      fireArsenal(w, id, s, awake);
      break;
  }
}

/**
 * Bond fireflies: homing shots with the Firefly Jar's numbers, from a point.
 * The shot cap guards the automatic procs; a skill cast (force) always gets its swarm.
 */
export function flies(w: World, x: number, y: number, n: number, force = false): void {
  if (n <= 0 || (!force && w.shots.length > 400)) return;
  const f = weaponNow(w, "fireflies", K.st);
  for (let i = 0; i < n; i++) {
    const sh = shoot(w, "fly", R.next() * Math.PI * 2, f.speed, f.dmg, f.dur, 0, 4);
    sh.x = x;
    sh.y = y;
    if (force) sh.skill = true;
  }
}

export function shoot(w: World, k: Shot["k"], a: number, speed: number, dmg: number, life: number, pierce: number, r: number, x = w.x, y = w.y): Shot {
  const s: Shot = { k, x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, dmg, life, pierce, r, tgt: -1, back: false, hits: [] };
  w.shots.push(s);
  return s;
}

export function stepShots(w: World, dt: number): void {
  for (const s of w.shots) {
    s.life -= dt;
    if (s.k === "fly") {
      let t = s.tgt >= 0 ? w.enemies.find((e) => e.id === s.tgt && e.hp > 0) : undefined;
      if (!t) {
        const n = nearest(w, s.x, s.y, 300);
        s.tgt = n ? n.id : -1;
        t = n ?? undefined;
      }
      if (t) {
        const sp = Math.hypot(s.vx, s.vy);
        const a = Math.atan2(s.vy, s.vx);
        const want = Math.atan2(t.y - s.y, t.x - s.x);
        let da = want - a;
        while (da > Math.PI) da -= Math.PI * 2;
        while (da < -Math.PI) da += Math.PI * 2;
        const na = a + Math.max(-6 * dt, Math.min(6 * dt, da));
        s.vx = Math.cos(na) * sp;
        s.vy = Math.sin(na) * sp;
      }
    }
    if (s.k === "kite") {
      if (!s.back && s.life < 0.75 * K.st.dur) {
        s.back = true;
        s.hits = [];
      }
      if (s.back) {
        // A boomerang always comes home: it homes on the player, a little faster than they can
        // run, and only ends when caught (or after a long safety cap if the player outruns it).
        const dx = w.x - s.x;
        const dy = w.y - s.y;
        const d = Math.hypot(dx, dy) || 1;
        const sp = Math.max(Math.hypot(s.vx, s.vy), 105 * K.st.speed * 1.4, 200);
        s.vx += ((dx / d) * sp - s.vx) * Math.min(1, dt * 7);
        s.vy += ((dy / d) * sp - s.vy) * Math.min(1, dt * 7);
        s.ret = (s.ret ?? 0) + dt;
        if (s.ret < 4) s.life = Math.max(s.life, 0.25);
        if (d < 16) s.life = 0;
      }
      if (K.bp.firekite && (s.tr = (s.tr ?? 0) - dt) <= 0) {
        s.tr = 0.15;
        const em = weaponNow(w, "embers", K.st);
        w.patches.push({ x: s.x, y: s.y, r: em.area * 0.6, dmg: em.dmg * 0.5 * K.bp.firekite, life: 1.2, tick: 0, kt: true });
        capPatches(w, "kt", 60);
      }
    }
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    if (s.k === "orb") {
      // An orb with no damage was cleared by its boss's death this tick.
      if (s.dmg > 0 && (s.x - w.x) ** 2 + (s.y - w.y) ** 2 < (s.r + 9) ** 2) {
        hurt(w, s.dmg, null);
        s.life = 0;
      }
      continue;
    }
    if (s.life <= 0) continue;
    near(w, s.x, s.y, s.r, (e) => {
      if (s.life <= 0 || s.hits.includes(e.id)) return;
      s.hits.push(e.id);
      const marked = s.k === "arrow" && e.mark ? 1 + (K.bp.briar ?? 0) : 1;
      hit(w, e, s.dmg * marked, s.k === "kite" ? 8 : 4, s.x - s.vx, s.y - s.vy);
      if (s.k === "fly") {
        s.life = 0;
        if (K.bp.charged) chargedSpark(w, e);
        if (w.awake.includes("fireflies")) {
          w.rings.push({ k: "boom", x: s.x, y: s.y, r: 4, max: 34, spd: 200, dmg: 0, knock: 0, hits: [], life: 1 });
          near(w, s.x, s.y, 34, (o) => hit(w, o, s.dmg * 0.6, 6, s.x, s.y));
        }
      } else if (s.k === "arrow") {
        if (s.pierce-- <= 0) s.life = 0;
        if (K.bp.starfall && w.strikes.length < 40 && R.chance(0.1 * K.bp.starfall)) {
          const c = weaponNow(w, "comet", K.st);
          w.strikes.push({ x: e.x, y: e.y, r: c.area, dmg: c.dmg, t: 0.35 });
        }
      }
    });
  }
  compact(w.shots, aliveLife);
}

type PatchKind = "em" | "kt" | "pl";

/** Ember Trail, Fire Kite trail or Moon Pool: each has its own budget, so one never evicts another. */
function kindOf(p: Patch): PatchKind {
  return p.pl ? "pl" : p.kt ? "kt" : "em";
}

/** Drops the oldest patch of one kind once that kind is over its budget. */
export function capPatches(w: World, kind: PatchKind, max: number): void {
  let n = 0;
  for (const p of w.patches) if (kindOf(p) === kind) n++;
  if (n <= max) return;
  const i = w.patches.findIndex((p) => kindOf(p) === kind);
  if (i >= 0) w.patches.splice(i, 1);
}

/** Resonance, Gale Bell and Temple Bell fire on every Bell wave. */
export function bellWave(w: World, x: number, y: number): void {
  if (K.bp.resonance) w.reso = 2;
  if (K.bp.temple) templeBell(w);
  if (K.bp.gale) {
    const k = weaponNow(w, "kite", K.st);
    const n = 4 * K.bp.gale;
    for (let i = 0; i < n; i++) shoot(w, "kite", (i / n) * Math.PI * 2 + w.t, k.speed, k.dmg, 1.3 * K.st.dur, 99, k.area, x, y);
  }
}

export function stepRings(w: World, dt: number): void {
  for (const r of w.rings) {
    const before = r.r;
    r.r += r.spd * dt;
    // Delayed Bell waves wake the Bell bonds as they leave the keeper.
    if (r.k === "bell" && before < 0 && r.r >= 0) bellWave(w, r.x, r.y);
    if ((r.k === "bell" || (r.k === "skill" && r.dmg > 0)) && r.r > 0) {
      // A skill wave stops at its stated reach; it never hits past it on its last step.
      const reach = r.k === "skill" ? Math.min(r.r, r.max) : r.r;
      near(w, r.x, r.y, reach, (e) => {
        if (r.hits.includes(e.id)) return;
        const d = Math.hypot(e.x - r.x, e.y - r.y);
        if (d + e.r < Math.max(0, before) - 4) return;
        r.hits.push(e.id);
        hit(w, e, r.dmg, r.knock, r.x, r.y);
        // Cathedral Bell: every hit heals, capped per wave so a dense crowd is not full HP.
        if (r.k === "bell" && w.awake.includes("bell") && r.hits.length <= 8) w.hp = Math.min(K.st.maxHp, w.hp + 1);
      });
    }
    if (r.r >= r.max) r.life = 0;
  }
  compact(w.rings, aliveLife);
  for (const s of w.strikes) {
    s.t -= dt;
    if (s.t <= 0) {
      near(w, s.x, s.y, s.r, (e) => hit(w, e, s.dmg, 12, s.x, s.y));
      w.rings.push({ k: "boom", x: s.x, y: s.y, r: 4, max: s.r, spd: s.r * 6, dmg: 0, knock: 0, hits: [], life: 1 });
      fx(w, s.x, s.y, 8, "#ffb36b", 120);
      if (K.bp.swarmstar) flies(w, s.x, s.y, 2 * K.bp.swarmstar);
      if (K.bp.starpool) starPool(w, s.x, s.y);
    }
  }
  compact(w.strikes, aliveT);
}

export function stepGround(w: World, dt: number): void {
  for (const p of w.patches) {
    p.life -= dt;
    p.tick -= dt;
    // A Moon Pool slows on contact, every step, so nothing slips through between burns.
    if (p.pl) near(w, p.x, p.y, p.r, (e) => (e.slow = Math.max(e.slow ?? 0, POOL_HOLD)));
    if (p.tick <= 0) {
      p.tick = 0.4;
      near(w, p.x, p.y, p.r, (e) => hit(w, e, p.dmg));
    }
  }
  compact(w.patches, aliveLife);
}
