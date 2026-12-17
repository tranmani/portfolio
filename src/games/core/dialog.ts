import { button } from "./acts";
import { glyphSvg } from "./glyphs";
import { h, type Action, type Shell } from "./ui";

export interface Modal {
  kind: string;
  /** No cancel and no Back action means the decision needs an explicit choice. */
  cancel?: () => void;
  closeKeys?: string[];
  /** A long inventory or shop keeps its title and controls outside the scroll area. */
  scroll?: boolean;
  footer?: Action[];
}

/** Keep exits in view even with a long list, a small phone or magnified text. */
export function dialogContent(
  sh: Shell, modal: Modal, title: HTMLElement, kicker: HTMLElement | null, close: HTMLButtonElement | null,
  body: (Node | string | null | undefined | false)[],
): HTMLElement[] {
  const head = h("div", { class: "gx-modal-head" }, close, kicker, title);
  // A shop that keeps the game clock running needs its own reachable Pause control.
  if (sh.clockRuns?.()) {
    const pause = h("button", { type: "button", class: "gx-modal-pause", "aria-label": "Pause", title: "Pause" }, glyphSvg("pause"));
    pause.addEventListener("click", () => sh.pause.click());
    head.prepend(pause);
  }
  const scroll = h("div", { class: "gx-modal-scroll", role: "region", "aria-labelledby": title.id, tabindex: "0" }, ...body);
  // Keep purchase feedback within the modal, including across redraws of the same shop.
  const note = (sh.panel.dataset.modal === modal.kind && sh.panel.querySelector<HTMLElement>(".gx-modal-note")) ||
    h("p", { class: "gx-modal-note", role: "status" });
  const controls = modal.footer?.length ? h("div", { class: "gx-acts" }, ...modal.footer.map((a) => button(a))) : null;
  const foot = h("div", { class: "gx-modal-foot" }, note, controls);
  return [head, scroll, foot];
}
