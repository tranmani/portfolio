import { describe, expect, it } from "vitest";
import { playNight } from "./lantern-bot";
import { newWorld, step } from "../src/games/lantern-night/sim";

/**
 * Replay guard: a fixed seed played by the bot must give the same night
 * after a refactor. If a change is meant to alter play, it must come with a
 * new rules generation, so these older generations still replay exactly.
 */

/** FNV-1a over the whole world as JSON, floats rounded so the hash reads state, not last-bit noise. */
function worldHash(w: object): string {
  const text = JSON.stringify(w, (_k, v: unknown) => (typeof v === "number" && !Number.isInteger(v) ? Math.round(v * 1e4) / 1e4 : v));
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return `${text.length}:${h.toString(16)}`;
}

function fullRun(seed: number, gen: number, seconds: number): string {
  const w = newWorld("dusk", "oren", 2, seed, { hearth: 2, whet: 1 }, gen);
  w.viewR = 420;
  for (let i = 0; i < seconds * 60; i++) {
    const a = i / 70;
    step(w, 1 / 60, Math.cos(a), Math.sin(a * 0.7));
    w.pending = 0;
    w.relicOffer = [];
    if (w.hp < 30) w.hp = 30;
  }
  return worldHash(w);
}

function digest(seed: number, gen: number, seconds: number, night = 1): string {
  const w = newWorld("dusk", "wren", 0, seed, {}, gen, 1, night);
  w.viewR = 420;
  for (let i = 0; i < seconds * 60; i++) {
    const a = i / 90;
    step(w, 1 / 60, Math.cos(a), Math.sin(a));
    w.ev = [];
    w.pending = 0;
    w.relicOffer = [];
    // Kept alive so the replay reaches the first boss and its attacks.
    if (w.hp < 30) w.hp = 30;
  }
  return [w.kills, w.level, w.bosses, w.chests, Math.round(w.enemies.find((e) => e.boss)?.hp ?? -1), Math.round(w.hp * 100), Math.round(w.x), Math.round(w.y), w.enemies.length, w.gems.length, w.rs].join(",");
}

describe("Lantern Night replay", () => {
  it("replays generation 1 and 2 nights exactly", () => {
    expect(digest(4242, 1, 330)).toMatchInlineSnapshot(`"560,10,0,0,2582,3000,14,1,157,181,321142237"`);
    expect(digest(4242, 2, 330)).toMatchInlineSnapshot(`"524,10,0,0,2582,3000,14,1,154,176,4086096560"`);
  });

  it("hashes the whole world after a fixed-seed minute", () => {
    // Every field: gold, enemy positions, shots, gems, fx and the RNG state.
    expect(fullRun(31337, 1, 60)).toMatchInlineSnapshot(`"11902:b76250e2"`);
    expect(fullRun(31337, 2, 60)).toMatchInlineSnapshot(`"11902:26b68e5b"`);
  });

  it("replays a generation 3 night through the first boss fight exactly", () => {
    expect(digest(4242, 3, 330)).toMatchInlineSnapshot(`"521,11,0,0,2573,3000,151,0,115,84,3946392363"`);
    expect(fullRun(31337, 3, 60)).toMatchInlineSnapshot(`"10466:3fe09b6b"`);
    const r = playNight("bram", 0, 977, 6, "dusk", 3);
    expect([r.t, r.level, r.kills, r.relics, r.awake].join(",")).toMatchInlineSnapshot(`"360,18,1026,1,0"`);
  });

  it("replays a generation 4 night with bigger chests and banishing exactly", () => {
    expect(digest(4242, 4, 330)).toMatchInlineSnapshot(`"521,11,0,0,2573,3000,151,0,115,84,3946392363"`);
    expect(fullRun(31337, 4, 60)).toMatchInlineSnapshot(`"10489:e50b6ab1"`);
    const r = playNight("bram", 0, 977, 6, "dusk", 4);
    expect([r.t, r.level, r.kills, r.relics, r.awake].join(",")).toMatchInlineSnapshot(`"360,18,1005,1,0"`);
  });

  it("replays a generation 5 night with Lantern skills exactly", () => {
    // Generation 5 also gives the particles their own random stream, so its rolls part from generation 4.
    expect(digest(4242, 5, 330)).toMatchInlineSnapshot(`"527,11,0,0,2582,3000,151,0,122,86,3607029623"`);
  });

  it("repeats Ivy's generation 5 skill casts with the same seed", () => {
    const a = playNight("ivy", 0, 977, 6, "dusk", 5, 3);
    const b = playNight("ivy", 0, 977, 6, "dusk", 5, 3);
    expect(a).toEqual(b);
    expect(a.casts).toBeGreaterThan(3);
  });

  it("replays Oren's generation 5 boss fight and skill casts exactly", () => {
    const r = playNight("oren", 0, 977, 6, "dusk", 5);
    expect([r.t, r.level, r.kills, r.relics, r.awake, r.casts].join(",")).toMatchInlineSnapshot(`"360,19,1208,1,0,4"`);
  });

  it("replays generation 6 nights on each map exactly", () => {
    // Generation 6 adds the formation events and the Nights; Night 1 is still the open meadow.
    expect(digest(4242, 6, 330)).toMatchInlineSnapshot(`"577,11,0,0,2452,3000,151,0,48,149,3580969926"`);
    expect(digest(4242, 6, 330, 2)).toMatchInlineSnapshot(`"532,9,0,2,3224,3000,15,2,85,219,3252772935"`);
    expect(digest(4242, 6, 330, 3)).toMatchInlineSnapshot(`"503,11,0,3,3828,3000,229,196,106,118,918168552"`);
  }, 30_000);

  it("replays a bot night through the first boss exactly", () => {
    const r = playNight("bram", 0, 977, 6);
    expect([r.t, r.level, r.kills, r.relics, r.awake].join(",")).toMatchInlineSnapshot(`"360,20,1332,0,0"`);
  });
});
