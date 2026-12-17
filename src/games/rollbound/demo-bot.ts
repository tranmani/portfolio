/**
 * The title screen demo for Rollbound: a calm player walks the map, locks pairs,
 * rerolls once and attacks. main.ts plays every choice through the real rules.
 */
import { faceOf, isChained, moveOn, nextNodes, rest, skip, type Run } from "./logic";
import { shrine } from "./events";
import { M } from "./mapdraw";

export interface RollHost {
  /** The dice have settled and the foe has answered. */
  ready(): boolean;
  hold(i: number): void;
  reroll(): void;
  strike(): void;
  walk(node: number): void;
  /** Saves and shows the next screen after a choice. */
  after(): void;
  restart(): void;
}

export class RollBot {
  private t = 1.2;
  private turn = -1;
  private rolls = 0;

  reset(): void {
    this.t = 1.2;
    this.turn = -1;
  }

  step(r: Run, dt: number, h: RollHost): void {
    this.t -= dt;
    if (this.t > 0) return;
    this.t = 0.8;
    if (r.phase === "doors") {
      const next = nextNodes(r);
      if (!M.walk && next.length) h.walk(next[Math.floor(Math.random() * next.length)]!);
      return;
    }
    if (r.phase === "fight") return this.fight(r, h);
    if (r.phase === "won" || r.phase === "dead") {
      this.t = 2.4;
      return h.restart();
    }
    if (r.phase === "reward") skip(r);
    else if (r.phase === "rest") rest(r, "heal");
    else if (r.phase === "shrine") shrine(r, false);
    else moveOn(r);
    h.after();
  }

  private fight(r: Run, h: RollHost): void {
    const f = r.fight;
    if (!f || !h.ready()) {
      this.t = 0.25;
      return;
    }
    if (f.turn !== this.turn) {
      this.turn = f.turn;
      this.rolls = 0;
    }
    if (this.rolls < 1 && f.rerolls > 0) {
      const want = keep(r);
      const i = want.findIndex((w, k) => w !== f.held[k] && !isChained(f, k));
      if (i >= 0) {
        this.t = 0.4;
        return h.hold(i);
      }
      this.rolls++;
      this.t = 1.1;
      return h.reroll();
    }
    this.t = 1.3;
    h.strike();
  }
}

/** Which dice to lock: every die in a pair or better, else the single highest. */
function keep(r: Run): boolean[] {
  const n = r.dice.map((_, i) => faceOf(r, i).n);
  const count = new Map<number, number>();
  for (const v of n) count.set(v, (count.get(v) ?? 0) + 1);
  const want = n.map((v) => (count.get(v) ?? 0) >= 2);
  if (want.some(Boolean)) return want;
  const top = n.indexOf(Math.max(...n));
  return n.map((_, i) => i === top);
}
