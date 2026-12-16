import { load, save } from "../core/store";
import { KEEPERS, type KeeperId } from "./content";

/** The keeper last sent into a run: the lobby's stage shows them and the hero list opens on them. */
const LAST_KEY = "lantern-night-last-keeper";

export function noteKeeper(k: KeeperId): void {
  save(LAST_KEY, k);
}

export function lastKeeper(): KeeperId {
  const k = load<unknown>(LAST_KEY, "wren");
  return KEEPERS.some((x) => x.id === k) ? (k as KeeperId) : "wren";
}
