import { artImg, shortNum } from "../core/canvas";
import { showPanel, h, toast, type Action, type Mode, type Shell } from "../core/ui";
import { KEEPERS, WEAPONS, CHARMS, ENEMIES, FEATS, MOONS, moonMods, MAX_MOON, lv, weaponById, type KeeperId, type EnemyKind } from "./content";
import { BONDS, bondPower, relicById } from "./bonds";
import { gearIcon, loadNightArt, url as artUrl } from "./art";
import { NIGHTS, bossWhen, toughText, finalBoss, mileKey, mileList, nightArt, nightDef, nightMode, nightOfMode, nightsOpen } from "./nights";
import { runScore } from "./score";
import { BOSSES, PATTERNS, type PatternId } from "./bosses";
import type { World } from "./world";
import { syncMeta, type Meta } from "./meta";
import { SHADOW_MOON } from "./shadow";
import { skillOf } from "./skill-data";
import { runSkillCd } from "./skills";
import { featRewards, palNow, trinketRank, wornLine, wornNow } from "./loadout";
import { palLine, palPanel } from "./companion-menu";
import { trinketPanel } from "./trinket-menu";
import { heroPicker } from "./hero-pick";
import { lastKeeper } from "./last-keeper";
import { mapLine, stageMapPanel, type PlayStage } from "./stage-map";
import { nightStars, readyChests } from "./stages";
import { TRINKET_MAX } from "./trinkets";
import { STAR_DMG, STAR_GEN } from "./constellations";
import { EDICTS, WEEKLY_MOON, weekLabel, weeklyDraw, type Edict, type WeeklyDraw } from "./weekly";

/**
 * The panels around a run: choosing a hero and difficulty, the workshop, the
 * bestiary, achievements and the in-run inventory. Each one takes what it
 * shows and where Back leads, so none of them reaches into the game's state.
 */

export type Begin = (m: Mode, keeper: KeeperId, moon: number) => void;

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
  const here = () => nightPanel(sh, meta, begin, back);
  // A stage on the map goes straight to the hero list for its Night, at its difficulty.
  const play: PlayStage = (n, moon) => {
    void loadNightArt(nightArt(n));
    keeperPanel(sh, meta, nightMode(n), begin, () => stageMapPanel(sh, meta, play, here, `${n}:${moon}`), [], moon);
  };
  const ready = readyChests(meta).length > 0;
  const actions: Action[] = NIGHTS.map((d) => {
    const locked = d.n > open;
    return {
      label: `Night ${d.n}: ${d.name}`,
      sub: locked ? `Win Night ${d.n - 1} to unlock.` : [d.blurb, d.rule, toughText(d.n), `Stars ${nightStars(meta.miles, d.n)}/33.`, lanternLine(meta, d.n, meta.moon)].filter(Boolean).join(" "),
      icon: artUrl(finalBoss(d.n)),
      primary: d.n === open && !ready,
      disabled: locked,
      onClick: () => {
        if (locked) return;
        // Fetch the Night's floors and bosses while the hero is chosen.
        void loadNightArt(nightArt(d.n));
        keeperPanel(sh, meta, nightMode(d.n), begin, here);
      },
    };
  });
  actions.unshift({ label: "Stage map", sub: mapLine(meta), icon: artUrl("chest"), primary: ready, onClick: () => stageMapPanel(sh, meta, play, here) });
  actions.push({ label: "Back", onClick: back });
  showPanel(sh, {
    kicker: "Survival",
    title: "Choose a Night",
    body: [h("p", { class: "gx-blurb" }, "Each Night has its own ground, bosses and rule. Win one to open the next. Lanterns pay gold once, the first time you reach them at each difficulty.")],
    actions,
  });
}

/** moon: a difficulty already chosen on the stage map, so the difficulty list is skipped. */
export function keeperPanel(sh: Shell, meta: Meta, m: Mode, begin: Begin, back: () => void, edicts: readonly Edict[] = [], moon?: number, pick?: KeeperId): void {
  // The trinkets (with their ranks) and companion shown here are the ones the run takes. If
  // another tab changed them while this list or the difficulty list was open, the run does not
  // start: the hero list comes back with the new ones.
  const gear = () => (race(m) ? "" : JSON.stringify([wornNow(meta).map((id) => [id, trinketRank(meta, id)]), palNow(meta)]));
  const shown = gear();
  const same = () => {
    syncMeta(meta);
    if (gear() === shown) return true;
    keeperPanel(sh, meta, m, begin, back, edicts, moon, chosen);
    toast(sh, "Your trinkets or companion changed in another tab. Here they are now.", 2600);
    return false;
  };
  const go: Begin = (mm, kk, moon) => void (same() && begin(mm, kk, moon));
  // The list opens on the keeper last played, or on the one picked before a trip to Trinkets,
  // Companion or the difficulty list; a portrait only changes the card, Play starts the run.
  let chosen = pick ?? lastKeeper();
  let playBtn: HTMLButtonElement | null = null;
  const playLabel = (k: KeeperId) => `Play as ${KEEPERS.find((x) => x.id === k)!.name}`;
  const picker = heroPicker(meta, {
    shared: race(m),
    // Drought stops every kind of healing over time, a keeper's own Regen too.
    drought: edicts.includes("drought"),
    chosen,
    onPick: (k) => {
      chosen = k;
      const label = playBtn?.querySelector("span");
      if (label) label.textContent = playLabel(k);
    },
  });
  const actions: Action[] = [
    {
      label: playLabel(chosen),
      primary: true,
      ref: (b) => (playBtn = b),
      // Long Shadow plays at one fixed difficulty, so its board holds comparable runs.
      // The Weekly is a shared race at one fixed difficulty too.
      onClick: () => {
        const k = chosen;
        void (same() && (m.id === "shadow" ? begin(m, k, SHADOW_MOON) : m.id === "weekly" ? begin(m, k, WEEKLY_MOON) : moon !== undefined ? go(m, k, Math.min(moon, meta.moon)) : meta.moon > 0 ? moonPanel(sh, meta, m, k, go, () => keeperPanel(sh, meta, m, begin, back, edicts, moon, k)) : begin(m, k, 0)));
      },
    },
  ];
  // Trinkets and the companion can be changed on the way into a run; the Daily and the Weekly leave them at home.
  if (!race(m)) {
    const here = () => keeperPanel(sh, meta, m, begin, back, edicts, moon, chosen);
    actions.push({ label: "Trinkets", sub: wornLine(meta, m.id === "shadow" ? TRINKET_MAX : undefined), icon: gearIcon("t-thimble"), onClick: () => trinketPanel(sh, meta, here, undefined, m.id === "shadow") });
    actions.push({ label: "Companion", sub: palLine(meta), icon: gearIcon(`p-${palNow(meta) ?? "gleaner"}`), onClick: () => palPanel(sh, meta, here, undefined, m.id === "shadow") });
  }
  actions.push({ label: "Back", onClick: back });
  // The Weekly's card before this list names its edicts from the live draw; a lobby tile's line may be a week old.
  const night = nightOfMode(m.id);
  const about = m.id === "weekly" ? "" : [m.blurb, night ? nightDef(night).rule : "", toughText(night || 1)].filter(Boolean).join(" ");
  showPanel(sh, { kicker: m.label, title: "Choose your hero", body: [...(about ? [h("p", { class: "gx-blurb" }, about)] : []), picker], actions });
  // Start on the picked portrait, so Tab and the arrows meet the heroes before Play
  // (unless the panel left focus where it was, on a page that loaded in the background).
  // On a short screen (a phone held sideways) the row can sit below the fold: focus stays on the heading then.
  const chip = picker.querySelector<HTMLElement>(".ln-pick-chip[aria-pressed='true']");
  const r = chip?.getBoundingClientRect();
  if (chip && r && sh.panel.contains(document.activeElement) && r.bottom <= sh.panel.getBoundingClientRect().bottom) chip.focus({ preventScroll: true });
}

/** The shared races: everyone starts equal, with no workshop, no trinkets, no companion and level 1 skills. */
const race = (m: Mode) => m.id === "daily" || m.id === "weekly";

/**
 * The Weekly's card: this week's Night and edicts, how long they last, and what
 * stays home. The hero is picked next.
 */
export function weeklyPanel(sh: Shell, meta: Meta, m: Mode, d: WeeklyDraw, begin: Begin, back: () => void, now = Date.now(), turned = false): void {
  // A card left open past Monday 00:00 UTC would start a run on rules nobody saw:
  // starting checks the week again and shows the new one instead.
  const current = (then: () => void) => {
    const fresh = weeklyDraw();
    if (fresh.week === d.week) then();
    else weeklyPanel(sh, meta, m, fresh, begin, back, Date.now(), true);
  };
  const go: Begin = (mm, k, moon) => current(() => begin(mm, k, moon));
  const nd = nightDef(d.night);
  // The week ends at the next Monday 00:00 UTC.
  const day = new Date(now).getUTCDay();
  const midnight = Date.UTC(new Date(now).getUTCFullYear(), new Date(now).getUTCMonth(), new Date(now).getUTCDate());
  const ends = midnight + (((8 - day) % 7) || 7) * 86400000;
  const hours = Math.max(1, Math.ceil((ends - now) / 3600000));
  const left = hours > 48 ? `${Math.floor(hours / 24)} days` : `${hours} ${hours === 1 ? "hour" : "hours"}`;
  showPanel(sh, {
    kicker: `${m.label} · ${weekLabel(d.week)}`,
    title: "This week's edicts",
    body: [
      ...(turned ? [h("p", { class: "gx-blurb" }, "A new week has begun, with new edicts.")] : []),
      h("p", { class: "gx-blurb" }, `Night ${nd.n}: ${nd.name}.${nd.rule ? ` ${nd.rule}` : ""}`),
      h("ul", { class: "ln-list" }, ...d.edicts.map((e) => h("li", null, h("b", null, EDICTS[e].name), ` ${EDICTS[e].text}`))),
      h("p", { class: "gx-blurb" }, `The same for everyone until Monday 00:00 UTC (${left} left). Difficulty ${WEEKLY_MOON}; upgrades, trinkets and companions stay home and skills play at level 1. Pick any hero.`),
    ],
    actions: [
      {
        label: "Choose your hero",
        primary: true,
        // Back from the heroes checks the week too, so it never shows edicts that have ended.
        onClick: () => current(() => keeperPanel(sh, meta, m, go, () => current(() => weeklyPanel(sh, meta, m, d, begin, back)), d.edicts)),
      },
      { label: "Back", onClick: back },
    ],
  });
}

/**
 * The difficulty list after the hero is picked. back reopens the hero list on that hero, built
 * from the original start callback: a new list checks the loadout against its own copy.
 */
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
  actions.push({ label: "Back", onClick: back });
  showPanel(sh, {
    kicker: "Difficulty",
    title: "Select difficulty",
    body: [h("p", { class: "gx-blurb" }, "Win on your highest difficulty to unlock the next one.")],
    actions,
  });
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
    const won = featRewards(f.id);
    return h("li", { class: done ? "ln-done" : "" }, h("b", null, `${done ? "✓ " : ""}${f.name}`), ` ${f.text}${won.length ? ` ${done ? "Won" : "Wins"}: ${won.join(", ")}.` : ""}`);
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
    ...(sk && ww.sk ? [h("li", { class: "ln-done" }, h("b", null, `Skill: ${sk.name} ${ww.sk.lv}`), ` ${sk.text(ww.sk.lv)} Ready every ${Math.round(runSkillCd(ww, sk))}s; press Space or the round button.`)] : []),
    ...WEAPONS.filter((x) => lv(ww.weapons, x.id)).map((x) =>
      h("li", null, h("b", null, `${ww.awake.includes(x.id) ? x.awake : x.name} ${lv(ww.weapons, x.id)}`), ` ${x.text} Evolves with ${CHARMS.find((c) => c.id === x.charm)?.name}.${lv(ww.limit, x.id) ? ` Limit +${lv(ww.limit, x.id)}.` : ""}`),
    ),
    ...CHARMS.filter((x) => lv(ww.charms, x.id)).map((x) => h("li", null, h("b", null, `${x.name} ${lv(ww.charms, x.id)}`), ` ${x.text}`)),
    ...BONDS.filter((b) => lv(ww.weapons, b.a) && lv(ww.weapons, b.b)).map((b) => {
      const p = bondPower(ww.weapons, ww.awake, b.id);
      if (ww.star === b.id) return h("li", { class: "ln-done" }, h("b", null, `Constellation: ${b.name}`), ` ${weaponById(b.a).awake} and ${weaponById(b.b).awake} fill one weapon slot and deal ${Math.round((STAR_DMG - 1) * 100)}% more DMG. ${b.text}`);
      const state = p === 2 ? (ww.gen >= STAR_GEN && !ww.star ? "double power, a boss chest can fuse it" : "double power") : p ? "active" : `needs both at level 4`;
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

/** Shown when another tab took over this run (run-tabs.ts): it is scored there, not here. */
export function otherTabPanel(sh: Shell, toMenu: () => void): void {
  showPanel(sh, {
    kicker: "Lantern Night",
    title: "Playing in another tab",
    body: [h("p", { class: "gx-blurb" }, "This run went on in another tab or window and is scored there. It stops here, so it never counts twice.")],
    actions: [{ label: "Menu", primary: true, onClick: toMenu }],
  });
}
