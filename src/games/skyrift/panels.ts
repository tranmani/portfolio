/**
 * Skyrift's screens around the flying: ship and difficulty pickers, the
 * hangar (boss mods, upgrade cards, the shop), the loadout sheet and the
 * how-to. Button pictures are drawn in code.
 */
import { gameBySlug } from "../catalog";
import { roundRect } from "../core/canvas";
import { h, showPanel, type Action, type Shell } from "../core/ui";
import { DIFF_RULES, MODS, SECTORS, SHIPS, WEAPONS, MODULES, biomeOf, isBossSector, bossFor, modDef, moduleDef, shipDef, weaponDef, type ModId } from "./content";
import { calcStats, type Carry } from "./world";
import { SKIP_SCRAP, maxHp, rerollCost, routes, shop, type Hangar } from "./hangar";
import { riftDef, type RiftId } from "./rifts";
import { contractFor, contractText, rewardText } from "./contracts";
import type { Card, ShopItem } from "./upgrades";
import { journal, shipOpen } from "./feats";

// ---- Pictures ----

const icons = new Map<string, string>();

function icon(key: string, paint: (c: CanvasRenderingContext2D, s: number) => void): string {
  const got = icons.get(key);
  if (got) return got;
  const s = 96;
  const cv = document.createElement("canvas");
  cv.width = cv.height = s;
  const c = cv.getContext("2d");
  if (!c) return "";
  paint(c, s);
  const url = cv.toDataURL("image/png");
  icons.set(key, url);
  return url;
}

const hex = (n: number) => `#${n.toString(16).padStart(6, "0")}`;

const COLOR: Record<string, string> = {
  pulse: "#46c6ff",
  seeker: "#ff8a3d",
  rail: "#7ef3ff",
  aegis: "#ffd27a",
  arc: "#9fd2ff",
  flak: "#ffe35a",
  drones: "#b78bff",
  capacitor: "#5dd6a0",
  payload: "#ff9d5c",
  lens: "#ff6fb1",
  plating: "#b8b0c8",
  reactor: "#ff5a5a",
  barrier: "#57d7ff",
  magnet: "#ffd45a",
  thrusters: "#8affc1",
};

const LABEL: Record<string, string> = {
  pulse: "PLS", seeker: "MSL", rail: "RAIL", aegis: "ORB", arc: "ARC", flak: "FLK", drones: "DRN",
  capacitor: "CD", payload: "AREA", lens: "CRIT", plating: "ARM", reactor: "DMG", barrier: "SHD", magnet: "MAG", thrusters: "SPD",
};

/** A badge: hexagon for weapons, rounded square for modules, diamond for mods. */
function badge(c: CanvasRenderingContext2D, s: number, shape: "hex" | "sq" | "dia", fill: string, text: string, gold = false): void {
  const m = s / 2;
  c.beginPath();
  if (shape === "hex") for (let i = 0; i < 6; i++) c.lineTo(m + Math.cos((i / 6) * Math.PI * 2) * s * 0.44, m + Math.sin((i / 6) * Math.PI * 2) * s * 0.44);
  else if (shape === "dia") {
    c.moveTo(m, s * 0.05);
    c.lineTo(s * 0.95, m);
    c.lineTo(m, s * 0.95);
    c.lineTo(s * 0.05, m);
  } else roundRect(c, s * 0.1, s * 0.1, s * 0.8, s * 0.8, s * 0.16);
  c.closePath();
  c.fillStyle = "#140c24";
  c.fill();
  c.lineWidth = s * 0.07;
  c.strokeStyle = gold ? "#ffd27a" : fill;
  c.stroke();
  c.fillStyle = fill;
  c.font = `900 ${text.length > 3 ? s * 0.22 : s * 0.28}px Nunito, system-ui, sans-serif`;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillText(text, m, m + s * 0.02);
}

const MOD_COLOR = "#ff5fd2";

export const weaponIcon = (id: string, evo = false): string => icon(`w${id}${evo}`, (c, s) => badge(c, s, "hex", COLOR[id] ?? "#fff", LABEL[id] ?? "?", evo));
export const moduleIcon = (id: string): string => icon(`m${id}`, (c, s) => badge(c, s, "sq", COLOR[id] ?? "#fff", LABEL[id] ?? "?"));
export const modIcon = (id: string): string => icon(`x${id}`, (c, s) => badge(c, s, "dia", MOD_COLOR, modDef(id).name.slice(0, 2).toUpperCase()));
const plainIcon = (key: string, color: string, text: string): string => icon(key, (c, s) => badge(c, s, "sq", color, text));

export function shipIcon(id: string): string {
  return icon(`s${id}`, (c, s) => {
    const d = shipDef(id);
    c.fillStyle = "#140c24";
    c.beginPath();
    c.arc(s / 2, s / 2, s * 0.46, 0, Math.PI * 2);
    c.fill();
    c.translate(s / 2, s / 2);
    // A top-down silhouette: hull, wings, trim stripe and engine glow.
    c.fillStyle = hex(d.trim);
    c.beginPath();
    c.ellipse(0, s * 0.3, s * 0.08, s * 0.05, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = hex(d.color);
    c.beginPath();
    c.moveTo(0, -s * 0.36);
    c.lineTo(s * 0.1, s * 0.05);
    c.lineTo(s * 0.36, s * 0.2);
    c.lineTo(s * 0.1, s * 0.22);
    c.lineTo(0, s * 0.28);
    c.lineTo(-s * 0.1, s * 0.22);
    c.lineTo(-s * 0.36, s * 0.2);
    c.lineTo(-s * 0.1, s * 0.05);
    c.closePath();
    c.fill();
    c.fillStyle = hex(d.trim);
    c.fillRect(-s * 0.03, -s * 0.2, s * 0.06, s * 0.3);
    c.setTransform(1, 0, 0, 1, 0, 0);
  });
}

function cardIcon(card: Card): string {
  if (card.kind === "weapon") return weaponIcon(card.id);
  if (card.kind === "evo") return weaponIcon(card.id, true);
  if (card.kind === "module") return moduleIcon(card.id);
  if (card.kind === "repair") return plainIcon("repair", "#5dff8a", "HP");
  return plainIcon("scrap", "#ffd45a", "◆");
}

function shopIcon(item: ShopItem, h: Hangar): string {
  if (item.id === "repair") return plainIcon("repair", "#5dff8a", "HP");
  if (item.id === "cell") return plainIcon("cell", MOD_COLOR, "OD");
  if (item.id === "pick") return plainIcon("pick", "#ffd27a", "+1");
  if (item.id === "mod" && h.modFor) return modIcon(h.modFor);
  return plainIcon("reroll", "#fff", "↻");
}

// ---- Run setup ----

export function shipPanel(sh: Shell, onPick: (id: string) => void, onBack: () => void): void {
  showPanel(sh, {
    kicker: "New run",
    title: "Pick a ship",
    actions: [
      ...SHIPS.map((s): Action => {
        const open = shipOpen(s.id);
        const wins = journal.stat(`win:${s.id}`);
        const feat = s.feat ? journal.feats.find((f) => f.id === s.feat) : null;
        const stats = `HP ${s.hp} · ARM ${s.armor}${s.shield ? ` · SHD ${s.shield}` : ""} · Crit ${Math.round(s.crit * 100)}%`;
        return {
          label: `${s.name}${wins ? ` · ${wins} ${wins === 1 ? "win" : "wins"}` : ""}`,
          sub: open ? `${s.text} ${stats}` : `Locked: ${feat?.text ?? "keep playing"}`,
          disabled: !open,
          icon: shipIcon(s.id),
          onClick: () => onPick(s.id),
        };
      }),
      { label: "Back", onClick: onBack },
    ],
  });
}

export function diffPanel(sh: Shell, open: number, onPick: (d: number) => void, onBack: () => void): void {
  const actions: Action[] = [];
  for (let d = open; d >= 0; d--)
    actions.push({ label: d ? `Difficulty ${d}` : "Normal", sub: d ? `${DIFF_RULES[d]}, and all below. Score x${(1 + d * 0.15).toFixed(2)}` : DIFF_RULES[0], primary: d === open, onClick: () => onPick(d) });
  showPanel(sh, {
    kicker: "Win a run at the top difficulty to open the next",
    title: "Difficulty",
    actions: [...actions, { label: "Back", onClick: onBack }],
  });
}

// ---- Hangar ----

export interface HangarActs {
  mod: (id: ModId | null) => void;
  card: (i: number) => void;
  skip: () => void;
  reroll: () => void;
  buy: (id: ShopItem["id"]) => void;
  launch: (rift: RiftId | null) => void;
  endless: () => void;
  land: () => void;
  loadout: () => void;
  menu: () => void;
}

function hpLine(c: Carry): string {
  return `HP ${Math.ceil(c.hp)}/${maxHp(c)} · ◆ ${c.scrap} Scrap`;
}

function nextLine(c: Carry): string {
  const s = c.sector + 1;
  const b = biomeOf(s);
  return isBossSector(s) ? `Sector ${s}: ${bossFor(s).name}` : `Sector ${s} · ${b.name}`;
}

/** The next sector's contract, so the route and the build can be picked for it. */
function dealLine(c: Carry): string {
  const s = c.sector + 1;
  const d = contractFor(c.seed, s);
  return `Sector ${s} contract: ${contractText(d)}. Pays ${rewardText(d, s)}.`;
}

export function hangarPanel(sh: Shell, c: Carry, hg: Hangar, a: HangarActs): void {
  const more: Action[] = [{ label: "Loadout", sub: "Stats, weapons, modules and mods", onClick: a.loadout }];
  if (hg.step === "won") {
    showPanel(sh, {
      kicker: `${shipDef(c.ship).name} · Difficulty ${c.diff}`,
      title: "Rift cleared!",
      body: [h("p", { class: "gx-blurb" }, `All ${SECTORS} sectors and four bosses down. ${c.score.toLocaleString()} points. Land now to bank the run, or fly on into the Endless: no end, enemies scale up every sector.`)],
      actions: [
        { label: "Fly on: Endless", sub: "Keep your build. Score keeps counting.", primary: true, onClick: a.endless },
        { label: "Land", sub: "End the run here", onClick: a.land },
      ],
    });
    return;
  }
  if (hg.step === "mod") {
    showPanel(sh, {
      kicker: `Boss down · +${hg.repaired} HP · ${hpLine(c)}`,
      title: "Pick a mod",
      body: [h("p", { class: "gx-blurb" }, "Mods change the rules for the rest of the run.")],
      actions: [
        ...hg.mods.map((id): Action => ({ label: modDef(id).name, sub: modDef(id).text, icon: modIcon(id), onClick: () => a.mod(id) })),
        { label: "Skip", onClick: () => a.mod(null) },
      ],
    });
    return;
  }
  if (hg.step === "cards") {
    const cost = rerollCost(c, hg);
    showPanel(sh, {
      kicker: `Sector ${c.sector} clear${hg.repaired ? ` · +${hg.repaired} HP` : ""} · ${hpLine(c)}`,
      title: hg.picks > 1 ? `Upgrade (${hg.picks} picks)` : "Upgrade",
      body: [h("p", { class: "gx-blurb" }, dealLine(c))],
      actions: [
        ...hg.cards.map((card, i): Action => ({
          label: card.lv > 1 && card.kind !== "evo" ? `${card.title} Lv${card.lv}` : card.title,
          sub: card.text,
          icon: cardIcon(card),
          primary: card.kind === "evo",
          onClick: () => a.card(i),
        })),
        { label: cost ? `Reroll · ◆ ${cost}` : "Reroll · free", sub: "New cards", disabled: c.scrap < cost, onClick: a.reroll },
        { label: "Skip", sub: `+${SKIP_SCRAP} Scrap`, onClick: a.skip },
        ...more,
      ],
    });
    return;
  }
  const items = shop(c, hg);
  // One Launch button per rift route; before a boss there is only the one way in.
  const ways = routes(c);
  const launches: Action[] = ways.length
    ? ways.map((id, i): Action => {
        const rf = riftDef(id);
        return { label: `Launch: ${rf.name}`, sub: `${nextLine(c)} · ${rf.text}`, primary: i === 0, onClick: () => a.launch(id) };
      })
    : [{ label: "Launch", sub: nextLine(c), primary: true, onClick: () => a.launch(null) }];
  showPanel(sh, {
    kicker: hpLine(c),
    title: "Hangar shop",
    body: [
      ...(ways.length ? [h("p", { class: "gx-blurb" }, "Pick your route through the rift. Each lane changes the next sector and what it pays.")] : []),
      h("p", { class: "gx-blurb" }, dealLine(c)),
    ],
    actions: [
      ...launches,
      ...items.map((it): Action => ({ label: `${it.title} · ◆ ${it.cost}`, sub: it.text, icon: shopIcon(it, hg), disabled: c.scrap < it.cost, onClick: () => a.buy(it.id) })),
      ...more,
      { label: "Save and quit", onClick: a.menu },
    ],
  });
}

// ---- Info ----

const pct = (n: number) => `${Math.round(n * 100)}%`;

export function loadoutPanel(sh: Shell, c: Carry, onBack: () => void): void {
  // The route only lasts one sector, so the loadout shows the build without it.
  const st = calcStats({ ...c, rift: null });
  const facts = h(
    "dl",
    { class: "gx-facts" },
    ...([
      ["HP", `${Math.ceil(c.hp)}/${st.maxHp}`],
      ["Armor", String(st.armor)],
      ["Shield", String(st.shieldMax)],
      ["Crit", pct(st.crit)],
      ["Crit DMG", `x${st.critDmg.toFixed(2)}`],
      ["DMG", `x${st.dmg.toFixed(2)}`],
      ["Fire rate", `x${(1 / st.cd).toFixed(2)}`],
      ["Area", `x${st.area.toFixed(2)}`],
      ["Speed", `x${st.speed.toFixed(2)}`],
      ["Scrap gain", `x${st.scrapMul.toFixed(2)}`],
    ] as const).flatMap(([k, v]) => [h("dt", null, k), h("dd", null, v)]),
  );
  const row = (src: string, name: string, text: string) => h("li", null, h("img", { src, alt: "", width: "32", height: "32" }), h("span", null, h("b", null, name), ` ${text}`));
  const weapons = WEAPONS.filter((d) => c.weapons[d.id]).map((d) => {
    const evo = c.evo.includes(d.id);
    return row(weaponIcon(d.id, evo), evo ? d.evo : `${d.name} Lv${c.weapons[d.id]}`, evo ? d.evoText : `${d.text} Evolves at Lv5 with ${moduleDef(d.pair).name}.`);
  });
  const modules = MODULES.filter((d) => c.modules[d.id]).map((d) => row(moduleIcon(d.id), `${d.name} Lv${c.modules[d.id]}`, d.text));
  const mods = MODS.filter((d) => c.mods.includes(d.id)).map((d) => row(modIcon(d.id), d.name, d.text));
  const list = (title: string, items: HTMLElement[]) => (items.length ? [h("h3", { class: "sr-h3" }, title), h("ul", { class: "rb-list" }, ...items)] : []);
  showPanel(sh, {
    kicker: `${shipDef(c.ship).name} · Sector ${c.sector} · Difficulty ${c.diff}`,
    title: "Loadout",
    body: [facts, ...list("Weapons", weapons), ...list("Modules", modules), ...list("Mods", mods)],
    actions: [{ label: "Back", primary: true, onClick: onBack }],
  });
}

export function howPanel(sh: Shell, onBack: () => void): void {
  const info = gameBySlug("skyrift");
  showPanel(sh, {
    title: "How to play",
    body: [h("ul", { class: "gx-how" }, ...info.how.map((x) => h("li", null, x))), h("p", { class: "gx-blurb" }, `Touch: ${info.touch}`), h("p", { class: "gx-blurb" }, `Keys: ${info.keys}`)],
    actions: [{ label: "Back", primary: true, onClick: onBack }],
  });
}

/** A short line for the evolution recipes, for the pause screen. */
export function recipes(c: Carry): string {
  return WEAPONS.filter((d) => c.weapons[d.id] && !c.evo.includes(d.id))
    .map((d) => `${weaponDef(d.id).name} Lv5 + ${moduleDef(d.pair).name}`)
    .join(" · ");
}
