import { load, save, keys, remove } from "./store";
import { todayKey, weekKey } from "./rng";
import { OWN_PREFIX_GEN, boardGen, boardPrefixes } from "./board-rules";
import type { Posted } from "./online";

/**
 * The leaderboards. They live on the player's own device: no account, no server,
 * nothing to sign up for. Each game keeps a top ten per mode, and the daily
 * challenge keeps a board for today only, so yesterday's run never blocks today's.
 */
export interface Entry {
  name: string;
  score: number;
  /** ISO date the run ended. */
  date: string;
  /** One short line, such as "Floor 12 · 48 kills". */
  detail?: string;
  /** Stable id, so a rename finds this run even after a later score moves it down. */
  id?: string;
}

export interface Board {
  top: Entry[];
  plays: number;
}

export const TOP = 10;
const MAX_NAME = 14;

/** A Daily or Weekly that switched rules gets a new key from the switch (see board-rules.ts); earlier boards keep theirs. */
export function boardKey(game: string, mode: string, now = new Date()): string {
  if (mode !== "daily" && mode !== "weekly") return `board:${game}:${mode}`;
  const key = mode === "daily" ? todayKey(now) : weekKey(now);
  const gen = boardGen(game, mode, key);
  if (gen >= OWN_PREFIX_GEN) return `board:${game}:${mode}~g${gen}:${key}`;
  return `board:${game}:${mode}:${key}${gen ? `:g${gen}` : ""}`;
}

export function getBoard(game: string, mode: string, now = new Date()): Board {
  const b = load<Board>(boardKey(game, mode, now), { top: [], plays: 0 });
  return { top: Array.isArray(b.top) ? b.top.filter(valid).slice(0, TOP) : [], plays: Number(b.plays) || 0 };
}

function valid(e: Entry): boolean {
  return !!e && typeof e.score === "number" && Number.isFinite(e.score) && typeof e.name === "string";
}

export function best(game: string, mode: string, now = new Date()): number {
  return getBoard(game, mode, now).top[0]?.score ?? 0;
}

export function playerName(): string {
  return load<string>("name", "You");
}

export function cleanName(raw: string): string {
  return raw.replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, MAX_NAME) || "You";
}

export interface Result {
  /** Place on the board, 0 for first, or null when the score did not make the top ten. */
  rank: number | null;
  /** True when this run beat every earlier run in this mode. */
  record: boolean;
  /** The id of the new entry, when it took a place. */
  id?: string;
  board: Board;
  /** The world board's answer, when the score was posted online. */
  posted?: Promise<Posted | null>;
}

/** Records a finished run. A score of 0 counts as a play but never takes a place. */
export function submit(game: string, mode: string, score: number, detail?: string, now = new Date(), replace?: string, play = !replace): Result {
  const key = boardKey(game, mode, now);
  const board = getBoard(game, mode, now);
  // A game that records the same run again as it grows (an idle island) replaces its own row.
  const old = replace ? board.top.findIndex((e) => e.id === replace) : -1;
  if (play) board.plays++;
  // A stale copy of the run (another tab) never lowers the row it shares.
  if (old >= 0 && board.top[old]!.score >= Math.floor(score)) {
    save(key, board);
    return { rank: old, record: false, board, id: replace };
  }
  const kept = old >= 0 ? board.top.splice(old, 1)[0] : undefined;
  const previous = board.top[0]?.score ?? 0;
  let rank: number | null = null;
  let id: string | undefined;
  if (score > 0) {
    const entry: Entry = { name: kept?.name ?? playerName(), score: Math.floor(score), date: now.toISOString(), detail, id: kept?.id ?? newId() };
    // Ties go below the older run: you have to beat a score to pass it.
    let i = board.top.findIndex((e) => e.score < entry.score);
    if (i < 0) i = board.top.length;
    if (i < TOP) {
      board.top.splice(i, 0, entry);
      board.top.length = Math.min(board.top.length, TOP);
      rank = i;
      id = entry.id;
    }
  }
  save(key, board);
  if (mode === "daily") pruneDaily(game, key);
  if (mode === "weekly") pruneWeekly(game, key);
  return { rank, record: score > 0 && score > previous, board, id };
}

function newId(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

/** Where an entry sits now: by id when it has one, else the rank it was given. */
export function findEntry(board: Board, id: string | undefined, rank: number): number {
  if (id) return board.top.findIndex((e) => e.id === id);
  return rank < board.top.length ? rank : -1;
}

/** Renames the entry the player just set, and remembers the name for next time. */
export function rename(game: string, mode: string, rank: number, raw: string, now = new Date(), id?: string): string {
  const name = cleanName(raw);
  save("name", name);
  const key = boardKey(game, mode, now);
  const board = getBoard(game, mode, now);
  const e = board.top[findEntry(board, id, rank)];
  if (e) {
    e.name = name;
    save(key, board);
  }
  return name;
}

function pruneDaily(game: string, keep: string): void {
  // A run dealt yesterday may finish today (dailyStillOpen): keep today's and yesterday's boards.
  const today = boardKey(game, "daily");
  const yesterday = boardKey(game, "daily", new Date(Date.now() - 86400000));
  // Only the prefixes this page knows: a board kept by newer rules stays for the page that wrote it.
  for (const p of boardPrefixes(game, "daily")) for (const k of keys(p)) if (k !== keep && k !== today && k !== yesterday) remove(k);
}

function pruneWeekly(game: string, keep: string): void {
  // A run dealt late on Sunday may finish on Monday (weekStillOpen): keep this week's and last week's boards.
  const now = Date.now();
  const thisWeek = boardKey(game, "weekly");
  const lastWeek = boardKey(game, "weekly", new Date(now - 7 * 86400000));
  for (const p of boardPrefixes(game, "weekly")) for (const k of keys(p)) if (k !== keep && k !== thisWeek && k !== lastWeek) remove(k);
}

/** Lifetime counters per game, shown on the library page. */
export interface Stats {
  plays: number;
  seconds: number;
}

/** Adds play time; `play` is false when a run that was already counted records again. */
export function addStats(game: string, seconds: number, play = true): void {
  const s = load<Stats>(`stats:${game}`, { plays: 0, seconds: 0 });
  save(`stats:${game}`, { plays: s.plays + (play ? 1 : 0), seconds: Math.round(s.seconds + Math.max(0, seconds)) });
}

export function getStats(game: string): Stats {
  return load<Stats>(`stats:${game}`, { plays: 0, seconds: 0 });
}
