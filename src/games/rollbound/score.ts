/**
 * How the dice showing now score: every hand they can make, its damage with
 * the charms and faces applied, and the best of them. Split from logic.ts.
 */
import { HANDS, charmById, handById, modInfo, type HandId } from "./content";
import { faceOf, has, type Fight, type Run } from "./logic";

/** One special that changed this attack: a charm, a die face, a potion or the foe's rule. */
export interface Boost {
  name: string;
  /** What it did, e.g. "+2 Multiplier". */
  effect: string;
  color: string;
}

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
  /** Every special that changed this attack, in the order it applied. */
  boosts: Boost[];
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

/** A charm as a special: its shop name and colour with what it did. */
function charmBoost(id: string, effect: string): Boost {
  const ch = charmById(id);
  return { name: ch?.name ?? id, effect, color: ch?.color ?? "#fff" };
}

/** A die face as a special, e.g. "Rune Face x2". */
function faceBoost(m: "rune" | "crit" | "wild", n: number, effect: string): Boost {
  const info = modInfo(m);
  return { name: n > 1 ? `${info.name} x${n}` : info.name, effect, color: info.color };
}

const NONE: Boost[] = [];

/**
 * Damage of one hand before crit. Losing hands stay numeric; the specials list
 * (out) is only built when label is set, for the winning hand.
 */
/** The Skill Book level a hand scores at: an enraged Fog blanks it. */
export function handLevel(r: Run, hand: HandId): number {
  const foe = r.fight?.foe;
  return foe && foe.rule === "fog" && foe.phase === 2 ? 0 : (r.tomes[hand] ?? 0);
}

function price(r: Run, f: Fight, c: Cand, vals: number[], fog: boolean, label = false): Score {
  const h = handById(c.hand);
  const lv = handLevel(r, c.hand);
  const used = c.idx.map((i) => vals[i]!);
  let base = h.base + lv * h.stepBase + used.reduce((a, b) => a + b, 0);
  let mult = h.mult + lv * h.stepMult;
  let forced = f.keen;
  const out: Boost[] | null = label ? [] : null;
  let runes = 0;
  let critFaces = 0;
  for (const i of c.idx) {
    const m = fog ? undefined : faceOf(r, i).mod;
    if (m === "rune") runes++;
    if (m === "crit") critFaces++;
  }
  mult += runes;
  if (critFaces) forced = true;
  if (out) {
    if (runes) out.push(faceBoost("rune", runes, `+${runes} Multiplier`));
    if (critFaces) out.push(faceBoost("crit", critFaces, "sure Crit"));
    // A Wild face that counts as another number is what made this hand.
    // Wilds get sorted values in die order, so two Wilds may only swap their printed
    // numbers: only values no Wild printed count as a change.
    const wilds = fog ? [] : c.idx.filter((i) => faceOf(r, i).mod === "wild");
    const printed = wilds.map((i) => faceOf(r, i).n);
    const as: number[] = [];
    for (const i of wilds) {
      const k = printed.indexOf(vals[i]!);
      if (k >= 0) printed.splice(k, 1);
      else as.push(vals[i]!);
    }
    if (as.length) out.push(faceBoost("wild", as.length, `as ${as.join(", ")}`));
    if (f.keen) out.push({ name: "Keen Oil", effect: "sure Crit", color: "#ef5b6b" });
  }
  let sixes = 0;
  let ones = 0;
  let odd = true;
  let even = true;
  for (const v of used) {
    if (v === 6) sixes++;
    if (v === 1) ones++;
    if (v % 2 === 1) even = false;
    else odd = false;
  }
  if (has(r, "loaded") && sixes) {
    base += 3 * sixes;
    out?.push(charmBoost("loaded", `+${3 * sixes} Base`));
  }
  if (has(r, "snake") && ones) {
    mult += ones;
    out?.push(charmBoost("snake", `+${ones} Multiplier`));
  }
  if (has(r, "odd") && odd) {
    mult += 2;
    out?.push(charmBoost("odd", "+2 Multiplier"));
  }
  if (has(r, "even") && even) {
    mult += 2;
    out?.push(charmBoost("even", "+2 Multiplier"));
  }
  if (has(r, "twins") && (c.hand === "pair" || c.hand === "two")) {
    mult += 1.5;
    out?.push(charmBoost("twins", "+1.5 Multiplier"));
  }
  if (has(r, "eye") && MANY.includes(c.hand)) {
    base += 10;
    out?.push(charmBoost("eye", "+10 Base"));
  }
  const gold = has(r, "midas") ? Math.min(10, Math.floor(r.gold / 10)) : 0;
  if (gold) {
    base += gold;
    out?.push(charmBoost("midas", `+${gold} Base`));
  }
  const rage = has(r, "berserk") ? Math.floor((r.max - r.hp) / 10) : 0;
  if (rage) {
    mult += rage;
    out?.push(charmBoost("berserk", `+${rage} Multiplier`));
  }
  let x = 1;
  const boost = (id: string, k: number): void => {
    x *= k;
    out?.push(charmBoost(id, k >= 2 ? `${+k.toFixed(2)}x DMG` : `+${Math.round((k - 1) * 100)}% DMG`));
  };
  if (has(r, "glass")) boost("glass", 1.4);
  if (has(r, "stand") && r.hp < r.max * 0.3) boost("stand", 1.5);
  if (has(r, "edge") && STRAIGHT.includes(c.hand)) boost("edge", 1.5);
  if (has(r, "under") && c.hand === "high") boost("under", 3);
  if (has(r, "patience") && f.rerolls > 0) boost("patience", 1 + 0.2 * f.rerolls);
  if (has(r, "frost") && (f.foe.chill || (!fog && r.dice.some((_, i) => faceOf(r, i).mod === "ice")))) boost("frost", 1.25);
  if (has(r, "gambit") && f.strikes === 0) boost("gambit", 2);
  if (has(r, "hunter") && (f.foe.elite || f.foe.rule)) boost("hunter", 1.25);
  const mirrored = c.hand === "pair" || c.hand === "two" || (f.foe.phase === 2 && c.hand === "three");
  if (f.foe.rule === "mirror" && mirrored) {
    x *= 0.5;
    out?.push({ name: "Mirror", effect: "-50% DMG", color: "#ff8a8a" });
  }
  const crit = Math.min(1, r.crit + (has(r, "whet") ? 0.1 : 0));
  if (out) {
    if (has(r, "echo")) out.push(charmBoost("echo", "15% Double Hit"));
    // Whetstone only counts when the attack is not a sure Crit already.
    if (has(r, "whet") && !forced && crit > r.crit) out.push(charmBoost("whet", "+10% Crit"));
  }
  return { hand: c.hand, dice: c.idx, values: vals, base, mult, x, dmg: Math.round(base * mult * x), crit, forced, boosts: out ?? NONE };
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
  let win: { c: Cand; vals: number[] } | null = null;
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
        if (!best || d > 1e-9 || (Math.abs(d) <= 1e-9 && HANDS.findIndex((h) => h.id === s.hand) > HANDS.findIndex((h) => h.id === best!.hand))) {
          best = s;
          win = { c, vals };
        }
      }
    }
  }
  return win ? price(r, f, win.c, win.vals, fog, true) : null;
}
