import { boardsPanel, h, rankedOf, setImmersive, showPanel, type Action, type Mode, type Shell } from "./ui";
import { glyphFor, glyphSvg, modeGlyph, type Glyph } from "./glyphs";
import { shortNum } from "./canvas";
import { unlock } from "./audio";
import { load, save } from "./store";
import { online } from "./online";
import { presentLobby } from "./demo-controls";

/**
 * The title screen, laid out like a phone game: the game itself plays slowly behind it (see
 * core/demo.ts), the name sits at the top, and at the bottom are the mode chips, one big Play
 * button and a row of small round icon buttons. No paragraph of text: the page under the game
 * explains it, and How to play has its own button.
 */
export interface MenuOpts {
  /** Kept for the page and the tests; the title screen itself shows no paragraph. */
  blurb: string;
  modes: readonly Mode[];
  best: (m: Mode) => number;
  onPlay: (m: Mode) => void;
  resume?: Action | null;
  /** A short summary of the saved run in this mode, or null when there is none. */
  saved?: (m: Mode) => string | null;
  onResume?: (m: Mode) => void;
  extra?: Action[];
  /** Draws the menu again from fresh game state; Back from a menu sub-panel uses it. */
  reopen?: () => void;
}

const span = (cls: string, text: string) => h("span", { class: cls }, text);

/** The chip icon: the default mode gets a star rather than a second play arrow. */
const chipGlyph = (id: string): Glyph => {
  const g = modeGlyph(id);
  return g === "play" ? "star" : g;
};

function roundButton(a: Action): HTMLButtonElement {
  const g = a.glyph ?? glyphFor(a.label) ?? "star";
  const b = h("button", { type: "button", class: "gx-lb-ico", title: a.sub ? `${a.label}: ${a.sub}` : a.label }, glyphSvg(g), span("", a.label));
  if (a.sub) b.setAttribute("aria-description", a.sub);
  if (a.disabled) b.disabled = true;
  a.ref?.(b);
  b.addEventListener("click", () => {
    unlock();
    a.onClick();
  });
  return b;
}

/**
 * The title menu. The chosen mode is remembered. A mode with a saved run shows Continue, which
 * picks it up at once; the small restart button beside it asks first, so a run is never thrown
 * away by one stray tap.
 */
export function menu(sh: Shell, o: MenuOpts): void {
  setImmersive(false);
  const again = o.reopen ?? (() => menu(sh, o));
  const key = `lobby:${sh.game}`;
  const want = load<string>(key, "");
  let cur = o.modes.find((m) => m.id === want) ?? o.modes[0]!;

  const title = h("h2", { class: "gx-h gx-lb-title", id: `gx-lb-${sh.game}` }, sh.title);
  const bestLine = h("p", { class: "gx-lb-best" });
  const go = h("button", { type: "button", class: "gx-lb-play" });
  const fresh = h("button", { type: "button", class: "gx-lb-new", "aria-label": "New game", title: "New game" }, glyphSvg("restart"));
  const chips: HTMLButtonElement[] = [];

  const paint = (): void => {
    const s = o.saved?.(cur) ?? null;
    const b = o.best(cur);
    bestLine.replaceChildren(...(b > 0 ? [glyphSvg("trophy"), span("", `Best ${shortNum(b)}`)] : []));
    bestLine.hidden = b <= 0;
    go.replaceChildren(glyphSvg("play"), h("span", null, span("gx-lb-go", s && o.onResume ? "Continue" : "Play"), span("gx-lb-sub", s ?? cur.blurb)));
    fresh.hidden = !(s && o.onResume);
    // A radio group: one Tab stop, on the chosen mode; the arrow keys move the choice.
    for (const c of chips) {
      const on = c.dataset.mode === cur.id;
      c.setAttribute("aria-checked", String(on));
      c.tabIndex = on ? 0 : -1;
    }
  };

  for (const m of o.modes) {
    const c = h("button", { type: "button", role: "radio", class: "gx-lb-chip", "data-mode": m.id, title: m.blurb }, glyphSvg(chipGlyph(m.id)), span("", m.label));
    c.addEventListener("click", () => {
      unlock();
      cur = m;
      save(key, m.id);
      paint();
    });
    c.addEventListener("keydown", (e) => {
      const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      if (!step) return;
      e.preventDefault();
      e.stopPropagation();
      const to = chips[(chips.indexOf(c) + step + chips.length) % chips.length]!;
      to.focus();
      to.click();
    });
    chips.push(c);
  }
  go.addEventListener("click", () => {
    unlock();
    const s = o.saved?.(cur) ?? null;
    if (s && o.onResume) o.onResume(cur);
    else o.onPlay(cur);
  });
  fresh.addEventListener("click", () => {
    unlock();
    const s = o.saved?.(cur) ?? null;
    if (s) newGame(sh, o, cur, s);
    else o.onPlay(cur);
  });

  const dock: Action[] = [];
  if (rankedOf(sh.game, o.modes).length > 0) {
    dock.push({ label: "Leaderboard", sub: online() ? "World top 20" : "Your best scores", glyph: "trophy", onClick: () => boardsPanel(sh, rankedOf(sh.game, o.modes), again) });
  }
  dock.push(...(o.extra ?? []));

  const top = h("div", { class: "gx-lb-top" }, title, bestLine);
  const bottom = h(
    "div",
    { class: "gx-lb-bottom" },
    o.resume ? h("div", { class: "gx-lb-resume" }, roundButton({ ...o.resume, glyph: "play" })) : null,
    chips.length > 1 ? h("div", { class: "gx-lb-modes", role: "radiogroup", "aria-label": "Mode" }, ...chips) : null,
    h("div", { class: "gx-lb-row" }, fresh, go),
    dock.length ? h("div", { class: "gx-lb-dock", "data-n": String(Math.min(5, dock.length)) }, ...dock.map(roundButton)) : null,
  );
  paint();
  showPanel(sh, { title: sh.title, actions: [] });
  // Only move the focus that showPanel gave to its temporary heading. Boot may have kept it outside.
  const focusPlay = sh.panel.contains(document.activeElement);
  sh.panel.replaceChildren(top, bottom);
  sh.panel.setAttribute("aria-labelledby", title.id);
  presentLobby(sh, bottom);
  if (focusPlay) go.focus({ preventScroll: true });
}

function newGame(sh: Shell, o: MenuOpts, m: Mode, summary: string): void {
  showPanel(sh, {
    kicker: m.label,
    title: "Start a new game?",
    body: [h("p", { class: "gx-blurb" }, `Your saved game (${summary}) will be lost.`)],
    actions: [
      { label: "New Game", sub: "Overwrites the saved game", primary: true, onClick: () => o.onPlay(m) },
      { label: "Back", onClick: () => (o.reopen ? o.reopen() : menu(sh, o)) },
    ],
  });
}
