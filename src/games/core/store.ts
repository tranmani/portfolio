/**
 * localStorage, namespaced and forgiving. Private browsing, a full quota or a
 * hand-edited value must never break a game, so every read has a fallback and
 * every write may silently fail.
 */
import { muted } from "./demo";

const NS = "tm-games:v1:";

export function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(NS + key);
    return raw == null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

/** Stores a value; false when storage refused it (quota or private mode). */
export function save(key: string, value: unknown): boolean {
  if (muted()) return true;
  try {
    localStorage.setItem(NS + key, JSON.stringify(value));
    return true;
  } catch {
    /* quota or private mode: the game still plays, it just forgets */
    return false;
  }
}

export function remove(key: string): void {
  if (muted()) return;
  try {
    localStorage.removeItem(NS + key);
  } catch {
    /* ignore */
  }
}

export function keys(prefix: string): string[] {
  const out: string[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k?.startsWith(NS + prefix)) out.push(k.slice(NS.length));
    }
  } catch {
    /* ignore */
  }
  return out;
}

export interface Settings {
  sound: boolean;
  haptics: boolean;
}

/** Kept in memory too, so a toggle still holds for this visit when storage refuses the write. */
let cached: Settings | null = null;
/** Changes storage refused to keep (full or blocked): held here and laid over every fresh read. */
let unsaved: Partial<Settings> = {};
const watchers = new Set<() => void>();
let listening = false;

/**
 * Another open tab changed the settings: drop this tab's copy, so the next read
 * takes the stored value, and tell whoever shows a setting to repaint.
 */
function listen(): void {
  if (listening || typeof window === "undefined") return;
  listening = true;
  window.addEventListener("storage", (e) => {
    if (e.key !== null && e.key !== NS + "settings") return;
    cached = null;
    for (const fn of watchers) fn();
  });
}

export function settings(): Settings {
  listen();
  cached ??= { sound: true, haptics: true, ...load<Partial<Settings>>("settings", {}), ...unsaved };
  return { ...cached };
}

/** Builds on the newest settings (another tab's change clears the copy), so it never undoes one made there. */
export function setSettings(patch: Partial<Settings>): Settings {
  // Read the stored copy afresh: another tab may have changed it before its storage event reached this one.
  cached = null;
  cached = { ...settings(), ...patch };
  unsaved = save("settings", cached) ? {} : { ...unsaved, ...patch };
  for (const fn of watchers) fn();
  return { ...cached };
}

/** Keep the toolbar and any open controls in sync, including changes in another tab. */
export function onSettings(fn: () => void): void {
  listen();
  watchers.add(fn);
}

export function buzz(ms: number | number[]): void {
  if (!settings().haptics || muted()) return;
  try {
    navigator.vibrate?.(ms);
  } catch {
    /* not supported */
  }
}
