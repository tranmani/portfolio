import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { followOtherTabs, metaRev, loadMeta, storeMeta, syncMeta } from "../src/games/lantern-night/meta";
import { legacyRunId, markReplaced, newRunId, replacedSince, savedId, touchesRun } from "../src/games/lantern-night/run-tabs";
import { newWorld } from "../src/games/lantern-night/world";

const SAVE = "save:lantern-night";
const ev = (key: string | null, newValue: unknown, oldValue: unknown = null) => ({
  key,
  newValue: newValue === null ? null : JSON.stringify(newValue),
  oldValue: oldValue === null ? null : JSON.stringify(oldValue),
});

describe("one run, one tab", () => {
  it("stops only for a change to this tab's own run", () => {
    const key = `tm-games:v1:${SAVE}`;
    expect(touchesRun(SAVE, "a1", ev(key, { id: "a1" }))).toBe(true);
    // The other tab finished it: the save is cleared and the old value was this run.
    expect(touchesRun(SAVE, "a1", ev(key, null, { id: "a1" }))).toBe(true);
    // A different run in another tab leaves this one alone.
    expect(touchesRun(SAVE, "a1", ev(key, { id: "b2" }, { id: "a1x" }))).toBe(false);
    // Another tab began a different run over this run's save: this run plays on.
    expect(touchesRun(SAVE, "a1", ev(key, { id: "b2" }, { id: "a1" }))).toBe(false);
    expect(touchesRun(SAVE, "a1", ev("tm-games:v1:lantern-night:meta", { id: "a1" }))).toBe(false);
    expect(touchesRun(SAVE, null, ev(key, { id: "a1" }))).toBe(false);
    expect(touchesRun(SAVE, "a1", { key, newValue: "{not json", oldValue: null })).toBe(false);
    // The Weekly's own slot is a different key: a change there is not this slot's.
    expect(touchesRun(SAVE, "a1", ev("tm-games:v1:save-weekly:lantern-night", { id: "a1" }))).toBe(false);
    expect(touchesRun("save-weekly:lantern-night", "a1", ev("tm-games:v1:save-weekly:lantern-night", { id: "a1" }))).toBe(true);
    // A replaced mark carries no run id, so a run live in another tab plays on.
    expect(touchesRun(SAVE, "a1", ev(key, { replaced: 1 }, { id: "a1" }))).toBe(false);
  });

  it("gives fresh runs distinct ids and old saves one shared id", () => {
    expect(newRunId()).not.toBe(newRunId());
    const w = newWorld("dusk", "wren", 0, 1234);
    expect(legacyRunId(structuredClone(w))).toBe(legacyRunId(structuredClone(w)));
    expect(savedId({ w })).toBe(legacyRunId(w));
    expect(savedId({ w, id: "x9" })).toBe("x9");
  });
});

describe("profile from other tabs", () => {
  const g = globalThis as { window?: unknown; localStorage?: unknown };
  const store = new Map<string, string>();
  const KEY = "tm-games:v1:lantern-night:meta";
  // Another tab's write: straight into storage, without this tab's storeMeta.
  const otherTab = (embers: number) => store.set(KEY, JSON.stringify({ ...JSON.parse(store.get(KEY) ?? "{}"), embers }));
  beforeEach(() => {
    store.clear();
    g.localStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    };
  });
  afterEach(() => {
    delete g.window;
    delete g.localStorage;
  });

  it("keeps a replaced run from saving, even after a newer run reuses its slot", () => {
    const late = "save-late:lantern-night";
    // Tab A took up its late run at 100; tab B then started a Meadow run at 200.
    markReplaced(late, 200);
    expect(replacedSince(late, 100)).toBe(true);
    // B starts a new late run at 300 and saves it into the slot, over the slot's mark.
    store.set(`tm-games:v1:${late}`, JSON.stringify({ id: "b2", at: 300 }));
    expect(replacedSince(late, 100)).toBe(true);
    expect(replacedSince(late, 300)).toBe(false);
  });

  it("follows the other tab's save only for the meta key", () => {
    const listeners: ((e: { key: string | null }) => void)[] = [];
    g.window = { addEventListener: (_: string, f: (e: { key: string | null }) => void) => listeners.push(f) };
    const meta = loadMeta();
    meta.embers = 10;
    storeMeta(meta);
    followOtherTabs(meta);
    const before = metaRev();
    otherTab(70);
    listeners[0]({ key: "tm-games:v1:save:lantern-night" });
    expect(metaRev()).toBe(before);
    expect(meta.embers).toBe(10);
    listeners[0]({ key: KEY });
    expect(metaRev()).toBe(before + 1);
    expect(meta.embers).toBe(70);
  });

  it("reads the newer profile before a change even without the storage event", () => {
    const meta = loadMeta();
    meta.embers = 100;
    storeMeta(meta);
    expect(syncMeta(meta)).toBe(false);
    otherTab(40);
    const before = metaRev();
    expect(syncMeta(meta)).toBe(true);
    expect(meta.embers).toBe(40);
    expect(metaRev()).toBe(before + 1);
    expect(syncMeta(meta)).toBe(false);
  });
});
