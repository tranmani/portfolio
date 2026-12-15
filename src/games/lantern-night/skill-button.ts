import { artImg } from "../core/canvas";
import { url } from "./art";
import { skillOf, type SkillDef } from "./skill-data";
import { runSkillCd, skillReady } from "./skills";
import type { World } from "./world";

/**
 * The Lantern skill button: bottom right of the play field, over the canvas
 * and under any panel. A sweep shows the cooldown, the number counts down the
 * last seconds, and the button glows and pulses once it is ready. Space does
 * the same from the keyboard.
 */

export interface SkillButton {
  /** Called every frame: shows the button for a live gen 5 run and keeps its state current. */
  sync(w: World | null, live: boolean): void;
  /** The skill came off cooldown. */
  ready(): void;
  /** A press came too early: a short shake. */
  denied(): void;
  /** A cast went off: a bright flash. */
  cast(): void;
  /** Where the button sits, in CSS pixels from the field's top left, or null while it is hidden. */
  box(): { left: number; top: number } | null;
}

export function skillButton(after: Element, press: () => void): SkillButton {
  // A fresh <img> per load: the art loader's retries stop once the button hides, so a failed
  // icon is loaded again on a new element the next time the button shows.
  const icon = (): HTMLImageElement => {
    const i = document.createElement("img");
    i.alt = "";
    i.width = i.height = 64;
    i.decoding = "async";
    i.draggable = false;
    return i;
  };
  let img = icon();
  const sweep = document.createElement("span");
  sweep.className = "ln-skill-sweep";
  const num = document.createElement("span");
  num.className = "ln-skill-num";
  num.setAttribute("aria-hidden", "true");
  const pip = document.createElement("span");
  pip.className = "ln-skill-lv";
  pip.setAttribute("aria-hidden", "true");
  const el = document.createElement("button");
  el.type = "button";
  el.className = "ln-skill";
  el.hidden = true;
  // Space is the keyboard path, so the button stays out of the Tab order and never takes focus
  // from the play field (a focused button would swallow the arrow keys).
  el.tabIndex = -1;
  el.setAttribute("aria-keyshortcuts", "Space");
  el.append(sweep, img, num, pip);
  after.after(el);

  // A press casts on release over the button, so a thumb that lands on it by mistake can
  // slide off to cancel. It works as a second touch, so one finger can steer while another casts.
  let held = -1;
  el.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    e.stopPropagation();
    // Only the main button or a touch: a right or middle click must not spend the skill.
    if (e.button !== 0 || held !== -1) return;
    held = e.pointerId;
    el.setPointerCapture?.(e.pointerId);
    el.classList.add("ln-held");
  });
  const release = (e: PointerEvent, fire: boolean) => {
    if (e.pointerId !== held) return;
    held = -1;
    el.classList.remove("ln-held");
    if (!fire) return;
    // The button is round: a release in a corner of its box is off it.
    const r = el.getBoundingClientRect();
    if (Math.hypot(e.clientX - (r.left + r.right) / 2, e.clientY - (r.top + r.bottom) / 2) <= r.width / 2) press();
  };
  el.addEventListener("pointerup", (e) => {
    e.stopPropagation();
    release(e, true);
  });
  el.addEventListener("pointercancel", (e) => release(e, false));
  el.addEventListener("lostpointercapture", (e) => release(e, false));
  el.addEventListener("mousedown", (e) => e.preventDefault());
  // A screen reader's activation arrives as a click with no pointer before it.
  el.addEventListener("click", (e) => {
    if (e.detail === 0) press();
  });

  let def: SkillDef | null = null;
  let lastP = -1;
  let lastLabel = "";
  let lastNum = "";
  let wasReady = false;
  // The button's place on the field, measured again only after the field changes size.
  let where: { left: number; top: number } | null = null;
  let measure = true;
  new ResizeObserver(() => (measure = true)).observe(after);

  const flash = (cls: string) => {
    // One feedback animation at a time: a cast cuts the ready pulse short, and a cut
    // animation never fires animationend, so its class would replay later.
    el.classList.remove("ln-pulse", "ln-no", "ln-cast");
    // Restart the animation when the same state comes twice in a row.
    void el.offsetWidth;
    el.classList.add(cls);
  };
  el.addEventListener("animationend", (e) => {
    if (e.animationName === "ln-skill-pulse") el.classList.remove("ln-pulse");
    else if (e.animationName === "ln-skill-no") el.classList.remove("ln-no");
    else if (e.animationName === "ln-skill-cast") el.classList.remove("ln-cast");
  });

  return {
    sync(w, live) {
      const show = !!(live && w?.sk && !w.dead);
      if (el.hidden === show) {
        el.hidden = !show;
        measure = true;
        // An icon whose download failed while the button was away gets another go.
        if (show && def && img.complete && img.naturalWidth === 0) def = null;
        // A press cut short by a pause or the end of the run never fires.
        held = -1;
        el.classList.remove("ln-held");
      }
      if (!show || !w?.sk) return;
      const d = skillOf(w.keeper);
      if (d !== def) {
        def = d;
        const next = icon();
        img.replaceWith(next);
        img = next;
        artImg(img, url(`s-${d.id}`));
        el.style.setProperty("--ln-skill", d.color);
        lastP = -1;
      }
      const s = w.sk;
      const ready = skillReady(w);
      const full = runSkillCd(w, d);
      const p = ready ? 0 : Math.round(Math.min(1, s.cd / full) * 200) / 200;
      if (p !== lastP) {
        lastP = p;
        el.style.setProperty("--p", String(p));
      }
      if (ready !== wasReady) {
        wasReady = ready;
        el.classList.toggle("ln-ready", ready);
      }
      const secs = Math.ceil(s.cd);
      const n = ready || s.cd <= 0 ? "" : String(secs);
      if (n !== lastNum) {
        lastNum = n;
        num.textContent = n;
      }
      pip.textContent = String(s.lv);
      const label = `${d.name}, level ${s.lv}: ${ready ? "ready" : `ready in ${secs} seconds`}`;
      if (label !== lastLabel) {
        lastLabel = label;
        el.setAttribute("aria-label", label);
      }
    },
    ready: () => flash("ln-pulse"),
    denied: () => flash("ln-no"),
    cast: () => flash("ln-cast"),
    box() {
      if (el.hidden) return null;
      if (measure) {
        measure = false;
        const b = el.getBoundingClientRect();
        const f = after.getBoundingClientRect();
        where = { left: b.left - f.left, top: b.top - f.top };
      }
      return where;
    },
  };
}
