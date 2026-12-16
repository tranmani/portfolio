/**
 * Marks the page with how the player last pressed something: `data-input="pointer"` after a
 * tap or click, `"key"` after a key. Panels move focus to a button when they open or redraw
 * (after an upgrade, say), which screen readers and keyboard players need; after a tap the
 * focus ring would make that button look already chosen, so the games' styles hide it then.
 */
if (typeof window !== "undefined") {
  const mark = (v: string) => () => {
    if (document.documentElement.dataset.input !== v) document.documentElement.dataset.input = v;
  };
  window.addEventListener("pointerdown", mark("pointer"), true);
  window.addEventListener("keydown", mark("key"), true);
}

export {};
