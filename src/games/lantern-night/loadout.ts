import { FEATS, type KeeperId, type Levels } from "./content";
import { MASTERY_KEY, progressOf, tierOf } from "./mastery";
import type { Meta } from "./meta";
import { MILE_WIN, NIGHTS } from "./nights";
import { FORKS, pathKey } from "./workshop";
import { PALS, palById, palKey, type Pal, type PalId } from "./pals";
import { SLOTS_MAX, TRINKETS, TRINKET_MAX, trinketById, trinketKey, type Trinket, type TrinketId } from "./trinkets";

/**
 * What a player carries into a run from between runs: the workshop ranks, the
 * forked rows' chosen paths, the worn trinkets and the companion, all in one Levels map. The
 * World keeps that map as w.shop, so a saved run plays on with what it began
 * with, and the Daily passes {} to leave all of it at home.
 */

/** Nights won in a row from the first (a Night counts once it was won in Survival at any moon). */
export function nightsWon(meta: Meta): number {
  const won = (n: number) => (n === 1 && meta.night1) || Object.entries(meta.miles).some(([k, v]) => k.startsWith(`${n}:`) && (v & MILE_WIN) > 0);
  let n = 0;
  while (n < NIGHTS.length && won(n + 1)) n++;
  return n;
}

export function anyDawn(meta: Meta): boolean {
  return meta.night1 || Object.values(meta.dawns).some((n) => (n ?? 0) > 0);
}

export function isUnlocked(meta: Meta, t: Trinket): boolean {
  const u = t.unlock;
  if (!u) return true;
  if ("feat" in u) return meta.feats.includes(u.feat);
  return nightsWon(meta) >= u.night;
}

/** How a locked trinket is won, for the panel. */
export function unlockText(t: Trinket, featName: (id: string) => string): string {
  const u = t.unlock;
  if (!u) return "";
  return "feat" in u ? `Earn the achievement "${featName(u.feat)}" to unlock.` : `Win Night ${u.night} to unlock.`;
}

/** A trinket's rank for this player: 0 while locked, 1 once won, up to 3 bought. */
export function trinketRank(meta: Meta, id: TrinketId): number {
  const t = trinketById(id);
  if (!t || !isUnlocked(meta, t)) return 0;
  return Math.max(1, Math.min(TRINKET_MAX, Math.floor(meta.trk[id] ?? 1)));
}

/** Slots open: one at the start, a second after the first dawn, a third after winning Night 2. */
export function slotsOpen(meta: Meta): number {
  return Math.min(SLOTS_MAX, 1 + (anyDawn(meta) ? 1 : 0) + (nightsWon(meta) >= 2 ? 1 : 0));
}

/** The trinkets worn now: unlocked ones only, at most one per open slot, in the order put on. */
export function wornNow(meta: Meta): TrinketId[] {
  return meta.worn.filter((id) => trinketRank(meta, id) > 0).slice(0, slotsOpen(meta));
}

/** The Levels map a non-Daily run starts with; a keeper's mastery tier comes along when the keeper is named. */
export function loadout(meta: Meta, keeper?: KeeperId): Levels {
  const l: Levels = { ...meta.shop };
  const tier = keeper ? tierOf(progressOf(meta.mxp[keeper] ?? 0).level) : 0;
  if (tier) l[MASTERY_KEY] = tier;
  for (const f of FORKS) if (meta.forks[f.id] === "b") l[pathKey(f.id)] = 1;
  for (const id of wornNow(meta)) l[trinketKey(id)] = trinketRank(meta, id);
  const pal = palNow(meta);
  if (pal) l[palKey(pal)] = 1;
  return l;
}

export const palUnlocked = (meta: Meta, p: Pal) => meta.feats.includes(p.feat);

/** The companion taken into runs now: the chosen one, while it stays won. */
export function palNow(meta: Meta): PalId | null {
  const p = meta.pal ? palById(meta.pal) : undefined;
  return p && palUnlocked(meta, p) ? p.id : null;
}

/** Companions won but not yet seen in the Companion panel. */
export function newPals(meta: Meta): PalId[] {
  return PALS.filter((p) => palUnlocked(meta, p) && !meta.seenP.includes(p.id)).map((p) => p.id);
}

/** One line naming the worn trinkets and their ranks, for the hero list. */
export function wornLine(meta: Meta): string {
  const worn = wornNow(meta);
  const open = slotsOpen(meta);
  if (!worn.length) return `None worn, ${open} ${open === 1 ? "slot" : "slots"} open.`;
  const names = worn.map((id) => `${trinketById(id)!.name} ${trinketRank(meta, id)}/${TRINKET_MAX}`).join(", ");
  return `${names}${worn.length < open ? `, ${open - worn.length} ${open - worn.length === 1 ? "slot" : "slots"} free` : ""}.`;
}

/** Trinkets won but not yet seen in the Trinkets panel, so the menu can say so once. */
export function newTrinkets(meta: Meta): TrinketId[] {
  return TRINKETS.filter((t) => t.unlock && isUnlocked(meta, t) && !meta.seenT.includes(t.id)).map((t) => t.id);
}

/** What an achievement wins: its trinkets and companions, by name, for the toast and the Achievements panel. */
export function featRewards(id: string): string[] {
  const t = TRINKETS.filter((x) => x.unlock && "feat" in x.unlock && x.unlock.feat === id).map((x) => `${x.name} (trinket)`);
  const p = PALS.filter((x) => x.feat === id).map((x) => `${x.name} (companion)`);
  return [...t, ...p];
}

/** The results row for the achievements a run earned, and what they won. A toast can be covered by the next panel or the results. */
export function featFacts(ids: string[]): [string, string][] {
  return ids.length ? [["Achievements", featToast(ids).replace(/^Achievement: /, "")]] : [];
}

/** "Achievement: Lamplight. Won: Lodestone (trinket), Cinder Moth (companion)" */
export function featToast(ids: string[]): string {
  const names = ids.map((id) => FEATS.find((f) => f.id === id)?.name ?? id).join(", ");
  const won = ids.flatMap(featRewards);
  return `Achievement: ${names}${won.length ? `. Won: ${won.join(", ")}` : ""}`;
}
