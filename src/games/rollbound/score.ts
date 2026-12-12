/**
 * How the dice showing now score: every hand they can make, its damage with
 * the charms and faces applied, and the best of them. Split from logic.ts.
 */
import { HANDS, handById, type HandId } from "./content";
import { faceOf, has, type Fight, type Run } from "./logic";

export interface Score {
  hand: HandId;
  /** Die indexes that make the hand. */
  dice: number[];
  /** Values the dice count as, wilds resolved. */
  values: number[];
  base: number;
  mult: number;
  /** Product of the percentage boosts. */
  x: number;
  dmg: number;
  crit: number;
  forced: boolean;
}

interface Cand {
  hand: HandId;
  idx: number[];
}

/**
 * Every hand the numbers can make. When several dice share a number, the
 * enchanted ones come first, so a Rune or Crit face is always the one used.
 */
function candidates(vals: number[], pref: number[]): Cand[] {
  const at: number[][] = [[], [], [], [], [], [], []];
  vals.forEach((v, i) => at[v]!.push(i));
  for (const a of at) a.sort((x, y) => pref[y]! - pref[x]! || x - y);
  const out: Cand[] = [];
  let hi = 0;
  vals.forEach((v, i) => {
    if (v > vals[hi]! || (v === vals[hi]! && pref[i]! > pref[hi]!)) hi = i;
  });
  out.push({ hand: "high", idx: [hi] });
  for (let v = 1; v <= 6; v++) {
    const a = at[v]!;
    if (a.length >= 2) out.push({ hand: "pair", idx: a.slice(0, 2) });
    if (a.length >= 3) out.push({ hand: "three", idx: a.slice(0, 3) });
    if (a.length >= 4) out.push({ hand: "four", idx: a.slice(0, 4) });
    if (a.length >= 5) out.push({ hand: "five", idx: a.slice(0, 5) });
    for (let w = 1; w <= 6; w++) {
      if (w === v) continue;
      const b = at[w]!;
      if (w > v && a.length >= 2 && b.length >= 2) out.push({ hand: "two", idx: [...a.slice(0, 2), ...b.slice(0, 2)] });
      if (a.length >= 3 && b.length >= 2) out.push({ hand: "full", idx: [...a.slice(0, 3), ...b.slice(0, 2)] });
    }
  }
  for (let s = 1; s <= 3; s++) if ([0, 1, 2, 3].every((k) => at[s + k]!.length)) out.push({ hand: "small", idx: [0, 1, 2, 3].map((k) => at[s + k]![0]!) });
  for (let s = 1; s <= 2; s++) if ([0, 1, 2, 3, 4].every((k) => at[s + k]!.length)) out.push({ hand: "large", idx: [0, 1, 2, 3, 4].map((k) => at[s + k]![0]!) });
  return out;
}

const STRAIGHT: HandId[] = ["small", "large"];
const MANY: HandId[] = ["three", "full", "four", "five"];

/** Damage of one hand before crit. */
function price(r: Run, f: Fight, c: Cand, vals: number[], fog: boolean): Score {
  const h = handById(c.hand);
  const lv = r.tomes[c.hand] ?? 0;
  const used = c.idx.map((i) => vals[i]!);
  let base = h.base + lv * h.stepBase + used.reduce((a, b) => a + b, 0);
  let mult = h.mult + lv * h.stepMult;
  let forced = f.keen;
  for (const i of c.idx) {
    const m = fog ? undefined : faceOf(r, i).mod;
    if (m === "rune") mult += 1;
    if (m === "crit") forced = true;
  }
  if (has(r, "loaded")) base += 3 * used.filter((v) => v === 6).length;
  if (has(r, "odd") && used.every((v) => v % 2 === 1)) mult += 2;
  if (has(r, "even") && used.every((v) => v % 2 === 0)) mult += 2;
  if (has(r, "twins") && (c.hand === "pair" || c.hand === "two")) mult += 1.5;
  if (has(r, "eye") && MANY.includes(c.hand)) base += 10;
  if (has(r, "midas")) base += Math.min(10, Math.floor(r.gold / 10));
  if (has(r, "berserk")) mult += Math.floor((r.max - r.hp) / 10);
  let x = 1;
  if (has(r, "glass")) x *= 1.4;
  if (has(r, "stand") && r.hp < r.max * 0.3) x *= 1.5;
  if (has(r, "edge") && STRAIGHT.includes(c.hand)) x *= 1.5;
  if (has(r, "under") && c.hand === "high") x *= 3;
  if (has(r, "patience")) x *= 1 + 0.2 * f.rerolls;
  if (has(r, "frost") && (f.foe.chill || (!fog && r.dice.some((_, i) => faceOf(r, i).mod === "ice")))) x *= 1.25;
  if (has(r, "gambit") && f.strikes === 0) x *= 2;
  if (f.foe.rule === "mirror" && (c.hand === "pair" || c.hand === "two")) x *= 0.5;
  const crit = Math.min(1, r.crit + (has(r, "whet") ? 0.1 : 0));
  return { hand: c.hand, dice: c.idx, values: vals, base, mult, x, dmg: Math.round(base * mult * x), crit, forced };
}

/** Every way to give k wilds values 1 to 6, ignoring order (wilds are alike). */
function wildSets(k: number, from = 1): number[][] {
  if (k === 0) return [[]];
  const out: number[][] = [];
  for (let v = from; v <= 6; v++) for (const rest of wildSets(k - 1, v)) out.push([v, ...rest]);
  return out;
}

/** The best hand the dice showing now make. */
export function bestScore(r: Run): Score | null {
  const f = r.fight;
  if (!f) return null;
  const fog = f.foe.rule === "fog";
  const faces = r.dice.map((_, i) => faceOf(r, i));
  const wild = fog ? [] : faces.flatMap((fc, i) => (fc.mod === "wild" ? [i] : []));
  // Dice that share a number: Rune faces go first. Each hand is also tried with one
  // unused Crit face swapped in for a die of the same number, since one Crit is enough.
  const pref = faces.map((fc) => (fog || !fc.mod ? 0 : fc.mod === "rune" ? 3 : fc.mod === "crit" ? 2 : 1));
  const crits = fog ? [] : faces.flatMap((fc, i) => (fc.mod === "crit" ? [i] : []));
  // Rank by expected damage, so a guaranteed crit counts double.
  const worth = (s: Score) => s.dmg * (s.forced ? 2 : 1 + s.crit);
  let best: Score | null = null;
  for (const set of wildSets(wild.length)) {
    const vals = faces.map((fc) => fc.n);
    wild.forEach((i, k) => (vals[i] = set[k]!));
    for (const c0 of candidates(vals, pref)) {
      const tries = [c0];
      if (!c0.idx.some((i) => crits.includes(i)))
        for (const u of crits)
          for (let k = 0; k < c0.idx.length; k++)
            if (!c0.idx.includes(u) && vals[c0.idx[k]!] === vals[u]) tries.push({ hand: c0.hand, idx: c0.idx.map((j, n) => (n === k ? u : j)) });
      for (const c of tries) {
        const s = price(r, f, c, vals, fog);
        const d = best ? worth(s) - worth(best) : 1;
        if (!best || d > 1e-9 || (Math.abs(d) <= 1e-9 && HANDS.findIndex((h) => h.id === s.hand) > HANDS.findIndex((h) => h.id === best!.hand))) best = s;
      }
    }
  }
  return best;
}
