/**
 * Merge Isle's panels: the island shop (it stays open while coins keep
 * coming in and updates in place), the Pearl perks, the building book, the
 * sail screen, earnings while away and How to play.
 */
import { h, showPanel, toast, type Action, type Shell } from "../core/ui";
import { BUILDINGS, NAMED, PERKS, SHOP, buildingName, islandDef, perkDef, shopDef, shortCoins, type PerkId, type ShopId } from "./content";
import { buyPerk, buyShop, canPerk, perkCost, sailPearls, shopCost, shopMax } from "./rules";
import type { Game } from "./state";

const blurb = (text: string) => h("p", { class: "gx-blurb" }, text);

/** What the open panel is, so main.ts can refresh the shop and perks in place. */
let openKind: "shop" | "perks" | "sail" | null = null;
let refresher: (() => void) | null = null;

export function panelKind(): "shop" | "perks" | "sail" | null {
  return openKind;
}

/** Updates the open shop or perk panel's prices in place, without moving focus. */
export function refreshPanel(): void {
  refresher?.();
}

export function forgetPanel(): void {
  openKind = null;
  refresher = null;
}

function setSub(b: HTMLButtonElement | undefined, label: string, sub: string, poor: boolean): void {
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
  const label = (id: ShopId) => `${shopDef(id).name} · Lv ${g.isle.shop[id]}`;
  const sub = (id: ShopId) => {
    const lv = g.isle.shop[id];
    const d = shopDef(id);
    const say = (n: number) => d.text(n, g.isle.idx, g.perks.quick);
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
    if (buyShop(g, id)) onBuy(id);
    refresh();
  };
  const actions: Action[] = ids.map((id) => ({ label: label(id), sub: sub(id), onClick: () => buy(id) }));
  actions.push({ label: "Back to the island", primary: true, onClick: back });
  showPanel(sh, {
    kicker: `${shortCoins(g.isle.coins)} coins`,
    title: "Island shop",
    body: [blurb("Upgrades last until you sail to the next island. Coins keep coming in while you shop.")],
    actions,
  });
  // Only the action row: a world-board Post button in the body is a .gx-act too.
  const btns = [...sh.panel.querySelectorAll<HTMLButtonElement>(".gx-acts > .gx-act")];
  const kick = sh.panel.querySelector(".gx-kicker");
  const refresh = () => {
    if (kick) kick.textContent = `${shortCoins(g.isle.coins)} coins`;
    ids.forEach((id, k) => setSub(btns[k], label(id), sub(id), poor(id)));
  };
  refresh();
  openKind = "shop";
  refresher = refresh;
}

/** Pearl perks: permanent, bought with Pearls from sailing. */
export function perksPanel(sh: Shell, g: Game, onBuy: (id: PerkId) => void, back: () => void, extra?: HTMLElement): void {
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
  showPanel(sh, {
    kicker: `${g.pearls} Pearls`,
    title: "Pearl perks",
    body: [blurb("Perks are permanent. They make every island faster, so the far islands come within reach. Sail on to earn Pearls: the more coins you made on an island, the more it pays."), extra ?? null],
    actions: [...ids.map<Action>((id) => ({ label: label(id), sub: sub(id), onClick: () => buy(id) })), { label: "Back", primary: true, onClick: back }],
  });
  // Only the action row: a world-board Post button in the body is a .gx-act too.
  const btns = [...sh.panel.querySelectorAll<HTMLButtonElement>(".gx-acts > .gx-act")];
  const kick = sh.panel.querySelector(".gx-kicker");
  const refresh = () => {
    if (kick) kick.textContent = `${g.pearls} Pearls`;
    ids.forEach((id, k) => setSub(btns[k], label(id), sub(id), g.perks[id] >= perkDef(id).max || g.pearls < perkCost(g, id)));
  };
  refresh();
  openKind = "perks";
  refresher = refresh;
}

/** The building book: every level found so far with its picture, and what is still hidden. */
export function bookPanel(sh: Shell, found: number, thumb: (lv: number) => string, back: () => void): void {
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
      ),
    );
  }
  showPanel(sh, {
    kicker: `${Math.min(found, NAMED)} of ${BUILDINGS.length} found${found > NAMED ? ` · ${found - NAMED} Wonders` : ""}`,
    title: "Building book",
    body: [blurb("Merge two of the same building to make the next one. Past the Palace come Wonders, and they never end."), h("div", { class: "mi-book" }, ...cells)],
    actions: [{ label: "Back", primary: true, onClick: back }],
  });
}

export function sailPanel(sh: Shell, g: Game, onSail: () => void, back: () => void): void {
  const next = islandDef(g.isle.idx + 1);
  showPanel(sh, {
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

export function awayPanel(sh: Shell, coins: number, seconds: number, back: () => void): void {
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  showPanel(sh, {
    kicker: "While you were away",
    title: `+${shortCoins(coins)} coins`,
    body: [blurb(`Your island kept working for ${hrs ? `${hrs} h ` : ""}${mins} min at half speed. The Long Nap perk lets it work longer.`)],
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
    ["Rush", "Island Rush is the daily: five minutes, one island, no perks. Earn as many coins as you can."],
  ];
  showPanel(sh, {
    title: "How to play",
    body: [h("dl", { class: "gx-facts mi-how" }, ...rows.flatMap(([k, v]) => [h("dt", null, k), h("dd", null, v)]))],
    actions: [{ label: "Back", primary: true, onClick: back }],
  });
}
