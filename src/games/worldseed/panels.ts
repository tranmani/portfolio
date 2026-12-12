/**
 * Worldseed's screens between worlds (seed reward, Wonder, Waystation shop,
 * upgrade and trim pickers, the route chart) and before a voyage (gardener
 * and Bloom level), plus the bag, the Wonders and the how-to.
 */
import { h, showPanel, type Action, type Shell } from "../core/ui";
import { BLOOMS, GARDENERS, MAX_BLOOM, VOYAGE, biomeDef, cardDef, gardenerDef, wildDef, wonderDef, type GardenerId } from "./content";
import { FEATS, gardenerOpen } from "./feats";
import { costOf } from "./rules";
import type { Card, Voyage } from "./state";
import { REROLL_PRICE, MIN_BAG, buy, forge, isWildStage, leaveShop, pickRoute, reroll, skipCard, skipTool, skipWonder, stageName, tagText, takeCard, takeWonder, targetFor, trim, wildFor } from "./voyage";
import { biomeIcon, cardIcon, gardenerIcon, wonderIcon } from "./icons";

const blurb = (text: string) => h("p", { class: "gx-blurb" }, text);
const cardName = (c: Card) => cardDef(c.id).name + (c.plus ? "+" : "");
const cardText = (c: Card) => (c.plus ? cardDef(c.id).textPlus : cardDef(c.id).text);
const cardSub = (v: Voyage, c: Card) => `${costOf(v, c)} sun · ${cardText(c)}`;
const kicker = (v: Voyage) => `${v.dust} Stardust · ${stageName(v)}`;

/** Shows the screen for the voyage's current between-worlds step. `next` runs after every choice. */
export function stepPanel(sh: Shell, v: Voyage, next: () => void): void {
  const again = () => stepPanel(sh, v, next);
  const o = v.offer;
  switch (v.step) {
    case "greenhouse":
    case "wonder": {
      const ws = o?.wonders ?? [];
      showPanel(sh, {
        kicker: v.step === "greenhouse" ? "Greenhouse" : kicker(v),
        title: "Choose a Wonder",
        body: [blurb("Wonders last the whole voyage.")],
        actions: [
          ...ws.map<Action>((id, i) => ({ label: wonderDef(id).name, sub: wonderDef(id).text, icon: wonderIcon(id, wonderDef(id).name), onClick: () => (takeWonder(v, i), next()) })),
          { label: "Skip", onClick: () => (skipWonder(v), next()) },
        ],
      });
      return;
    }
    case "reward": {
      const cards = o?.cards ?? [];
      const rr = o && o.free > 0 ? `Reroll (${o.free} free)` : `Reroll (${REROLL_PRICE} Stardust)`;
      showPanel(sh, {
        kicker: kicker(v),
        title: "Add a seed to your bag",
        actions: [
          ...cards.map<Action>((c, i) => ({ label: cardName(c), sub: cardSub(v, c), icon: cardIcon(c.id, c.plus), onClick: () => (takeCard(v, i), next()) })),
          { label: rr, disabled: !o || (o.free <= 0 && v.dust < REROLL_PRICE), onClick: () => (reroll(v), next()) },
          { label: "Skip", sub: "+5 Stardust", onClick: () => (skipCard(v), next()) },
        ],
      });
      return;
    }
    case "shop": {
      const items = o?.shop ?? [];
      const actions: Action[] = items.map((it, i) => {
        const poor = v.dust < it.price;
        const price = it.sold ? "Sold" : `${it.price} Stardust`;
        if (it.kind === "card") {
          const c = it.card!;
          return { label: cardName(c), sub: `${price} · ${cardSub(v, c)}`, icon: cardIcon(c.id, c.plus), disabled: it.sold || poor, onClick: () => (buy(v, i), next()) };
        }
        if (it.kind === "wonder") {
          const d = wonderDef(it.wonder!);
          return { label: d.name, sub: `${price} · ${d.text}`, icon: wonderIcon(d.id, d.name), disabled: it.sold || poor || v.wonders.includes(d.id), onClick: () => (buy(v, i), next()) };
        }
        const isForge = it.kind === "forge";
        const can = isForge ? v.bag.some((c) => !c.plus) : v.bag.length > MIN_BAG;
        return {
          label: isForge ? "Upgrade a card" : "Remove a card",
          sub: `${price} · ${isForge ? "Make one seed stronger" : can ? "Thin your bag" : `Your bag needs at least ${MIN_BAG + 1} cards`}`,
          disabled: it.sold || poor || !can,
          onClick: () => (buy(v, i), next()),
        };
      });
      const rr = o && o.free > 0 ? `Restock (${o.free} free)` : `Restock (${REROLL_PRICE} Stardust)`;
      actions.push({ label: rr, disabled: !o || (o.free <= 0 && v.dust < REROLL_PRICE), onClick: () => (reroll(v), next()) });
      actions.push({ label: "Bag", sub: `${v.bag.length} cards`, onClick: () => bagPanel(sh, v, again) });
      actions.push({ label: "Sail on", primary: true, onClick: () => (leaveShop(v), next()) });
      showPanel(sh, { kicker: kicker(v), title: "Waystation", body: [blurb("Spend Stardust on seeds, Wonders and care for your bag.")], actions });
      return;
    }
    case "forge":
    case "trim": {
      const isForge = v.step === "forge";
      const seen = new Map<string, { i: number; n: number }>();
      v.bag.forEach((c, i) => {
        if (isForge && c.plus) return;
        const k = `${c.id}${c.plus}`;
        const s = seen.get(k);
        if (s) s.n++;
        else seen.set(k, { i, n: 1 });
      });
      const picks = [...seen.values()];
      const actions: Action[] = picks.map(({ i, n }) => {
        const c = v.bag[i]!;
        const up: Card = { id: c.id, plus: true };
        return {
          label: `${cardName(c)}${n > 1 ? ` ×${n}` : ""}`,
          sub: isForge ? `Becomes: ${cardSub(v, up)}` : cardSub(v, c),
          icon: cardIcon(c.id, c.plus),
          onClick: () => ((isForge ? forge(v, i) : trim(v, i)), next()),
        };
      });
      actions.push({ label: isForge ? "Keep them as they are" : "Keep every card", onClick: () => (skipTool(v), next()) });
      showPanel(sh, {
        kicker: kicker(v),
        title: isForge ? "Upgrade a card" : "Remove a card",
        body: [blurb(isForge ? "Pick a seed to make stronger for the rest of the voyage." : "A smaller bag draws your best seeds more often.")],
        actions,
      });
      return;
    }
    case "route": {
      const routes = o?.routes ?? [];
      const at = v.stage + 1;
      const after = isWildStage(at + 1) && at + 1 < VOYAGE ? ` After it comes ${wildDef(wildFor(at + 1)).name}, a wild world.` : "";
      showPanel(sh, {
        kicker: kicker(v),
        title: "Chart a course",
        body: [blurb(`Pick the next world: ${stageName(v, at)}.${after}`)],
        actions: routes.map<Action>((r, i) => {
          const b = biomeDef(r.biome);
          return {
            label: b.name,
            sub: `${tagText(r.tag)} · Life target ${targetFor(v, at, r.tag)} · ${b.hazard}`,
            icon: biomeIcon(r.biome),
            onClick: () => (pickRoute(v, i), next()),
          };
        }),
      });
      return;
    }
    default:
      next();
  }
}

/** The bag, grouped, with draw and discard counts while a world is on. */
export function bagPanel(sh: Shell, v: Voyage, back: () => void): void {
  const groups = new Map<string, { c: Card; n: number }>();
  for (const c of v.bag) {
    const k = `${c.id}${c.plus}`;
    const g = groups.get(k);
    if (g) g.n++;
    else groups.set(k, { c, n: 1 });
  }
  const list = h(
    "ul",
    { class: "ws-list" },
    ...[...groups.values()].map(({ c, n }) =>
      h("li", null, h("img", { src: cardIcon(c.id, c.plus), alt: "", width: "40", height: "40" }), h("span", null, h("b", null, `${cardName(c)}${n > 1 ? ` ×${n}` : ""}`), h("small", null, cardSub(v, c)))),
    ),
  );
  const piles = v.world && v.step === "world" ? blurb(`${v.draw.length} to draw, ${v.discard.length + (v.held?.length ?? 0)} played or discarded. Played cards come back once the bag is empty; Sprout and Sunflare wait for the next season.`) : null;
  showPanel(sh, { kicker: `${v.bag.length} cards`, title: "Your bag", body: piles ? [piles, list] : [list], actions: [{ label: "Back", primary: true, onClick: back }] });
}

export function wondersPanel(sh: Shell, v: Voyage, back: () => void): void {
  const body: HTMLElement[] = v.wonders.length
    ? [h("ul", { class: "ws-list" }, ...v.wonders.map((id) => h("li", null, h("img", { src: wonderIcon(id, wonderDef(id).name), alt: "", width: "40", height: "40" }), h("span", null, h("b", null, wonderDef(id).name), h("small", null, wonderDef(id).text)))))]
    : [blurb("No Wonders yet. Wild worlds, heavy routes and Waystations give them.")];
  const g = gardenerDef(v.gardener);
  body.unshift(blurb(`${g.name} ${g.title}: ${g.text}${v.bloomLv ? ` Bloom level ${v.bloomLv}.` : ""}`));
  showPanel(sh, { kicker: `${v.wonders.length} Wonders`, title: "Wonders", body, actions: [{ label: "Back", primary: true, onClick: back }] });
}

export function gardenerPanel(sh: Shell, onPick: (g: GardenerId) => void, back: () => void): void {
  showPanel(sh, {
    kicker: "New voyage",
    title: "Choose a gardener",
    actions: [
      ...GARDENERS.map<Action>((g) => {
        const open = gardenerOpen(g.id);
        const feat = FEATS.find((f) => f.id === g.feat);
        return {
          label: `${g.name} ${g.title}`,
          sub: open ? g.text : `Opens with the achievement ${feat?.name ?? ""}: ${feat?.text ?? ""}`,
          icon: gardenerIcon(g.id),
          disabled: !open,
          onClick: () => onPick(g.id),
        };
      }),
      { label: "Back", onClick: back },
    ],
  });
}

export function bloomPanel(sh: Shell, open: number, onPick: (lv: number) => void, back: () => void): void {
  const lv: Action[] = [];
  for (let i = open; i >= 0; i--) {
    lv.push({ label: i ? `Bloom ${i}` : "Bloom 0", sub: i ? `${BLOOMS[i]} Plus every level below. Score ×${(1 + i * 0.1).toFixed(1)}.` : BLOOMS[0]!, primary: i === open, onClick: () => onPick(i) });
  }
  lv.push({ label: "Back", onClick: back });
  showPanel(sh, {
    kicker: `${open} of ${MAX_BLOOM} open`,
    title: "Bloom level",
    body: [blurb("Each level makes the voyage harder and pays more Starlight. Win at your highest level to open the next.")],
    actions: lv,
  });
}

export function howPanel(sh: Shell, back: () => void): void {
  const li = (t: string) => h("li", null, t);
  showPanel(sh, {
    title: "How to play",
    body: [
      h(
        "ul",
        { class: "gx-how" },
        li("Each world is a bare planet. Gather its Life target before its seasons run out and it blooms."),
        li("Every season you get 3 sun and a hand of seed cards. Pick a card, then a lit tile. The number on each tile is the Life it adds every season."),
        li("Life grows in steps: Lichen on rock, Algae in water, Dune Grass on sand. Moss and Meadow grow on those, Trees, Blossoms and Coral on top."),
        li("Neighbours matter: Moss next to Moss, Trees in forests, Blossoms by a Hive."),
        li("End the season: every living tile yields its Life. Frost, drought, blight and meteors change the ground, so read the forecast."),
        li("Between worlds, add seeds, find Wonders, visit Waystations and chart your course. Three systems of three worlds win the voyage."),
        li("Every voyage pays Starlight. Spend it in the Observatory and the Seed Vault, open new gardeners, then climb the Bloom levels. Past the last world the Endless goes on."),
        li("Keys: 1 to 6 pick a card, arrows or Q and E move between lit tiles, Enter plants, Space ends the season, U undoes, B shows the bag."),
      ),
    ],
    actions: [{ label: "Back", primary: true, onClick: back }],
  });
}
