import { showPanel, h, type Shell } from "../core/ui";
import { freshTasks, type Meta } from "./meta";
import { progText, taskText, untilReset, type Task } from "./tasks";

/**
 * The Tasks panel (phase 7): today's three tasks and this week's one, with
 * their progress. Tasks pay on their own at the end of the run that finishes
 * them, so this panel only shows where they stand.
 */

function row(t: Task): HTMLElement {
  return h("li", t.paid ? { class: "ln-done" } : null, h("b", null, taskText(t)), h("br"), progText(t));
}

export function tasksPanel(sh: Shell, meta: Meta, back: () => void): void {
  // Rolled over for the view only: the next real save (a run's end, a purchase) stores it.
  freshTasks(meta);
  const today = h("ul", { class: "ln-list" }, ...meta.tasks.list.map(row));
  const week = h("ul", { class: "ln-list" }, ...meta.week.list.map(row));
  const dayLeft = h("p", { class: "gx-blurb" });
  const weekLeft = h("p", { class: "gx-blurb" });
  const tick = (): void => {
    dayLeft.textContent = `New tasks in ${untilReset()}.`;
    weekLeft.textContent = `New weekly task in ${untilReset(new Date(), true)}.`;
  };
  tick();
  let drawn = JSON.stringify([meta.tasks, meta.week]);
  // A panel left open across midnight (or Monday) shows the new set the next run will count toward.
  const timer = setInterval(() => {
    if (!today.isConnected) {
      clearInterval(timer);
      return;
    }
    // Shown only, never saved here: another tab may hold newer gold or progress,
    // and the next real save (a run's end, a purchase) rolls the tasks over anyway.
    freshTasks(meta);
    // Redrawn when the sets roll over or another tab moves them on.
    const now = JSON.stringify([meta.tasks, meta.week]);
    if (now !== drawn) {
      drawn = now;
      today.replaceChildren(...meta.tasks.list.map(row));
      week.replaceChildren(...meta.week.list.map(row));
    }
    tick();
  }, 15000);
  showPanel(sh, {
    kicker: `${meta.embers} gold`,
    title: "Tasks",
    body: [
      h("p", { class: "gx-blurb" }, "Every run counts, in any mode, even one you leave early. A finished task pays its gold at the end of that run."),
      h("p", { class: "ln-sub" }, "Today"),
      today,
      dayLeft,
      h("p", { class: "ln-sub" }, "This week"),
      week,
      weekLeft,
    ],
    actions: [
      {
        label: "Back",
        primary: true,
        onClick: () => {
          clearInterval(timer);
          back();
        },
      },
    ],
  });
}

/** The menu button's second line: how many of today's tasks are done. */
export function tasksLine(meta: Meta): string {
  freshTasks(meta);
  const done = meta.tasks.list.filter((t) => t.paid).length;
  const week = meta.week.list.every((t) => t.paid) ? "weekly done" : "weekly open";
  return `${done}/${meta.tasks.list.length} done today, ${week}`;
}
