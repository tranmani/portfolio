import { shortNum } from "../core/canvas";
import { load, save } from "../core/store";
import { h, showPanel, toast, track, type Action, type Shell } from "../core/ui";
import { FEATS, HEROES, ITEMS, MAX_PRESSURE, MONS, PERKS, PRESSURE, RELICS, type HeroId, type ItemId, type MonKind } from "./content";
import { abilityCd, abilityText, bloodCost, itemText, canBuy, canStrike, goldCost, healSize, offeredPerks, offeredRelics } from "./logic";
import { heroSprite, itemIcon, monSprite } from "./art";
import type { Ev, Phase, Run } from "./state";

/**
 * Deepwell's menus and between-floor panels, plus the progress kept across
 * runs: unlocked pressure, wins per hero, the bestiary and feats. Everything
 * is unlocked by playing; nothing is sold.
 */

const G = "deepwell";

export interface Meta {
  /** Highest pressure the player may pick. Winning at the top level opens the next. */
  pressure: number;
  wins: Partial<Record<HeroId, number>>;
  dex: MonKind[];
  feats: string[];
  bestDepth: number;
}

export function loadMeta(): Meta {
  const m = load<Partial<Meta>>(`${G}:meta`, {});
  return {
    pressure: Number.isInteger(m.pressure) ? Math.max(0, Math.min(MAX_PRESSURE, m.pressure!)) : 0,
    wins: m.wins && typeof m.wins === "object" ? m.wins : {},
    dex: Array.isArray(m.dex) ? m.dex.filter((k): k is MonKind => k in MONS) : [],
    feats: Array.isArray(m.feats) ? m.feats.filter((f) => typeof f === "string") : [],
    bestDepth: Number(m.bestDepth) || 0,
  };
}

export function saveMeta(m: Meta): void {
  save(`${G}:meta`, m);
}

/** The bestiary lists monsters only; powder kegs are part of the floor. */
export const DEX = (Object.keys(MONS) as MonKind[]).filter((k) => !MONS[k].prop);

/** A hero with an unlock feat stays locked until that feat is earned. */
export const heroOpen = (meta: Meta, id: HeroId) => {
  const need = HEROES.find((x) => x.id === id)?.unlock;
  return !need || meta.feats.includes(need);
};

// ---- Feats ----

/** Checks a turn's outcome for feats and returns the names of any newly earned. */
export function checkFeats(meta: Meta, r: Run, ev: Ev[], before: Phase): string[] {
  const got: string[] = [];
  const earn = (id: string) => {
    if (meta.feats.includes(id)) return;
    meta.feats.push(id);
    track("feat", { id });
    got.push(FEATS.find((f) => f.id === id)?.name ?? id);
  };
  for (const k of r.seen) if (!meta.dex.includes(k)) meta.dex.push(k);
  meta.bestDepth = Math.max(meta.bestDepth, r.depth);
  if (r.depth >= 5) earn("f5");
  const deaths = ev.filter((e) => e.t === "die" && !MONS[e.kind].prop);
  if (deaths.some((e) => e.t === "die" && e.keg)) earn("demo");
  if ((r.shrines ?? 0) >= 3) earn("pilgrim");
  for (const e of deaths) {
    if (e.t !== "die") continue;
    if (e.kind === "mimic") earn("mimic");
    if (e.kind === "ratking") earn("b1");
    if (e.kind === "boneknight") earn("b2");
    if (e.kind === "sporemother") earn("b3");
    if (e.kind === "serpent") earn("b4");
  }
  if (deaths.length >= 3) earn("triple");
  if (r.p.coins >= 300) earn("rich");
  if (r.abyss && r.depth >= 40) earn("abyss");
  if (before === "play" && (r.phase === "perk" || r.phase === "relic" || r.phase === "won") && r.depth >= 6 && r.floorHits === 0) earn("clean");
  if (r.phase === "won" && before === "play") {
    earn("win");
    earn(`w${r.hero}`);
    if (r.pressure >= 5) earn("p5");
    if (r.pressure >= 10) earn("p10");
  }
  if (DEX.every((k) => meta.dex.includes(k))) earn("dex");
  return got;
}

// ---- Run setup ----

export function heroPanel(sh: Shell, meta: Meta, onPick: (id: HeroId) => void, onBack: () => void): void {
  const actions: Action[] = HEROES.map((x) => {
    const open = heroOpen(meta, x.id);
    const need = FEATS.find((f) => f.id === x.unlock)?.name;
    return {
      label: open ? `${x.name}${meta.wins[x.id] ? ` · ${meta.wins[x.id]} ${meta.wins[x.id] === 1 ? "win" : "wins"}` : ""}` : `${x.name} · locked`,
      sub: open ? `${x.text} ${x.hp} HP, ${x.atk} ATK. ${x.ability}: ${x.abilityText}` : `Earn the feat "${need ?? x.unlock}" to unlock. ${x.text}`,
      disabled: !open,
      onClick: () => {
        if (open) onPick(x.id);
      },
    };
  });
  actions.push({ label: "Back", onClick: onBack });
  showPanel(sh, { kicker: "New Game", title: "Choose your hero", actions });
}

export function pressurePanel(sh: Shell, meta: Meta, onPick: (p: number) => void, onBack: () => void): void {
  const actions: Action[] = [];
  for (let p = meta.pressure; p >= 0; p--) {
    actions.push({
      label: p === 0 ? "Normal" : `Difficulty ${p}`,
      sub: p === 0 ? "Base difficulty." : `${PRESSURE[p - 1]}${p > 1 ? " Plus all lower modifiers." : ""}`,
      primary: p === meta.pressure,
      onClick: () => onPick(p),
    });
  }
  actions.push({ label: "Back", onClick: onBack });
  showPanel(sh, {
    kicker: "Difficulty",
    title: "Select difficulty",
    body: [h("p", { class: "gx-blurb" }, "Win on your highest difficulty to unlock the next one. Each level adds a modifier and a score bonus.")],
    actions,
  });
}

// ---- Between floors ----

const roman = ["", "I", "II", "III", "IV", "V", "VI"];

export function perkPanel(sh: Shell, r: Run, onChoose: (id: string | null) => void): void {
  const offers = offeredPerks(r);
  const actions: Action[] = offers.map((x) => {
    const lv = (r.p.perks[x.id] ?? 0) + 1;
    return { label: `${x.name}${x.max > 1 ? ` ${roman[lv] ?? lv}` : ""}`, sub: x.text, ref: award(x.name, false), onClick: () => onChoose(x.id) };
  });
  if (!actions.length) actions.push({ label: "Continue", primary: true, onClick: () => onChoose(null) });
  showPanel(sh, {
    modal: { kind: "perk" },
    kicker: `Floor ${r.depth} cleared`,
    title: offers.length ? "Choose a perk" : "All perks maxed",
    body: [h("p", { class: "gx-blurb" }, `HP ${Math.max(0, r.p.hp)}/${r.p.max} · ${r.p.coins} gold`)],
    actions,
  });
}

export function relicPanel(sh: Shell, r: Run, onChoose: (id: string | null) => void): void {
  const offers = offeredRelics(r);
  const actions: Action[] = offers.map((x) => ({ label: x.name, sub: x.text, ref: award(x.name, true), onClick: () => onChoose(x.id) }));
  if (!actions.length) actions.push({ label: "Continue", primary: true, onClick: () => onChoose(null) });
  showPanel(sh, {
    modal: { kind: "relic" },
    kicker: r.abyss && r.depth === 25 ? "Into the Abyss" : "Boss defeated",
    title: offers.length ? "Choose a relic" : "All relics owned",
    body: [h("p", { class: "gx-blurb" }, "Relics are passive items that last the whole run.")],
    actions,
  });
}

/** Rest heals to full unless pressure or the idol cut it down; say what it really gives. */
function restText(r: Run): string {
  const n = Math.min(healSize(r, r.p.max, true), r.p.max - r.p.hp);
  return r.p.hp + n >= r.p.max ? "Full HP restore." : `Restore ${n} HP.`;
}

export function shopPanel(sh: Shell, r: Run, onBuy: (i: number) => void, onLeave: () => void): void {
  const actions: Action[] = r.shop.map((w, i) => ({
    label: w.sold ? `${w.name} · sold` : `${w.name} · ${w.cost} gold`,
    // Items are described from the run as it is now, so a relic bought here updates them.
    sub: w.id === "rest" ? restText(r) : w.id in ITEMS ? itemText(r, w.id as ItemId) : w.text,
    onClick: () => {
      shopPick = i;
      shopAt = r.depth;
      onBuy(i);
    },
  }));
  const exit: Action = { label: "Next floor", glyph: "play", primary: true, onClick: () => { shopPick = -1; onLeave(); } };
  showPanel(sh, {
    modal: { kind: "shop", scroll: true, footer: [exit] },
    kicker: `Shop · floor ${r.depth}`,
    title: `${r.p.coins} gold`,
    body: [h("p", { class: "gx-blurb" }, `HP ${Math.max(0, r.p.hp)}/${r.p.max} · Inventory ${r.p.items.length}/${r.p.slots}`)],
    actions,
  });
  const btns = sh.panel.querySelectorAll<HTMLButtonElement>(".gx-act");
  r.shop.forEach((w, i) => {
    const b = btns[i];
    if (b && !canBuy(r, w)) b.disabled = true;
  });
  // After a purchase, stay on that ware (or the next one still for sale); a fresh shop starts on the exit.
  // Focusing without preventScroll scrolls a tall shop so the focused button is always in view.
  const list = [...btns];
  const ware = shopPick >= 0 && shopAt === r.depth ? (list.slice(shopPick, r.shop.length).find((b) => !b.disabled) ?? list.slice(0, shopPick).find((b) => !b.disabled)) : undefined;
  (ware ?? sh.panel.querySelector<HTMLButtonElement>(".gx-primary"))?.focus();
}
let shopPick = -1;

/** A shrine on the floor: trade blood for a perk, gold for a relic, or pray for a little help. */
export function shrinePanel(sh: Shell, r: Run, onChoose: (id: string | null) => void): void {
  const actions: Action[] = r.offers.map((id) => {
    const ok = canStrike(r, id);
    if (id.startsWith("blood:")) {
      const x = PERKS.find((o) => o.id === id.slice(6));
      return { label: `${x?.name ?? "Perk"} · ${bloodCost(r)} HP`, sub: `Blood bargain. ${x?.text ?? ""}${ok ? "" : " You are too hurt to pay."}`, disabled: !ok, onClick: () => onChoose(id) };
    }
    if (id.startsWith("gold:")) {
      const x = RELICS.find((o) => o.id === id.slice(5));
      return { label: `${x?.name ?? "Whetstone"} · ${goldCost(r)} gold`, sub: `Gold offering. ${x?.text ?? "+1 ATK."}${ok ? "" : " Not enough gold."}`, disabled: !ok, onClick: () => onChoose(id) };
    }
    return { label: "Pray", sub: "Heal 3 and gain 1 ward. Uses up the shrine.", onClick: () => onChoose(id) };
  });
  actions.push({ label: "Leave it", primary: true, sub: "The shrine stays; step on it again later.", onClick: () => onChoose(null) });
  showPanel(sh, {
    modal: { kind: "shrine", cancel: () => onChoose(null) },
    kicker: `Shrine · floor ${r.depth}`,
    title: "Make an offering",
    body: [h("p", { class: "gx-blurb" }, `HP ${Math.max(0, r.p.hp)}/${r.p.max} · ${r.p.coins} gold. One bargain per shrine.`)],
    actions,
  });
}
let shopAt = 0;

export function wonPanel(sh: Shell, r: Run, onAbyss: () => void, onEnd: () => void): void {
  showPanel(sh, {
    modal: { kind: "victory" },
    kicker: "Victory",
    title: "Final boss defeated",
    body: [
      h("p", { class: "gx-big" }, shortNum(r.score)),
      h("p", { class: "gx-blurb" }, `You reached the bottom in ${r.turns} turns. Below it lies the Abyss: endless floors that turn harder every three, and spikes that crack through the floor if you linger.`),
    ],
    actions: [
      { label: "Endless mode: the Abyss", sub: "Your score keeps counting", primary: true, onClick: onAbyss },
      { label: "End run", sub: "Submit your score now", onClick: onEnd },
    ],
  });
}

// ---- Collection screens ----

/** A canvas icon for a panel cell, drawn at twice its shown size for sharp edges. */
function iconEl(draw: (c: CanvasRenderingContext2D, s: number) => void): HTMLCanvasElement {
  const s = 72;
  const el = h("canvas", { width: String(s), height: String(s), "aria-hidden": "true" });
  const c = el.getContext("2d");
  if (c) draw(c, s);
  return el;
}

/** Relics and perks have no art of their own: a gem (relic) or a round seal (perk) with the initial. */
function badge(name: string, relic: boolean): HTMLCanvasElement {
  return iconEl((c, s) => {
    const m = s / 2;
    c.fillStyle = relic ? "#f2c35c" : "#4a4152";
    c.beginPath();
    if (relic) {
      c.moveTo(m, s * 0.06);
      c.lineTo(s * 0.94, m);
      c.lineTo(m, s * 0.94);
      c.lineTo(s * 0.06, m);
    } else c.arc(m, m, s * 0.44, 0, Math.PI * 2);
    c.closePath();
    c.fill();
    c.fillStyle = relic ? "#3a2a12" : "#f3ead8";
    c.font = `900 ${Math.round(s * 0.42)}px Nunito, system-ui, sans-serif`;
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText(name.charAt(0).toUpperCase(), m, m + s * 0.03);
  });
}

/** Show the same seal here and beside its entry in Inventory. */
function award(name: string, relic: boolean) {
  return (button: HTMLButtonElement) => {
    const seal = badge(name, relic);
    seal.className = "gx-ico";
    button.classList.add("gx-has-ico");
    button.prepend(seal);
  };
}

function cell(icon: HTMLCanvasElement | null, name: string, text: string, cls = "dw-cell"): HTMLElement {
  return h("li", { class: cls }, icon ?? h("span", { class: "dw-slot", "aria-hidden": "true" }), h("b", null, name), h("span", null, text));
}

export function buildPanel(sh: Shell, r: Run, onBack: () => void): void {
  const hero = HEROES.find((x) => x.id === r.hero)!;
  const p = r.p;
  const rows: Node[] = [];
  const add = (k: string, v: string) => rows.push(h("dt", null, k), h("dd", null, v));
  add("Hero", `${hero.name}, Difficulty ${r.pressure}`);
  add("HP", `${Math.max(0, p.hp)} / ${p.max}`);
  add("ATK", String(p.atk));
  add("Gold", String(p.coins));
  const cd = p.cd > 0 ? `Ready in ${p.cd} ${p.cd === 1 ? "turn" : "turns"}.` : "Ready.";
  const body: Node[] = [
    h("dl", { class: "gx-facts" }, ...rows),
    h("h3", { class: "dw-sub" }, "Ability"),
    h("ul", { class: "dw-grid dw-wide" }, cell(iconEl((c, s) => c.drawImage(heroSprite(hero.id, s), 0, 0, s, s)), hero.ability, `${abilityText(r)} ${cd} Cooldown ${abilityCd(r)} turns.`)),
    h("h3", { class: "dw-sub" }, `Items ${p.items.length}/${p.slots}`),
  ];
  const items: Node[] = [];
  for (let i = 0; i < p.slots; i++) {
    const it = p.items[i];
    items.push(it ? cell(iconEl((c, s) => c.drawImage(itemIcon(it, s), 0, 0, s, s)), `${i + 1}. ${ITEMS[it].name}`, itemText(r, it)) : cell(null, "Empty", "Chests and shops fill it.", "dw-cell dw-empty"));
  }
  body.push(h("ul", { class: "dw-grid dw-inv" }, ...items));
  const relics = r.relics.map((id) => RELICS.find((o) => o.id === id)).filter((x) => !!x);
  body.push(h("h3", { class: "dw-sub" }, `Relics ${relics.length}`));
  body.push(relics.length ? h("ul", { class: "dw-grid" }, ...relics.map((x) => cell(badge(x.name, true), x.name, x.text))) : h("p", { class: "gx-blurb" }, "No relics yet. Bosses and deep chests drop them."));
  const perks = Object.entries(p.perks)
    .filter(([, n]) => n > 0)
    .map(([id, n]) => [PERKS.find((o) => o.id === id), n] as const)
    .filter(([x]) => !!x);
  body.push(h("h3", { class: "dw-sub" }, `Perks ${perks.length}`));
  body.push(perks.length ? h("ul", { class: "dw-grid" }, ...perks.map(([x, n]) => cell(badge(x!.name, false), `${x!.name}${n > 1 ? ` ×${n}` : ""}`, x!.text))) : h("p", { class: "gx-blurb" }, "No perks yet. Each stairs you reach offers one."));
  showPanel(sh, {
    modal: { kind: "inventory", scroll: true, closeKeys: ["KeyI", "KeyB"] },
    kicker: `Floor ${r.depth}`,
    title: "Inventory",
    body,
    actions: [{ label: "Back", primary: true, onClick: onBack }],
  });
}

export function dexPanel(sh: Shell, meta: Meta, onBack: () => void): void {
  const items: Node[] = [];
  for (const k of DEX) {
    const m = MONS[k];
    const known = meta.dex.includes(k);
    const icon = monSprite(k, false, 40);
    const img = h("canvas", { class: "dw-icon", width: String(icon.width), height: String(icon.height), "aria-hidden": "true" });
    img.getContext("2d")?.drawImage(icon, 0, 0);
    if (!known) img.style.filter = "brightness(0)";
    items.push(
      h(
        "li",
        { class: "dw-mon" },
        img,
        h("span", null, h("b", null, known ? m.name : "???"), known ? ` HP ${m.hp} · DMG ${m.dmg}. ${m.text}` : " Not encountered yet."),
      ),
    );
  }
  const seen = DEX.filter((k) => meta.dex.includes(k)).length;
  showPanel(sh, {
    kicker: `${seen} of ${DEX.length} met`,
    title: "Bestiary",
    body: [h("ul", { class: "dw-list" }, ...items)],
    actions: [{ label: "Back", primary: true, onClick: onBack }],
  });
}

export function featsPanel(sh: Shell, meta: Meta, onBack: () => void): void {
  const items = FEATS.map((f) => {
    const done = meta.feats.includes(f.id);
    return h("li", { class: done ? "dw-done" : "" }, h("b", null, `${done ? "✓ " : ""}${f.name}`), ` ${f.text}`);
  });
  const wins = HEROES.map((x) => `${x.name} ${meta.wins[x.id] ?? 0}`).join(" · ");
  showPanel(sh, {
    kicker: `${meta.feats.length}/${FEATS.length} unlocked`,
    title: "Achievements",
    body: [
      h("dl", { class: "gx-facts" }, h("dt", null, "Deepest floor"), h("dd", null, String(meta.bestDepth)), h("dt", null, "Difficulty unlocked"), h("dd", null, `${meta.pressure} of ${MAX_PRESSURE}`), h("dt", null, "Wins"), h("dd", null, wins)),
      h("ul", { class: "dw-list" }, ...items),
    ],
    actions: [{ label: "Back", primary: true, onClick: onBack }],
  });
}

export function announce(sh: Shell, names: string[]): void {
  if (names.length) toast(sh, `Achievement: ${names.join(", ")}`, 2400);
}
