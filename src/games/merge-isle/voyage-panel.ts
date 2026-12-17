/**
 * The boat and the treasures (called curios in the code): send the boat to an
 * island already reached, watch it sail, unload what it brought home, and look
 * over all thirty treasures.
 * main.ts owns the game; these panels only call back into it.
 */
import { chime } from "../core/audio";
import { h, showPanel, type Action, type Shell } from "../core/ui";
import { journal } from "./feats";
import { hoursMinutes, pearlScale, pearlsText } from "./daily";
import { bodyActs, forgetPanel, livePanel, setSub } from "./panels";
import type { Game } from "./state";
import {
  CURIOS,
  CURIO_BONUS,
  CURIO_MAX,
  LENGTHS,
  PER_SET,
  RARITY,
  SETS,
  SURE_NEW,
  boatHome,
  curioLevel,
  curioLevels,
  setDone,
  startVoyage,
  unload,
  setOpen,
  setOwned,
  voyageDone,
  voyageLeft,
  type Haul,
} from "./voyage";

const blurb = (text: string, cls = "") => h("p", { class: `gx-blurb ${cls}`.trim() }, text);

/** What the boat panels need from main.ts: the game, a screen-reader line, and a hook that saves and updates everything after a change. */
export interface BoatHost {
  sh: Shell;
  game: () => Game | null;
  say: (text: string) => void;
  saved: () => void;
  back: () => void;
}

function sendBoat(host: BoatHost, set: number, len: number): void {
  const g = host.game();
  if (!g || !startVoyage(g, set, len)) return;
  chime(587, 3, 0.07);
  host.say("The boat is on its way.");
  host.saved();
  boatPanel(host);
}

function emptyBoat(host: BoatHost): Haul | null {
  const g = host.game();
  const haul = g && unload(g);
  if (!g || !haul) return null;
  chime(784, 5, 0.08);
  const fresh = haul.got.filter((x) => x.fresh).map((x) => CURIOS[x.n]!.name);
  host.say(`The boat brought ${treasures(haul.got.length)}${fresh.length ? `, new: ${fresh.join(", ")}` : ""}${haul.pearls ? `, and ${pearlsText(haul.pearls)}` : ""}.`);
  journal.max("curios", CURIOS.filter((c) => curioLevel(g, c.n) > 0).length);
  journal.max("voyages", g.voyages ?? 0);
  host.saved();
  return haul;
}

/** The set the boat should head for by default: the open one missing the most curios, the newest island on a tie. */
function bestSet(g: Game): number {
  let best = 0;
  for (let s = 0; s < SETS.length; s++) if (setOpen(g, s) && PER_SET - setOwned(g, s) >= PER_SET - setOwned(g, best)) best = s;
  return best;
}

const setPic = (s: number) => CURIOS[s * PER_SET]!.pic;
const treasures = (n: number) => `${n} treasure${n === 1 ? "" : "s"}`;

/** A short line for the Daily panel's Voyage button. */
export function boatLine(g: Game, now = Date.now()): string {
  const v = g.voyage;
  if (!v) return "Ready to sail";
  if (boatHome(g, now)) return "It's back!";
  return `Back in ${hoursMinutes(voyageLeft(v, now))}`;
}

export function cabinetLine(g: Game): string {
  const owned = CURIOS.filter((c) => curioLevel(g, c.n) > 0).length;
  const pct = Math.round(curioLevels(g) * CURIO_BONUS * 100);
  return `${owned} of ${CURIOS.length} found${pct ? ` · +${pct}%` : ""}`;
}

/** Opens the boat panel in whatever state the boat is in. */
export function boatPanel(host: BoatHost): void {
  const g = host.game();
  if (!g) return;
  if (!g.voyage) return harborPanel(host, g, bestSet(g));
  if (boatHome(g)) return homePanel(host, g);
  return seaPanel(host, g);
}

function harborPanel(host: BoatHost, g: Game, chosen: number, keepFocus = false): void {
  forgetPanel();
  const scale = pearlScale(g);
  const dests = SETS.map((s, k) => {
    const open = setOpen(g, k);
    const b = h(
      "button",
      { type: "button", class: `mi-dest${k === chosen ? " on" : ""}`, "aria-pressed": String(k === chosen) },
      h("img", { src: setPic(k), alt: "", class: "mi-dest-pic", loading: "lazy" }),
      h("span", { class: "mi-dest-name" }, open ? s.name : `Island ${k + 1}`),
      h("span", { class: "mi-dest-n" }, open ? `${setOwned(g, k)} of ${PER_SET}${setDone(g, k) ? " ✓" : ""}` : "Not reached"),
    ) as HTMLButtonElement;
    if (!open) {
      b.disabled = true;
      b.setAttribute("aria-description", `${s.name} opens on island ${k + 1}.`);
    }
    b.addEventListener("click", () => harborPanel(host, g, k, true));
    return b;
  });
  const s = SETS[chosen]!;
  const trips: Action[] = LENGTHS.map((l, k) => ({
    label: l.label,
    sub: `${treasures(l.curios)}${l.pearls ? ` + ${pearlsText(l.pearls * scale)}` : ""}${k === SURE_NEW && setOwned(g, chosen) < PER_SET ? ", 1 surely new" : ""}`,
    primary: k === SURE_NEW,
    onClick: () => sendBoat(host, chosen, k),
  }));
  showPanel(host.sh, {
    modal: { kind: "boat", scroll: true },
    kicker: "Boat",
    title: "Send the boat",
    body: [
      blurb("Pick an island and how long to go. The boat brings back treasures, even while the game is closed."),
      h("div", { class: "mi-dests", role: "group", "aria-label": "Island" }, ...dests),
      bodyActs(trips),
      blurb(`Find all 5 ${s.name} treasures: ${s.bonus}.`, "mi-dest-bonus"),
    ],
    actions: [{ label: "Back", onClick: host.back }],
  });
  // The panel was rebuilt under the player's finger or key: stay on the destination they chose.
  if (keepFocus) dests[chosen]!.focus({ preventScroll: true });
}

function seaPanel(host: BoatHost, g: Game): void {
  const v = g.voyage!;
  const l = LENGTHS[v.len]!;
  const fill = h("span", { class: "mi-task-fill" });
  const left = blurb("", "mi-sea-left");
  showPanel(host.sh, {
    modal: { kind: "boat", scroll: true },
    kicker: "Boat",
    title: "The boat is away",
    body: [
      h("div", { class: "mi-sea" }, h("img", { src: setPic(v.set), alt: "", class: "mi-sea-pic" }), h("span", { class: "mi-task-bar mi-sea-bar", "aria-hidden": "true" }, fill)),
      left,
      blurb(`It went to ${SETS[v.set]!.name} for ${l.label} and will bring ${treasures(l.curios)}${l.pearls ? ` and ${pearlsText(l.pearls * pearlScale(g))}` : ""}.`),
    ],
    actions: [{ label: "Back", onClick: host.back }],
  });
  const refresh = () => {
    if (boatHome(g)) return homePanel(host, g);
    fill.style.width = `${Math.round(voyageDone(v) * 100)}%`;
    const s = `Back in ${hoursMinutes(voyageLeft(v))}`;
    if (left.textContent !== s) left.textContent = s;
  };
  livePanel("boat", refresh);
  refresh();
}

function homePanel(host: BoatHost, g: Game): void {
  forgetPanel();
  const v = g.voyage!;
  showPanel(host.sh, {
    modal: { kind: "boat", scroll: true },
    kicker: "Boat",
    title: "The boat is back",
    body: [
      h("div", { class: "mi-sea" }, h("img", { src: setPic(v.set), alt: "", class: "mi-sea-pic mi-bob" })),
      blurb(`It brought treasures from ${SETS[v.set]!.name}.`),
      bodyActs([
        {
          label: "See what it found",
          primary: true,
          onClick: () => {
            const haul = emptyBoat(host);
            if (haul) haulPanel(host, haul);
          },
        },
      ]),
    ],
    actions: [{ label: "Back", onClick: host.back }],
  });
}

/** One curio's card; `lv` is the level to show (a haul card shows the level that copy reached). */
function curioCard(g: Game, n: number, tag?: string, lv = curioLevel(g, n)): HTMLElement {
  const c = CURIOS[n]!;
  return h(
    "li",
    { class: `mi-curio mi-rank-${c.rank}${lv ? "" : " off"}` },
    h("img", { src: c.pic, alt: "", class: "mi-curio-pic", loading: "lazy" }),
    h("span", { class: "mi-curio-name" }, lv ? c.name : "?"),
    h("span", { class: "mi-pips", "aria-hidden": "true" }, ...Array.from({ length: CURIO_MAX }, (_, k) => h("i", { class: k < lv ? "on" : "" }))),
    tag ? h("span", { class: "mi-curio-tag" }, tag) : "",
    h("span", { class: "gx-sr" }, lv ? `${c.name}, ${RARITY[c.rank]}, level ${lv} of ${CURIO_MAX}.` : `Not found yet, ${RARITY[c.rank]}.`),
  );
}

function haulPanel(host: BoatHost, haul: Haul): void {
  forgetPanel();
  const g = host.game();
  if (!g) return;
  const cards = haul.got.map((x) => curioCard(g, x.n, x.fresh ? "New!" : x.spare ? `+${haul.share} P` : `Lv ${x.lv}`, x.lv));
  const fresh = haul.got.filter((x) => x.fresh).length;
  showPanel(host.sh, {
    modal: { kind: "boat", scroll: true },
    kicker: "Boat",
    title: fresh ? `${fresh} new treasure${fresh > 1 ? "s" : ""}!` : `It found ${treasures(haul.got.length)}`,
    body: [
      h("ul", { class: "mi-curios mi-haul" }, ...cards),
      blurb(`${haul.pearls ? `+${pearlsText(haul.pearls)}. ` : ""}Each treasure level adds ${Math.round(CURIO_BONUS * 100)}% to your income.${setDone(g, haul.set) ? ` All 5 ${SETS[haul.set]!.name} treasures found: ${SETS[haul.set]!.bonus}.` : ""}`),
      bodyActs([
        { label: "Send it again", primary: true, onClick: () => boatPanel(host) },
        { label: "All treasures", onClick: () => cabinetPanel(host) },
      ]),
    ],
    actions: [{ label: "Back", onClick: host.back }],
  });
}

/** All thirty curios by set, with each set's bonus. */
export function cabinetPanel(host: BoatHost): void {
  const g = host.game();
  if (!g) return;
  const sets = SETS.map((s, k) =>
    h(
      "section",
      { class: `mi-set${setDone(g, k) ? " done" : ""}`, "aria-label": `${s.name} set` },
      h("h3", { class: "mi-set-h" }, `${s.name} · ${setOwned(g, k)} of ${PER_SET}`),
      h("ul", { class: "mi-curios" }, ...Array.from({ length: PER_SET }, (_, r) => curioCard(g, k * PER_SET + r))),
      blurb(setDone(g, k) ? `✓ ${s.bonus[0]!.toUpperCase()}${s.bonus.slice(1)}` : `Find all 5: ${s.bonus}`, "mi-set-bonus"),
    ),
  );
  let boatBtn: HTMLButtonElement | undefined;
  showPanel(host.sh, {
    modal: { kind: "treasures", scroll: true },
    kicker: "Treasures",
    title: "Your treasures",
    body: [
      blurb(
        `${CURIOS.filter((c) => curioLevel(g, c.n) > 0).length} of ${CURIOS.length} found, +${Math.round(curioLevels(g) * CURIO_BONUS * 100)}% income. The boat finds them. A copy of one you have levels it up (max ${CURIO_MAX}); after that, copies give Pearls.`,
      ),
      bodyActs([{ label: "Boat", sub: boatLine(g), onClick: () => boatPanel(host), ref: (b) => (boatBtn = b) }]),
      ...sets,
    ],
    actions: [{ label: "Back", onClick: host.back }],
  });
  livePanel("cabinet", () => setSub(boatBtn, "Boat", boatLine(g), false));
}
