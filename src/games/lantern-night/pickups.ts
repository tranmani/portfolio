import { CHARMS, WEAPONS, WEAPON_MAX, canAwaken, lv, xpNeed } from "./content";
import { RELICS } from "./bonds";
import { xpBoost } from "./omens";
import { compact } from "../core/canvas";
import { aliveV } from "./grid";
import { K, R, statsOf, withRng, type World } from "./world";
import { flashPowder } from "./combat";

/** What the night drops and the keeper picks up: XP, hearts, magnets, chests and boss relics. */

/**
 * Drops an XP gem. With too many on the ground the value folds into an old gem,
 * unless `here` is set (a reward that must land where it is shown): then the old
 * gem's value moves into the new one instead, so no XP is lost either way.
 */
export function dropGem(w: World, x: number, y: number, v: number, here = false): void {
  if (w.gems.length >= 320) {
    const i = Math.floor(R.next() * w.gems.length);
    const g = w.gems[i]!;
    if (!here) {
      g.v += v;
      return;
    }
    v += g.v;
    w.gems[i] = w.gems[w.gems.length - 1]!;
    w.gems.pop();
  }
  w.gems.push({ x, y, v, pull: false });
}

export function openChest(w: World, big: boolean): void {
  w.chests++;
  const ready = canAwaken(w.weapons, w.charms, w.awake);
  if (ready.length && (big || R.chance(0.25 * K.st.luck))) {
    const id = ready[Math.floor(R.next() * ready.length)]!;
    w.awake.push(id);
    w.ev.push({ t: "awake", id });
    return;
  }
  const n = big ? 3 : R.chance(0.15 * K.st.luck) ? 3 : 1;
  const names: string[] = [];
  for (let i = 0; i < n; i++) {
    const opts: [string, "w" | "c"][] = [];
    for (const x of WEAPONS) if (lv(w.weapons, x.id) > 0 && lv(w.weapons, x.id) < WEAPON_MAX) opts.push([x.id, "w"]);
    for (const x of CHARMS) if (lv(w.charms, x.id) > 0 && lv(w.charms, x.id) < x.max) opts.push([x.id, "c"]);
    if (!opts.length) break;
    const [id, t] = opts[Math.floor(R.next() * opts.length)]!;
    if (t === "w") {
      w.weapons[id] = lv(w.weapons, id) + 1;
      names.push(WEAPONS.find((x) => x.id === id)!.name);
    } else {
      w.charms[id] = lv(w.charms, id) + 1;
      names.push(CHARMS.find((x) => x.id === id)!.name);
      if (id === "heart") w.hp += 20;
    }
  }
  if (!names.length) {
    w.gold += 800;
    w.hp = K.st.maxHp;
    w.ev.push({ t: "chest", text: "Chest: +800 Score, full HP" });
  } else w.ev.push({ t: "chest", text: `Chest: ${names.join(", ")} up` });
  K.st = statsOf(w);
}

/** Offers three relics the run does not have yet. */
export function rollRelics(w: World): void {
  const left = RELICS.map((r) => r.id as string).filter((id) => !w.relics.includes(id));
  if (!left.length) return;
  while (w.relicOffer.length < 3 && left.length) w.relicOffer.push(left.splice(Math.floor(R.next() * left.length), 1)[0]!);
  w.ev.push({ t: "relic" });
}

/** The player picks a relic: apply it, then open any choice still owed. */
export function takeRelic(w: World, id: string): void {
  if (!w.relicOffer.includes(id)) return;
  if (!w.relics.includes(id)) w.relics.push(id);
  w.relicOffer = [];
  if (id === "shell") w.hp += 40;
  if (w.relicDue > 0) {
    w.relicDue--;
    withRng(w, () => rollRelics(w));
  }
}

export function stepPickups(w: World, dt: number): void {
  const mag = 42 * K.st.magnet;
  const mag2 = mag * mag;
  let got = 0;
  for (const g of w.gems) {
    const dx = w.x - g.x;
    const dy = w.y - g.y;
    const d2 = dx * dx + dy * dy;
    if (!g.pull && d2 < mag2) g.pull = true;
    if (g.pull) {
      const d = Math.sqrt(d2) || 1;
      const sp = 260 + Math.max(0, 400 - d);
      g.x += (dx / d) * sp * dt;
      g.y += (dy / d) * sp * dt;
      if (d < 12) {
        got += g.v;
        g.v = 0;
      }
    }
  }
  if (got) {
    compact(w.gems, aliveV);
    w.xp += got * K.st.luck * xpBoost(w);
    w.gold += got;
    while (w.xp >= xpNeed(w.level)) {
      w.xp -= xpNeed(w.level);
      w.level++;
      w.pending++;
      w.ev.push({ t: "level" });
    }
  }
  for (const it of w.items) {
    const d2 = (it.x - w.x) ** 2 + (it.y - w.y) ** 2;
    if (d2 > 22 * 22) continue;
    if (it.k === "heart") {
      w.hp = Math.min(K.st.maxHp, w.hp + 30);
      w.ev.push({ t: "heart" });
    } else if (it.k === "magnet") {
      for (const g of w.gems) g.pull = true;
      w.ev.push({ t: "event", text: "Magnet: all XP collected" });
    } else if (it.k === "bomb") flashPowder(w);
    else openChest(w, it.big);
    it.x = Number.NaN;
  }
  if (w.items.some((it) => Number.isNaN(it.x))) w.items = w.items.filter((it) => !Number.isNaN(it.x));
}
