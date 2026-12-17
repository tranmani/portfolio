/**
 * On a phone the stage is one screen tall, but the site header sits above it, so its lower edge
 * (Merge Isle's Shop and Orders) hid under the browser's bottom bar. The header's height is taken
 * off the stage through --gx-top. Measured only outside the full-screen view, where the game is
 * not at the top of the page, and again when that view ends (which does not resize the window).
 */
export function fitUnderHeader(root: HTMLElement, immersive: () => boolean): void {
  const fit = () => {
    if (immersive()) return;
    // A short landscape window keeps the full height: its stage is already at the floor the games
    // need (--gx-min), and the page scrolls there anyway.
    const top = window.innerHeight <= 480 ? 0 : Math.round(root.getBoundingClientRect().top + window.scrollY);
    root.style.setProperty("--gx-top", `${Math.min(128, Math.max(0, top))}px`);
  };
  fit();
  window.addEventListener("resize", fit, { passive: true });
  new MutationObserver(fit).observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
}
