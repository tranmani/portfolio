import { load, save } from "./store";
import { dailyStillOpen, todayKey, weekKey, weekStillOpen } from "./rng";

/**
 * The world leaderboards, kept by a small Cloudflare Worker (workers/scores).
 * There are no accounts: a player is a random id stored in this browser, and the
 * server keeps each player's best score per board. Every call may fail (offline,
 * blocked, server down); the game never waits on it and the device board stays.
 */

/** The leaderboard Worker (workers/scores). Set it to "" to hide the world boards. */
export const SCORES_API: string = "https://tm-games-scores.tranmani.workers.dev";

export interface WorldEntry {
  name: string;
  score: number;
  detail?: string;
  date: string;
  /** True for this player's own row. */
  me?: boolean;
}

export interface WorldBoard {
  top: WorldEntry[];
  total: number;
  /** This player's place, even outside the top 20. */
  me: { rank: number; score: number } | null;
}

export const online = (): boolean => SCORES_API !== "";

/** The board a mode posts to: the daily board is per UTC day and the weekly per ISO week, both of the moment the run was dealt. */
export function worldBoard(mode: string, when = new Date()): string {
  return mode === "daily" ? `daily:${todayKey(when)}` : mode === "weekly" ? `weekly:${weekKey(when)}` : mode;
}

/**
 * False once the board a run was dealt for has closed: a Daily after the day
 * that followed it, a Weekly after the Monday that followed its week. The
 * Worker refuses those boards, so the score stays on this device.
 */
export function boardOpen(mode: string, when: Date, now = new Date()): boolean {
  if (mode === "daily") return dailyStillOpen(todayKey(when), now);
  if (mode === "weekly") return weekStillOpen(todayKey(when), now);
  return true;
}

/** What a result card says in place of the world board once that board has closed. */
export function closedText(mode: string): string {
  return `${mode === "weekly" ? "That week's" : "That day's"} world board has closed, so this score is kept on this device only.`;
}

let memoId = "";

/** This browser's random player id, made on first use. Kept in memory too, so a page with blocked storage still acts as one player. */
export function playerId(): string {
  if (memoId) return memoId;
  let id = load<string>("pid", "");
  if (!/^[a-z0-9]{12,32}$/.test(id)) {
    const b = new Uint8Array(10);
    crypto.getRandomValues(b);
    id = [...b].map((x) => x.toString(36).padStart(2, "0")).join("").slice(0, 20);
    save("pid", id);
  }
  memoId = id;
  return id;
}

/**
 * The nickname shown on the world boards. Empty until the player picks one on a
 * result card: a name typed for the device board is never published on its own.
 */
export function worldName(): string {
  return load<string>("wname", "");
}

/** Fired on window when the player picks a new nickname, so boards kept outside a run's post can follow. */
export const NAME_EVENT = "gx-name-changed";

export function setWorldName(name: string): void {
  save("wname", name);
  if (typeof dispatchEvent === "function" && typeof Event === "function") dispatchEvent(new Event(NAME_EVENT));
}

/** The setting as last chosen in this tab, which wins over storage that refused the write. */
let autoMemo: boolean | null = null;

/** True when the player ticked "Post my next scores too"; off by default. */
export function autoPost(): boolean {
  return autoMemo ?? load<boolean>("wauto", false) === true;
}

export function setAutoPost(on: boolean): void {
  autoMemo = on;
  save("wauto", on);
  // Every auto-post checkbox on the page shows the same setting.
  for (const box of document.querySelectorAll<HTMLInputElement>("input[data-autopost]")) box.checked = on;
}

const cache = new Map<string, { at: number; board: Promise<WorldBoard | null> }>();
/** A request that has not finished by then, body included, counts as failed. */
const DEADLINE_MS = 12_000;

/** The top 20 of a board. Cached for 20 seconds, and null when it cannot be reached. */
export function fetchWorld(game: string, board: string, fresh = false): Promise<WorldBoard | null> {
  if (!online()) return Promise.resolve(null);
  const key = `${game}|${board}`;
  const hit = cache.get(key);
  if (hit && !fresh && Date.now() - hit.at < 20_000) return hit.board;
  const q = new URLSearchParams({ game, board, pid: playerId() });
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), DEADLINE_MS);
  const p = fetch(`${SCORES_API}/top?${q}`, { cache: fresh ? "no-store" : "default", signal: stop.signal })
    .then((r) => (r.ok ? (r.json() as Promise<WorldBoard>) : null))
    .then((b) => (b && Array.isArray(b.top) ? b : null))
    .catch(() => null)
    .finally(() => clearTimeout(timer));
  cache.set(key, { at: Date.now(), board: p });
  return p;
}

export interface Posted {
  me: { rank: number; score: number } | null;
  total: number;
}

/** The last post per board: posts to one board go one after another, so an old post never lands after a rename. */
const lastPost = new Map<string, Promise<unknown>>();

/** Fired on window when a score lands on a world board, with { game, board }, so an open board can redraw. */
export const POSTED_EVENT = "gx-score-posted";

/** Posts a score. The server keeps the best one and always takes the new name. rules is the run's rules generation, where a game has them. */
/** go: asked again just before a queued post leaves; returning false drops it (a withdrawn consent). */
export function postWorld(game: string, board: string, score: number, name: string, detail?: string, rules?: number, go?: () => boolean): Promise<Posted | null> {
  if (!online() || !(score > 0)) return Promise.resolve(null);
  const key = `${game}|${board}`;
  const send = (): Promise<Posted | null> => {
    if (go && !go()) return Promise.resolve(null);
    cache.delete(key);
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), DEADLINE_MS);
    return fetch(`${SCORES_API}/score`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ game, board, pid: playerId(), name, score: Math.floor(score), detail, rules }),
      // A score posted as the tab closes still arrives.
      keepalive: true,
      signal: stop.signal,
    })
      .then((r) => (r.ok ? (r.json() as Promise<Posted>) : null))
      .catch(() => null)
      .finally(() => clearTimeout(timer));
  };
  const p = (lastPost.get(key) ?? Promise.resolve())
    .then(send, send)
    .then((r) => {
      // A board read while the post was on its way is stale now; the next visit reads it fresh.
      if (r) cache.delete(key);
      if (r && typeof dispatchEvent === "function" && typeof CustomEvent === "function") dispatchEvent(new CustomEvent(POSTED_EVENT, { detail: { game, board } }));
      return r;
    });
  lastPost.set(key, p);
  return p;
}
