import { setWorldName, worldName } from "../core/online";
import { cleanName } from "../core/scores";
import { h } from "../core/ui";

/**
 * The nickname on the Hall's player card, with a way to change it there. Until now it could
 * only be typed on a run's result card. A new nickname is used by every later post; the
 * Renown entry of a player who joined that board follows on its next post (main.ts posts on the
 * change; a failed post goes again when the lobby opens or a run ends). An entry on a Daily,
 * Weekly or Night board keeps its old name until the player's next post to that board.
 */
export function nameLine(saved: () => void): HTMLElement {
  const row = h("div", { class: "ln-me-name-row" });
  const note = h("p", { class: "ln-me-name-note", role: "status" });
  const box = h("div", { class: "ln-me-who" }, row, note);

  const show = (focus = false): void => {
    const name = worldName();
    const edit = h("button", { type: "button", class: "ln-me-edit", "aria-label": name ? `Change nickname, now ${name}` : "Set nickname" }, name ? "Change" : "Set nickname");
    edit.addEventListener("click", () => form());
    row.replaceChildren(h("p", { class: "ln-me-name" }, name || "You"), edit);
    if (focus) edit.focus({ preventScroll: true });
  };

  const form = (): void => {
    note.textContent = "";
    const input = h("input", { type: "text", maxlength: "14", autocomplete: "off", value: worldName(), placeholder: "Public nickname", "aria-label": "Nickname for the world boards" });
    const ok = h("button", { type: "button", class: "ln-me-edit ln-me-save" }, "Save");
    const cancel = h("button", { type: "button", class: "ln-me-edit" }, "Cancel");
    const save = (): void => {
      if (!input.value.trim()) return input.focus();
      const name = cleanName(input.value);
      const before = worldName();
      setWorldName(name);
      if (worldName() !== name) {
        note.textContent = "This device could not save the nickname. Free some storage, or leave private browsing, and try again.";
        return input.focus();
      }
      show(true);
      note.textContent = name === before ? "" : "Saved. Your next post to each board renames your entry there; until then it shows the old name. If you joined Renown, that entry switches on its next update.";
      saved();
    };
    ok.addEventListener("click", save);
    cancel.addEventListener("click", () => show(true));
    input.addEventListener("keydown", (e) => {
      // Enter that confirms an input-method candidate is not a submit.
      if (e.key === "Enter" && !e.repeat && !e.isComposing && e.keyCode !== 229) save();
    });
    const form = h("div", { class: "gx-name ln-me-form" }, input, ok, cancel);
    // Escape from the field or either button drops the draft, not the Hall: the panel's own Escape goes back.
    form.addEventListener("keydown", (e) => {
      if (e.key !== "Escape" || e.isComposing) return;
      e.stopPropagation();
      e.preventDefault();
      show(true);
    });
    row.replaceChildren(form);
    input.focus();
    input.select();
  };

  show();
  return box;
}
