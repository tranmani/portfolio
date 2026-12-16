import { h, showPanel, type Shell } from "../core/ui";
import { artImg } from "../core/canvas";
import { CHARMS, WEAPONS, weaponById, type Weapon } from "./content";
import { BONDS, RELICS, bondsOf, type Bond, type Relic } from "./bonds";
import { charmIcon, relicIcon, weaponIcon } from "./art";

/**
 * The build guide on the title menu: weapons, bonds and relics as tiles. Tapping
 * a tile shows what it does above the grid, with its evolution recipe and the
 * weapons it bonds with; tapping a bond or a weapon there jumps straight to it.
 */
type Tab = "weapons" | "bonds" | "relics";
const TABS: [Tab, string][] = [
  ["weapons", "Weapons"],
  ["bonds", "Bonds"],
  ["relics", "Relics"],
];

function icon(url: string, cls = "ln-ico"): HTMLImageElement {
  return artImg(h("img", { class: cls, alt: "", width: "48", height: "48", decoding: "async" }), url);
}

function pair(b: Bond): HTMLElement {
  return h("span", { class: "ln-pair", "aria-hidden": "true" }, icon(weaponIcon(b.a)), icon(weaponIcon(b.b)));
}

export function synergyPanel(sh: Shell, back: () => void): void {
  let tab: Tab = "weapons";
  let at = 0;
  const detail = h("div", { class: "ln-detail", "aria-live": "polite", tabindex: "-1" });
  const grid = h("div", { class: "ln-grid", role: "group", "aria-label": "Pick one to see what it does" });
  const tabs = TABS.map(([id, label]) => {
    const b = h("button", { type: "button", class: "gx-act", "aria-pressed": "false" }, h("span", null, label));
    b.addEventListener("click", () => show(id, 0));
    return b;
  });

  /** A small button inside the detail card that jumps to another entry. */
  const chip = (url: string | HTMLElement, label: string, to: Tab, idx: number): HTMLButtonElement => {
    const b = h("button", { type: "button", class: "ln-chip" }, typeof url === "string" ? icon(url) : url, h("span", null, label));
    b.addEventListener("click", () => {
      show(to, idx);
      // The chip itself is gone with the old card, so focus lands on the new card, in view.
      detail.focus({ preventScroll: true });
      detail.scrollIntoView({ block: "nearest" });
    });
    return b;
  };

  const head = (pic: HTMLElement, kind: string, name: string) =>
    h("div", { class: "ln-dhead" }, pic, h("div", null, h("small", null, kind), h("b", null, name)));

  const weaponCard = (w: Weapon): Node[] => {
    const charm = CHARMS.find((c) => c.id === w.charm);
    return [
      head(icon(weaponIcon(w.id), "ln-ico ln-big"), "Weapon", w.name),
      h("p", null, w.text),
      h("h4", null, "Evolves"),
      h("p", { class: "ln-sr" }, `${w.name} at level 8 plus ${charm?.name ?? "its charm"} evolves into ${w.awake}.`),
      h(
        "div",
        { class: "ln-recipe", "aria-hidden": "true" },
        h("span", { class: "ln-step" }, icon(weaponIcon(w.id)), h("small", null, "Level 8")),
        h("span", { class: "ln-op", "aria-hidden": "true" }, "+"),
        h("span", { class: "ln-step" }, icon(charmIcon(w.charm)), h("small", null, charm?.name ?? "")),
        h("span", { class: "ln-op", "aria-hidden": "true" }, "→"),
        h("span", { class: "ln-step ln-awake" }, icon(weaponIcon(w.id)), h("small", null, w.awake)),
      ),
      h("p", null, h("b", null, `${w.awake}: `), w.awakeText),
      h("h4", null, "Bonds with"),
      h("div", { class: "ln-chips" }, ...bondsOf(w.id).map((b) => chip(pair(b), `${b.name} · ${weaponById(b.a === w.id ? b.b : b.a).name}`, "bonds", BONDS.indexOf(b)))),
    ];
  };

  const bondCard = (b: Bond): Node[] => [
    head(pair(b), "Bond", b.name),
    h("p", null, b.text),
    h("p", { class: "ln-rule" }, "Wakes when both weapons reach level 4. Double power when both are evolved; then a boss chest offers to fuse the pair into a Constellation, which fills one weapon slot and hits harder (one per run)."),
    h("h4", null, "Needs"),
    h("div", { class: "ln-chips" }, ...[b.a, b.b].map((id) => chip(weaponIcon(id), weaponById(id).name, "weapons", WEAPONS.findIndex((x) => x.id === id)))),
  ];

  const relicCard = (r: Relic): Node[] => [
    head(icon(relicIcon(r.id), "ln-ico ln-big"), "Relic", r.name),
    h("p", null, r.text),
    h("p", { class: "ln-rule" }, "Every boss offers a choice of three relics. Each one lasts the whole run."),
  ];

  const entries = (t: Tab): { name: string; pic: () => HTMLElement; card: () => Node[] }[] => {
    if (t === "weapons") return WEAPONS.map((w) => ({ name: w.name, pic: () => icon(weaponIcon(w.id)), card: () => weaponCard(w) }));
    if (t === "bonds") return BONDS.map((b) => ({ name: b.name, pic: () => pair(b), card: () => bondCard(b) }));
    return RELICS.map((r) => ({ name: r.name, pic: () => icon(relicIcon(r.id)), card: () => relicCard(r) }));
  };

  const show = (t: Tab, i: number): void => {
    const list = entries(t);
    const fresh = t !== tab || !grid.firstChild;
    tab = t;
    at = Math.min(Math.max(0, i), list.length - 1);
    tabs.forEach((b, j) => {
      const on = TABS[j]![0] === t;
      b.setAttribute("aria-pressed", String(on));
      b.classList.toggle("gx-primary", on);
    });
    if (fresh) {
      grid.replaceChildren(
        ...list.map((e, j) => {
          const b = h("button", { type: "button", class: "ln-tile", "data-i": String(j), "aria-pressed": "false" }, e.pic(), h("span", null, e.name));
          b.addEventListener("click", () => {
            show(tab, j);
            // With the card scrolled away, bring it back and move focus with it, so focus never sits out of view.
            if (detail.getBoundingClientRect().top < sh.panel.getBoundingClientRect().top) {
              detail.focus({ preventScroll: true });
              detail.scrollIntoView({ block: "start", behavior: "smooth" });
            }
          });
          return b;
        }),
      );
    }
    grid.querySelectorAll<HTMLButtonElement>(".ln-tile").forEach((b, j) => b.setAttribute("aria-pressed", String(j === at)));
    detail.replaceChildren(...list[at]!.card());
  };

  show("weapons", 0);
  showPanel(sh, {
    kicker: "Build guide",
    title: "Synergies",
    body: [h("p", { class: "gx-blurb" }, "Tap anything to see what it does and what it combines with."), h("div", { class: "gx-tabs", role: "group", "aria-label": "Show" }, ...tabs), detail, grid],
    actions: [{ label: "Back", primary: true, onClick: back }],
  });
}
