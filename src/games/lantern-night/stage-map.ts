import { h, showPanel, toast, type Action, type Shell } from "../core/ui";
import { chime } from "../core/audio";
import { MAX_MOON } from "./content";
import { NIGHTS } from "./nights";
import { metaRev, storeMeta, type Meta } from "./meta";
import { staleView } from "./workshop-menu";
import { url } from "./art";
import { STAGE_COUNT, SHARD_MOON, chestState, diffLabel, mapNights, nightStars, openChest, readyChests, stageStars, stageTotals, type Loot } from "./stages";

/** Starts a stage: the hero list for that Night, with the difficulty already chosen. */
export type PlayStage = (night: number, moon: number) => void;

/** The Night list's line on the map. */
export function mapLine(meta: Meta): string {
  const t = stageTotals(meta);
  const ready = t.ready ? ` ${t.ready} ${t.ready === 1 ? "chest" : "chests"} to open!` : "";
  return `Stars ${t.stars}/${STAGE_COUNT * 3}. Chests ${t.opened}/${STAGE_COUNT}.${ready}`;
}

const starText = (n: number) => `${"★".repeat(n)}${"☆".repeat(3 - n)}`;

/**
 * Opens chests and saves. When storage refuses the save (full), the chests are
 * closed again and their loot taken back, so a claim never sits half-kept in
 * memory and blocks the next ordinary save. Null when nothing was opened or kept.
 */
function claim(sh: Shell, meta: Meta, list: [number, number][]): Loot | null {
  const before = { embers: meta.embers, shards: meta.depth.shards, chests: [...meta.depth.chests] };
  const sum: Loot = { gold: 0, shards: 0 };
  for (const [n, m] of list) {
    const loot = openChest(meta, n, m);
    if (!loot) continue;
    sum.gold += loot.gold;
    sum.shards += loot.shards;
  }
  if (!sum.gold) return null;
  if (storeMeta(meta)) return sum;
  meta.embers = before.embers;
  meta.depth.shards = before.shards;
  meta.depth.chests = before.chests;
  toast(sh, "Your browser storage is full, so the chest stays shut. Free some space and try again.", 3000);
  return null;
}

/**
 * The stage map: every Night's 11 difficulties as a row of stages, each with
 * its stars and chest. A stage with a ready chest opens it; any other open stage
 * starts it; a stage past the highest difficulty unlocked, or on a locked Night,
 * is shown but cannot be pressed. focus: the stage key to focus after a redraw.
 */
export function stageMapPanel(sh: Shell, meta: Meta, play: PlayStage, back: () => void, focus?: string): void {
  const seen = metaRev();
  const again = (key?: string) => stageMapPanel(sh, meta, play, back, key);
  const open = mapNights(meta);
  const t = stageTotals(meta);
  let toFocus: HTMLButtonElement | null = null;
  const nights = NIGHTS.map((d) => {
    const locked = d.n > open;
    const head = h("h3", { class: "ln-stage-h" }, `Night ${d.n}: ${d.name}`, h("span", null, locked ? "Locked" : `${nightStars(meta.miles, d.n)}/33 ★`));
    if (locked) return h("div", { class: "ln-stage-night" }, head, h("p", { class: "gx-blurb" }, `Win Night ${d.n - 1} to unlock.`));
    const row = h("div", { class: "ln-stages" });
    for (let m = 0; m <= MAX_MOON; m++) {
      const far = m > meta.moon;
      const stars = stageStars(meta.miles, d.n, m);
      const state = chestState(meta, d.n, m);
      const key = `${d.n}:${m}`;
      const ready = state === "ready" && !far;
      const what = far ? "locked" : ready ? `${stars} of 3 stars, chest ready, press to open` : `${stars} of 3 stars${state === "open" ? ", chest opened" : ""}, press to play`;
      // A ready chest says so in words, not only in colour, since opening it and playing the stage differ.
      const b = h(
        "button",
        { type: "button", class: `ln-stage${ready ? " ln-ready" : ""}${state === "open" ? " ln-opened" : ""}`, "aria-label": `Night ${d.n}, ${diffLabel(m)}: ${what}` },
        h("span", { class: "ln-stage-m", "aria-hidden": "true" }, m === 0 ? "N" : String(m)),
        h("span", { class: ready ? "ln-stars ln-chest-tag" : "ln-stars", "aria-hidden": "true" }, far ? "–" : ready ? "Chest" : starText(stars)),
      );
      if (far) b.disabled = true;
      else
        b.onclick = () => {
          if (staleView(sh, meta, seen, () => again(key))) return;
          if (chestState(meta, d.n, m) === "ready") {
            const loot = claim(sh, meta, [[d.n, m]]);
            if (loot) chestPanel(sh, meta, d.n, m, loot, play, back);
          } else play(d.n, m);
        };
      // Focus lands in the grid, not on the footer: the restored stage, else the first ready chest, else the first stage.
      if (!far && (key === focus || (!focus && !toFocus))) toFocus = b;
      row.append(b);
    }
    return h("div", { class: "ln-stage-night" }, head, row);
  });
  const actions: Action[] = [];
  const next = readyChests(meta)[0];
  if (next) actions.push({ label: `Open ${t.ready === 1 ? "the chest" : `all ${t.ready} chests`}`, primary: true, onClick: () => void openAll(sh, meta, seen, play, back) });
  actions.push({ label: "Back", onClick: back });
  showPanel(sh, {
    kicker: "Survival",
    title: "Stage map",
    body: [
      h("p", { class: "gx-blurb" }, "Every Night at every difficulty is a stage. Its stars are its three lanterns. The first win of a stage readies its chest: gold, and shards from difficulty 3 up. Shards buy trinket ranks 4 and 5."),
      h("p", { class: "ln-stage-sum" }, `Stars ${t.stars}/${STAGE_COUNT * 3} · Chests ${t.opened}/${STAGE_COUNT} · Shards ${meta.depth.shards}`),
      ...nights,
    ],
    actions,
  });
  // Focus lands in the grid, not on the footer, so Tab walks the stages. On entry that is the first
  // stage, without scrolling past the heading; after a chest or a run, the stage it came from.
  // On a short screen the first stage may sit below the fold: then the heading keeps the focus.
  const b = toFocus as HTMLButtonElement | null;
  if (b && focus) b.focus();
  else if (b) {
    const r = b.getBoundingClientRect();
    const box = sh.panel.getBoundingClientRect();
    if (r.top >= box.top && r.bottom <= box.bottom) b.focus({ preventScroll: true });
  }
}

/** Opens every ready chest at once and shows the total. */
function openAll(sh: Shell, meta: Meta, seen: number, play: PlayStage, back: () => void): void {
  if (staleView(sh, meta, seen, () => stageMapPanel(sh, meta, play, back))) return;
  const list = readyChests(meta);
  if (!list.length) return toast(sh, "No chests to open.", 1400);
  const sum = claim(sh, meta, list);
  if (!sum) return;
  const only = list.length === 1 ? list[0] : undefined;
  chestPanel(sh, meta, only?.[0] ?? 0, only?.[1] ?? 0, sum, play, back, list.length);
}

/** The opened chest: what it held. count: how many chests were opened together (0 or 1 for one). */
function chestPanel(sh: Shell, meta: Meta, night: number, moon: number, loot: Loot, play: PlayStage, back: () => void, count = 1): void {
  chime(523, 5, 0.07);
  const map = () => stageMapPanel(sh, meta, play, back, night ? `${night}:${moon}` : undefined);
  showPanel(sh, {
    modal: { kind: "loot", cancel: map },
    kicker: "Stage chest",
    title: count > 1 ? `${count} chests opened` : `Night ${night}, ${diffLabel(moon)}`,
    body: [
      h("img", { class: "ln-chest-pop", src: url("chest"), alt: "", width: "96", height: "96" }),
      h("p", { class: "ln-loot", role: "status" }, `+${loot.gold} gold${loot.shards ? ` · +${loot.shards} shards` : ""}`),
      h("p", { class: "gx-blurb" }, `You have ${meta.embers} gold and ${meta.depth.shards} shards.${loot.shards ? " Shards buy trinket ranks 4 and 5." : moon < SHARD_MOON && count === 1 ? " Chests from difficulty 3 up hold shards too." : ""}`),
    ],
    actions: [{ label: "Stage map", primary: true, onClick: map }],
  });
}
