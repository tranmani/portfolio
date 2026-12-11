/**
 * Rune Bastion menus that are plain panels: the stage map, difficulty, the
 * rune tree, the codex of towers and enemies, and the tower detail and
 * branch choice shown during play.
 */
import { load, save } from "../core/store";
import { h, showPanel, type Action, type Shell } from "../core/ui";
import type { Journal } from "../core/journal";
import {
  MAPS,
  RUNES,
  TOWERS,
  ENEMIES,
  BIOME_NAME,
  DIFF_NAME,
  DIFF_TEXT,
  TARGET_NAME,
  runeCost,
  type Diff,
  type Runes,
} from "./content";
import { towerStats, type Tower, type World } from "./sim";
import { enemyUrl, towerUrl } from "./paint";
import type { Ctx } from "./feats";

export const GAME = "rune-bastion";
const RUNE_KEY = `${GAME}:runes`;

/** Stars for one stage: Normal gives up to 3, a Heroic clear 1 more, a Nightmare clear 1 more. */
export function stageStars(j: Journal<Ctx>, i: number): number {
  return j.stat(`s${i}`) + j.stat(`h${i}`) + j.stat(`n${i}`);
}

/** Stars from Endless: one per 10 waves of the best run, up to 10. */
export function endlessStars(j: Journal<Ctx>): number {
  return Math.min(10, Math.floor(j.stat("endless") / 10));
}

export function totalStars(j: Journal<Ctx>): number {
  let n = endlessStars(j);
  for (let i = 0; i < MAPS.length; i++) n += stageStars(j, i);
  return n;
}

/** Number of campaign stages cleared on Normal or better. */
export function cleared(j: Journal<Ctx>): number {
  let n = 0;
  for (let i = 0; i < MAPS.length; i++) if (j.stat(`s${i}`) > 0) n++;
  return n;
}

export function loadRunes(): Runes {
  const r = load<Runes | null>(RUNE_KEY, null);
  const out: Runes = {};
  if (r && typeof r === "object") for (const d of RUNES) out[d.id] = Math.max(0, Math.min(d.ranks, Math.floor(Number(r[d.id]) || 0)));
  return out;
}

export function saveRunes(r: Runes): void {
  save(RUNE_KEY, r);
}

const starStr = (n: number, max: number) => "★".repeat(n) + "☆".repeat(Math.max(0, max - n));

/** The campaign map: one button per stage, locked until the one before is cleared. */
export function stagePanel(sh: Shell, j: Journal<Ctx>, onPick: (i: number) => void, back: () => void): void {
  const acts: Action[] = MAPS.map((m, i) => {
    const open = i === 0 || j.stat(`s${i - 1}`) > 0;
    const st = stageStars(j, i);
    return {
      label: `${i + 1}. ${m.name}`,
      sub: open ? `${BIOME_NAME[m.biome]} · ${m.waves} waves${m.boss ? " · Boss" : ""} · ${starStr(st, 5)}` : "Locked: clear the stage before",
      disabled: !open,
      primary: open && (i === MAPS.length - 1 || j.stat(`s${i}`) === 0),
      icon: m.boss ? enemyUrl(m.boss, true) : undefined,
      onClick: () => onPick(i),
    };
  });
  // Only the newest open stage is primary.
  let seen = false;
  for (const a of acts) {
    if (a.primary && !seen) seen = true;
    else a.primary = false;
  }
  showPanel(sh, {
    kicker: `${totalStars(j)} of ${MAPS.length * 5 + 10} stars`,
    title: "Campaign",
    body: [h("p", { class: "gx-blurb" }, "Three stars on Normal, a fourth for Heroic and a fifth for Nightmare. Spend stars in the Rune Tree.")],
    actions: [...acts, { label: "Back", onClick: back }],
  });
}

/** Difficulty for one stage. Heroic opens after a Normal clear, Nightmare after a Heroic clear. */
export function diffPanel(sh: Shell, j: Journal<Ctx>, i: number, onPick: (d: Diff) => void, back: () => void): void {
  const m = MAPS[i]!;
  const open = [true, j.stat(`s${i}`) > 0, j.stat(`h${i}`) > 0];
  showPanel(sh, {
    kicker: `${BIOME_NAME[m.biome]} · ${m.waves} waves`,
    title: m.name,
    actions: [
      ...([0, 1, 2] as Diff[]).map((d) => ({
        label: DIFF_NAME[d],
        sub: open[d] ? DIFF_TEXT[d] : d === 1 ? "Clear this stage on Normal first" : "Clear this stage on Heroic first",
        disabled: !open[d],
        primary: d === 0,
        onClick: () => onPick(d),
      })),
      { label: "Back", onClick: back },
    ],
  });
}

/** The rune tree: permanent ranks bought with stars. Rank r costs r stars. Free to reset. */
export function runePanel(sh: Shell, j: Journal<Ctx>, back: () => void): void {
  const r = loadRunes();
  const total = totalStars(j);
  const spent = runeCost(r);
  const free = total - spent;
  const acts: Action[] = RUNES.map((d) => {
    const k = r[d.id] ?? 0;
    const next = k + 1;
    const maxed = k >= d.ranks;
    return {
      label: `${d.name} ${k}/${d.ranks}`,
      sub: maxed ? `${d.text} · Max` : `${d.text} · Rank ${next}: ${next} star${next > 1 ? "s" : ""}`,
      disabled: maxed || free < next,
      onClick: () => {
        r[d.id] = next;
        saveRunes(r);
        runePanel(sh, j, back);
      },
    };
  });
  showPanel(sh, {
    kicker: `${free} star${free === 1 ? "" : "s"} to spend · ${spent} spent`,
    title: "Rune Tree",
    body: [h("p", { class: "gx-blurb" }, "Earn stars in the Campaign (up to 5 per stage) and in Endless (1 per 10 waves). Runes apply to Campaign and Endless. The Daily is played without them.")],
    actions: [
      ...acts,
      { label: "Reset runes", sub: "Refunds every star", disabled: spent === 0, onClick: () => { saveRunes({}); runePanel(sh, j, back); } },
      { label: "Back", primary: true, onClick: back },
    ],
  });
}

const pct = (n: number) => `${Math.round(n * 100)}%`;

/** Codex: every tower with both paths, and every enemy with its stats. */
export function codexPanel(sh: Shell, back: () => void, page: "towers" | "enemies" = "towers"): void {
  const body =
    page === "towers"
      ? TOWERS.map((t) =>
          h(
            "div",
            { class: "rb-codex" },
            h("img", { src: towerUrl(t.kind), alt: "", width: "48", height: "48" }),
            h(
              "p",
              null,
              h("b", null, `${t.name} · ${t.cost}g`),
              ` ${t.role} DMG ${t.dmg} ${t.type === "phys" ? "physical" : "magic"}, SPD ${t.rate}/s, RNG ${t.range}.`,
              h("br"),
              h("b", null, `${t.branches[0].name}: `),
              t.branches[0].text,
              h("br"),
              h("b", null, `${t.branches[1].name}: `),
              t.branches[1].text,
            ),
          ),
        )
      : ENEMIES.map((e) =>
          h(
            "div",
            { class: "rb-codex" },
            h("img", { src: enemyUrl(e.kind, e.boss), alt: "", width: "48", height: "48" }),
            h(
              "p",
              null,
              h("b", null, e.name),
              ` HP ${e.hp} · Armor ${pct(e.armor)} · MR ${pct(e.mr)} · Speed ${e.speed} · ${e.lives} ${e.lives === 1 ? "life" : "lives"}. ${e.text}`,
            ),
          ),
        );
  showPanel(sh, {
    kicker: "Codex",
    title: page === "towers" ? "Towers" : "Bestiary",
    body: [
      h("p", { class: "gx-blurb" }, page === "towers" ? "Physical damage is cut by Armor, magic damage by Magic Resist (MR). Every tower picks one of two paths at level 4." : "Enemy HP grows with every wave and every stage. Armor blocks physical damage, MR blocks magic."),
      ...body,
    ],
    actions: [
      { label: page === "towers" ? "Bestiary" : "Towers", onClick: () => codexPanel(sh, back, page === "towers" ? "enemies" : "towers") },
      { label: "Back", primary: true, onClick: back },
    ],
  });
}

/** Full stats for a tower in play. */
export function towerPanel(sh: Shell, w: World, t: Tower, back: () => void): void {
  const s = towerStats(t.def.kind, t.lvl, t.branch, w.cfg.runes);
  const name = t.branch ? t.def.branches[t.branch - 1]!.name : t.def.name;
  const rows: [string, string][] = [
    ["Level", String(t.lvl)],
    ["Damage", s.beam ? `${Math.round(s.dmg)} to ${Math.round(s.dmg * 4)} per second` : `${Math.round(s.dmg)} ${t.def.type === "phys" ? "physical" : "magic"}`],
    ...(s.beam ? [] : [["Attack speed", `${s.rate.toFixed(2)} per second`] as [string, string]]),
    ["Range", `${s.range.toFixed(1)} tiles`],
    ["Hits air", t.def.air ? "Yes" : "No"],
  ];
  if (s.crit) rows.push(["Crit", `${pct(s.crit)} for 250%`]);
  if (s.arrows > 1) rows.push(["Multishot", `${s.arrows} arrows`]);
  if (s.pen) rows.push(["Armor pierce", pct(s.pen)]);
  if (s.splash) rows.push(["Splash", `${s.splash.toFixed(1)} tiles`]);
  if (s.slow) rows.push(["Slow", pct(s.slow)]);
  if (s.freeze) rows.push(["Freeze chance", pct(s.freeze)]);
  if (s.chains) rows.push(["Chain", `${s.chains} targets`]);
  if (s.stun) rows.push(["Stun", `${s.stun} s`]);
  if (s.banish) rows.push(["Banish chance", pct(s.banish)]);
  if (s.fire) rows.push(["Burn", `${s.fire} per second`]);
  if (t.def.kind === "venom") rows.push(["Poison", `${Math.round(s.dmg)} per stack per second, up to 5 stacks`]);
  rows.push(["Target", TARGET_NAME[t.target]], ["Kills", String(t.kills)], ["Damage dealt", String(Math.round(t.dmg))], ["Gold spent", `${t.spent}g`]);
  showPanel(sh, {
    kicker: t.def.name,
    title: name,
    body: [
      h("p", { class: "gx-blurb" }, t.branch ? t.def.branches[t.branch - 1]!.text : t.def.role),
      h("dl", { class: "gx-facts" }, ...rows.flatMap(([a, b]) => [h("dt", null, a), h("dd", null, b)])),
    ],
    actions: [{ label: "Back", primary: true, onClick: back }],
  });
}

/** Level 4 asks for a path. Both are shown with their full text before any gold is spent. */
export function branchPanel(sh: Shell, w: World, t: Tower, pick: 1 | 2, onBuy: (b: 1 | 2) => void, back: () => void): void {
  const acts: Action[] = t.def.branches.map((b, i) => {
    const id = (i + 1) as 1 | 2;
    const cost = w.upCost(t, id)!;
    return { label: `${b.name} · ${cost}g`, sub: b.text, primary: id === pick, disabled: w.gold < cost, onClick: () => onBuy(id) };
  });
  showPanel(sh, {
    kicker: `${t.def.name} · level 4`,
    title: "Choose a path",
    body: [h("p", { class: "gx-blurb" }, "The path is for good: level 5 makes it stronger still. Selling refunds the gold as usual.")],
    actions: [...acts, { label: "Back", onClick: back }],
  });
}
