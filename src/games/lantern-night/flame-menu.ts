import { h } from "../core/ui";
import type { Keeper } from "./content";
import { flameById, type FlameId } from "./flames";
import { ALL_FLAMES, flameSource, openFlames, wearFlame, wornFlame } from "./looks";
import { storeMeta, syncMeta, type Meta } from "./meta";

type Child = Node | string;

/**
 * The flame chooser on a hero's page (gap plan L6): the open flames as toggle
 * buttons, then how to open the rest. It redraws in place when another tab
 * opens or picks a flame, and keeps focus on the same flame when it does.
 * onOther runs after such a redraw, so the page around it can catch up too.
 */
export function flamePicker(meta: Meta, k: Keeper, onOther?: () => void): Node {
  const note = h("p", { class: "ln-loot", role: "status" });
  const box = h("div", null);
  const snap = () => JSON.stringify([wornFlame(meta, k.id).id, openFlames(meta, k.id)]);
  let drawn = "";

  const pick = (id: FlameId) => {
    // Another tab may have saved since this page was drawn; build on its save, never over it.
    syncMeta(meta);
    const f = flameById(id)!;
    const was = meta.depth.worn[k.id];
    if (!wearFlame(meta, k.id, id)) {
      note.textContent = `The ${f.name} is not open to ${k.name}.`;
      return render(id);
    }
    if (!storeMeta(meta)) {
      // The choice lives in the depth record; when storage is full the old flame stays.
      const worn = { ...meta.depth.worn };
      if (was) worn[k.id] = was;
      else delete worn[k.id];
      meta.depth.worn = worn;
      note.textContent = "Not saved: your browser storage is full. Free some space and try again.";
      return render(id);
    }
    note.textContent = `${k.name} now carries the ${f.name}.`;
    render(id);
  };

  /** Draws the buttons and the closed flames; focus: the flame whose button should keep focus. */
  function render(focus?: FlameId): void {
    drawn = snap();
    const open = openFlames(meta, k.id);
    const worn = wornFlame(meta, k.id).id;
    const btns = open.map((id) => {
      const f = flameById(id)!;
      const b = h(
        "button",
        { type: "button", class: "ln-flame", "aria-pressed": String(worn === id), "data-flame": id },
        h("span", { class: "ln-flame-dot", style: `background: ${f.color}; box-shadow: 0 0 0.6rem ${f.color}`, "aria-hidden": "true" }),
        f.name,
      );
      b.addEventListener("click", () => pick(id));
      return b;
    });
    const shut = ALL_FLAMES.filter((id) => !open.includes(id) && flameSource(id));
    const parts: Child[] = [h("div", { class: "ln-flame-row", role: "group", "aria-label": `${k.name}'s lantern flame` }, ...btns), note];
    if (shut.length)
      parts.push(
        h(
          "details",
          { class: "ln-flame-shut" },
          h("summary", null, `${shut.length} more ${shut.length === 1 ? "flame" : "flames"} to open`),
          h("ul", { class: "ln-list" }, ...shut.map((id) => h("li", null, h("span", { class: "ln-flame-dot", style: `background: ${flameById(id)!.color}`, "aria-hidden": "true" }), ` ${flameById(id)!.name}: ${flameSource(id)}`))),
        ),
      );
    const act = box.contains(document.activeElement) ? (document.activeElement as HTMLElement) : null;
    const had = act?.dataset.flame;
    const onSummary = act?.tagName === "SUMMARY";
    const keepOpen = !!box.querySelector("details[open]");
    box.replaceChildren(...parts);
    if (keepOpen) box.querySelector("details")?.setAttribute("open", "");
    const want = focus ?? had;
    if (!want && !onSummary) return;
    // Focus stays in the chooser: on the same control when it still exists, else on the worn flame.
    const same = want ? box.querySelector<HTMLElement>(`[data-flame="${want}"]`) : box.querySelector<HTMLElement>("summary");
    (same ?? box.querySelector<HTMLElement>(`[data-flame="${worn}"]`))?.focus();
  }

  render();
  const timer = setInterval(() => {
    if (!box.isConnected) return clearInterval(timer);
    if (snap() === drawn) return;
    // Another tab changed the flames: the last confirmation may no longer be true.
    note.textContent = "";
    render();
    onOther?.();
  }, 2000);
  return h(
    "div",
    { class: "ln-flames" },
    h("h3", { class: "ln-sub" }, "Lantern flame"),
    h("p", { class: "gx-blurb" }, "The flame colours this hero's lantern and the warm heart of its light. It is only a look: no flame changes a number."),
    box,
  );
}
