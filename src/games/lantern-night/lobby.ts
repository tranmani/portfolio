import { h, setImmersive, showPanel, type Action, type Mode, type Shell } from "../core/ui";
import { unlock } from "../core/audio";
import { shortNum } from "../core/canvas";
import { keeperArt, url as artUrl } from "./art";
import { litToday } from "./calendar";
import { KEEPERS, type KeeperId } from "./content";
import { DEFAULT_FLAME, wornFlame } from "./looks";
import { syncMeta, type Meta } from "./meta";
import { NIGHTS, finalBoss, nightsOpen } from "./nights";
import { tierOf, TIERS } from "./season";
import { currentSeason } from "./season-menu";
import { todayKey } from "../core/rng";
import { nightStars, readyChests } from "./stages";

/**
 * The title screen as a lobby (gap plan L7). A bar of what the player holds
 * across the top, the chosen Night's ground as a lit stage with its keeper,
 * one Play button for that Night, the other modes as tiles, and a row of
 * places to go, each with a dot when something there waits for the player.
 */

/** A lobby place: a menu entry with a picture, and a badge when something there is waiting. */
export interface Place {
  label: string;
  icon: string;
  onClick: () => void;
  /** A short count, or "" for a plain dot; undefined for no badge. */
  badge?: string;
  /** Read out with the label, such as "2 tasks left today". */
  note?: string;
}

export interface LobbyOpts {
  meta: Meta;
  /** The saved run, shown as the big button in place of Play. */
  resume: Action | null;
  /** Modes other than Survival, as tiles under the Play button. */
  modes: readonly Mode[];
  onMode: (m: Mode) => void;
  /** Starts Survival on Night n: the hero list for that Night. */
  onNight: (n: number) => void;
  onMap: () => void;
  /** The keeper last played, for the stage. */
  keeper: KeeperId;
  places: Place[];
  /** Draws the lobby again from fresh state. */
  reopen: () => void;
}

/** The Night on show; kept for the page's life so Back returns to the same stage. */
let shown = 0;
/** How many Nights were open when the lobby was last drawn, to notice a new one. */
let openSeen = 0;

const MODE_ICON: Record<string, string> = { daily: "s-sunburst", weekly: "s-ward", endless: "s-overgrowth", shadow: "eclipse" };

/** One pill in the top bar: a picture, a number and what it is. */
function chip(icon: string, value: string, label: string, cls = ""): HTMLElement {
  return h(
    "li",
    { class: `ln-hud-chip ${cls}`.trim() },
    h("img", { src: icon, alt: "", width: "22", height: "22", decoding: "async" }),
    h("span", { class: "ln-hud-val" }, value),
    h("span", { class: "gx-sr" }, ` ${label}`),
  );
}

/** The top bar: gold, star shards, season tier and the lantern calendar's streak. */
function hudBar(meta: Meta): HTMLElement {
  const tier = tierOf(currentSeason(meta, todayKey()).pts);
  const today = todayKey();
  const lit = litToday(meta.depth.cal, today);
  // A lamp dated after today (the clock was corrected) holds the next one, as the Calendar panel says.
  const held = meta.depth.cal.day > today;
  return h(
    "ul",
    { class: "ln-hud", "aria-label": "What you hold" },
    chip(artUrl("chest"), shortNum(meta.embers), "gold"),
    chip(artUrl("c-glass"), shortNum(meta.depth.shards), "star shards"),
    chip(artUrl("s-sunburst"), `${tier}/${TIERS}`, "season tier"),
    chip(artUrl("prop-lantern"), String(meta.depth.cal.lamps), held ? "lamps lit, the next waits for a later date" : lit ? "lamps lit, today's is lit" : "lamps lit, today's is not lit yet", lit ? "" : "ln-hud-due"),
  );
}

/** The chosen Night as a small lit scene: its ground, its last boss in the dark, the keeper holding the worn flame. */
function stage(meta: Meta, o: LobbyOpts, n: number, open: number, redraw: (n: number, dir: -1 | 1) => void): HTMLElement {
  const d = NIGHTS[n - 1]!;
  const flame = wornFlame(meta, o.keeper);
  const glow = flame.id === DEFAULT_FLAME ? "#ffcf7a" : flame.color;
  const keeper = KEEPERS.find((k) => k.id === o.keeper)!;
  const stars = nightStars(meta.miles, n);
  const scene = h(
    "div",
    { class: "ln-scene-art", style: `--floor: url(${artUrl(d.floor)}); --dark: ${d.dark}; --glow: ${glow}`, "aria-hidden": "true" },
    h("img", { class: "ln-scene-boss", src: artUrl(finalBoss(n)), alt: "", decoding: "async" }),
    h("img", { class: "ln-scene-keeper", src: keeperArt(o.keeper), alt: "", decoding: "async" }),
  );
  const arrow = (dir: -1 | 1) => {
    const to = n + dir;
    const ok = to >= 1 && to <= open;
    const b = h("button", { type: "button", class: `ln-scene-arrow ln-scene-${dir < 0 ? "prev" : "next"}`, "aria-label": `${dir < 0 ? "Previous Night" : "Next Night"}${ok ? `, Night ${to}: ${NIGHTS[to - 1]!.name}` : ""}`, ...(ok ? {} : { disabled: "" }) }, dir < 0 ? "‹" : "›");
    b.addEventListener("click", () => ok && redraw(to, dir));
    return b;
  };
  const locked = NIGHTS.length > open ? h("p", { class: "ln-scene-lock" }, `Win Night ${open} to open Night ${open + 1}.`) : "";
  return h(
    "section",
    { class: "ln-scene", "aria-label": `Night ${n}: ${d.name}` },
    scene,
    h(
      "div",
      { class: "ln-scene-cap" },
      h("p", { class: "ln-scene-kicker" }, `Night ${n} of ${NIGHTS.length}`),
      h("h3", { class: "ln-scene-name" }, d.name),
      h("p", { class: "ln-scene-meta" }, `${keeper.name}${flame.id === DEFAULT_FLAME ? "" : `, ${flame.name}`}`),
      h("progress", { class: "ln-scene-stars", max: "33", value: String(stars), "aria-label": `Stars ${stars} of 33` }),
      h("p", { class: "ln-scene-meta" }, `Stars ${stars}/33${d.rule ? ` · ${d.rule}` : ""}`),
    ),
    arrow(-1),
    arrow(1),
    locked,
  );
}

/** The lobby's status line, on the stage so it stays when the panel is drawn again. Made when the lobby first opens, so screen readers know it before it speaks. */
function liveLine(sh: Shell): HTMLElement {
  let sr = sh.stage.querySelector<HTMLElement>(".ln-lobby-sr");
  if (!sr) {
    sr = h("p", { class: "gx-sr ln-lobby-sr", role: "status", "aria-live": "polite" });
    sh.stage.append(sr);
  }
  return sr;
}

function badge(p: { badge?: string }): HTMLElement | string {
  if (p.badge === undefined) return "";
  return h("span", { class: p.badge ? "ln-badge" : "ln-badge ln-dot", "aria-hidden": "true" }, p.badge);
}

/** A square tile with a picture, a label and maybe a badge. */
function tile(cls: string, icon: string, label: string, onClick: () => void, extra: { badge?: string; note?: string; sub?: string } = {}): HTMLElement {
  const b = h(
    "button",
    { type: "button", class: cls, ...(extra.note || extra.sub ? { "aria-label": `${label}${extra.badge ? ` ${extra.badge} waiting` : ""}, ${extra.note ?? extra.sub}` } : {}) },
    h("img", { src: icon, alt: "", width: "40", height: "40", decoding: "async" }),
    h("span", { class: "ln-tile-label" }, label),
    extra.sub ? h("small", null, extra.sub) : "",
    // The space keeps the label and the badge's number apart as words.
    extra.badge ? " " : "",
    badge(extra),
  );
  b.addEventListener("click", () => {
    unlock();
    onClick();
  });
  return b;
}

export function lobby(sh: Shell, o: LobbyOpts): void {
  const { meta } = o;
  setImmersive(false);
  syncMeta(meta);
  liveLine(sh);
  const open = nightsOpen(meta.miles, meta.night1);
  // A newly opened Night becomes the one shown, so Play leads on after a win; otherwise the player's pick is kept.
  if (shown < 1 || shown > open || open > openSeen) shown = open;
  openSeen = open;
  const redraw = (n: number, dir: -1 | 1) => {
    shown = n;
    o.reopen();
    liveLine(sh).textContent = `Night ${n} of ${NIGHTS.length}: ${NIGHTS[n - 1]!.name}`;
    const pressed = sh.panel.querySelector<HTMLButtonElement>(dir < 0 ? ".ln-scene-prev" : ".ln-scene-next");
    const other = sh.panel.querySelector<HTMLButtonElement>(dir < 0 ? ".ln-scene-next" : ".ln-scene-prev");
    (pressed && !pressed.disabled ? pressed : other)?.focus({ preventScroll: true });
  };
  const n = shown;
  const chests = readyChests(meta).length;
  const play = o.resume
    ? h("button", { type: "button", class: "gx-act gx-primary ln-play" }, h("span", null, o.resume.label), o.resume.sub ? h("small", null, o.resume.sub) : "")
    : h("button", { type: "button", class: "gx-act gx-primary ln-play" }, h("span", null, "Play"), h("small", null, `Survival · Night ${n}: ${NIGHTS[n - 1]!.name}`));
  play.addEventListener("click", () => {
    unlock();
    if (o.resume) o.resume.onClick();
    else o.onNight(n);
  });
  const alt = o.resume ? h("button", { type: "button", class: "gx-act ln-play-alt" }, `New run on Night ${n}`) : "";
  if (alt)
    alt.addEventListener("click", () => {
      unlock();
      o.onNight(n);
    });
  const modes = h(
    "div",
    { class: "ln-modes", role: "group", "aria-label": "Other modes" },
    tile("ln-mode", artUrl("chest"), "Stage map", o.onMap, chests ? { badge: String(chests), note: `${chests} ${chests === 1 ? "chest" : "chests"} ready` } : {}),
    ...o.modes.map((m) => tile("ln-mode", artUrl(MODE_ICON[m.id] ?? "s-vault"), m.label, () => o.onMode(m), { sub: m.blurb })),
  );
  const nav = h(
    "nav",
    { class: "ln-places", "aria-label": "Places" },
    ...o.places.map((p) => tile("ln-place", p.icon, p.label, p.onClick, p)),
  );
  showPanel(sh, {
    title: sh.title,
    body: [h("div", { class: "ln-lobby" }, hudBar(meta), stage(meta, o, n, open, redraw), play, alt, modes, nav)],
    actions: [],
  });
}
