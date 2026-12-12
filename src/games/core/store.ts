/**
 * localStorage, namespaced and forgiving. Private browsing, a full quota or a
 * hand-edited value must never break a game, so every read has a fallback and
 * every write may silently fail.
 */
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
  try {
    localStorage.setItem(NS + key, JSON.stringify(value));
    return true;
  } catch {
    /* quota or private mode: the game still plays, it just forgets */
    return false;
  }
}

export function remove(key: string): void {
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

export function settings(): Settings {
  cached ??= { sound: true, haptics: true, ...load<Partial<Settings>>("settings", {}) };
  return { ...cached };
}

export function setSettings(patch: Partial<Settings>): Settings {
  cached = { ...settings(), ...patch };
  save("settings", cached);
  return { ...cached };
}

export function buzz(ms: number | number[]): void {
  if (!settings().haptics) return;
  try {
    navigator.vibrate?.(ms);
  } catch {
    /* not supported */
  }
}
