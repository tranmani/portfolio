/**
 * The Daily panel: the row of seven daily gifts and today's three tasks,
 * with the button that collects today's gift. It stays open while the island
 * earns and updates in place, so task bars fill as the player merges behind it.
 */
import { h, showPanel, type Action, type Shell } from "../core/ui";
import { tierText } from "./endgame";
import {
  DAILY_TASKS,
  SHELLS,
  SWEEP_PEARLS,
  dailyNow,
  gameDay,
  hoursMinutes,
  pearlScale,
  shellPay,
  shellReady,
  shellsInLoop,
  taskDef,
  untilNewDay,
  pearlsText,
} from "./daily";
import { bodyActs, livePanel, setSub } from "./panels";
import { boatHome } from "./voyage";
import { boatLine, cabinetLine } from "./voyage-panel";
import type { Game } from "./state";
import type { Tier } from "./endgame";

const blurb = (text: string, cls = "") => h("p", { class: `gx-blurb ${cls}`.trim() }, text);

/** A short label for a shell's reward, to print under it. */
function shortPay(t: Tier): string {
  if (t.relic) return "Golden";
  if (t.pearls) return `${t.pearls} P`;
  if (t.crates) return `${t.crates} crates`;
  return "Gull";
}

/** A reward kind, for the shell's colour. */
const payKind = (t: Tier) => (t.relic ? "relic" : t.pearls ? "pearl" : t.crates ? "crate" : "gull");

/** The Daily panel's links to the boat and the curio cabinet. */
export interface DailyLinks {
  boat: () => void;
  cabinet: () => void;
}

/** Opens the Daily panel. `onCollect` pays today's shell; main.ts then reopens this panel. */
export function dailyPanel(sh: Shell, g: Game, onCollect: () => void, back: () => void, links: DailyLinks): void {
  const d = dailyNow(g);
  const ready = shellReady(g);
  const scale = pearlScale(g);
  const lit = shellsInLoop(g);
  // The loop on show: the one today's shell starts or continues, or the one just finished.
  const loopStart = ready ? d.shells - (d.shells % SHELLS) : d.shells - lit;
  const shells = Array.from({ length: SHELLS }, (_, k) => {
    const n = loopStart + k + 1;
    const { pay } = shellPay(n, scale);
    const on = k < lit && !(ready && k >= d.shells % SHELLS);
    const today = ready && k === d.shells % SHELLS;
    const cls = `mi-shell mi-shell-${payKind(pay)}${on ? " on" : ""}${today ? " today" : ""}${k === SHELLS - 1 ? " big" : ""}`;
    return h(
      "li",
      { class: cls },
      h("span", { class: "mi-shell-pic", "aria-hidden": "true" }),
      h("span", { class: "mi-shell-day", "aria-hidden": "true" }, `Day ${k + 1}`),
      h("span", { class: "mi-shell-pay", "aria-hidden": "true" }, on ? "✓" : shortPay(pay)),
      h("span", { class: "gx-sr" }, `Day ${k + 1}, ${on ? "collected" : today ? "ready today" : "coming"}: ${tierText(pay)}.`),
    );
  });
  const nextPay = shellPay(d.shells + 1, scale).pay;

  const rows = d.tasks.map((t) => {
    const def = taskDef(t.id);
    const fill = h("span", { class: "mi-task-fill" });
    const count = h("span", { class: "mi-task-n" });
    const pay = h("span", { class: "mi-task-pay" });
    const row = h(
      "li",
      { class: "mi-task" },
      h("span", { class: "mi-task-text" }, def.text(def.n)),
      pay,
      h("span", { class: "mi-task-bar", "aria-hidden": "true" }, fill),
      count,
    );
    return { t, def, row, fill, count, pay };
  });
  const sweep = blurb("", "mi-sweep");
  const reset = blurb("", "mi-reset");

  // The main buttons sit near the top, under the gift row, so nothing important needs a scroll.
  let boatBtn: HTMLButtonElement | undefined;
  const side: Action[] = [
    { label: "Boat", sub: boatLine(g), primary: !ready && boatHome(g), onClick: links.boat, ref: (b) => (boatBtn = b) },
    { label: "Treasures", sub: cabinetLine(g), onClick: links.cabinet },
  ];
  const actions: Action[] = [{ label: "Back", onClick: back }];

  showPanel(sh, {
    modal: { kind: "daily", scroll: true },
    kicker: "Daily",
    title: ready ? "Your daily gift is here" : "Daily tasks",
    body: [
      h(
        "section",
        { class: "mi-tide", "aria-label": "Daily gifts" },
        h("ol", { class: "mi-shells" }, ...shells),
        ready
          ? bodyActs([{ label: "Collect gift", sub: tierText(nextPay), primary: true, onClick: onCollect }])
          : blurb(`Next gift tomorrow: ${tierText(nextPay)}.`, "mi-tide-line"),
        blurb("A gift for every day you play. Missing a day is fine: you keep your place.", "mi-tide-note"),
      ),
      bodyActs(side, "mi-pair"),
      h("section", { class: "mi-tasks", "aria-label": "Today's tasks" }, h("h3", { class: "mi-tasks-h" }, "Today's tasks"), h("ul", null, ...rows.map((r) => r.row)), sweep),
      reset,
    ],
    actions,
  });

  const text = (el: HTMLElement, s: string) => {
    if (el.textContent !== s) el.textContent = s;
  };
  const day = gameDay(g);
  const refresh = () => {
    // A new day began with the panel open: deal it again so the tasks and the shell are today's.
    // So does a Pearl haul that moves the reward scale, so every quote matches what it pays.
    if (gameDay(g) !== day || pearlScale(g) !== scale) return dailyPanel(sh, g, onCollect, back, links);
    setSub(boatBtn, "Boat", boatLine(g), false);
    for (const r of rows) {
      const done = r.t.paid;
      r.row.classList.toggle("done", done);
      r.fill.style.width = `${Math.round((Math.min(r.t.prog, r.def.n) / r.def.n) * 100)}%`;
      text(r.count, done ? "Done" : `${Math.floor(r.t.prog)} / ${r.def.n}`);
      text(r.pay, done ? "✓ Paid" : `+${pearlsText(r.def.pearls * scale)}`);
    }
    const left = DAILY_TASKS - d.tasks.filter((t) => t.paid).length;
    text(sweep, d.swept ? `All ${DAILY_TASKS} done. Bonus paid.` : `Do all ${DAILY_TASKS} for a bonus of ${pearlsText(SWEEP_PEARLS * scale)} (${left} left).`);
    sweep.classList.toggle("done", d.swept);
    text(reset, `New tasks and a new gift in ${hoursMinutes(untilNewDay(g))}.`);
  };
  refresh();
  livePanel("daily", refresh);
}
