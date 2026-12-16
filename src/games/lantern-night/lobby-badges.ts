import { litToday } from "./calendar";
import { TRINKETS } from "./trinkets";
import { newTrinkets, starReady } from "./loadout";
import { freshTasks, type Meta } from "./meta";

/** The lobby's dots: what waits in each place. */
export function placeBadges(meta: Meta): { tasks?: string; calendar?: string; trinkets?: string } {
  freshTasks(meta);
  const left = [...meta.tasks.list, ...meta.week.list].filter((t) => !t.paid).length;
  return {
    tasks: left ? String(left) : undefined,
    calendar: litToday(meta.depth.cal) ? undefined : "",
    trinkets: newTrinkets(meta).length ? String(newTrinkets(meta).length) : TRINKETS.some((t) => starReady(meta, t.id)) ? "" : undefined,
  };
}
