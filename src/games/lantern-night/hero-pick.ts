import { artImg } from "../core/canvas";
import { h } from "../core/ui";
import { keeperArt, url as artUrl, weaponIcon } from "./art";
import { KEEPERS, stats, weaponById, type Keeper, type KeeperId } from "./content";
import { DEFAULT_FLAME, wornFlame } from "./looks";
import { MASTERY_MAX, progressOf } from "./mastery";
import type { Meta } from "./meta";
import { SKILL_MAX, skillLevel, skillOf, winsToNext } from "./skill-data";

/**
 * Choosing a hero (gap plan 7b): one keeper at a time as a large card (portrait in their
 * worn flame, mastery level, starting weapon and skill as pictures, the perk in one line),
 * with the exact numbers folded under Details, and a row of portraits to switch keepers.
 * Picking a portrait only changes the card; the panel's Play button starts the run.
 */
export interface PickOpts {
  /** The Daily and the Weekly: every skill plays at level 1. */
  shared: boolean;
  /** The Weekly's Drought edict, which stops a keeper's own Regen too. */
  drought: boolean;
  chosen: KeeperId;
  onPick: (k: KeeperId) => void;
}

const levelOf = (meta: Meta, k: KeeperId) => progressOf(meta.mxp[k] ?? 0);

function portrait(k: Keeper, cls: string): HTMLImageElement {
  return artImg(h("img", { class: cls, alt: "", width: "184", height: "256", decoding: "async" }), keeperArt(k.id));
}

function card(meta: Meta, k: Keeper, o: PickOpts): HTMLElement {
  const p = levelOf(meta, k.id);
  const flame = wornFlame(meta, k.id);
  const glow = flame.id === DEFAULT_FLAME ? k.color : flame.color;
  const sk = skillOf(k.id);
  const wins = meta.dawns[k.id] ?? 0;
  const lv = o.shared ? 1 : skillLevel(wins);
  const w = weaponById(k.start);
  const face = portrait(k, "ln-pick-face");
  if (p.level >= MASTERY_MAX) face.classList.add("ln-master");
  const perk = o.drought && stats(k.id, {}).regen > 0 ? `${k.perk} (off this week: Drought)` : k.perk;
  const next = winsToNext(wins);
  const skillNext = o.shared ? "Level 1 in this race, the same for everyone." : lv >= SKILL_MAX ? "Max level." : `${next} more ${next === 1 ? "dawn" : "dawns"} with ${k.name} for level ${lv + 1}.`;
  const kit = (icon: string, what: string, name: string) =>
    h("li", null, artImg(h("img", { alt: "", width: "36", height: "36", decoding: "async" }), icon), h("span", null, h("small", null, what), name));
  return h(
    "section",
    { class: "ln-pick-card", style: `--glow: ${glow}`, "aria-label": `${k.name}, ${k.title}` },
    h("div", { class: "ln-pick-stage" }, face),
    h(
      "div",
      { class: "ln-pick-info" },
      h("h3", { class: "ln-pick-name" }, k.name),
      h("p", { class: "ln-pick-title" }, k.title),
      h("p", { class: "ln-pick-lv" }, p.level >= MASTERY_MAX ? `Level ${MASTERY_MAX}, mastered` : `Level ${p.level}`, flame.id === DEFAULT_FLAME ? "" : h("span", null, ` · ${flame.name}`)),
      p.need ? h("progress", { class: "ln-pick-bar", max: String(p.need), value: String(p.into), "aria-label": `Mastery: ${p.into} of ${p.need} to level ${p.level + 1}` }) : "",
    ),
    h("ul", { class: "ln-pick-kit" }, kit(weaponIcon(k.start), "Weapon", w.name), kit(artUrl(`s-${sk.id}`), "Skill", `${sk.name} ${lv}`)),
    h("p", { class: "ln-pick-perk" }, perk),
    h(
      "details",
      { class: "ln-pick-more" },
      h("summary", null, "Details"),
      h("p", null, h("b", null, `${w.name}. `), w.text),
      h("p", null, h("b", null, `${sk.name}, level ${lv}. `), sk.text(lv), ` ${skillNext}`),
    ),
  );
}

export function heroPicker(meta: Meta, o: PickOpts): HTMLElement {
  let chosen = o.chosen;
  const host = h("div", { class: "ln-pick-host" });
  const chips = KEEPERS.map((k) => {
    const b = h(
      "button",
      { type: "button", class: "ln-pick-chip", "aria-pressed": String(k.id === chosen), "data-keeper": k.id, tabindex: k.id === chosen ? "0" : "-1" },
      portrait(k, "ln-pick-chip-face"),
      h("span", null, k.name),
      h("small", null, `Lv ${levelOf(meta, k.id).level}`),
    );
    b.addEventListener("click", () => pick(k.id));
    return b;
  });
  const row = h("div", { class: "ln-pick-chips", role: "group", "aria-label": "Heroes" }, ...chips);
  // One tab stop for the row (the picked portrait); Left and Right walk it from the focused one.
  row.addEventListener("keydown", (e) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    const at = chips.indexOf(document.activeElement as HTMLButtonElement);
    const i = at >= 0 ? at : KEEPERS.findIndex((k) => k.id === chosen);
    const to = (i + (e.key === "ArrowRight" ? 1 : -1) + KEEPERS.length) % KEEPERS.length;
    e.preventDefault();
    pick(KEEPERS[to]!.id);
    chips[to]!.focus();
  });
  const pick = (id: KeeperId): void => {
    chosen = id;
    for (const b of chips) {
      b.setAttribute("aria-pressed", String(b.dataset.keeper === id));
      b.tabIndex = b.dataset.keeper === id ? 0 : -1;
    }
    host.replaceChildren(card(meta, KEEPERS.find((k) => k.id === id)!, o));
    o.onPick(id);
  };
  host.replaceChildren(card(meta, KEEPERS.find((k) => k.id === chosen)!, o));
  return h("div", { class: "ln-pick" }, host, row);
}
