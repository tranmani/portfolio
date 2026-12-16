import type { Shell } from "./ui";

/**
 * How to play inside a home screen app. The app covers the page section under the game for
 * good, so the "About" and "How to play" cards from that section open in a dialog from a top
 * bar button instead. A run in progress is paused first, through the game's own Pause button.
 * Returns the switch that shows the button only while the page runs as an app.
 */
export function bindHelp(sh: Shell, btn: HTMLButtonElement): (app: boolean) => void {
  let dialog: HTMLDialogElement | null = null;

  const build = (): HTMLDialogElement => {
    const dlg = document.createElement("dialog");
    dlg.className = "gx-dialog";
    dlg.setAttribute("aria-label", "How to play");
    for (const sel of ['section[aria-labelledby="how-h"]', 'section[aria-labelledby="about-h"]']) {
      const card = document.querySelector<HTMLElement>(`.gx-info ${sel}`);
      if (!card) continue;
      const copy = card.cloneNode(true) as HTMLElement;
      // The originals keep their ids; the copies must not repeat them.
      copy.removeAttribute("aria-labelledby");
      for (const el of Array.from(copy.querySelectorAll("[id]"))) el.removeAttribute("id");
      dlg.append(copy);
    }
    // Opens at the top: the first heading takes the focus instead of the button at the end.
    const first = dlg.querySelector<HTMLElement>("h2");
    if (first) {
      first.tabIndex = -1;
      first.autofocus = true;
    }
    const form = document.createElement("form");
    form.method = "dialog";
    const close = document.createElement("button");
    close.className = "gx-act gx-primary";
    close.textContent = "Back to the game";
    form.append(close);
    dlg.append(form);
    // A tap on the dimmed area around the cards closes it too.
    dlg.addEventListener("click", (e) => {
      if (e.target === dlg) dlg.close();
    });
    // Keys stay in the dialog: the games listen on the window, and their Escape (Pause, or
    // Back on a panel underneath) would cancel the dialog's own Escape or resume the run.
    dlg.addEventListener("keydown", (e) => e.stopPropagation());
    // Outside the game section, whose skin restyles the same classes for its in-game panels.
    document.body.append(dlg);
    return dlg;
  };

  const open = (): void => {
    dialog ??= build();
    // The app view marks everything around the game inert, and this dialog sits there too.
    dialog.inert = false;
    if (!dialog.open) dialog.showModal();
  };

  btn.addEventListener("click", () => {
    // A run on screen pauses first. A panel over the stage holds the game too, unless the game
    // says its clock still runs. Some games ignore Pause during a short animation (a floor
    // change, an enemy turn), so it is asked again until it holds. If it still has not held
    // after a few seconds, or the page leaves the app view, the request is dropped rather than
    // opening the cards over a run that keeps going; another tap asks again.
    const until = performance.now() + 3000;
    const held = () => sh.pause.hidden || (!sh.overlay.hidden && !sh.clockRuns?.());
    const settle = (): void => {
      if (btn.hidden) return;
      if (held()) return open();
      if (performance.now() > until) return;
      sh.pause.click();
      setTimeout(settle, 150);
    };
    settle();
  });

  return (app) => {
    btn.hidden = !app;
    if (!app && dialog?.open) dialog.close();
  };
}
