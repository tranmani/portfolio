import { h, showPanel, type Shell } from "../core/ui";
import { todayKey } from "../core/rng";
import { flameById } from "./flames";
import type { Meta } from "./meta";
import { type Season, FLAME_TIER, PTS_PER_MIN, RUN_PTS_MAX, TASK_PTS, TIERS, TIER_POINTS, WIN_PTS, daysLeft, monthFlame, seasonKey, seasonName, tierOf, tierPay } from "./season";

type Child = Node | string;

/** This month's points: none yet when the stored season is an older month. A later stored month (clock turned back) is the one shown. */
export function currentSeason(meta: Meta, day: string): Season {
  const s = meta.depth.season;
  const now = seasonKey(day);
  return s.key >= now ? s : { key: now, pts: 0 };
}

/** The menu's line for the season. */
export function seasonLine(meta: Meta): string {
  const s = currentSeason(meta, todayKey());
  return `${seasonName(s.key)}: tier ${tierOf(s.pts)} of ${TIERS}`;
}

const reward = (meta: Meta, s: Season, t: number, got: boolean): Child[] => {
  // A reached flame tier shows what it paid (the flame, or shards when it was open already); a coming one shows what it will pay now.
  const known = got ? (s.fl ? [] : [monthFlame(s.key)]) : meta.depth.sflames;
  const p = tierPay(t, s.key, known);
  const fl = p.flame ? flameById(p.flame) : undefined;
  return [
    p.gold ? h("span", { class: "ln-lamp-pay" }, `+${p.gold}`) : "",
    p.shards ? h("span", { class: "ln-lamp-pay" }, `${p.shards} shards`) : "",
    fl ? h("span", { class: "ln-lamp-flame", style: `color: ${fl.color}` }, fl.name) : "",
    p.title ? h("span", { class: "ln-lamp-flame" }, "Title") : "",
  ];
};

function view(meta: Meta, day: string): { kicker: string; body: Child[] } {
  const s = currentSeason(meta, day);
  const t = tierOf(s.pts);
  const name = seasonName(s.key);
  const into = t >= TIERS ? TIER_POINTS : s.pts - t * TIER_POINTS;
  const tiers = Array.from({ length: TIERS }, (_, i) => {
    const n = i + 1;
    const got = n <= t;
    return h(
      "li",
      { class: `ln-lamp ln-tier${got ? " ln-lit" : ""}${n === t + 1 ? " ln-next" : ""}` },
      h("span", { class: "ln-lamp-n" }, String(n)),
      ...reward(meta, s, n, got),
      h("span", { class: "gx-sr" }, got ? ", reached" : ", not reached yet"),
    );
  });
  const flame = flameById(monthFlame(s.key))!;
  const titles = meta.depth.titles;
  const days = daysLeft(day);
  // A season later than this device's month means the clock was turned back: its days left cannot be counted from here.
  const ahead = s.key > seasonKey(day);
  return {
    kicker: ahead ? `${name} · the device's date is earlier` : `${name} · ${days} ${days === 1 ? "day" : "days"} left`,
    body: [
      h(
        "p",
        { class: "gx-blurb" },
        `A free track every month. Each run gives ${PTS_PER_MIN} points a minute played, up to ${RUN_PTS_MAX} (the Weekly counts double), ${WIN_PTS} for a win and ${TASK_PTS} for each task it finishes. Every ${TIER_POINTS} points is a tier, paid at once. When the month ends a new track starts, and everything paid is kept.`,
      ),
      ahead ? h("p", { class: "gx-blurb", role: "status" }, `This season is ${name}, but your device's date is in an earlier month. Its points keep counting toward ${name} until that month comes round.`) : "",
      h("p", { class: "ln-stage-sum" }, t >= TIERS ? `Tier ${TIERS} of ${TIERS} · ${s.pts} points · every tier done` : `Tier ${t} of ${TIERS} · ${s.pts} points · ${TIER_POINTS - into} to tier ${t + 1}`),
      h("progress", { class: "ln-season-bar", max: String(TIER_POINTS), value: String(into), "aria-label": `Points toward tier ${Math.min(TIERS, t + 1)}` }),
      h("ol", { class: "ln-lamps ln-tiers", "aria-label": `${name}: ${t} of ${TIERS} tiers reached` }, ...tiers),
      s.fl
        ? h("p", { class: "gx-blurb" }, "Tier ", String(FLAME_TIER), " opened this month's flame, the ", h("span", { style: `color: ${flame.color}` }, flame.name), ", for every hero. Tier 30 gives the month's season title.")
        : h("p", { class: "gx-blurb" }, "This month's flame, at tier ", String(FLAME_TIER), ": ", h("span", { style: `color: ${flame.color}` }, flame.name), meta.depth.sflames.includes(flame.id) ? " (already open, so the tier pays shards instead). Tier 30 gives the month's season title." : ". Tier 30 gives the month's season title."),
      titles.length ? h("p", { class: "gx-blurb" }, `Season titles: ${titles.map((k) => `Keeper of ${seasonName(k)}`).join(", ")}.`) : "",
    ],
  };
}

/** The season panel: this month's tiers, what each pays, and the points still needed. */
export function seasonPanel(sh: Shell, meta: Meta, back: () => void): void {
  // One UTC date for the drawing and its snapshot, so a new month between the two is still noticed.
  let day = todayKey();
  const v = view(meta, day);
  const body = h("div", null, ...v.body);
  showPanel(sh, { kicker: v.kicker, title: "Season", body: [body], actions: [{ label: "Back", primary: true, onClick: back }] });
  const kicker = sh.panel.querySelector(".gx-kicker");
  // Updated in place when the day turns or another tab adds points, so focus and scroll stay put.
  let drawn = JSON.stringify([meta.depth.season, meta.depth.sflames, meta.depth.titles, day]);
  const timer = setInterval(() => {
    if (!body.isConnected) return clearInterval(timer);
    day = todayKey();
    const now = JSON.stringify([meta.depth.season, meta.depth.sflames, meta.depth.titles, day]);
    if (now === drawn) return;
    drawn = now;
    const n = view(meta, day);
    body.replaceChildren(...n.body);
    if (kicker) kicker.textContent = n.kicker;
  }, 15000);
}
