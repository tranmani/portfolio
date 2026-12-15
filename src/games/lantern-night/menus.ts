import { artImg, shortNum } from "../core/canvas";
import { chime } from "../core/audio";
import { showPanel, toast, h, type Action, type Mode, type Shell } from "../core/ui";
import { KEEPERS, WEAPONS, CHARMS, ENEMIES, FEATS, MOONS, moonMods, MAX_MOON, lv, weaponById, WORKS, workCost, type KeeperId, type EnemyKind } from "./content";
import { BONDS, bondPower, relicById } from "./bonds";
import { keeperArt, loadNightArt, url as artUrl } from "./art";
import { NIGHTS, bossWhen, toughText, finalBoss, mileKey, mileList, nightArt, nightMode, nightOfMode, nightsOpen } from "./nights";
import { runScore } from "./score";
import { BOSSES, PATTERNS, type PatternId } from "./bosses";
import type { World } from "./world";
import { storeMeta, type Meta } from "./meta";
import { SHADOW_GOLD_PER, SHADOW_MOON } from "./shadow";
import { SKILL_MAX, skillCd, skillLevel, skillOf, winsToNext } from "./skill-data";

/**
 * The panels around a run: choosing a hero and difficulty, the workshop, the
 * bestiary, achievements and the in-run inventory. Each one takes what it
 * shows and where Back leads, so none of them reaches into the game's state.
 */

type Begin = (m: Mode, keeper: KeeperId, moon: number) => void;

/** One line on a Night's milestone lanterns at a difficulty: which are lit, and what the rest pay. */
function lanternLine(meta: Meta, night: number, moon: number): string {
  const list = mileList(meta.miles[mileKey(night, moon)] ?? 0, moon);
  const lit = list.filter((x) => x.lit);
  const dark = list.filter((x) => !x.lit);
  if (!dark.length) return "All 3 lanterns lit.";
  const left = dark.map((x) => `${x.label} +${x.embers} gold`).join(", ");
  return `Lanterns ${lit.length}/3. To light: ${left}.`;
}


/** Survival's first step: choose a Night. A locked Night shows what opens it. */
export function nightPanel(sh: Shell, meta: Meta, begin: Begin, back: () => void): void {
  const open = nightsOpen(meta.miles, meta.night1);
  const actions: Action[] = NIGHTS.map((d) => {
    const locked = d.n > open;
    return {
      label: `Night ${d.n}: ${d.name}`,
      sub: locked ? `Win Night ${d.n - 1} to unlock.` : [d.blurb, d.rule, toughText(d.n), lanternLine(meta, d.n, meta.moon)].filter(Boolean).join(" "),
      icon: artUrl(finalBoss(d.n)),
      primary: d.n === open,
      disabled: locked,
      onClick: () => {
        if (locked) return;
        // Fetch the Night's floors and bosses while the hero is chosen.
        void loadNightArt(nightArt(d.n));
        keeperPanel(sh, meta, nightMode(d.n), begin, () => nightPanel(sh, meta, begin, back));
      },
    };
  });
  actions.push({ label: "Back", onClick: back });
  showPanel(sh, {
    kicker: "Survival",
    title: "Choose a Night",
    body: [h("p", { class: "gx-blurb" }, "Each Night has its own ground, bosses and rule. Win one to open the next. Lanterns pay gold once, the first time you reach them at each difficulty.")],
    actions,
  });
}

export function keeperPanel(sh: Shell, meta: Meta, m: Mode, begin: Begin, back: () => void): void {
  const actions: Action[] = KEEPERS.map((k, i) => {
    const d = meta.dawns[k.id] ?? 0;
    return {
      label: `${k.name}, ${k.title}${d ? ` · ${d} ${d === 1 ? "dawn" : "dawns"}` : ""}`,
      sub: `Starts with ${weaponById(k.start).name}. ${k.perk} ${skillLine(k.id, d, m.id === "daily")}`,
      icon: keeperArt(k.id),
      primary: i === 0,
      // Long Shadow plays at one fixed difficulty, so its board holds comparable runs.
      onClick: () => (m.id === "shadow" ? begin(m, k.id, SHADOW_MOON) : meta.moon > 0 ? moonPanel(sh, meta, m, k.id, begin, back) : begin(m, k.id, 0)),
    };
  });
  actions.push({ label: "Back", onClick: back });
  showPanel(sh, { kicker: m.label, title: "Choose your hero", actions });
}

/** The hero list's line on a keeper's skill: what it does and how dawns raise it. */
function skillLine(k: KeeperId, wins: number, daily: boolean): string {
  const sk = skillOf(k);
  if (daily) return `Skill: ${sk.name}, ${sk.short} (level 1 in the Daily).`;
  const l = skillLevel(wins);
  const next = winsToNext(wins);
  const more = l >= SKILL_MAX ? "max level" : `${next} more ${next === 1 ? "dawn" : "dawns"} for level ${l + 1}`;
  return `Skill: ${sk.name} level ${l}, ${sk.short} (${more}).`;
}

function moonPanel(sh: Shell, meta: Meta, m: Mode, keeper: KeeperId, begin: Begin, back: () => void): void {
  const actions: Action[] = [];
  const night = nightOfMode(m.id);
  for (let n = meta.moon; n >= 0; n--) {
    const base = n === 0 ? "Base difficulty." : `${MOONS[n - 1]}${n > 1 ? " Plus all lower modifiers." : ""} Enemy HP +${Math.round((moonMods(n).hp - 1) * 100)}% in all. Score x${(1 + 0.2 * n).toFixed(1)}.`;
    actions.push({
      label: n === 0 ? "Normal" : `Difficulty ${n}`,
      sub: night ? `${base} ${lanternLine(meta, night, n)}` : base,
      primary: n === meta.moon,
      onClick: () => begin(m, keeper, n),
    });
  }
  actions.push({ label: "Back", onClick: () => keeperPanel(sh, meta, m, begin, back) });
  showPanel(sh, {
    kicker: "Difficulty",
    title: "Select difficulty",
    body: [h("p", { class: "gx-blurb" }, "Win on your highest difficulty to unlock the next one.")],
    actions,
  });
}

/** keep: after a purchase, the bought upgrade stays focused and the list keeps its scroll. */
export function workshopPanel(sh: Shell, meta: Meta, back: () => void, keep?: { idx: number; scroll: number }): void {
  const actions: Action[] = WORKS.map((wk, idx) => {
    const rank = meta.shop[wk.id] ?? 0;
    const maxed = rank >= wk.max;
    const cost = workCost(rank);
    return {
      label: `${wk.name} ${rank}/${wk.max}`,
      sub: maxed ? `${wk.text}. Done.` : `${wk.text}. Next rank: ${cost} gold`,
      icon: artUrl(wk.icon),
      onClick: () => {
        if (maxed) return toast(sh, "Max rank", 1400);
        if (meta.embers < cost) return toast(sh, `Need ${cost - meta.embers} more gold`, 1600);
        meta.embers -= cost;
        meta.shop[wk.id] = rank + 1;
        storeMeta(meta);
        chime(784, 3, 0.06);
        workshopPanel(sh, meta, back, { idx, scroll: sh.panel.scrollTop });
      },
    };
  });
  actions.push({ label: "Back", primary: true, onClick: back });
  showPanel(sh, {
    kicker: `${meta.embers} gold`,
    title: "Upgrades",
    body: [h("p", { class: "gx-blurb" }, `Every run pays 1 gold per 200 score, plus the coins you pick up. Long Shadow pays 1 gold per ${SHADOW_GOLD_PER} damage. Upgrades are permanent. The Daily run ignores them so the leaderboard stays fair.`)],
    actions,
  });
  if (keep) {
    sh.panel.scrollTop = keep.scroll;
    sh.panel.querySelectorAll<HTMLButtonElement>(".gx-act")[keep.idx]?.focus({ preventScroll: true });
  }
}

/** A boss's title and its attacks, so a player can learn the fight between runs. */
function bossLore(k: EnemyKind): HTMLElement {
  const b = BOSSES[k]!;
  const names = (ids: readonly PatternId[]) => ids.map((p) => PATTERNS[p].name).join(", ");
  return h(
    "span",
    { class: "ln-lore" },
    h("i", null, b.title),
    `. Attacks: ${names(b.p1)}. Below half health it enrages and adds ${names(b.p2)}.`,
  );
}

export function codexPanel(sh: Shell, meta: Meta, back: () => void): void {
  const items = (Object.keys(ENEMIES) as EnemyKind[]).map((k) => {
    const d = ENEMIES[k];
    const n = meta.codex[k] ?? 0;
    // A boss met but never killed (the Long Shadow's Eclipse) still opens its entry.
    const seen = n > 0 || meta.met.includes(k);
    return h(
      "li",
      { class: seen ? "ln-done ln-mon" : "ln-mon" },
      artImg(h("img", { alt: "", width: "48", height: "48", loading: "lazy", class: seen ? "" : "ln-unseen" }), artUrl(k)),
      h("b", null, seen ? d.name : "???"),
      seen ? ` ${bossWhen(k) ? `${bossWhen(k)} ` : ""}${d.text} Kills: ${n.toLocaleString("en")}.` : " Not encountered yet.",
      seen && BOSSES[k] ? bossLore(k) : null,
    );
  });
  showPanel(sh, {
    kicker: "Enemies",
    title: "Bestiary",
    body: [h("ul", { class: "ln-list" }, ...items)],
    actions: [{ label: "Back", primary: true, onClick: back }],
  });
}

export function featsPanel(sh: Shell, meta: Meta, back: () => void): void {
  const items = FEATS.map((f) => {
    const done = meta.feats.includes(f.id);
    return h("li", { class: done ? "ln-done" : "" }, h("b", null, `${done ? "✓ " : ""}${f.name}`), ` ${f.text}`);
  });
  const t = Math.floor(meta.bestTime);
  showPanel(sh, {
    kicker: `${meta.feats.length}/${FEATS.length} unlocked`,
    title: "Achievements",
    body: [
      h(
        "dl",
        { class: "gx-facts" },
        h("dt", null, "Longest run"),
        h("dd", null, `${Math.floor(t / 60)} min ${t % 60} s`),
        h("dt", null, "Difficulty unlocked"),
        h("dd", null, `${meta.moon} of ${MAX_MOON}`),
        h("dt", null, "Dawns"),
        h("dd", null, KEEPERS.map((k) => `${k.name} ${meta.dawns[k.id] ?? 0}`).join(" · ")),
      ),
      h("ul", { class: "ln-list" }, ...items),
    ],
    actions: [{ label: "Back", primary: true, onClick: back }],
  });
}

/** The build so far: weapons, charms, bonds and relics, from the pause menu. */
export function buildPanel(sh: Shell, ww: World, back: () => void): void {
  const sk = ww.sk ? skillOf(ww.keeper) : null;
  const items = [
    ...(sk && ww.sk ? [h("li", { class: "ln-done" }, h("b", null, `Skill: ${sk.name} ${ww.sk.lv}`), ` ${sk.text(ww.sk.lv)} Ready every ${Math.round(skillCd(sk, ww.sk.lv))}s; press Space or the round button.`)] : []),
    ...WEAPONS.filter((x) => lv(ww.weapons, x.id)).map((x) =>
      h("li", null, h("b", null, `${ww.awake.includes(x.id) ? x.awake : x.name} ${lv(ww.weapons, x.id)}`), ` ${x.text} Evolves with ${CHARMS.find((c) => c.id === x.charm)?.name}.${lv(ww.limit, x.id) ? ` Limit +${lv(ww.limit, x.id)}.` : ""}`),
    ),
    ...CHARMS.filter((x) => lv(ww.charms, x.id)).map((x) => h("li", null, h("b", null, `${x.name} ${lv(ww.charms, x.id)}`), ` ${x.text}`)),
    ...BONDS.filter((b) => lv(ww.weapons, b.a) && lv(ww.weapons, b.b)).map((b) => {
      const p = bondPower(ww.weapons, ww.awake, b.id);
      const state = p === 2 ? "double power" : p ? "active" : `needs both at level 4`;
      return h("li", { class: p ? "ln-done" : "" }, h("b", null, `Bond: ${b.name} (${state})`), ` ${b.text}`);
    }),
    ...ww.relics.map((id) => h("li", { class: "ln-done" }, h("b", null, `Relic: ${relicById(id).name}`), ` ${relicById(id).text}`)),
  ];
  showPanel(sh, {
    kicker: `Level ${ww.level} · ${shortNum(runScore(ww))} ${ww.mode === "shadow" ? "damage" : "points"}`,
    title: "Inventory",
    body: [h("ul", { class: "ln-list" }, ...items)],
    actions: [{ label: "Back", primary: true, onClick: back }],
  });
}
