import { buzz, onSettings, settings, setSettings, type Settings } from "./store";
import { h, showPanel, type Action, type PanelOpts, type Shell } from "./ui";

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

interface PauseOptions {
  kicker: string;
  body?: PanelOpts["body"];
  resume(): void;
  links?: (Pick<Action, "label" | "sub" | "glyph"> & { open(back: () => void): void })[];
  restart?: Pick<Action, "label" | "onClick" | "sub">;
  menu(): void;
  saved?: string;
  quit?: Action;
}

/** All games resume first. Returning from a nested screen restores the tile
 * that opened it, even when the dialog contents have been rebuilt. */
export function showPause(sh: Shell, o: PauseOptions): void {
  const links: Action[] = (o.links ?? []).map(({ open, ...tile }) => ({
    ...tile,
    onClick: () => open(() => paint(tile.label)),
  }));
  const restart = o.restart;
  const confirm = () => {
    if (!restart) return;
    const back = () => paint(restart.label);
    showPanel(sh, {
      modal: { kind: "restart" },
      kicker: o.kicker,
      title: restart.label + "?",
      body: [h("p", { class: "gx-blurb" }, restart.sub ?? "This will replace your saved game.")],
      actions: [
        { label: "Keep playing", primary: true, glyph: "play", onClick: o.resume },
        { label: restart.label, glyph: "restart", onClick: restart.onClick },
        { label: "Back", onClick: back },
      ],
    });
  };
  function paint(focus?: string): void {
    const actions: Action[] = [
      { label: "Resume", primary: true, glyph: "play", onClick: o.resume },
      ...links,
      toggle("sound"),
      ...(typeof navigator.vibrate === "function" ? [toggle("haptics")] : []),
      ...(restart ? [{ label: restart.label, glyph: "restart" as const, tile: "card" as const, onClick: confirm }] : []),
      { label: "Menu", sub: o.saved ?? "Game saved", glyph: "home", tile: restart || o.quit ? "card" : "icon", onClick: o.menu },
      ...(o.quit ? [o.quit] : []),
    ];
    let target: HTMLButtonElement | undefined;
    const selected = actions.find((a) => a.label === focus);
    if (selected) selected.ref = (b) => { target = b; };
    showPanel(sh, {
      modal: { kind: "pause", cancel: o.resume },
      kicker: o.kicker,
      title: "Paused",
      body: o.body,
      actions,
    });
    target?.focus({ preventScroll: true });
  }
  paint();
}

/** A full board needs an explicit tool or End game. Neither Back nor a stray tap
 * should spend a charge. Keep the exit separate from the tools. */
export function showRescue(sh: Shell, kicker: string, title: string, tools: Action[], finish: () => void): void {
  showPanel(sh, {
    modal: { kind: "rescue" },
    kicker,
    title,
    actions: [...tools.map((a) => ({ ...a, tile: "card" as const })), { label: "End game", glyph: "flag", onClick: finish }],
  });
}
