import { showPause } from "../core/pause";
import { h, type Mode, type Shell } from "../core/ui";
import { buildPanel } from "./inventory";
import { EDICTS } from "./weekly";
import { SHADOW_TIME } from "./shadow";
import type { World } from "./world";

type PauseActions = { resume: () => void; menu: () => void; finish: () => void };

export function pausePanel(sh: Shell, w: World, mode: Mode, actions: PauseActions): void {
  const t = w.mode === "shadow" ? Math.max(0, Math.ceil(SHADOW_TIME - w.t)) : Math.floor(w.t);
  showPause(sh, {
    kicker: `${mode.label} · ${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`,
    // The Weekly's edicts change how this run plays.
    body: w.edicts?.length ? [h("ul", { class: "ln-list" }, ...w.edicts.map((e) => h("li", null, h("b", null, EDICTS[e].name), ` ${EDICTS[e].text}`)))] : undefined,
    resume: actions.resume,
    links: [{ label: "Inventory", sub: `Level ${w.level}`, glyph: "bag", open: (back) => buildPanel(sh, w, back) }],
    menu: actions.menu,
    saved: "Run is saved",
    quit: { label: "Quit", sub: "End run, keep score", glyph: "flag", tile: "card", onClick: actions.finish, ref: (b) => b.classList.add("ln-quit") },
  });
}
