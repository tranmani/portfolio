/**
 * Stores Soul Shards, talent ranks and bought classes in the journal's lifetime
 * stats (one save, no new storage key), and draws the Talents screen.
 */
import { h, showPanel, toast, type Action, type Shell } from "../core/ui";
import { KITS } from "./content";
import { journal } from "./feats";
import { shardsFor, TALENTS, type Talent } from "./meta";
import type { Run } from "./logic";

const SHARDS = "shards";

export const shards = (): number => journal.stat(SHARDS);
export const rank = (id: string): number => journal.stat(`tal:${id}`);

/** Banks a run's shards once, even if the same save is finished in two tabs; returns what it paid. */
export function payShards(r: Run): number {
  const n = shardsFor(r);
  return journal.payOnce(r.uid ?? 0, SHARDS, n) ? n : 0;
}

/** Buys the rank the button showed (`lv`); if another tab changed it, nothing is charged. */
function buy(sh: Shell, t: Talent, lv: number): boolean {
  const cost = t.costs[lv];
  if (cost === undefined) return false;
  const k = `tal:${t.id}`;
  const ok = journal.update((s) => {
    if ((s[k] ?? 0) !== lv || (s[SHARDS] ?? 0) < cost) return false;
    s[SHARDS] = (s[SHARDS] ?? 0) - cost;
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
      const lv = s[`tal:${t.id}`] ?? 0;
      for (let i = 0; i < lv; i++) n += t.costs[i] ?? 0;
      s[`tal:${t.id}`] = 0;
    }
    s[SHARDS] = (s[SHARDS] ?? 0) + n;
  });
  return ok ? n : null;
}

/** Shard-bought classes: owned, or what they cost. */
export const kitBought = (id: string): boolean => journal.stat(`kit:${id}`) > 0;

export function buyKit(sh: Shell, id: string): boolean {
  const k = KITS.find((x) => x.id === id);
  const cost = k?.cost;
  if (!k || !cost) return false;
  const ok = journal.update((s) => {
    if ((s[`kit:${id}`] ?? 0) > 0 || (s[SHARDS] ?? 0) < cost) return false;
    s[SHARDS] = (s[SHARDS] ?? 0) - cost;
    s[`kit:${id}`] = 1;
  });
  if (ok) toast(sh, `${k.name} class unlocked`, 2000);
  return ok;
}

export function talentPanel(sh: Shell, onBack: () => void): void {
  journal.sync();
  const again = () => talentPanel(sh, onBack);
  const have = shards();
  const spent = TALENTS.reduce((n, t) => n + rank(t.id), 0);
  const actions: Action[] = TALENTS.map((t) => {
    const lv = rank(t.id);
    const top = t.costs.length;
    const cost = t.costs[lv];
    const total = lv ? ` (now ${lv}x)` : "";
    return {
      label: `${t.name} ${lv}/${top}`,
      sub: cost === undefined ? `${t.text}${total} · Max rank` : `${t.text}${total} · ${cost} Shards`,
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
      label: "Reset talents",
      sub: "Refunds every Shard spent on talents",
      onClick: () => {
        const n = refund();
        toast(sh, n == null ? "Could not save the reset. Free some browser storage and try again." : `${n} Shards refunded`, 2000);
        again();
      },
    });
  }
  actions.push({ label: "Back", onClick: onBack });
  showPanel(sh, {
    kicker: "Permanent upgrades",
    title: "Talents",
    body: [h("p", { class: "gx-blurb" }, `${have} Soul Shards. Every run pays Shards for rooms cleared, kills and bosses, more at higher Ascension. Talents do not apply in the Daily.`)],
    actions,
  });
}
