import type { Drop, Levels } from "./levels";

/** The moving parts of a Brickwild run and the shape of its saved game. */
export interface Ball {
  x: number;
  y: number;
  vx: number;
  vy: number;
  stuck: boolean;
  off: number;
  /** Seconds stuck on a magnet paddle; it lets go on its own after a while. */
  held: number;
}
export interface Shot {
  x: number;
  y: number;
}
export interface Fall {
  x: number;
  y: number;
  kind: Drop;
}
export interface Orb {
  x: number;
  y: number;
  vx: number;
  vy: number;
}
export interface Boss {
  /** Which of the three bosses: each has its own art and attack. */
  kind: number;
  x: number;
  y: number;
  w: number;
  h: number;
  hp: number;
  max: number;
  vx: number;
  flash: number;
  shoot: number;
}
export interface Saved {
  mode: string;
  date: string;
  rng: number;
  stage: number;
  hearts: number;
  score: number;
  levels: Levels;
  seconds: number;
  broken: number;
  bestCombo: number;
  /** True when the stage was cleared and the upgrade is still to be picked. */
  pick?: boolean;
  /** The run seed. Each wall is built from it and the stage number, so a daily wall is the same for everyone. */
  seed?: number;
  heat?: number;
  bosses?: number;
}
