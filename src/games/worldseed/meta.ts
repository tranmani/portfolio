/**
 * Permanent progress kept in the journal's lifetime stats (one save, no new
 * storage key): Starlight, Observatory levels, Seed Vault cards and the
 * highest Bloom level open. Also the two shop screens that spend Starlight.
 */
import { h, showPanel, toast, type Action, type Shell } from "../core/ui";
import { CARDS, MAX_BLOOM, OBSERVATORY, cardDef, starlightFor, type CardId, type ObsDef, type ObsId } from "./content";
import { journal } from "./feats";
import { cardIcon } from "./icons";

const STAR = "starlight";

export const starlight = (): number => journal.stat(STAR);
export const obsLevel = (id: ObsId): number => journal.stat(`obs:${id}`);
export const vaultOpen = (id: CardId): boolean => cardDef(id).vault === 0 || journal.stat(`vault:${id}`) > 0;
export const bloomOpen = (): number => Math.min(MAX_BLOOM, journal.stat("bloomOpen"));

/** Observatory levels for a new voyage. Rereads storage first, so a purchase in another tab counts. */
export function obsNow(): Partial<Record<ObsId, number>> {
  journal.sync();
  const out: Partial<Record<ObsId, number>> = {};
  for (const o of OBSERVATORY) {
    const lv = obsLevel(o.id);
    if (lv) out[o.id] = lv;
  }
  return out;
}

/** Seed Vault cards open now (cards that cost Starlight). */
export function vaultNow(): CardId[] {
  return CARDS.filter((c) => c.vault > 0 && vaultOpen(c.id)).map((c) => c.id);
}

/** Every vault card: the Daily plays with the full vault so everyone has the same pool. */
export const fullVault = (): CardId[] => CARDS.filter((c) => c.vault > 0).map((c) => c.id);

/**
 * Pays a voyage's Starlight once, even if the same save is finished in two tabs.
 * Every Daily attempt shares one seed, so a Daily pays only what beats the day's best payout.
 */
export function payStarlight(uid: number, bloomed: number, won: boolean, bloomLv: number, daily: boolean): number {
  const n = starlightFor(bloomed, won, bloomLv, daily);
  if (n <= 0) return 0;
  if (!daily) return journal.payOnce(uid, STAR, n) ? n : 0;
  let paid = 0;
  const ok = journal.update((s) => {
    // Yesterday's Daily can still be finished today, so the last three days each keep their own record.
    let slot = [0, 1, 2].find((k) => s[`dailySeed${k}`] === uid);
    if (slot === undefined) {
      slot = (s.dailyNext ?? 0) % 3;
      s.dailyNext = slot + 1;
      s[`dailySeed${slot}`] = uid;
      s[`dailyPaid${slot}`] = 0;
    }
    const prev = s[`dailyPaid${slot}`] ?? 0;
    if (n <= prev) return false;
    s[`dailyPaid${slot}`] = n;
    s[STAR] = (s[STAR] ?? 0) + n - prev;
    paid = n - prev;
  });
  return ok ? paid : 0;
}

/** A win at the top open Bloom level opens the next one. Returns the new top, or 0. */
export function openNextBloom(lv: number): number {
  if (lv < bloomOpen() || lv >= MAX_BLOOM) return 0;
  journal.max("bloomOpen", lv + 1);
  return bloomOpen();
}

function buyObs(sh: Shell, o: ObsDef, lv: number): boolean {
  const cost = o.costs[lv];
  if (cost === undefined) return false;
  const k = `obs:${o.id}`;
  const ok = journal.update((s) => {
    if ((s[k] ?? 0) !== lv || (s[STAR] ?? 0) < cost) return false;
    s[STAR] = (s[STAR] ?? 0) - cost;
    s[k] = lv + 1;
  });
  if (ok) toast(sh, `${o.name} ${o.costs.length > 1 ? `level ${lv + 1}` : "built"}`, 1600);
  return ok;
}

function buyCard(sh: Shell, id: CardId): boolean {
  const cost = cardDef(id).vault;
  const k = `vault:${id}`;
  const ok = journal.update((s) => {
    if ((s[k] ?? 0) > 0 || (s[STAR] ?? 0) < cost) return false;
    s[STAR] = (s[STAR] ?? 0) - cost;
    s[k] = 1;
  });
  if (ok) toast(sh, `${cardDef(id).name} added to the Seed Vault`, 1800);
  return ok;
}

const blurb = (text: string) => h("p", { class: "gx-blurb" }, text);

export function observatoryPanel(sh: Shell, onBack: () => void): void {
  journal.sync();
  const again = () => observatoryPanel(sh, onBack);
  const have = starlight();
  const actions: Action[] = OBSERVATORY.map((o) => {
    const lv = obsLevel(o.id);
    const cost = o.costs[lv];
    const top = o.costs.length;
    return {
      label: top > 1 ? `${o.name} ${lv}/${top}` : `${o.name}${lv ? " ✓" : ""}`,
      sub: cost === undefined ? `${o.text} · Built` : `${o.text} · ${cost} Starlight`,
      disabled: cost === undefined || have < cost,
      onClick: () => {
        buyObs(sh, o, lv);
        again();
      },
    };
  });
  actions.push({ label: "Back", onClick: onBack });
  showPanel(sh, {
    kicker: `${have} Starlight`,
    title: "Observatory",
    body: [blurb("Permanent upgrades for every voyage but the Daily. Every voyage pays Starlight for the worlds it blooms, more at higher Bloom levels, and a bonus for a win.")],
    actions,
  });
}

export function vaultPanel(sh: Shell, onBack: () => void): void {
  journal.sync();
  const again = () => vaultPanel(sh, onBack);
  const have = starlight();
  const actions: Action[] = CARDS.filter((c) => c.vault > 0).map((c) => {
    const open = vaultOpen(c.id);
    return {
      label: `${c.name}${open ? " ✓" : ""}`,
      sub: open ? `${c.text} · In the vault` : `${c.text} · ${c.vault} Starlight`,
      icon: cardIcon(c.id, false),
      disabled: open || have < c.vault,
      onClick: () => {
        buyCard(sh, c.id);
        again();
      },
    };
  });
  actions.push({ label: "Back", onClick: onBack });
  showPanel(sh, {
    kicker: `${have} Starlight`,
    title: "Seed Vault",
    body: [blurb("Seeds in the vault can turn up as rewards and in Waystation shops on every voyage after you open them.")],
    actions,
  });
}
