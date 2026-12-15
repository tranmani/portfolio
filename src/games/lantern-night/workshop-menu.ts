import { chime } from "../core/audio";
import { showPanel, toast, h, type Action, type Shell } from "../core/ui";
import { WORKS, workCost } from "./content";
import { gearIcon, url as artUrl } from "./art";
import { metaRev, storeMeta, syncMeta, type Meta } from "./meta";
import { SHADOW_GOLD_PER } from "./shadow";
import { FORKS, FORK_AT, FORK_MAX, forkCost, type Fork, type Path } from "./workshop";

/**
 * The Upgrades panel: the eight plain workshop rows, then the six forked rows
 * (phase 7). A forked row buys its first two ranks straight from the list; the
 * third rank asks for a path, and from then on the row opens its own panel,
 * where the path can be switched for free and the last rank bought.
 */

type Keep = { idx: number; scroll: number };

/**
 * True when another tab changed the profile after this panel was drawn: the
 * panel is redrawn with the new ranks and prices, and nothing is bought, so a
 * stale offer never charges gold or writes an older rank over a newer one.
 */
export function staleView(sh: Shell, meta: Meta, seen: number, redraw: () => void): boolean {
  // The storage event may not have arrived yet: read the stored profile now.
  syncMeta(meta);
  if (seen === metaRev()) return false;
  redraw();
  toast(sh, "Your progress changed in another tab. Here it is now.", 2200);
  return true;
}

/** keep: after a purchase, the bought upgrade stays focused and the list keeps its scroll. */
export function workshopPanel(sh: Shell, meta: Meta, back: () => void, keep?: Keep): void {
  const again = (idx: number) => workshopPanel(sh, meta, back, { idx, scroll: sh.panel.scrollTop });
  const seen = metaRev();
  const actions: Action[] = WORKS.map((wk, idx) => {
    const rank = meta.shop[wk.id] ?? 0;
    const maxed = rank >= wk.max;
    const cost = workCost(rank);
    return {
      label: `${wk.name} ${rank}/${wk.max}`,
      sub: maxed ? `${wk.text}. Done.` : `${wk.text}. Next rank: ${cost} gold`,
      icon: artUrl(wk.icon),
      onClick: () => {
        if (staleView(sh, meta, seen, () => again(idx))) return;
        if (maxed) return toast(sh, "Max rank", 1400);
        if (!pay(sh, meta, cost)) return;
        meta.shop[wk.id] = rank + 1;
        bought(meta);
        again(idx);
      },
    };
  });
  FORKS.forEach((f, i) => {
    const idx = WORKS.length + i;
    const rank = meta.shop[f.id] ?? 0;
    const path = meta.forks[f.id];
    const cost = forkCost(rank);
    let sub: string;
    if (rank < FORK_AT - 1) sub = `${f.text}. Next rank: ${cost} gold`;
    else if (rank === FORK_AT - 1) sub = `${f.text}. Rank 3 picks a path: ${f.a.name} or ${f.b.name}`;
    else sub = `Path: ${f[path ?? "a"].name}, ${f[path ?? "a"].text}.${rank >= FORK_MAX ? " Done." : ` Next rank: ${cost} gold`}`;
    actions.push({
      label: `${f.name} ${rank}/${FORK_MAX}`,
      sub,
      icon: gearIcon(f.icon),
      onClick: () => {
        if (staleView(sh, meta, seen, () => again(idx))) return;
        if (rank >= FORK_AT - 1) {
          // Back from the row's own panel lands where the list was.
          const scroll = sh.panel.scrollTop;
          return forkPanel(sh, meta, f, () => workshopPanel(sh, meta, back, { idx, scroll }));
        }
        if (!pay(sh, meta, cost)) return;
        meta.shop[f.id] = rank + 1;
        bought(meta);
        again(idx);
      },
    });
  });
  actions.push({ label: "Back", primary: true, onClick: back });
  showPanel(sh, {
    kicker: `${meta.embers} gold`,
    title: "Upgrades",
    body: [
      h(
        "p",
        { class: "gx-blurb" },
        `Every run pays 1 gold per 200 score, plus the coins you pick up and any task you finish. Long Shadow pays 1 gold per ${SHADOW_GOLD_PER} damage. Upgrades are permanent. The Daily run ignores them so the leaderboard stays fair.`,
      ),
    ],
    actions,
  });
  if (keep) {
    sh.panel.scrollTop = keep.scroll;
    sh.panel.querySelectorAll<HTMLButtonElement>(".gx-act")[keep.idx]?.focus({ preventScroll: true });
  }
}

/** One forked row: choose or switch its path, and buy its last ranks. */
function forkPanel(sh: Shell, meta: Meta, f: Fork, back: () => void): void {
  const rank = meta.shop[f.id] ?? 0;
  const picked = rank >= FORK_AT;
  const path: Path = meta.forks[f.id] ?? "a";
  const cost = forkCost(rank);
  const again = () => forkPanel(sh, meta, f, back);
  const seen = metaRev();
  const actions: Action[] = [];
  if (!picked) {
    // Rank 3 is bought by choosing its path.
    for (const p of ["a", "b"] as const) {
      actions.push({
        label: `${f[p].name} · ${cost} gold`,
        sub: f[p].text,
        primary: p === "a",
        onClick: () => {
          if (staleView(sh, meta, seen, again)) return;
          if (!pay(sh, meta, cost)) return;
          meta.shop[f.id] = FORK_AT;
          meta.forks[f.id] = p;
          bought(meta);
          again();
        },
      });
    }
  } else {
    for (const p of ["a", "b"] as const) {
      const on = p === path;
      actions.push({
        label: on ? `${f[p].name} (chosen)` : `Switch to ${f[p].name}`,
        sub: on ? `${f[p].text}.` : `${f[p].text}. Switching is free and keeps your ranks.`,
        onClick: () => {
          if (staleView(sh, meta, seen, again)) return;
          if (on) return toast(sh, `${f[p].name} is already chosen`, 1400);
          meta.forks[f.id] = p;
          storeMeta(meta);
          chime(660, 2, 0.05);
          again();
        },
      });
    }
    if (rank < FORK_MAX) {
      actions.unshift({
        label: `Buy rank ${rank + 1} · ${cost} gold`,
        sub: `${f[path].name}: ${f[path].text}`,
        primary: true,
        onClick: () => {
          if (staleView(sh, meta, seen, again)) return;
          if (!pay(sh, meta, cost)) return;
          meta.shop[f.id] = rank + 1;
          bought(meta);
          again();
        },
      });
    }
  }
  actions.push({ label: "Back", primary: picked && rank >= FORK_MAX, onClick: back });
  const span = FORK_MAX - FORK_AT + 1;
  const now = picked
    ? `Rank ${rank}/${FORK_MAX}. Base ${FORK_AT - 1}/${FORK_AT - 1}: ${f.text}. ${f[path].name} ${rank - FORK_AT + 1}/${span}: ${f[path].text}.`
    : `Rank ${rank}/${FORK_MAX}. Pick a path for rank ${FORK_AT}; you can switch it later for free.`;
  showPanel(sh, {
    kicker: `${meta.embers} gold`,
    title: f.name,
    body: [h("p", { class: "gx-blurb" }, now)],
    actions,
  });
}

function pay(sh: Shell, meta: Meta, cost: number): boolean {
  if (meta.embers >= cost) {
    meta.embers -= cost;
    return true;
  }
  toast(sh, `Need ${cost - meta.embers} more gold`, 1600);
  return false;
}

function bought(meta: Meta): void {
  storeMeta(meta);
  chime(784, 3, 0.06);
}
