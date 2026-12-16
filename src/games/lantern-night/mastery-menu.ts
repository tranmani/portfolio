import { h, showPanel, type Action, type Shell } from "../core/ui";
import { KEEPERS, type Keeper } from "./content";
import { keeperArt } from "./art";
import type { Meta } from "./meta";
import { flamePicker } from "./flame-menu";
import { flameById } from "./flames";
import { FLAME_LEVELS, MASTERY_MAX, MASTERY_PERK, TIER_LEVELS, levelGold, progressOf, tierOf, type MasteryGain } from "./mastery";

/** The Heroes panel: each keeper's mastery level, what the next level pays, and the whole track. */

const levelOf = (meta: Meta, k: Keeper) => progressOf(meta.mxp[k.id] ?? 0);

/** The reward a level gives besides its gold, or "" for a plain level. */
function levelPrize(k: Keeper, level: number): string {
  const flame = FLAME_LEVELS.find(([l]) => l === level);
  const parts: string[] = [];
  if ((TIER_LEVELS as readonly number[]).includes(level)) parts.push(`${MASTERY_PERK[k.id].text} for ${k.name}`);
  if (flame) parts.push(flameById(flame[1])!.name);
  if (level === MASTERY_MAX) parts.push("gold portrait frame");
  return parts.join(", ");
}

/** The next level that gives more than gold. */
function nextPrize(k: Keeper, level: number): string {
  for (let l = level + 1; l <= MASTERY_MAX; l++) {
    const p = levelPrize(k, l);
    if (p) return `Level ${l}: ${p}.`;
  }
  return "";
}

/** "+8% Area" once a tier is in, "" before. */
function perkNow(k: Keeper, level: number): string {
  const t = tierOf(level);
  if (!t) return "";
  const one = MASTERY_PERK[k.id].text;
  const m = /^\+([\d.]+)(.*)$/.exec(one);
  return m ? `+${+(Number(m[1]) * t).toFixed(2)}${m[2]}` : one;
}

export function heroesLine(meta: Meta): string {
  const top = KEEPERS.map((k) => ({ k, l: levelOf(meta, k).level })).sort((a, b) => b.l - a.l)[0]!;
  return top.l > 1 ? `Best: ${top.k.name}, level ${top.l} of ${MASTERY_MAX}` : `Level up each hero to ${MASTERY_MAX}`;
}

/** A portrait in a gold frame once its keeper reaches level 30. */
export const frameRef = (meta: Meta, k: Keeper) => (b: HTMLButtonElement) => {
  if (levelOf(meta, k).level >= MASTERY_MAX) b.classList.add("ln-master");
};

export function heroesPanel(sh: Shell, meta: Meta, back: () => void): void {
  const actions: Action[] = KEEPERS.map((k) => {
    const p = levelOf(meta, k);
    const now = perkNow(k, p.level);
    const bar = p.need ? `${p.into}/${p.need} XP to level ${p.level + 1}.` : "Mastered.";
    return {
      label: `${k.name} · Level ${p.level}`,
      sub: [bar, now ? `Now: ${now}.` : "", nextPrize(k, p.level)].filter(Boolean).join(" "),
      icon: keeperArt(k.id),
      ref: frameRef(meta, k),
      onClick: () => trackPanel(sh, meta, k, () => heroesPanel(sh, meta, back)),
    };
  });
  actions.push({ label: "Back", onClick: back });
  showPanel(sh, {
    kicker: "Heroes",
    title: "Hero mastery",
    body: [h("p", { class: "gx-blurb" }, `Every run of at least a minute gives its hero mastery XP from the score. Every level pays gold; levels 10, 20 and 30 add a small stat for that hero; levels 5, 15 and 25 open a flame colour, worn from the hero's page.`)],
    actions,
  });
}

function trackPanel(sh: Shell, meta: Meta, k: Keeper, back: () => void): void {
  const top = h("div", null);
  /** The level, the bar and the reward list; drawn again when another tab adds XP while this page is open. */
  const drawTop = () => {
    const p = levelOf(meta, k);
    const rows: Node[] = [];
    for (let l = 5; l <= MASTERY_MAX; l += 5) {
      const got = p.level >= l;
      rows.push(h("li", { class: got ? "ln-got" : "" }, h("b", null, `Level ${l}`), ` ${levelPrize(k, l) || "gold"} (+${levelGold(l)} gold)${got ? " · done" : ""}`));
    }
    const title = sh.panel.querySelector(".gx-h");
    if (title) title.textContent = levelTitle(p.level);
    top.replaceChildren(
      h("progress", { class: "ln-bar", max: String(p.need || 1), value: String(p.need ? p.into : 1), "aria-label": `${k.name} mastery` }),
      h("p", { class: "gx-blurb" }, p.need ? `${p.into}/${p.need} XP to level ${p.level + 1}. Every level pays ${levelGold(1)} gold, every fifth ${levelGold(5)}.` : "Mastered: every reward is yours."),
      h("ul", { class: "ln-list" }, ...rows),
    );
  };
  drawTop();
  showPanel(sh, {
    kicker: `${k.name}, ${k.title}`,
    title: levelTitle(levelOf(meta, k).level),
    body: [top, flamePicker(meta, k, drawTop)],
    actions: [{ label: "Back", onClick: back }],
  });
}

const levelTitle = (level: number) => `Level ${level} of ${MASTERY_MAX}`;

/** The run-end line on what the run's XP did. */
export function masteryFact(g: MasteryGain): [string, string] | null {
  if (!g.xp) return null;
  const k = KEEPERS.find((x) => x.id === g.keeper)!;
  const up = g.to > g.from ? `, level ${g.to}! +${g.gold} gold` : `, level ${g.to}`;
  const extra = [
    ...g.tiers.map((t) => `${MASTERY_PERK[k.id].text} (tier ${t})`),
    ...g.flames.map((f) => `${flameById(f)!.name} opened`),
    g.frame ? "gold portrait frame" : "",
  ].filter(Boolean);
  return ["Mastery", `${k.name} +${g.xp} XP${up}${extra.length ? `. ${extra.join(", ")}` : ""}`];
}
