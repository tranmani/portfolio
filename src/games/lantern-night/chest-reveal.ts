import { h, showPanel, type Shell } from "../core/ui";
import { artImg, artSrc } from "../core/canvas";
import { tone, chime } from "../core/audio";
import { CHARMS, WEAPON_MAX, weaponById } from "./content";
import { awakeIcon, charmIcon, weaponIcon, url } from "./art";
import type { Prize } from "./world";

/**
 * The chest reveal: one card per prize. Each card spins through the keeper's
 * own icons, slows down and lands, one after another; an evolution lands on the
 * old weapon and then turns into the new one. The sim has already decided and
 * applied every prize, so this screen only shows the result: skipping it with
 * "Reveal all", or leaving the page, changes nothing in the run.
 */

interface Card {
  li: HTMLElement;
  img: HTMLImageElement;
  evo: HTMLImageElement | null;
  name: HTMLElement;
  sub: HTMLElement;
  prize: Prize;
  landAt: number;
  landed: boolean;
  morphed: boolean;
  /** The card shows its final picture: landed, and any evolution has finished growing. */
  shown: boolean;
}

/** What a prize looks like once it has landed. */
function face(p: Prize): { icon: string; name: string; sub: string } {
  switch (p.k) {
    case "weapon": {
      const x = weaponById(p.id);
      return { icon: weaponIcon(x.id), name: x.name, sub: p.level >= WEAPON_MAX ? "Max level" : `Level ${p.level}` };
    }
    case "charm": {
      const x = CHARMS.find((c) => c.id === p.id)!;
      return { icon: charmIcon(x.id), name: x.name, sub: p.level >= x.max ? "Max level" : `Level ${p.level}` };
    }
    case "awake": {
      const x = weaponById(p.id);
      return { icon: awakeIcon(x.id), name: x.awake, sub: "Evolved!" };
    }
    case "gold":
      return { icon: url("chest"), name: `+${p.v}`, sub: "Score" };
    case "heal":
      return { icon: url("heart"), name: "Full HP", sub: "Healed" };
  }
}

/** The prize list as one sentence, for screen readers and for the toast when no panel can show. */
export function prizeText(prizes: readonly Prize[]): string {
  return prizes
    .map((p) => {
      const f = face(p);
      return p.k === "awake" ? `${weaponById(p.id).name} evolved into ${f.name}` : p.k === "gold" ? `${f.name} Score` : p.k === "heal" ? f.name : `${f.name} ${f.sub.toLowerCase()}`;
    })
    .join(", ");
}

/** True when the player asked for less motion. The run's lead-in to an evolution reads it too. */
export const reduced = (): boolean => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Bumped by every reveal, so timers left from an earlier one stop touching the screen. */
let current = 0;

/**
 * Shows the reveal. pool is the icons the reels spin through (what the keeper
 * carries). done runs when the player collects.
 */
/** note: added after an evolution's text, such as how a Weekly edict changes it. */
export function chestReveal(sh: Shell, prizes: readonly Prize[], big: boolean, pool: readonly string[], done: () => void, note: (id: string) => string = () => ""): void {
  const token = ++current;
  const still = reduced();
  const timers: number[] = [];
  const later = (ms: number, fn: () => void) => timers.push(window.setTimeout(() => token === current && fn(), ms));
  const evo = prizes.find((p): p is Extract<Prize, { k: "awake" }> => p.k === "awake");
  const t0 = performance.now();
  const cards: Card[] = prizes.map((p, i) => {
    const img = h("img", { class: "ln-face", alt: "", width: "64", height: "64", decoding: "async" });
    const evoImg = p.k === "awake" ? h("img", { class: "ln-evo-img", alt: "", width: "64", height: "64", decoding: "async" }) : null;
    const name = h("b", null, "?");
    const sub = h("small", null, " ");
    const li = h("li", { class: p.k === "awake" ? "ln-card ln-evo" : "ln-card" }, h("span", { class: "ln-reel", "aria-hidden": "true" }, img, evoImg), name, sub);
    if (evoImg && p.k === "awake") {
      // The weapon it grew from stays on the card until the evolved painting has arrived,
      // so a slow connection never shows an empty slot.
      evoImg.addEventListener("load", () => li.classList.add("ln-ready"));
      artImg(evoImg, awakeIcon(p.id));
    }
    img.src = artSrc(pool[i % Math.max(1, pool.length)] ?? url("chest"));
    // Cards land left to right; a boss chest takes a little longer, it is the bigger moment.
    return { li, img, evo: evoImg, name, sub, prize: p, landAt: 520 + i * (big ? 360 : 320), landed: false, morphed: false, shown: false };
  });
  // Filled once every card has settled, so a screen reader hears what the chest gave.
  const sr = h("p", { class: "gx-sr", role: "status" });
  let told = false;
  const blurb = evo ? h("p", { class: "gx-blurb ln-evo-text" }, `${weaponById(evo.id).name} evolved. ${weaponById(evo.id).awakeText}${note(evo.id)}`) : null;
  const n = prizes.length;
  showPanel(sh, {
    modal: { kind: "chest" },
    kicker: evo ? (big ? "Boss Chest" : "Treasure Chest") : `${n} prize${n === 1 ? "" : "s"}`,
    title: evo ? "Evolution!" : big ? "Boss Chest" : "Treasure Chest",
    body: [h("ul", { class: `ln-chest${n > 3 ? " ln-chest-wide" : ""}` }, ...cards.map((c) => c.li)), blurb, sr],
    actions: [{ label: still ? "Collect" : "Reveal all", primary: true, onClick: () => (cards.every((c) => c.shown) ? close() : revealAll()) }],
  });
  const label = sh.panel.querySelector<HTMLElement>(".gx-primary span");
  if (blurb && !still) blurb.classList.add("ln-wait");

  function close(): void {
    current++;
    for (const t of timers) clearTimeout(t);
    done();
  }

  /** The landed picture gets a fresh <img> with the shared retries; the reel's flicker never needed them. */
  function show(c: Card, icon: string): void {
    const fin = artImg(h("img", { class: "ln-face", alt: "", width: "64", height: "64", decoding: "async" }), icon);
    c.img.replaceWith(fin);
    c.img = fin;
  }

  function land(c: Card, quiet: boolean): void {
    if (c.landed) return;
    c.landed = true;
    const p = c.prize;
    // An evolution first lands on the weapon it grew from.
    if (p.k === "awake") {
      const base = weaponById(p.id);
      show(c, weaponIcon(base.id));
      c.name.textContent = base.name;
      c.sub.textContent = "Evolving";
    } else {
      const f = face(p);
      show(c, f.icon);
      c.name.textContent = f.name;
      c.sub.textContent = f.sub;
      c.morphed = true;
      c.shown = true;
    }
    c.li.classList.add("ln-on");
    if (!quiet) tone(523 * [1, 1.25, 1.5, 2, 2.5][cards.indexOf(c) % 5]!, 0.16, { type: "triangle", vol: 0.1 });
    if (p.k === "awake") {
      if (quiet) morph(c, true);
      else later(560, () => morph(c, false));
    }
    settle();
  }

  function morph(c: Card, quiet: boolean): void {
    if (c.prize.k !== "awake") return;
    // A skipped or still reveal shows the evolved art at once, with no morph, even
    // when a morph had already begun.
    if (quiet) {
      c.li.classList.add("ln-still");
      c.shown = true;
    }
    if (c.morphed) return settle();
    c.morphed = true;
    const f = face(c.prize);
    c.name.textContent = f.name;
    c.sub.textContent = f.sub;
    c.li.classList.add("ln-grown");
    blurb?.classList.remove("ln-wait");
    if (!quiet) {
      chime(523, 6, 0.07);
      tone(262, 0.5, { type: "sine", vol: 0.06, to: 523 });
      // Reveal all stays on the button until the new art has finished growing in
      // (lantern.css). The growth starts only once the painting has arrived.
      const grown = () =>
        later(760, () => {
          c.shown = true;
          settle();
        });
      if (c.li.classList.contains("ln-ready")) grown();
      else c.evo?.addEventListener("load", grown, { once: true });
    }
    settle();
  }

  /** Every card shows its final picture: the button now collects. */
  function settle(): void {
    if (!cards.every((c) => c.shown)) return;
    if (label) label.textContent = "Collect";
    if (!told) {
      told = true;
      // A beat after the panel opens, so the change is announced rather than read as part of it.
      later(80, () => (sr.textContent = `${prizeText(prizes)}.`));
    }
  }

  function revealAll(): void {
    for (const t of timers.splice(0)) clearTimeout(t);
    for (const c of cards) land(c, true);
    for (const c of cards) morph(c, true);
    chime(659, 3, 0.05);
    settle();
  }

  if (still) {
    // No spinning: every card shows what it holds at once, already evolved.
    for (const c of cards) land(c, true);
    for (const c of cards) morph(c, true);
    return;
  }

  // Each reel flips faster at first and slows towards its landing, like a wheel running down.
  cards.forEach((c, i) => {
    const order = [...pool].sort(() => Math.random() - 0.5);
    let k = i;
    let gap = 55;
    const tick = () => {
      if (c.landed) return;
      const left = c.landAt - (performance.now() - t0);
      if (left <= gap * 0.5) return land(c, false);
      if (order.length) c.img.src = artSrc(order[k++ % order.length]!);
      // One soft tick per step of the reel that lands next, not a clatter from all of them.
      if (cards.find((x) => !x.landed) === c) tone(1100 + Math.random() * 300, 0.025, { type: "square", vol: 0.012 });
      gap = Math.min(gap * 1.14, Math.max(40, left));
      later(gap, tick);
    };
    tick();
  });
}
