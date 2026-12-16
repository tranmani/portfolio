import { h, showPanel, type Shell } from "../core/ui";
import { todayKey } from "../core/rng";
import { url } from "./art";
import { flameById } from "./flames";
import type { Meta } from "./meta";
import { CAL_FLAMES, FLAME_LOOP, LAMPS, LAMP_MIN_SECONDS, SPENT_FLAME_SHARDS, calFlames, lampReward, litInLoop, litToday } from "./calendar";

type Child = Node | string;

/**
 * The menu's line for the calendar: the next lamp and its pay. It does not
 * depend on today's date, so a menu left open across midnight never misleads.
 */
export function calendarLine(meta: Meta): string {
  const r = lampReward(meta.depth.cal.lamps + 1);
  return `Next lamp ${r.lamp} of ${LAMPS}: +${r.gold} gold${r.shards ? ` and ${r.shards} shards` : ""}`;
}

/** What the panel shows and redraws: the summary and lamps, the status line, and the flame lines. */
function view(meta: Meta, day: string): { top: Child[]; status: string; foot: Child[] } {
  const c = meta.depth.cal;
  const lit = litInLoop(c, day);
  const today = litToday(c, day);
  // The highlight and label say "lit today" only for a lamp lit on this very date, not one held by a corrected clock.
  const lastToday = c.day === day;
  // The lamps on show: this loop's, counted from the first lamp of the loop.
  const first = c.lamps - lit + 1;
  const loop = lampReward(first).loop;
  const lamps = Array.from({ length: LAMPS }, (_, i) => {
    const n = first + i;
    const on = i < lit;
    const r = lampReward(n);
    const fl = r.flame ? flameById(r.flame) : undefined;
    const state = on ? (lastToday && i === lit - 1 ? "lit today" : "lit") : "not lit yet";
    return h(
      "li",
      { class: `ln-lamp${on ? " ln-lit" : ""}${lastToday && i === lit - 1 ? " ln-lit-today" : ""}` },
      h("img", { src: url("prop-lantern"), alt: "", width: "40", height: "40" }),
      h("span", { class: "ln-lamp-n" }, String(i + 1)),
      h("span", { class: "ln-lamp-pay" }, `+${r.gold}`),
      r.shards ? h("span", { class: "ln-lamp-pay" }, `${r.shards} shards`) : "",
      fl ? h("span", { class: "ln-lamp-flame", style: `color: ${fl.color}` }, fl.name) : "",
      h("span", { class: "gx-sr" }, `, ${state}`),
    );
  });
  const opened = calFlames(c.lamps);
  const next = CAL_FLAMES[opened.length];
  const nextLoop = (opened.length + 1) * FLAME_LOOP;
  const days = nextLoop * LAMPS - c.lamps;
  const following = lit === LAMPS ? 1 : lit + 1;
  // A lamp recorded on a later date than today (the clock was corrected) holds the next one until that date has passed.
  const status =
    c.day > day
      ? `The last lamp was lit on ${c.day} (UTC), a date later than your device's today. Lamp ${following} lights on a day you play after it.`
      : today
        ? `Today's lamp is lit. Lamp ${following} lights on the next day you play.`
        : `Finish a run of a minute or more today to light lamp ${lit + 1}.`;
  return {
    top: [
      h("p", { class: "ln-stage-sum" }, `Days played ${c.lamps} · Loop ${loop} · Shards ${meta.depth.shards}`),
      h("ol", { class: "ln-lamps ln-cal", "aria-label": `Loop ${loop}: ${lit} of ${LAMPS} lamps lit` }, ...lamps),
    ],
    status,
    foot: [
      h(
        "p",
        { class: "gx-blurb" },
        next
          ? `Every fourth loop's seventh lamp opens a flame colour for every hero. Next: the ${flameById(next)!.name}, on lamp ${LAMPS} of loop ${nextLoop}: ${days === 1 ? "the next day you play" : `${days} days played from now`}.`
          : `Every calendar flame is open. Every fourth loop's seventh lamp now pays ${SPENT_FLAME_SHARDS} more shards.`,
      ),
      opened.length
        ? h("p", { class: "gx-blurb" }, "Flames opened: ", ...opened.flatMap((id, i) => [i ? ", " : "", h("span", { style: `color: ${flameById(id)!.color}` }, flameById(id)!.name)]), ".")
        : "",
    ],
  };
}

/** The calendar panel: this loop's seven lamps, what each pays, and the flames still to open. */
export function calendarPanel(sh: Shell, meta: Meta, back: () => void): void {
  // One UTC date for the drawing and its snapshot, so a midnight between the two is still noticed.
  let day = todayKey();
  const v = view(meta, day);
  const top = h("div", null, ...v.top);
  const status = h("p", { class: "ln-loot", role: "status" }, v.status);
  const foot = h("div", null, ...v.foot);
  showPanel(sh, {
    kicker: "Every day you play",
    title: "Lantern calendar",
    body: [
      h("p", { class: "gx-blurb" }, `Any run of ${LAMP_MIN_SECONDS / 60} minute or more lights the next lamp, once a day. It counts days played, not a streak: miss a day or a month and nothing is lost. A day turns at midnight UTC, with the Daily.`),
      top,
      status,
      foot,
    ],
    actions: [{ label: "Back", primary: true, onClick: back }],
  });
  // A panel left open across midnight UTC, or while another tab lights a lamp, updates in place, so
  // focus and scroll stay where they are. The storage listener (meta.ts) keeps meta current; nothing is saved here.
  let drawn = JSON.stringify([meta.depth.cal, meta.depth.shards, day]);
  const timer = setInterval(() => {
    if (!top.isConnected) return clearInterval(timer);
    day = todayKey();
    const now = JSON.stringify([meta.depth.cal, meta.depth.shards, day]);
    if (now === drawn) return;
    drawn = now;
    const n = view(meta, day);
    top.replaceChildren(...n.top);
    status.textContent = n.status;
    foot.replaceChildren(...n.foot);
  }, 15000);
}
