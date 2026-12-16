/**
 * Merge Isle's sounds, toasts, pops and screen-reader lines for each rule
 * effect. The 3D view plays its own part of an effect; this file plays the rest.
 */
import { tone, chime, noise } from "../core/audio";
import { buzz } from "../core/store";
import { panelOpen, toast, type Shell } from "../core/ui";
import { aBuilding, buildingName, islandDef, shortCoins } from "./content";
import { FEST_TIERS } from "./endgame";
import { taskDef } from "./daily";
import { journal } from "./feats";
import type { Hud } from "./hud";
import type { Pops } from "./pops";
import type { Fx, Game } from "./state";
import type { View } from "./view3d";

export interface EffectsCtx {
  sh: Shell;
  pops: Pops;
  hud: Hud;
  view: () => View | null;
  say: (text: string) => void;
  /** The screen-reader line, cleared before a line that may repeat. */
  sr: HTMLElement;
  /** Building pictures drawn so far, redrawn after a new building. */
  thumbs: Map<string, string>;
  /** Called when a merge used plots a or b, so a held building is let go. */
  merged: (a: number, b: number) => void;
}

export class Effects {
  private fullToastAt = -1e9;

  constructor(private c: EffectsCtx) {}

  /** Plays one effect. Returns true when the game should be saved now. */
  play(g: Game, f: Fx): boolean {
    const { sh, pops, hud, say } = this.c;
    const view = this.c.view();
    switch (f.k) {
      case "spawn":
        tone(f.how === "crate" ? 440 : 520, 0.09, { type: "triangle", vol: 0.08, to: f.how === "crate" ? 660 : 780 });
        return false;
      case "merge": {
        journal.add("merges");
        const base = 260 * Math.pow(1.06, Math.min(f.lv, 30));
        chime(base, Math.min(5, 2 + Math.floor(f.lv / 3)), 0.05);
        noise(0.08, 0.12, 900);
        buzz(f.lv >= 8 ? [20, 30, 30] : 15);
        if (f.lv >= 3) pops.pop(f.at, `${buildingName(f.lv)}!`, "#ffffff", f.lv >= 10 ? 20 : 16, 0.12);
        this.c.merged(f.at, f.from);
        return true;
      }
      case "move":
        tone(330, 0.06, { type: "sine", vol: 0.06 });
        return false;
      case "coins":
        pops.pop(f.at, `+${shortCoins(f.n)}`, "#ffe27a", 15);
        if (view) hud.fly(view.project(f.at), Math.min(5, 1 + Math.floor(Math.log10(Math.max(1, f.n)))));
        tone(988, 0.05, { type: "sine", vol: 0.05, vary: 0.1 });
        return false;
      case "new":
        journal.max("bestFound", f.lv);
        if (f.lv > 2) {
          toast(sh, `New building: ${buildingName(f.lv)}!`, 1800);
          say(`New building found: ${buildingName(f.lv)}.`);
          chime(523, 4, 0.08);
        }
        this.c.thumbs.clear();
        return false;
      case "goal":
        toast(sh, `${buildingName(islandDef(g.isle.idx).goal)} built! You can sail on.`, 2400);
        say("Goal reached. You can sail on to the next island.");
        chime(660, 5, 0.09);
        return false;
      case "gull":
        journal.add("gulls");
        toast(sh, `Golden gull! Double income for ${f.n} s`, 1800);
        chime(988, 3, 0.06);
        // The gull pays no lump sum; it doubles the rate, so the rate is what lights up.
        hud.pulseRate();
        return false;
      case "gullIn":
        tone(1320, 0.08, { type: "sine", vol: 0.05, to: 1760 });
        tone(1480, 0.1, { type: "sine", vol: 0.04, to: 1980, delay: 0.12 });
        // Clear first: the live region stays quiet when the same line is set twice, and every gull should be heard.
        this.c.sr.textContent = "";
        requestAnimationFrame(() =>
          say(`A golden gull is flying over the island.${panelOpen(sh) ? " Close this panel, then" : ""} Tap it, or press G, for double income.`),
        );
        return false;
      case "full":
        if (performance.now() - this.fullToastAt > 8000) {
          this.fullToastAt = performance.now();
          toast(sh, "No room for the crate. Merge to make space!", 1800);
        }
        return false;
      case "ship":
        // A ship's horn, low and soft: an order is waiting.
        tone(196, 0.35, { type: "triangle", vol: 0.06, to: 185 });
        tone(247, 0.3, { type: "triangle", vol: 0.04, delay: 0.08, to: 233 });
        hud.ordersNews();
        say(`A ship docked. It wants ${aBuilding(f.lv)}. Press O for orders.`);
        return false;
      case "sailed":
        // No sound: a ship leaving is not a failure worth a buzz, the dock just frees up.
        say(`The ship that wanted ${aBuilding(f.lv)} sailed on.`);
        return true;
      case "order":
        journal.add("orders");
        pops.pop(f.at, `+${shortCoins(f.n)}`, "#ffe27a", 17);
        if (f.pearls) pops.pop(f.at, `+${f.pearls} Pearl${f.pearls > 1 ? "s" : ""}`, "#bfe9ff", 15, 0.35);
        if (view) hud.fly(view.project(f.at), 5);
        chime(784, 3, 0.07);
        say(`${buildingName(f.lv)} shipped for ${shortCoins(f.n)} coins${f.pearls ? ` and ${f.pearls} Pearls` : ""}.`);
        return true;
      case "star":
        toast(sh, `${buildingName(f.lv)} mastery: ${"★".repeat(f.stars)}  All income up 2%`, 2200);
        say(`${buildingName(f.lv)} earned mastery star ${f.stars}. All income up 2 percent.`);
        chime(1047, 3, 0.07);
        hud.pulseRate();
        return true;
      case "task": {
        journal.add("tasks");
        const def = taskDef(f.id);
        toast(sh, `Daily task done: ${def.text(def.n)} · +${f.pearls} Pearls`, 2400);
        say(`Daily task done: ${def.text(def.n)}. ${f.pearls} Pearls.`);
        chime(880, 4, 0.07);
        return true;
      }
      case "sweep":
        journal.add("sweeps");
        toast(sh, `All three daily tasks done! +${f.pearls} Pearls`, 2600);
        say(`All three daily tasks done. ${f.pearls} more Pearls.`);
        chime(988, 6, 0.08);
        return true;
      case "fest": {
        const done = f.tier >= FEST_TIERS.length;
        if (done) journal.add("festivals");
        toast(sh, done ? `Festival complete! ${f.text}` : `Festival reward: ${f.text}`, 2400);
        say(`Festival reward ${f.tier} of ${FEST_TIERS.length}: ${f.text}.`);
        chime(659, done ? 6 : 4, 0.08);
        return true;
      }
      case "chain":
        pops.pop(f.at, `Chain ×${f.links}  +${shortCoins(f.n)}`, "#ffb347", 16 + Math.min(6, f.links), 0, 28);
        if (view) hud.fly(view.project(f.at), Math.min(5, f.links));
        tone(523 * Math.pow(1.0595, Math.min(f.links, 12) * 2), 0.08, { type: "triangle", vol: 0.06 });
        return false;
      case "crack":
        noise(0.06, 0.1, 3200);
        tone(1760, 0.05, { type: "sine", vol: 0.04, to: 1320 });
        pops.pop(f.at, "Crack!", "#d8f3ff", 15);
        say("The ice cracked. One more merge beside it sets the building free.");
        return true;
      case "thaw":
        noise(0.12, 0.14, 2400);
        chime(880, 4, 0.06);
        buzz(20);
        toast(sh, `${buildingName(f.lv)} thawed out of the ice!`, 1800);
        say(`${buildingName(f.lv)} thawed out of the ice.`);
        return true;
      case "dig": {
        const text = f.what === "pearls" ? `+${f.n} Pearl${f.n > 1 ? "s" : ""}` : f.what === "crate" ? `A crate with ${aBuilding(f.n)}!` : `+${shortCoins(f.n)}`;
        noise(0.1, 0.1, 500);
        chime(698, 3, 0.07);
        pops.pop(f.at, text, f.what === "pearls" ? "#bfe9ff" : "#ffe27a", 17, 0, 28);
        if (f.what === "coins" && view) hud.fly(view.project(f.at), 5);
        say(`Treasure dug up: ${f.what === "pearls" ? `${f.n} Pearl${f.n > 1 ? "s" : ""}` : f.what === "crate" ? `a crate with ${aBuilding(f.n)}` : `${shortCoins(f.n)} coins`}.`);
        return true;
      }
      case "cool":
        noise(0.4, 0.1, 700);
        toast(sh, "The lava cooled into new land!", 1800);
        say("A lava plot cooled into new land.");
        return true;
      case "marks":
        if (f.dig !== undefined) {
          pops.pop(f.dig, "Dig spot!", "#f3d9a4", 14);
          tone(392, 0.12, { type: "triangle", vol: 0.04, to: 523 });
          say("A new dig spot appeared.");
        }
        return true;
      case "sun":
        tone(784, 0.2, { type: "sine", vol: 0.04, to: 988 });
        say("The sun moved. Two new plots are sunlit and earn five times as much.");
        return true;
    }
  }
}
