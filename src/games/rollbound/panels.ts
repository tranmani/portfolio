/**
 * Rollbound's screens between fights: doors, rewards, the shop, the
 * campfire, shrines, and the pickers they need (a die face, a hand, a kit,
 * a Peril level), plus the bag and foe info. Pictures are drawn in code.
 */
import { roundRect } from "../core/canvas";
import { h, showPanel, toast, type Action, type Shell } from "../core/ui";
import {
  BOSS_RULES,
  BOSSES,
  CHARMS,
  HANDS,
  KITS,
  MAX_CHARMS,
  MODS,
  PERIL_RULES,
  POTIONS,
  ROOM_INFO,
  SHRINES,
  handById,
  modInfo,
  type HandId,
  type Intent,
  type Room,
} from "./content";
import { ACTS } from "./content";
import { actName, canTake, resolveMove, restHeal, potionSlots, baseRerolls, type Offer, type Pick, type Run } from "./logic";
import { drawFace } from "./draw";
import { INK, drawFoe } from "./foes";
import { journal, kitOpen } from "./feats";

// ---- Pictures for buttons ----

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

export const faceIcon = (n: number, mod?: string): string => icon(`f${n}${mod ?? ""}`, (c, s) => drawFace(c, s * 0.12, s * 0.1, s * 0.74, n, mod));

function disc(c: CanvasRenderingContext2D, s: number, color: string): void {
  c.fillStyle = color;
  c.strokeStyle = INK;
  c.lineWidth = s * 0.05;
  c.beginPath();
  c.arc(s / 2, s / 2, s * 0.4, 0, Math.PI * 2);
  c.fill();
  c.stroke();
}

function mark(c: CanvasRenderingContext2D, s: number, t: string, color = INK): void {
  c.fillStyle = color;
  c.font = `900 ${t.length > 2 ? s * 0.26 : s * 0.38}px Nunito, system-ui, sans-serif`;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillText(t, s / 2, s / 2 + s * 0.02);
}

export const charmIcon = (id: string): string =>
  icon(`c${id}`, (c, s) => {
    const ch = CHARMS.find((x) => x.id === id);
    disc(c, s, ch?.color ?? "#999");
    if (ch?.rare) {
      c.strokeStyle = "#ffd75a";
      c.lineWidth = s * 0.04;
      c.beginPath();
      c.arc(s / 2, s / 2, s * 0.46, 0, Math.PI * 2);
      c.stroke();
    }
    mark(c, s, ch?.mark ?? "?");
  });

export const potionIcon = (id: string): string =>
  icon(`p${id}`, (c, s) => {
    const p = POTIONS.find((x) => x.id === id);
    c.fillStyle = p?.color ?? "#999";
    c.strokeStyle = INK;
    c.lineWidth = s * 0.05;
    c.beginPath();
    c.arc(s / 2, s * 0.6, s * 0.28, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.beginPath();
    c.rect(s * 0.4, s * 0.14, s * 0.2, s * 0.22);
    c.fill();
    c.stroke();
    c.fillStyle = "rgba(255,255,255,0.45)";
    c.beginPath();
    c.arc(s * 0.42, s * 0.54, s * 0.07, 0, Math.PI * 2);
    c.fill();
  });

const tomeIcon = (): string =>
  icon("tome", (c, s) => {
    c.strokeStyle = INK;
    c.lineWidth = s * 0.05;
    c.fillStyle = "#7a5ad0";
        roundRect(c, s * 0.2, s * 0.16, s * 0.6, s * 0.7, s * 0.06);
    c.fill();
    c.stroke();
    c.fillStyle = "#f3e7c9";
    c.fillRect(s * 0.26, s * 0.76, s * 0.5, s * 0.06);
    mark(c, s, "★", "#ffd75a");
  });

const heartIcon = (plus: boolean): string =>
  icon(`h${plus}`, (c, s) => {
    c.fillStyle = "#ef5b6b";
    c.strokeStyle = INK;
    c.lineWidth = s * 0.05;
    const x = s / 2;
    const y = s * 0.5;
    c.beginPath();
    c.moveTo(x, y + s * 0.3);
    c.bezierCurveTo(x - s * 0.5, y - s * 0.05, x - s * 0.25, y - s * 0.45, x, y - s * 0.15);
    c.bezierCurveTo(x + s * 0.25, y - s * 0.45, x + s * 0.5, y - s * 0.05, x, y + s * 0.3);
    c.fill();
    c.stroke();
    if (plus) mark(c, s, "+", "#fff");
  });

const hammerIcon = (): string =>
  icon("forge", (c, s) => {
    c.strokeStyle = INK;
    c.lineWidth = s * 0.05;
    c.fillStyle = "#8a5a3a";
    c.save();
    c.translate(s / 2, s / 2);
    c.rotate(-0.6);
    c.fillRect(-s * 0.05, -s * 0.1, s * 0.1, s * 0.48);
    c.strokeRect(-s * 0.05, -s * 0.1, s * 0.1, s * 0.48);
    c.fillStyle = "#9aa4b8";
    c.fillRect(-s * 0.24, -s * 0.3, s * 0.48, s * 0.2);
    c.strokeRect(-s * 0.24, -s * 0.3, s * 0.48, s * 0.2);
    c.restore();
  });

const ROOM_COLOR: Record<Room, string> = {
  fight: "#ef5b6b",
  elite: "#c0405a",
  shop: "#f4c542",
  rest: "#f07a3c",
  shrine: "#9a7ad0",
  boss: "#3a2a4a",
};

const ROOM_MARK: Record<Room, string> = { fight: "⚔", elite: "☠", shop: "$", rest: "♨", shrine: "✦", boss: "♛" };

const doorIcon = (room: Room): string =>
  icon(`d${room}`, (c, s) => {
    c.strokeStyle = INK;
    c.lineWidth = s * 0.05;
    c.fillStyle = ROOM_COLOR[room];
    c.beginPath();
    c.moveTo(s * 0.2, s * 0.9);
    c.lineTo(s * 0.2, s * 0.4);
    c.arc(s / 2, s * 0.4, s * 0.3, Math.PI, 0);
    c.lineTo(s * 0.8, s * 0.9);
    c.closePath();
    c.fill();
    c.stroke();
    mark(c, s, ROOM_MARK[room], room === "shop" ? INK : "#fff6dc");
  });

const bossIcon = (id: string): string =>
  icon(`b${id}`, (c, s) => {
    const b = BOSSES.find((x) => x.id === id) ?? BOSSES[0]!;
    c.translate(s / 2, s * 0.92);
    drawFoe(c, b.shape, b.color, s * 0.3, 0, 0);
  });

// ---- Text helpers ----

const charm = (id: string) => CHARMS.find((x) => x.id === id);
const potion = (id: string) => POTIONS.find((x) => x.id === id);

function tomeLine(r: Run, id: HandId, levels = 1): string {
  const hd = handById(id);
  const lv = r.tomes[id] ?? 0;
  const base = (n: number) => hd.base + hd.stepBase * n;
  const mult = (n: number) => +(hd.mult + hd.stepMult * n).toFixed(1);
  return `${hd.name}: Base ${base(lv)} × Mult ${mult(lv)}, then Base ${base(lv + levels)} × Mult ${mult(lv + levels)}`;
}

function offerAction(r: Run, o: Offer, onClick: () => void): Action {
  const priced = o.price > 0;
  const cost = priced ? ` · ${o.price} gold` : "";
  let label = "";
  let sub = "";
  let ico = "";
  if (o.kind === "charm") {
    const c = charm(o.id);
    label = `${c?.name ?? o.id}${c?.rare ? " (rare)" : ""}`;
    sub = c?.text ?? "";
    ico = charmIcon(o.id);
    if (r.charms.length >= MAX_CHARMS) sub += ` Relic slots full (${MAX_CHARMS}).`;
  } else if (o.kind === "face") {
    const m = modInfo(o.id as never);
    label = m.name;
    sub = `${m.text}. Pick a die face to enchant.`;
    ico = faceIcon(6, o.id);
  } else if (o.kind === "tome") {
    label = `Skill Book: ${handById(o.id as HandId).name}`;
    sub = tomeLine(r, o.id as HandId);
    ico = tomeIcon();
  } else if (o.kind === "potion") {
    const p = potion(o.id);
    label = p?.name ?? o.id;
    sub = `${p?.text ?? ""}${r.potions.length >= potionSlots(r) ? " Potion slots full." : ""}`;
    ico = potionIcon(o.id);
  } else if (o.kind === "hp") {
    label = "Vitality";
    sub = "+6 max HP";
    ico = heartIcon(true);
  } else if (o.kind === "forge") {
    label = "Pip Forge";
    sub = "Set any face of a die to any number";
    ico = hammerIcon();
  } else if (o.kind === "heal") {
    label = "Bandages";
    sub = "+20 HP";
    ico = heartIcon(false);
  }
  return { label: `${label}${o.sold ? " · sold" : cost}`, sub, icon: ico, disabled: o.sold || !canTake(r, o), onClick };
}

function statLine(r: Run): HTMLElement {
  return h("p", { class: "rb-stat" }, `HP ${r.hp}/${r.max} · ${r.gold} gold · ${r.dice.length} dice · ${r.charms.length}/${MAX_CHARMS} relics`);
}

// ---- The run's screens ----

export function doorsPanel(sh: Shell, r: Run, onPick: (room: Room) => void, onBag: () => void, onMenu: () => void): void {
  const boss = r.doors.includes("boss");
  const bossDef = r.act < ACTS ? BOSSES[r.act % ACTS] : null;
  showPanel(sh, {
    kicker: `${actName(r)} · Floor ${r.room + 1} of 6${r.peril ? ` · Ascension ${r.peril}` : ""}`,
    title: boss ? "Boss ahead" : "Choose your path",
    body: [statLine(r), r.hunted ? h("p", { class: "rb-warn" }, "You are being hunted: your next battle is an elite.") : null],
    actions: [
      ...r.doors.map((d): Action => ({
        label: d === "boss" && bossDef ? bossDef.name : ROOM_INFO[d].name,
        sub: d === "boss" && bossDef ? `Boss passive: ${BOSS_RULES.find((x) => x.id === bossDef.boss)?.text ?? ""}` : d === "rest" ? `Heal ${Math.round(restHeal(r) * 100)}% HP, forge a face or train a hand.` : ROOM_INFO[d].text,
        icon: d === "boss" && bossDef ? bossIcon(bossDef.id) : doorIcon(d),
        primary: d === "boss",
        onClick: () => onPick(d),
      })),
      { label: "Inventory", sub: "Dice, relics, Skill Books", onClick: onBag },
      { label: "Menu", sub: "Your run is saved", onClick: onMenu },
    ],
  });
}

export function rewardPanel(sh: Shell, r: Run, onTake: (i: number) => void, onSkip: () => void, onBag: () => void): void {
  const title = r.won === "boss" ? "Boss slain!" : r.won === "elite" ? "Elite slain!" : "Victory!";
  showPanel(sh, {
    kicker: "Choose your loot",
    title,
    body: [statLine(r)],
    actions: [
      ...r.offers.map((o, i) => ({ ...offerAction(r, o, () => onTake(i)), primary: false })),
      { label: "Skip", sub: "+8 gold instead", onClick: onSkip },
      { label: "Inventory", onClick: onBag },
    ],
  });
}

export function shopPanel(sh: Shell, r: Run, onBuy: (i: number) => void, onLeave: () => void, onBag: () => void): void {
  showPanel(sh, {
    kicker: `${actName(r)} · Shop`,
    title: `${r.gold} gold`,
    body: [statLine(r)],
    actions: [
      ...r.offers.map((o, i) => offerAction(r, o, () => onBuy(i))),
      { label: "Inventory", onClick: onBag },
      { label: "Leave", primary: true, onClick: onLeave },
    ],
  });
}

export function restPanel(sh: Shell, r: Run, onHeal: () => void, onForge: () => void, onStudy: () => void): void {
  const heal = Math.round(r.max * restHeal(r));
  showPanel(sh, {
    kicker: `${actName(r)} · Rest Site`,
    title: "Rest Site",
    body: [statLine(r)],
    actions: [
      { label: "Rest", sub: `+${Math.min(heal, r.max - r.hp)} HP`, icon: heartIcon(false), primary: r.hp < r.max * 0.6, disabled: r.hp >= r.max, onClick: onHeal },
      { label: "Forge", sub: "Set any face of a die to any number", icon: hammerIcon(), onClick: onForge },
      { label: "Train", sub: "+1 level to a hand", icon: tomeIcon(), onClick: onStudy },
    ],
  });
}

export function shrinePanel(sh: Shell, r: Run, onChoose: (yes: boolean) => void): void {
  const s = SHRINES.find((x) => x.id === r.shrine) ?? SHRINES[0]!;
  const yes: Record<string, [string, string, boolean]> = {
    altar: ["Offer blood", "-12 HP for a random relic, often rare", r.hp > 12 && r.charms.length < MAX_CHARMS],
    fountain: ["Bathe", "+8 max HP", true],
    forge: ["Work the forge", "-10 HP: turn one die face Wild", r.hp > 10],
    purse: ["Take it", "+45 gold, and your next battle is an elite", true],
    scribe: ["Pay the scribe", "-30 gold: +2 levels to one hand", r.gold >= 30],
  };
  const no: Record<string, [string, string]> = { fountain: ["Drink and rest", "Heal 50% of your max HP"] };
  const [yl, ys, ok] = yes[s.id] ?? ["Accept", "", true];
  const [nl, ns] = no[s.id] ?? ["Walk on", "Nothing happens"];
  showPanel(sh, {
    kicker: `${actName(r)} · Event`,
    title: s.name,
    body: [h("p", null, s.text), statLine(r)],
    actions: [
      { label: yl, sub: ys, primary: true, disabled: !ok, onClick: () => onChoose(true) },
      { label: nl, sub: ns, onClick: () => onChoose(false) },
    ],
  });
}

export function wonPanel(sh: Shell, r: Run, onEndless: () => void, onEnd: () => void): void {
  showPanel(sh, {
    kicker: `Ascension ${r.peril} · Score ${r.score}`,
    title: "The Hollow King falls!",
    body: [h("p", null, "Run cleared and scored. Keep your build and push into the Endless: every loop enemies scale up, and bosses can roll a different passive.")],
    actions: [
      { label: "Go Endless", sub: "Enemies gain HP and DMG each loop", primary: true, onClick: onEndless },
      { label: "End the run", sub: "Bank the win", onClick: onEnd },
    ],
  });
}

// ---- Pickers ----

/**
 * Picks one face of one die. With `value`, then asks for the number to set.
 * Shows every die as a row of six face buttons.
 */
export function facePicker(sh: Shell, r: Run, title: string, sub: string, value: boolean, onPick: (p: Pick) => void, onBack: () => void): void {
  const rows = r.dice.map((d, di) =>
    h(
      "div",
      { class: "rb-die", role: "group", "aria-label": `Die ${di + 1}` },
      h("span", { class: "rb-die-n" }, String(di + 1)),
      ...d.map((f, fi) => {
        const b = h("button", { type: "button", class: "rb-face", "aria-label": `Die ${di + 1}, face ${fi + 1}: ${f.n}${f.mod ? `, ${modInfo(f.mod).name}` : ""}` }, h("img", { src: faceIcon(f.n, f.mod), alt: "", width: "44", height: "44" }));
        b.addEventListener("click", () => {
          if (!value) onPick({ die: di, face: fi });
          else valuePicker(sh, f.n, (n) => onPick({ die: di, face: fi, n }), () => facePicker(sh, r, title, sub, value, onPick, onBack));
        });
        return b;
      }),
    ),
  );
  showPanel(sh, { kicker: sub, title, body: [h("div", { class: "rb-dice" }, ...rows)], actions: [{ label: "Back", onClick: onBack }] });
}

function valuePicker(sh: Shell, now: number, onPick: (n: number) => void, onBack: () => void): void {
  showPanel(sh, {
    kicker: `This face shows ${now}`,
    title: "Set it to",
    grid: true,
    actions: [
      ...[1, 2, 3, 4, 5, 6].map((n): Action => ({ label: String(n), icon: faceIcon(n), disabled: n === now, onClick: () => onPick(n) })),
      { label: "Back", onClick: onBack },
    ],
  });
}

export function handPicker(sh: Shell, r: Run, title: string, levels: number, onPick: (id: HandId) => void, onBack: () => void): void {
  showPanel(sh, {
    kicker: `+${levels} hand ${levels === 1 ? "level" : "levels"}`,
    title,
    actions: [
      ...HANDS.map((x): Action => ({ label: `${x.name}${r.tomes[x.id] ? ` · Lv${(r.tomes[x.id] ?? 0) + 1}` : ""}`, sub: tomeLine(r, x.id, levels), onClick: () => onPick(x.id) })),
      { label: "Back", onClick: onBack },
    ],
  });
}

export function kitPanel(sh: Shell, onPick: (id: string) => void, onBack: () => void): void {
  showPanel(sh, {
    kicker: "New run",
    title: "Choose a class",
    actions: [
      ...KITS.map((k): Action => {
        const open = kitOpen(k.id);
        const wins = journal.stat(`win:${k.id}`);
        const feat = k.feat ? journal.feats.find((f) => f.id === k.feat) : null;
        return {
          label: `${k.name}${wins ? ` · ${wins} ${wins === 1 ? "win" : "wins"}` : ""}`,
          sub: open ? k.text : `Locked: ${feat?.text ?? "keep playing"}`,
          disabled: !open,
          onClick: () => onPick(k.id),
        };
      }),
      { label: "Back", onClick: onBack },
    ],
  });
}

export function perilPanel(sh: Shell, open: number, onPick: (p: number) => void, onBack: () => void): void {
  const actions: Action[] = [];
  for (let p = open; p >= 0; p--)
    actions.push({ label: p ? `Ascension ${p}` : "Normal", sub: p ? `${PERIL_RULES[p]}, and all below` : "The base game", primary: p === open, onClick: () => onPick(p) });
  showPanel(sh, {
    kicker: "Win at your top Ascension to unlock the next",
    title: "Difficulty",
    actions: [...actions, { label: "Back", onClick: onBack }],
  });
}

// ---- Info ----

export function bagPanel(sh: Shell, r: Run, onBack: () => void): void {
  const dice = r.dice.map((d, i) => h("div", { class: "rb-die" }, h("span", { class: "rb-die-n" }, String(i + 1)), ...d.map((f) => h("img", { class: "rb-face", src: faceIcon(f.n, f.mod), alt: `${f.n}${f.mod ? ` ${f.mod}` : ""}`, width: "40", height: "40" }))));
  const charms = r.charms.length
    ? h("ul", { class: "rb-list" }, ...r.charms.map((id) => h("li", null, h("img", { src: charmIcon(id), alt: "", width: "32", height: "32" }), h("span", null, h("b", null, charm(id)?.name ?? id), ` ${charm(id)?.text ?? ""}`))))
    : h("p", { class: "rb-stat" }, "No relics yet.");
  const mods = MODS.filter((m) => r.dice.some((d) => d.some((f) => f.mod === m.id)));
  const modList = mods.length ? h("ul", { class: "rb-list" }, ...mods.map((m) => h("li", null, h("img", { src: faceIcon(6, m.id), alt: "", width: "32", height: "32" }), h("span", null, h("b", null, m.name), ` ${m.text}.`)))) : null;
  const tomes = HANDS.filter((x) => r.tomes[x.id]);
  const hands = h(
    "dl",
    { class: "gx-facts" },
    ...HANDS.flatMap((x) => {
      const lv = r.tomes[x.id] ?? 0;
      return [h("dt", null, `${x.name}${lv ? ` Lv${lv + 1}` : ""}`), h("dd", null, `Base ${x.base + x.stepBase * lv} × Mult ${+(x.mult + x.stepMult * lv).toFixed(1)}`)];
    }),
  );
  showPanel(sh, {
    kicker: `${r.crit > 0 ? `Crit ${Math.round(r.crit * 100)}% · ` : ""}${baseRerolls(r)} rerolls · ${r.potions.length}/${potionSlots(r)} potions${tomes.length ? ` · ${tomes.length} hands trained` : ""}`,
    title: "Inventory",
    body: [
      h("h3", { class: "rb-h3" }, "Dice"),
      h("div", { class: "rb-dice" }, ...dice),
      modList,
      h("h3", { class: "rb-h3" }, "Relics"),
      charms,
      h("h3", { class: "rb-h3" }, "Potions"),
      r.potions.length
        ? h("ul", { class: "rb-list rb-text" }, ...r.potions.map((id, i) => {
            const p = potion(id);
            return h("li", null, `${"QWE"[i] ?? ""}: ${p?.name ?? id}. ${p?.text ?? ""}`);
          }))
        : h("p", { class: "rb-stat" }, "No potions. Shops sell them; Q, W and E drink them in a fight."),
      h("h3", { class: "rb-h3" }, "Hands: base × mult"),
      hands,
    ],
    actions: [{ label: "Back", primary: true, onClick: onBack }],
  });
}

export function foePanel(sh: Shell, r: Run, onBack: () => void): void {
  const f = r.fight?.foe;
  if (!f) return onBack();
  const word = { attack: "Attack", guard: "Shield", buff: "ATK up", jinx: "Debuff (-reroll)", heal: "Heal", burn: "Burn on you" } as const;
  const rule = f.rule ? BOSS_RULES.find((x) => x.id === f.rule) : null;
  showPanel(sh, {
    kicker: `${f.hp}/${f.max} HP${f.armor ? ` · Armor ${f.armor} (cut from each hit)` : ""}`,
    title: f.name,
    body: [
      rule ? h("p", { class: "rb-warn" }, `${rule.name}: ${rule.text}`) : null,
      h("p", { class: "rb-stat" }, "Attack pattern, in order, then repeat:"),
      h("ol", { class: "rb-moves" }, ...f.moves.map((m, i) => h("li", { class: i === f.move % f.moves.length ? "rb-now" : "" }, `${word[m.kind]} ${moveSize(r, m)}${m.hits && m.hits > 1 ? ` × ${m.hits}` : ""}`))),
    ],
    actions: [{ label: "Back", primary: true, onClick: onBack }],
  });
}

function moveSize(r: Run, m: Intent): number {
  return resolveMove(r, m).n;
}

export function charmToast(sh: Shell, id: string): void {
  const c = charm(id);
  if (c) toast(sh, `${c.name}: ${c.text}`, 2600);
}

export function potionToast(sh: Shell, id: string, tail = ""): void {
  const p = potion(id);
  if (p) toast(sh, `${p.name}: ${p.text}${tail}`, 2600);
}

export function howPanel(sh: Shell, onBack: () => void): void {
  const rows: [string, string][] = HANDS.slice()
    .reverse()
    .map((x) => [x.name, `Base ${x.base} × Mult ${x.mult} · ${x.text}`]);
  showPanel(sh, {
    kicker: "How to play",
    title: "Roll, lock, attack",
    body: [
      h("p", null, "Each turn you roll your dice. Tap dice to lock them, reroll the rest, then Attack. DMG is (pips of the scoring dice + Base) × Mult, and Crit doubles it. The enemy telegraphs its next move, so plan around it."),
      h("dl", { class: "gx-facts" }, ...rows.flatMap(([a, b]) => [h("dt", null, a), h("dd", null, b)])),
      h("p", null, "Between battles, choose your path: shops sell relics and face enchantments, Rest Sites heal or forge, Skill Books level up a hand. Clear three acts, then go Endless."),
    ],
    actions: [{ label: "Back", primary: true, onClick: onBack }],
  });
}
