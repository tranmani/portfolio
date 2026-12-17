import { artImg, shortNum } from "../core/canvas";
import { h, showPanel, type Shell } from "../core/ui";
import {
  CHARMS,
  KEEPERS,
  SLOTS,
  WEAPONS,
  WEAPON_MAX,
  lv,
  weaponById,
  type Stats,
} from "./content";
import { BONDS, LIMIT_MAX, bondPower, relicById } from "./bonds";
import {
  awakeIcon,
  charmIcon,
  keeperArt,
  relicIcon,
  url as artUrl,
  weaponIcon,
} from "./art";
import { STAR_DMG, STAR_GEN, starOf } from "./constellations";
import { SHADOW_CHESTS, SHADOW_TIME } from "./shadow";
import { runScore } from "./score";
import { skillOf } from "./skill-data";
import { runSkillCd } from "./skills";
import { awakeNote } from "./weekly";
import { draftBanned, statsOf, type World } from "./world";

/**
 * The in-run inventory, from the pause menu. The pack reads like the HUD does: a grid of
 * slot tiles with pictures and level pips (empty slots shown, so the room left is clear),
 * bonds as the two weapons that make them, relics, and the run's live numbers. Tapping a
 * tile shows its full text in the card under the grids, so the tiles stay small on a phone.
 */

interface Tile {
  icon: string;
  /** A picture made on the page (a relic's), set directly instead of fetched. */
  raw?: boolean;
  name: string;
  /** The corner badge: a level, or "+2" for a limit break. */
  badge?: string;
  /** Filled and total pips under the picture. */
  pips?: [number, number];
  cls?: string;
  /** Shared by the spoken label and detail card. Relics have no ranks. */
  rank?: string;
  text: string;
}

const pct = (v: number) => `${v >= 0 ? "+" : ""}${Math.round(v * 100)}%`;

function picture(
  icon: string,
  raw: boolean | undefined,
  size: number,
): HTMLImageElement {
  const img = h("img", {
    alt: "",
    width: String(size),
    height: String(size),
    decoding: "async",
  }) as HTMLImageElement;
  if (raw) {
    img.src = icon;
    return img;
  }
  return artImg(img, icon);
}

/** Chests still to come this run: Long Shadow sheds only SHADOW_CHESTS; other modes keep dropping them. */
function chestsLeft(w: World): number {
  if (w.mode !== "shadow") return Infinity;
  return (
    Math.max(0, SHADOW_CHESTS.length - (w.shed ?? 0)) +
    w.items.filter((i) => i.k === "chest").length
  );
}
const chestAhead = (w: World): boolean => chestsLeft(w) > 0;

/** Whether a draft pick can still come this run: Long Shadow stops drafting at its last clock pick. */
function draftAhead(w: World): boolean {
  return (
    w.mode !== "shadow" ||
    (w.draft ?? SHADOW_TIME) < SHADOW_TIME ||
    w.pending > 0
  );
}

function weaponTiles(w: World): Tile[] {
  const star = starOf(w);
  const pair = star ? [star.a, star.b] : [];
  // A charm the draft can no longer offer: banished, no free charm slot for it, or no pick left (chests only raise owned charms).
  const charmGone = (id: string) =>
    !draftAhead(w) ||
    draftBanned(w).includes(id) ||
    CHARMS.filter((c) => lv(w.charms, c.id)).length >= SLOTS;
  // Same order as the HUD: the fused pair first, then the rest in list order.
  return [
    ...pair.map(weaponById),
    ...WEAPONS.filter((x) => !pair.includes(x.id)),
  ]
    .filter((x) => lv(w.weapons, x.id))
    .map((x) => {
      const l = lv(w.weapons, x.id);
      const up = w.awake.includes(x.id);
      const lim = lv(w.limit, x.id);
      const charm = CHARMS.find((c) => c.id === x.charm);
      const owned = lv(w.charms, x.charm) > 0;
      const next = up
        ? `Evolved. Limit break ${lim} of ${LIMIT_MAX}.`
        : !chestAhead(w)
          ? "No chest is left this run, so it will not evolve."
          : l < WEAPON_MAX && !draftAhead(w) && chestsLeft(w) < 2
            ? // With no pick left only a chest can raise it, and a chest checks evolution before it adds ranks.
              "Not enough chests are left to max it and then evolve it this run."
            : l >= WEAPON_MAX
              ? owned
                ? "Ready to evolve. A boss chest evolves one ready weapon; other chests only sometimes do."
                : charmGone(x.charm)
                  ? `Max level. ${charm?.name} can no longer be picked up, so it will not evolve this run.`
                  : `Max level. Pick up ${charm?.name} to evolve it.`
              : owned || !charmGone(x.charm)
                ? `Evolves at level ${WEAPON_MAX} with ${charm?.name}${owned ? " (owned)" : ""}.`
                : `${charm?.name} can no longer be picked up, so it will not evolve this run.`;
      return {
        icon: up ? awakeIcon(x.id) : weaponIcon(x.id),
        name: up ? x.awake : x.name,
        badge: lim ? `+${lim}` : String(l),
        pips: lim ? [lim, LIMIT_MAX] : [l, WEAPON_MAX],
        cls: [
          up ? "ln-inv-awake" : "",
          pair.includes(x.id) ? "ln-inv-star" : "",
        ]
          .filter(Boolean)
          .join(" "),
        rank: `level ${l}${lim ? ` +${lim}` : ""}`,
        text: `${up ? x.awakeText + awakeNote(w, x.id) : x.text} ${next}`,
      };
    });
}

function charmTiles(w: World): Tile[] {
  return CHARMS.filter((c) => lv(w.charms, c.id)).map((c) => {
    const l = lv(w.charms, c.id);
    // Long Shadow stops offering Moth Lure after its first rank (draftBanned).
    const max = w.mode === "shadow" && c.id === "moth" ? 1 : c.max;
    const evolves = WEAPONS.filter(
      (x) => x.charm === c.id && lv(w.weapons, x.id) && !w.awake.includes(x.id),
    ).map((x) => x.name);
    return {
      icon: charmIcon(c.id),
      name: c.name,
      badge: String(l),
      pips: [l, max],
      rank: `level ${l} of ${max}`,
      text: `Each level: ${c.text}${evolves.length ? ` Evolves ${evolves.join(" and ")}.` : ""}`,
    };
  });
}

function relicTiles(w: World): Tile[] {
  return w.relics.map((id) => {
    const r = relicById(id);
    return {
      icon: relicIcon(id),
      raw: true,
      name: r.name,
      cls: "ln-inv-relic",
      text: r.text,
    };
  });
}

/** The run's live numbers, only the ones that differ from a bare keeper's, plus HP and crit. */
function statRows(st: Stats): [string, string][] {
  const rows: [string, string][] = [
    ["DMG", pct(st.might - 1)],
    ["Cooldown", pct(st.haste - 1)],
    ["Area", pct(st.area - 1)],
    ["Move Speed", pct(st.speed - 1)],
    ["Pickup Range", pct(st.magnet - 1)],
    ["Duration", pct(st.dur - 1)],
    ["Luck", pct(st.luck - 1)],
  ];
  const out = rows.filter(([, v]) => v !== "+0%" && v !== "-0%");
  if (st.amount) out.push(["Amount", `+${st.amount}`]);
  if (st.pierce) out.push(["Pierce", `+${st.pierce}`]);
  if (st.armor) out.push(["Armor", String(st.armor)]);
  if (st.regen) out.push(["Regen", `${Math.round(st.regen * 100) / 100} HP/s`]);
  out.push([
    "Crit",
    `${Math.round(st.crit * 100)}% for ${Math.round(st.critDmg * 100)}%`,
  ]);
  return out;
}

export function buildPanel(sh: Shell, w: World, back: () => void): void {
  const st = statsOf(w);
  const keeper = KEEPERS.find((k) => k.id === w.keeper)!;
  const star = starOf(w);
  const detail = h(
    "div",
    { class: "ln-inv-detail", "aria-live": "polite" },
    h("p", { class: "ln-inv-hint" }, "Tap a slot to read it."),
  );
  const tiles: HTMLButtonElement[] = [];

  const choose = (b: HTMLButtonElement, t: Tile): void => {
    for (const x of tiles) x.setAttribute("aria-pressed", String(x === b));
    detail.replaceChildren(
      picture(t.icon, t.raw, 44),
      h("div", null, h("b", null, t.rank ? `${t.name}, ${t.rank}` : `Relic: ${t.name}`), h("p", null, t.text)),
    );
  };

  const button = (t: Tile): HTMLButtonElement => {
    const pips = t.pips
      ? h(
          "span",
          { class: "ln-inv-pips", "aria-hidden": "true" },
          ...Array.from({ length: t.pips[1] }, (_, i) =>
            h("i", { class: i < t.pips![0] ? "on" : "" }),
          ),
        )
      : "";
    const b = h(
      "button",
      {
        type: "button",
        class: `ln-inv-tile ${t.cls ?? ""}`.trim(),
        "aria-pressed": "false",
      },
      h(
        "span",
        { class: "ln-inv-pic" },
        picture(t.icon, t.raw, 40),
        t.badge ? h("span", { class: "ln-inv-badge", "aria-hidden": "true" }, t.badge) : "",
      ),
      h("span", { class: "ln-inv-name" }, t.name),
      h("span", { class: "gx-sr" }, t.rank ?? "Relic"),
      pips,
    ) as HTMLButtonElement;
    b.addEventListener("click", () => choose(b, t));
    tiles.push(b);
    return b;
  };

  const empties = (n: number): HTMLElement[] =>
    Array.from({ length: Math.max(0, n) }, () =>
      h(
        "li",
        { class: "ln-inv-empty", "aria-hidden": "true" },
        h("span", null, "Empty"),
      ),
    );
  const grid = (list: Tile[], empty: number, label: string): HTMLElement =>
    h(
      "ul",
      { class: "ln-inv-grid", "aria-label": label },
      ...list.map((t) => h("li", null, button(t))),
      ...empties(empty),
    );

  const ws = weaponTiles(w);
  const cs = charmTiles(w);
  const wUsed = ws.length - (star ? 1 : 0);
  const body: HTMLElement[] = [];

  // Who is playing: portrait, HP and the round's tallies.
  const hp = Math.max(0, Math.ceil(w.hp));
  body.push(
    h(
      "section",
      { class: "ln-inv-head", style: `--glow: ${keeper.color}` },
      artImg(
        h("img", {
          class: "ln-inv-face",
          alt: "",
          width: "92",
          height: "128",
          decoding: "async",
        }),
        keeperArt(keeper.id),
      ),
      h(
        "div",
        { class: "ln-inv-who" },
        h("b", null, keeper.name),
        h(
          "span",
          null,
          `Level ${w.level} · ${w.kills} kills · ${w.chests} chests`,
        ),
        h("meter", {
          class: "ln-inv-hp",
          min: "0",
          max: String(Math.round(st.maxHp)),
          value: String(hp),
          "aria-label": `HP ${hp} of ${Math.round(st.maxHp)}`,
        }),
        h("small", null, `HP ${hp} / ${Math.round(st.maxHp)}`),
      ),
    ),
  );

  const sk = w.sk ? skillOf(w.keeper) : null;
  if (sk && w.sk) {
    body.push(
      h(
        "div",
        { class: "ln-inv-skill" },
        artImg(
          h("img", { alt: "", width: "40", height: "40", decoding: "async" }),
          artUrl(`s-${sk.id}`),
        ),
        h(
          "div",
          null,
          h("b", null, `${sk.name} ${w.sk.lv}`),
          h(
            "p",
            null,
            `${sk.text(w.sk.lv)} Every ${Math.round(runSkillCd(w, sk))} s, Space or the round button.`,
          ),
        ),
      ),
    );
  }

  // A fused pair shares one slot, as in the HUD: its two tiles sit in one framed cell two columns wide, so the row wraps rather than squeezing every tile.
  const weaponGrid = star
    ? h(
        "ul",
        { class: "ln-inv-grid", "aria-label": "Weapons" },
        h(
          "li",
          {
            class: "ln-inv-fused",
            "aria-label": `${star.name}: ${ws[0]!.name} and ${ws[1]!.name}, one slot`,
          },
          button(ws[0]!),
          button(ws[1]!),
        ),
        ...ws.slice(2).map((t) => h("li", null, button(t))),
        ...empties(SLOTS - wUsed),
      )
    : grid(ws, SLOTS - wUsed, "Weapons");
  body.push(
    h(
      "h3",
      { class: "ln-inv-h" },
      "Weapons",
      h("small", null, `${wUsed} / ${SLOTS}`),
    ),
    weaponGrid,
  );
  body.push(
    h(
      "h3",
      { class: "ln-inv-h" },
      "Charms",
      h("small", null, `${cs.length} / ${SLOTS}`),
    ),
    grid(cs, SLOTS - cs.length, "Charms"),
  );

  const bonds = BONDS.filter((b) => lv(w.weapons, b.a) && lv(w.weapons, b.b));
  if (bonds.length) {
    body.push(
      h("h3", { class: "ln-inv-h" }, "Bonds"),
      h(
        "ul",
        { class: "ln-inv-bonds" },
        ...bonds.map((b) => {
          const p = bondPower(w.weapons, w.awake, b.id);
          const fused = w.star === b.id;
          const state = fused
            ? "Constellation"
            : p === 2
              ? "Double"
              : p
                ? "Active"
                : "Asleep";
          const note = fused
            ? `Fills one slot and deals ${Math.round((STAR_DMG - 1) * 100)}% more DMG. ${b.text}`
            : p === 2
              ? `${b.text}${w.gen >= STAR_GEN && !w.star && chestAhead(w) ? " A boss chest can fuse it." : ""}`
              : p
                ? b.text
                : `Wakes when both weapons reach level 4. ${b.text}`;
          const name = (id: typeof b.a) =>
            w.awake.includes(id) ? weaponById(id).awake : weaponById(id).name;
          const icon = (id: typeof b.a) =>
            picture(
              w.awake.includes(id) ? awakeIcon(id) : weaponIcon(id),
              false,
              28,
            );
          return h(
            "li",
            { class: `ln-inv-bond${p ? " on" : ""}${fused ? " star" : ""}` },
            h(
              "span",
              {
                class: "ln-inv-pair",
                role: "img",
                "aria-label": `${name(b.a)} and ${name(b.b)}`,
              },
              icon(b.a),
              h("i", null, "+"),
              icon(b.b),
            ),
            h(
              "div",
              null,
              h("b", null, b.name, h("span", { class: "ln-inv-chip" }, state)),
              h("p", null, note),
            ),
          );
        }),
      ),
    );
  }

  const rs = relicTiles(w);
  if (rs.length)
    body.push(
      h(
        "h3",
        { class: "ln-inv-h" },
        "Relics",
        h("small", null, String(rs.length)),
      ),
      grid(rs, 0, "Relics"),
    );

  body.push(
    h("h3", { class: "ln-inv-h" }, "Stats"),
    h(
      "dl",
      { class: "ln-inv-stats" },
      ...statRows(st).flatMap(([k, v]) => [h("dt", null, k), h("dd", null, v)]),
    ),
  );
  // Last, and pinned to the bottom of the panel while it scrolls, so a tapped tile's text is always in view.
  body.push(detail);

  showPanel(sh, {
    modal: { kind: "inventory" },
    kicker: `${shortNum(runScore(w))} ${w.mode === "shadow" ? "damage" : "points"}`,
    title: "Inventory",
    body: [h("div", { class: "ln-inv" }, ...body)],
    actions: [{ label: "Back", primary: true, onClick: back }],
  });
}
