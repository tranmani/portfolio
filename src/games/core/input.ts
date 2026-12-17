/**
 * Input that works the same with a thumb, a mouse and a keyboard. Pointer
 * coordinates come back in canvas CSS pixels. Keys are tracked by `code`, so
 * WASD works on any keyboard layout.
 */
export interface PointerHandlers {
  down?: (x: number, y: number, e: PointerEvent) => void;
  move?: (x: number, y: number, e: PointerEvent) => void;
  up?: (x: number, y: number, e: PointerEvent) => void;
  /** The browser took the pointer away (a scroll, a system gesture). Nothing should be committed. */
  cancel?: () => void;
}

/** True when a key press belongs to the page or a focused control rather than the game. */
export function forControl(e: KeyboardEvent): boolean {
  // Scrolled down to read the page: Space and the arrows scroll it instead of playing.
  if (!stageInView()) return true;
  const t = e.target;
  if (!(t instanceof Element) || t === document.body) return false;
  return !!t.closest("button, a, input, textarea, select, [contenteditable=''], [contenteditable='true']");
}

/** True while at least half of the play field is on screen. */
function stageInView(): boolean {
  const el = document.querySelector(".gx-stage");
  if (!el) return true;
  const r = el.getBoundingClientRect();
  const seen = Math.min(r.bottom, window.innerHeight) - Math.max(r.top, 0);
  return r.height <= 0 || seen >= r.height / 2;
}

const gestures = new WeakMap<HTMLElement, () => void>();

/** An interrupted drag or held tap cannot finish on the board after Resume. */
export function cancelPointer(el: HTMLElement): void {
  gestures.get(el)?.();
}

export function pointer(el: HTMLElement, hd: PointerHandlers): void {
  let active: number | null = null;
  const cancel = () => {
    if (active === null) return;
    if (el.hasPointerCapture(active)) el.releasePointerCapture(active);
    active = null;
    hd.cancel?.();
  };
  gestures.set(el, cancel);
  const at = (e: PointerEvent): [number, number] => {
    const r = el.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  el.addEventListener("pointerdown", (e) => {
    if (active !== null && e.pointerId !== active) return;
    if (e.button > 0) return;
    active = e.pointerId;
    try {
      el.setPointerCapture(e.pointerId);
    } catch {
      /* synthetic events cannot be captured */
    }
    e.preventDefault();
    // preventDefault stops the browser moving focus, so a button clicked earlier
    // would keep swallowing the game's keys. Touching the playfield releases it. Focus on the
    // stage around the playfield stays, since it scopes the game's own shortcuts.
    const f = document.activeElement;
    if (f instanceof HTMLElement && f !== el && !el.contains(f) && !f.contains(el)) f.blur();
    hd.down?.(...at(e), e);
  });
  el.addEventListener("pointermove", (e) => {
    if (active === null) {
      // A mouse hovering with no button down still reports, for aiming previews.
      if (e.pointerType === "mouse") hd.move?.(...at(e), e);
      return;
    }
    if (e.pointerId !== active) return;
    hd.move?.(...at(e), e);
  });
  el.addEventListener("pointerup", (e) => {
    if (e.pointerId !== active) return;
    active = null;
    hd.up?.(...at(e), e);
  });
  el.addEventListener("pointercancel", (e) => {
    if (e.pointerId === active) cancel();
  });
}

export class Keys {
  private down = new Set<string>();
  private pressed: string[] = [];
  /** Set false while a menu is open, so arrow keys scroll the page again. */
  private active = false;
  get enabled(): boolean { return this.active; }
  set enabled(value: boolean) {
    this.active = value;
    if (!value) {
      this.down.clear();
      this.pressed = [];
    }
  }

  constructor(private capture: readonly string[] = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"]) {
    window.addEventListener("keydown", (e) => {
      if (!this.enabled || e.metaKey || e.ctrlKey || e.altKey) return;
      if (forControl(e)) return;
      if (this.capture.includes(e.code)) e.preventDefault();
      // An auto-repeat is never a press: a key held down through a menu and still held
      // once play resumes must not count as a fresh press.
      if (!e.repeat && !this.down.has(e.code)) this.pressed.push(e.code);
      this.down.add(e.code);
    });
    window.addEventListener("keyup", (e) => this.down.delete(e.code));
    window.addEventListener("blur", () => this.down.clear());
  }

  held(...codes: string[]): boolean {
    for (const c of codes) if (this.down.has(c)) return true;
    return false;
  }

  /** Key presses since the last call, in order. Holding a key reports it once. */
  take(): string[] {
    const p = this.pressed;
    this.pressed = [];
    return p;
  }

  /** Movement axis from arrows and WASD, normalised so diagonals are not faster. */
  axis(): [number, number] {
    let x = 0;
    let y = 0;
    if (this.held("ArrowLeft", "KeyA")) x -= 1;
    if (this.held("ArrowRight", "KeyD")) x += 1;
    if (this.held("ArrowUp", "KeyW")) y -= 1;
    if (this.held("ArrowDown", "KeyS")) y += 1;
    const l = Math.hypot(x, y);
    return l > 0 ? [x / l, y / l] : [0, 0];
  }
}
