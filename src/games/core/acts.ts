import type { Action } from "./ui";
import { artImg } from "./canvas";
import { unlock } from "./audio";
import { glyphFor, glyphSvg } from "./glyphs";

/**
 * The buttons of a panel, laid out the way a phone game does it: the main action as one
 * big button, game modes as picture cards, and the small extras (leaderboard, achievements,
 * how to play, menu) as a row of icon tiles instead of a long list.
 */

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

type Kind = "list" | "card" | "icon";

/** A tile only where the action has no picture of its own and an icon fits it. */
function kindOf(a: Action): Kind {
  if (a.tile) return a.tile;
  if (a.primary || a.icon || a.disabled) return "list";
  return (a.glyph ?? glyphFor(a.label)) ? "icon" : "list";
}

export function button(a: Action, kind: Kind = "list"): HTMLButtonElement {
  const b = el("button", a.primary ? "gx-act gx-primary" : "gx-act");
  b.type = "button";
  b.append(el("span", "", a.label));
  if (a.sub) b.append(el("small", "", a.sub));
  const glyph = a.glyph ?? (kind !== "list" || a.primary ? glyphFor(a.label) : null);
  if (a.icon) {
    b.classList.add("gx-has-ico");
    const img = el("img", "gx-ico");
    img.alt = "";
    img.width = 48;
    img.height = 48;
    img.decoding = "async";
    b.prepend(artImg(img, a.icon));
  } else if (glyph) {
    b.classList.add("gx-glyphed");
    b.prepend(glyphSvg(glyph));
  }
  if (kind !== "list") b.classList.add("gx-tile", kind === "card" ? "gx-card-tile" : "gx-icon-tile");
  if (a.disabled) b.disabled = true;
  if (a.dim) b.classList.add("gx-dim");
  a.ref?.(b);
  b.addEventListener("click", () => {
    unlock();
    a.onClick();
  });
  return b;
}

/**
 * The panel's buttons in groups, keeping their order: a run of cards or of icon tiles shares
 * one grid, everything else stacks. A lone icon tile stays a normal button, so a single
 * "Menu" under a list does not sit there as a small square.
 */
export function actGroups(actions: readonly Action[], grid: boolean): HTMLElement[] {
  const runs: { kind: Kind; acts: Action[] }[] = [];
  for (const a of actions) {
    const k = grid ? "list" : kindOf(a);
    const last = runs[runs.length - 1];
    if (last && last.kind === k) last.acts.push(a);
    else runs.push({ kind: k, acts: [a] });
  }
  return runs.map((r) => {
    const kind = r.kind === "icon" && r.acts.length < 2 ? "list" : r.kind;
    const box = el("div", kind === "list" ? (grid ? "gx-acts gx-grid" : "gx-acts") : `gx-acts gx-tiles ${kind === "card" ? "gx-cards" : "gx-icons"}`);
    if (kind === "icon") box.dataset.n = String(Math.min(4, r.acts.length));
    box.append(...r.acts.map((a) => button(a, kind)));
    return box;
  });
}
