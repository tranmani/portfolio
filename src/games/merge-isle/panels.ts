/**
 * Merge Isle's panels: the island shop (it stays open while coins keep
 * coming in and updates in place), the Pearl perks, the building book, the
 * sail screen, earnings while away and How to play.
 */
import { demo } from "../core/demo";
import { unlock } from "../core/audio";
import { h, showPanel, toast, type Action, type Shell } from "../core/ui";
import { BUILDINGS, NAMED, PERKS, SHOP, buildingName, islandDef, perkDef, shopDef, shortCoins, type PerkId, type ShopId } from "./content";
import { buyPerk, buyShop, canPerk, crateSooner, perkCost, sailPearls, shopCost, shopMax } from "./rules";
import { STAR_AT, STAR_BONUS, starsFor } from "./endgame";
import type { Game } from "./state";

const blurb = (text: string) => h("p", { class: "gx-blurb" }, text);

/** What the open panel is, so main.ts can refresh the shop and perks in place. */
export type LiveKind = "shop" | "perks" | "sail" | "orders" | "daily" | "boat" | "cabinet";
let openKind: LiveKind | null = null;
let refresher: (() => void) | null = null;

export function panelKind(): LiveKind | null {
  return openKind;
}

/** Marks a panel from another file as open and live, refreshed in place by refreshPanel(). */
export function livePanel(kind: LiveKind, refresh: () => void): void {
  openKind = kind;
  refresher = refresh;
}

/** Updates the open shop or perk panel's prices in place, without moving focus. */
export function refreshPanel(): void {
  refresher?.();
}

export function forgetPanel(): void {
  openKind = null;
  refresher = null;
}

export function setSub(b: HTMLButtonElement | undefined, label: string, sub: string, poor: boolean): void {
  if (!b) return;
  const span = b.querySelector("span:not(.gx-ico)");
  if (span && span.textContent !== label) span.textContent = label;
  const small = b.querySelector("small");
  if (small && small.textContent !== sub) small.textContent = sub;
  b.classList.toggle("mi-poor", poor);
  b.setAttribute("aria-disabled", String(poor));
}

/** The island shop. Buying keeps the panel open; prices update every second while it is. */
export function shopPanel(sh: Shell, g: Game, onBuy: (id: ShopId) => void, back: () => void): void {
  const ids = SHOP.map((s) => s.id);
  const balance = () => `${shortCoins(g.isle.coins)} ${Math.floor(g.isle.coins) === 1 ? "coin" : "coins"}`;
  const label = (id: ShopId) => `${shopDef(id).name} · Lv ${g.isle.shop[id]}`;
  const sub = (id: ShopId) => {
    const lv = g.isle.shop[id];
    const d = shopDef(id);
    const say = (n: number) => d.text(n, g.isle.idx, g.perks.quick, crateSooner(g));
    if (lv >= shopMax(g, id)) return `${say(lv)} · Maxed`;
    return `Next: ${say(lv + 1)} · ${shortCoins(shopCost(g, id))} coins`;
  };
  const poor = (id: ShopId) => g.isle.shop[id] >= shopMax(g, id) || g.isle.coins < shopCost(g, id);
  const buy = (id: ShopId) => {
    if (g.isle.shop[id] >= shopMax(g, id)) {
      toast(sh, id === "builder" ? "Builder is as good as it gets on this island" : `${shopDef(id).name} is maxed`, 1400);
      return;
    }
    const cost = shopCost(g, id);
    if (g.isle.coins < cost) {
      toast(sh, `Need ${shortCoins(cost - g.isle.coins)} more coins`, 1200);
      return;
    }
    // Daily tasks read the day from the game clock.
    g.seen = Date.now();
    if (buyShop(g, id)) onBuy(id);
    refresh();
  };
  const actions: Action[] = ids.map((id) => ({ label: label(id), sub: sub(id), onClick: () => buy(id) }));
  actions.push({ label: "Back to the island", primary: true, onClick: back });
  showPanel(sh, {
    modal: { kind: "shop", scroll: true },
    kicker: balance(),
    title: "Island shop",
    body: [blurb("Upgrades last until you sail to the next island. Coins keep coming in while you shop.")],
    actions,
  });
  // Only the action row: a world-board Post button in the body is a .gx-act too.
  const btns = [...sh.panel.querySelectorAll<HTMLButtonElement>(".gx-acts > .gx-act")];
  // Only update the balance. The Rush timer shares this line.
  const kick = sh.panel.querySelector(".gx-kicker")?.firstChild;
  const refresh = () => {
    if (kick && kick.textContent !== balance()) kick.textContent = balance();
    ids.forEach((id, k) => setSub(btns[k], label(id), sub(id), poor(id)));
  };
  refresh();
  openKind = "shop";
  refresher = refresh;
}

/** Pearl perks: permanent, bought with Pearls from sailing. */
export function perksPanel(sh: Shell, g: Game, onBuy: (id: PerkId) => void, back: () => void, extra?: HTMLElement, note?: string): void {
  const ids = PERKS.map((p) => p.id);
  const label = (id: PerkId) => `${perkDef(id).name} · Lv ${g.perks[id]}`;
  const sub = (id: PerkId) => {
    const lv = g.perks[id];
    const d = perkDef(id);
    if (lv >= d.max) return `${d.text(lv)} · Maxed`;
    return `${lv ? "Next: " : ""}${d.text(lv + 1)} · ${perkCost(g, id)} Pearls`;
  };
  const buy = (id: PerkId) => {
    const d = perkDef(id);
    if (g.perks[id] >= d.max) {
      toast(sh, `${d.name} is maxed`, 1400);
      return;
    }
    if (!canPerk(g, id)) {
      toast(sh, `Need ${perkCost(g, id) - g.pearls} more Pearls. Sail on to earn them.`, 1600);
      return;
    }
    if (buyPerk(g, id)) onBuy(id);
    refresh();
  };
  // The balance comes first, so short screens show it on open, and it stays pinned while the list scrolls.
  const count = h("b", null, String(g.pearls));
  // Announced as a whole phrase; a one-off note (Pearls from a sail) goes beside it, outside the live part.
  const purse = h(
    "div",
    { class: "mi-purse" },
    h("span", { class: "mi-pearl", "aria-hidden": "true" }),
    h("p", { "aria-live": "polite", "aria-atomic": "true" }, count, " Pearls to spend"),
    note ? h("small", null, note) : null,
  );
  showPanel(sh, {
    modal: { kind: "perks", scroll: true },
    title: "Pearl perks",
    body: [purse, blurb("Perks last across islands. Earn more Pearls by collecting coins before you sail."), extra],
    actions: [...ids.map<Action>((id) => ({ label: label(id), sub: sub(id), onClick: () => buy(id) })), { label: "Back", primary: true, onClick: back }],
  });
  // Only the action row: a world-board Post button is a .gx-act too. It goes below the perks.
  const btns = [...sh.panel.querySelectorAll<HTMLButtonElement>(".gx-acts > .gx-act")];
  // Keyboard focus scrolls a perk clear of the sticky balance, however tall it wraps.
  new ResizeObserver(() => {
    if (purse.isConnected) sh.panel.style.setProperty("--mi-purse-h", `${purse.offsetHeight}px`);
  }).observe(purse);
  const refresh = () => {
    // The balance is a live region and this runs a few times a second: write it only on a change.
    if (count.textContent !== String(g.pearls)) count.textContent = String(g.pearls);
    ids.forEach((id, k) => setSub(btns[k], label(id), sub(id), g.perks[id] >= perkDef(id).max || g.pearls < perkCost(g, id)));
  };
  refresh();
  openKind = "perks";
  refresher = refresh;
}

/** The building book: every level found so far with its picture, and what is still hidden. */
export function bookPanel(sh: Shell, found: number, thumb: (lv: number) => string, back: () => void, mastery: readonly number[] = []): void {
  const shown = Math.max(NAMED, found + 1);
  const cells: HTMLElement[] = [];
  for (let lv = 1; lv <= shown; lv++) {
    const known = lv <= found;
    cells.push(
      h(
        "figure",
        { class: known ? "mi-page" : "mi-page mi-hidden" },
        known ? h("img", { src: thumb(lv), alt: "", width: "72", height: "72" }) : h("span", { class: "mi-q", "aria-hidden": "true" }, "?"),
        h("figcaption", null, known ? `${lv}. ${buildingName(lv)}` : `${lv}. Not found yet`),
        known && lv > 1 ? starRow(mastery[lv] ?? 0) : null,
      ),
    );
  }
  const stars = mastery.reduce((n, m) => n + starsFor(m), 0);
  showPanel(sh, {
    modal: demo() ? undefined : { kind: "book", scroll: true },
    kicker: `${Math.min(found, NAMED)} of ${BUILDINGS.length} found${found > NAMED ? ` · ${found - NAMED} Wonders` : ""}`,
    title: "Building book",
    body: [
      blurb("Merge two of the same building to make the next one. Past the Palace come Wonders, and they never end."),
      blurb(`Mastery: ${STAR_AT.join(", ")} merges into a building earn its stars. Every star raises all income ${Math.round(STAR_BONUS * 100)}% for good. ${stars} star${stars === 1 ? "" : "s"} so far: +${Math.round(STAR_BONUS * 100 * stars)}%.`),
      h("div", { class: "mi-book" }, ...cells),
    ],
    actions: [{ label: "Back", primary: true, onClick: back }],
  });
}

/** Three stars, lit for the ones earned, with the count for screen readers. */
function starRow(merges: number): HTMLElement {
  const n = starsFor(merges);
  const next = STAR_AT[n];
  return h(
    "span",
    { class: "mi-stars", title: next ? `${merges} of ${next} merges to the next star` : "All stars earned" },
    h("span", { "aria-hidden": "true" }, ...STAR_AT.map((_, k) => h("span", { class: k < n ? "on" : "" }, "★"))),
    h("span", { class: "gx-sr" }, `${n} of ${STAR_AT.length} stars`),
  );
}

export function sailPanel(sh: Shell, g: Game, onSail: () => void, back: () => void): void {
  const next = islandDef(g.isle.idx + 1);
  showPanel(sh, {
    modal: { kind: "sail", scroll: true, cancel: back },
    kicker: `${islandDef(g.isle.idx).name} · goal reached`,
    title: `Sail on for ${sailPearls(g)} Pearls?`,
    body: [
      blurb(`Your coins, buildings and shop upgrades stay behind. Pearls buy perks that last forever. Staying longer here earns more Pearls when you do sail.`),
      h("p", { class: "gx-blurb mi-next" }, h("b", null, `Next: ${next.name}. `), `Goal: ${buildingName(next.goal)}. ${next.twist}`),
    ],
    actions: [
      { label: "Sail on", sub: `+${sailPearls(g)} Pearls`, primary: true, onClick: onSail },
      { label: "Stay a while", sub: "More coins here means more Pearls", onClick: back },
    ],
  });
  // The island keeps earning behind the dialog; keep the quote equal to what sailing pays.
  const title = sh.panel.querySelector(".gx-h");
  const sailSub = sh.panel.querySelector(".gx-acts > .gx-act small");
  let shown = sailPearls(g);
  openKind = "sail";
  refresher = () => {
    const n = sailPearls(g);
    if (n === shown) return;
    shown = n;
    if (title) title.textContent = `Sail on for ${n} Pearls?`;
    if (sailSub) sailSub.textContent = `+${n} Pearls`;
  };
}

export function awayPanel(sh: Shell, coins: number, seconds: number, back: () => void, share = 0.5): void {
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  showPanel(sh, {
    modal: { kind: "away" },
    kicker: "While you were away",
    title: `+${shortCoins(coins)} coins`,
    body: [blurb(`Your island kept working for ${hrs ? `${hrs} h ` : ""}${mins} min at ${share === 0.5 ? "half" : `${Math.round(share * 100)}%`} speed. The Long Nap perk lets it work longer.`)],
    actions: [{ label: "Collect", primary: true, onClick: back }],
  });
}

export function howPanel(sh: Shell, back: () => void): void {
  const rows: [string, string][] = [
    ["Merge", "Drag a building onto the same building. Two Tents make a Hut, two Huts a Cabin, and on up to the Palace and past it."],
    ["Earn", "Every building earns coins every second; the +N/s over a roof is its share. Added up, they make about the +/s under your coins. Bigger buildings earn far more. Tap a building for a little extra."],
    ["Build", "Build buys a new building on an empty plot. Free crates also wash ashore. The Builder upgrade makes Build give bigger buildings."],
    ["Shop", "Better Tools raise all income, Harbor brings crates faster, More Land opens plots, and a Merge Crew merges for you."],
    ["Gull", "A golden gull flies by now and then. Catch it for 30 seconds of double income."],
    ["Sail", "Reach the island's goal building to sail on. Sailing pays Pearls for permanent perks; every island has its own twist."],
    ["Orders", "Once you build a Cottage, ships come to the island asking for a building. Ship one for a big pile of coins, and Pearls for the bigger ones. The building leaves your island."],
    ["Stars", "Every 10, 50 and 250 merges into one building earn it a mastery star. Each star raises all income 2% for good."],
    ["Festival", "Each week has a festival with its own featured building. Your merges and orders fill the festival track and pay Pearls, crates and gulls on the way. The last reward is a Golden Shell: +10% income for good."],
    ["Daily", "Each day you play, you get a gift: Pearls, gift crates or a golden gull. Day 7 gives more, and every 28th gift you collect is a Golden Shell. Missing a day is fine. Three daily tasks pay Pearls too, with a bonus for doing all three. New tasks come at midnight UTC."],
    ["Boat", "From Daily (or V), send the boat to an island you have reached for 30 minutes, 4 hours or 12 hours. It keeps going while the game is closed and brings back treasures from that island. The boat can visit 6 islands, and each has 5 treasures. Each treasure level adds 1% to your income, up to level 5. Find all 5 from one island for an extra bonus. The 12-hour trip always brings one you don't have yet."],
    ["Rush", "Island Rush is the daily: five minutes, one island, no perks. Earn as many coins as you can."],
  ];
  showPanel(sh, {
    modal: demo() ? undefined : { kind: "help", scroll: true },
    title: "How to play",
    body: [h("dl", { class: "gx-facts mi-how" }, ...rows.flatMap(([k, v]) => [h("dt", null, k), h("dd", null, v)]))],
    actions: [{ label: "Back", primary: true, onClick: back }],
  });
}

/** Buttons inside a panel's body, so a main choice sits right under what it is about rather than at the bottom. */
export function bodyActs(actions: Action[], cls = ""): HTMLElement {
  return h(
    "div",
    { class: `gx-acts mi-body-acts ${cls}`.trim() },
    ...actions.map((a) => {
      const b = h("button", { type: "button", class: a.primary ? "gx-act gx-primary" : "gx-act" }, h("span", null, a.label));
      if (a.sub) b.append(h("small", null, a.sub));
      a.ref?.(b);
      b.addEventListener("click", () => {
        unlock();
        a.onClick();
      });
      return b;
    }),
  );
}
