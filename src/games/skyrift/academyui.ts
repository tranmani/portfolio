/**
 * Stores Flux and Academy ranks in the journal's lifetime stats (one save, no
 * new storage key), pays Flux at the end of a run and draws the Academy screen.
 */
import { h, showPanel, toast, type Action, type Shell } from "../core/ui";
import { fluxFor, perkOf, TALENTS, type Perk, type Talent, type TalentId } from "./academy";
import { journal } from "./feats";
import type { Carry } from "./world";

const FLUX = "flux";

export const flux = (): number => journal.stat(FLUX);
export const rank = (id: TalentId): number => journal.stat(`ac:${id}`);

/** The ranks a new run takes with it. Rereads storage first, so a purchase in another tab counts. */
export function startPerk(): Perk {
  journal.sync();
  return perkOf(rank);
}

/** Banks a run's Flux once (the Daily pays too, it just flies without upgrades), even if the same save is finished in two tabs; returns what it paid. */
export function payFlux(c: Carry, cleared: number): number {
  const n = fluxFor(c, cleared);
  return n > 0 && journal.payOnce(c.uid ?? 0, FLUX, n) ? n : 0;
}

/** Buys the rank the button showed (`lv`); if another tab changed it, nothing is charged. */
function buy(sh: Shell, t: Talent, lv: number): boolean {
  const cost = t.costs[lv];
  if (cost === undefined) return false;
  const k = `ac:${t.id}`;
  const ok = journal.update((s) => {
    if ((s[k] ?? 0) !== lv || (s[FLUX] ?? 0) < cost) return false;
    s[FLUX] = (s[FLUX] ?? 0) - cost;
    s[k] = lv + 1;
  });
  if (ok) toast(sh, `${t.name} rank ${lv + 1}`, 1600);
  return ok;
}

/** Refunds every rank; null when storage refused the change, so nothing was refunded. */
function refund(): number | null {
  let n = 0;
  const ok = journal.update((s) => {
    for (const t of TALENTS) {
      const lv = s[`ac:${t.id}`] ?? 0;
      for (let i = 0; i < lv; i++) n += t.costs[i] ?? 0;
      s[`ac:${t.id}`] = 0;
    }
    s[FLUX] = (s[FLUX] ?? 0) + n;
  });
  return ok ? n : null;
}

export function academyPanel(sh: Shell, onBack: () => void): void {
  journal.sync();
  const again = () => academyPanel(sh, onBack);
  const have = flux();
  const spent = TALENTS.reduce((n, t) => n + rank(t.id), 0);
  const actions: Action[] = TALENTS.map((t) => {
    const lv = rank(t.id);
    const top = t.costs.length;
    const cost = t.costs[lv];
    return {
      label: `${t.name} ${lv}/${top}`,
      sub: cost === undefined ? `${t.text} · Max rank` : `${t.text} · ${cost} Flux`,
      disabled: cost === undefined || have < cost,
      // A stale offer (bought in another tab) just redraws the panel.
      onClick: () => {
        buy(sh, t, lv);
        again();
      },
    };
  });
  if (spent) {
    actions.push({
      label: "Reset Academy",
      sub: "Refunds every Flux spent",
      onClick: () => {
        const n = refund();
        toast(sh, n == null ? "Could not save the reset. Free some browser storage and try again." : `${n} Flux refunded`, 2000);
        again();
      },
    });
  }
  actions.push({ label: "Back", onClick: onBack });
  showPanel(sh, {
    kicker: "Permanent upgrades",
    title: "Academy",
    body: [h("p", { class: "gx-blurb" }, `${have} Flux. Every run pays Flux for sectors cleared, kills and bosses, more at higher difficulty and in the Endless. Upgrades apply from your next run. The Daily pays Flux too, but everyone flies it without upgrades.`)],
    actions,
  });
}
