import { frame, offscreen, onDemoWake, stilled } from "./demo";

/**
 * Fixed-step game loop. The simulation always advances in 1/60 s steps, so a
 * 120 Hz phone and a 60 Hz laptop play the same game; rendering runs once per
 * display frame. When render() returns false the loop goes to sleep, so a puzzle
 * board that is not animating costs no battery. wake() starts it again.
 */
export class Loop {
  private raf = 0;
  private last = 0;
  private acc = 0;
  private held = false;
  running = false;
  readonly dt: number;
  /**
   * Called when frames keep running long, so the game can draw at a lower
   * resolution. Phones vary a lot; this finds a level each one can hold.
   */
  onSlow: (() => void) | null = null;
  private avg = 0;
  private frames = 0;

  constructor(
    private step: (dt: number) => void,
    private render: (alpha: number) => boolean | void,
    hz = 60,
  ) {
    this.dt = 1 / hz;
    onDemoWake(() => this.wake());
  }

  wake(): void {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    this.acc = 0;
    this.frames = 0;
    this.raf = requestAnimationFrame(this.tick);
  }

  sleep(): void {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  /** Freeze a decision in place, even when it opens halfway through a multi-step
   * frame. A resize may still repaint the field. Time spent reading never accrues. */
  hold(value: boolean): void {
    if (this.held === value) return;
    this.held = value;
    this.acc = 0;
    this.last = performance.now();
    this.wake();
  }

  private tick = (t: number): void => {
    if (!this.running) return;
    if (offscreen()) {
      this.running = false;
      return;
    }
    // A tab that comes back after minutes must not try to simulate all of them.
    const raw = Math.max(0, (t - this.last) / 1000);
    this.acc += Math.min(0.1, raw);
    this.last = t;
    this.watch(raw);
    let steps = 0;
    // A slow frame catches up at most the 0.1 s capped above (six steps at 60 Hz), so
    // play keeps real time down to 10 fps; slower than that, time slows rather than spiralling.
    const most = Math.ceil(0.1 / this.dt - 1e-9);
    // Paused by the player or the system. Redraw once, then wait for a resize or resume.
    if (this.held || stilled()) {
      this.acc = 0;
      frame(() => this.render(0));
      this.running = false;
      return;
    }
    const keep = frame(() => {
      while (!this.held && this.acc >= this.dt && steps < most) {
        this.acc -= this.dt;
        this.step(this.dt);
        steps++;
      }
      if (steps === most) this.acc = Math.min(this.acc, this.dt);
      return this.render(this.acc / this.dt);
    });
    if (this.held || keep === false) {
      this.running = false;
      return;
    }
    this.raf = requestAnimationFrame(this.tick);
  };

  /** Running average of frame time; two seconds well over budget asks for less work. */
  private watch(raw: number): void {
    if (!this.onSlow || raw > 0.25) return;
    this.frames++;
    this.avg = this.frames < 10 ? raw : this.avg * 0.96 + raw * 0.04;
    if (this.frames > 120 && this.avg > 0.024) {
      this.frames = 0;
      this.onSlow();
    }
  }
}

/** Calls fn when the page is hidden or the window loses focus: the place to auto-pause. */
export function onLeave(fn: () => void): void {
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) fn();
  });
  window.addEventListener("blur", fn);
}
