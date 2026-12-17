import { demo, frameDemo, pauseDemo, showDemo } from "./demo";
import { glyphSvg } from "./glyphs";
import { load, save } from "./store";
import type { Shell } from "./ui";

/** The same toolbar control and motion preference apply to every title screen. */
export function bindDemo(sh: Shell): void {
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const button = document.createElement("button");
  button.type = "button";
  button.className = "gx-icon gx-motion";
  sh.pause.before(button);
  let paused = load<boolean>("demo-paused", false) === true;
  const paint = () => {
    const stop = paused || motion.matches;
    pauseDemo(stop);
    sh.stage.classList.toggle("gx-demo-still", stop);
    button.hidden = motion.matches;
    button.title = paused ? "Resume background animation" : "Pause background animation";
    button.setAttribute("aria-label", button.title);
    button.replaceChildren(glyphSvg(paused ? "play" : "pause"));
  };
  button.addEventListener("click", () => {
    paused = !paused;
    save("demo-paused", paused);
    paint();
  });
  motion.addEventListener("change", paint);
  paint();

  // Keep observing the stage behind submenus. Resizing clears the canvas even if the game is paused.
  let space: HTMLElement | null = null;
  const measure = () => {
    if (!demo()) return;
    const a = sh.stage.getBoundingClientRect();
    const b = space?.getBoundingClientRect();
    const gap = b ? { x: b.left - a.left, y: b.top - a.top, w: b.width, h: b.height } : null;
    frameDemo(gap, { x: 0, y: 0, w: a.width, h: a.height });
    if (gap) {
      sh.toastEl.style.setProperty("--gx-demo-x", `${gap.x + gap.w / 2}px`);
      sh.toastEl.style.setProperty("--gx-demo-y", `${gap.y + gap.h / 2}px`);
    }
  };
  const sizes = new ResizeObserver(measure);
  sizes.observe(sh.stage);
  let inView = true;
  const update = () => {
    const lobby = sh.overlay.classList.contains("gx-lobby-on") && !sh.overlay.hidden;
    const next = lobby ? sh.panel.querySelector<HTMLElement>(".gx-lb-space") : null;
    if (space !== next) {
      if (space) sizes.unobserve(space);
      space = next;
      if (space) sizes.observe(space);
      measure();
    }
    showDemo(inView && !document.hidden);
  };
  if (typeof IntersectionObserver === "function") {
    new IntersectionObserver(([entry]) => {
      inView = !!entry?.isIntersecting;
      update();
    }).observe(sh.stage);
  }
  document.addEventListener("visibilitychange", update);
  new MutationObserver(update).observe(sh.overlay, { attributes: true, attributeFilter: ["class", "hidden"] });
}

/** The gap moves when mode text wraps, a save appears, or the device rotates. */
export function presentLobby(sh: Shell, before: HTMLElement): void {
  sh.panel.classList.add("gx-lobby");
  sh.overlay.classList.add("gx-lobby-on");
  const space = document.createElement("div");
  space.className = "gx-lb-space";
  before.before(space);
}
