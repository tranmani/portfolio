import { buzz, onSettings, settings, setSettings, type Settings } from "../core/store";
import { h, showPanel, type Action, type Mode, type Shell } from "../core/ui";
import { buildPanel } from "./inventory";
import { EDICTS } from "./weekly";
import { SHADOW_TIME } from "./shadow";
import type { World } from "./world";

type PauseActions = { resume: () => void; menu: () => void; finish: () => void };

// The toolbar is inert behind an open dialog. Keep the same sound setting within reach.
function paintSwitch(b: HTMLButtonElement, key: keyof Settings): void {
  const on = settings()[key];
  b.setAttribute("aria-pressed", String(on));
  b.querySelector("small")!.textContent = on ? "On" : "Off";
}

onSettings(() => {
  for (const key of ["sound", "haptics"] as const) {
    const b = document.querySelector<HTMLButtonElement>(`dialog[open] [data-switch="${key}"]`);
    if (b) paintSwitch(b, key);
  }
});

function toggle(key: keyof Settings): Action {
  const label = key === "sound" ? "Sound" : "Vibration";
  return {
    label,
    sub: "Off",
    glyph: key === "sound" ? "speaker" : "vibrate",
    ref: (b) => {
      b.dataset.switch = key;
      // The pressed state already announces the value. Keep the name stable.
      b.querySelector("small")!.setAttribute("aria-hidden", "true");
      paintSwitch(b, key);
    },
    onClick: () => {
      const on = !settings()[key];
      setSettings({ [key]: on });
      if (key === "haptics" && on) buzz(30);
    },
  };
}

export function pausePanel(sh: Shell, w: World, mode: Mode, actions: PauseActions): void {
  const t = w.mode === "shadow" ? Math.max(0, Math.ceil(SHADOW_TIME - w.t)) : Math.floor(w.t);
  const openPack = () => buildPanel(sh, w, () => {
    pausePanel(sh, w, mode, actions);
    sh.panel.querySelector<HTMLButtonElement>(".ln-pack")?.focus();
  });
  showPanel(sh, {
    modal: { kind: "pause", cancel: actions.resume, pauseKey: true },
    kicker: `${mode.label} · ${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`,
    title: "Paused",
    // The Weekly's edicts change how this run plays.
    body: w.edicts?.length ? [h("ul", { class: "ln-list" }, ...w.edicts.map((e) => h("li", null, h("b", null, EDICTS[e].name), ` ${EDICTS[e].text}`)))] : undefined,
    actions: [
      { label: "Resume", primary: true, glyph: "play", onClick: actions.resume },
      { label: "Inventory", sub: `Level ${w.level}`, glyph: "bag", onClick: openPack, ref: (b) => b.classList.add("ln-pack") },
      toggle("sound"),
      ...(typeof navigator.vibrate === "function" ? [toggle("haptics")] : []),
      { label: "Menu", sub: "Run is saved", glyph: "home", tile: "card", onClick: actions.menu },
      { label: "Quit", sub: "End run, keep score", glyph: "flag", tile: "card", onClick: actions.finish, ref: (b) => b.classList.add("ln-quit") },
    ],
  });
}
