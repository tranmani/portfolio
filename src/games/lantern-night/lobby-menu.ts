import { showPanel, type Action, type Mode, type Shell } from "../core/ui";
import { online } from "../core/online";
import { load, save } from "../core/store";
import { keeperArt, loadNightArt, relicIcon, gearIcon, url as artUrl } from "./art";
import { calendarLine, calendarPanel } from "./calendar-menu";
import { FEATS, KEEPERS, type KeeperId } from "./content";
import { hallPanel, postRenown } from "./hall";
import { lobby, type Place } from "./lobby";
import { placeBadges } from "./lobby-badges";
import { heroesLine, heroesPanel } from "./mastery-menu";
import { codexPanel, featsPanel, keeperPanel, type Begin } from "./menus";
import { syncMeta, type Meta } from "./meta";
import { nightArt, nightMode } from "./nights";
import { seasonLine, seasonPanel } from "./season-menu";
import { stageMapPanel } from "./stage-map";
import { synergyPanel } from "./synergies";
import { tasksLine, tasksPanel } from "./tasks-menu";
import { trinketPanel, trinketsLine } from "./trinket-menu";
import { workshopPanel } from "./workshop-menu";

/** The keeper last sent into a run, so the lobby's stage shows them. Only a look: nothing else reads it. */
const LAST_KEY = "lantern-night-last-keeper";

export function noteKeeper(k: KeeperId): void {
  save(LAST_KEY, k);
}

export function lastKeeper(): KeeperId {
  const k = load<unknown>(LAST_KEY, "wren");
  return KEEPERS.some((x) => x.id === k) ? (k as KeeperId) : "wren";
}

export interface LobbyDeps {
  sh: Shell;
  meta: Meta;
  resume: Action | null;
  /** Every mode but Survival, which the Play button and the stage stand for. */
  modes: readonly Mode[];
  /** Starts a mode the usual way (the Daily at once, others through their own lists). */
  play: (m: Mode) => void;
  /** False when the player keeps a saved run instead of starting over. */
  replaceOk: () => boolean;
  begin: Begin;
  /** Draws the lobby again; every place's Back goes here. */
  back: () => void;
}

/** The title screen: the lobby with every place wired to its panel. */
export function openLobby(d: LobbyDeps): void {
  const { sh, meta, back } = d;
  // Another tab may have lit a lamp or claimed a trinket: badges and the HUD read the same fresh profile.
  syncMeta(meta);
  // Runs post Renown as they end; the lobby retries a post that failed, once the player joined the board.
  void postRenown(sh.game, meta, lastKeeper());
  const b = placeBadges(meta);
  const onNight = (n: number) => {
    if (!d.replaceOk()) return;
    void loadNightArt(nightArt(n));
    keeperPanel(sh, meta, nightMode(n), d.begin, back);
  };
  // Each tile reads out the line the old text menu showed under it, so a screen reader hears the same news.
  const places: Place[] = [
    { label: "Heroes", icon: keeperArt("wren"), onClick: () => heroesPanel(sh, meta, back), note: heroesLine(meta) },
    { label: "Upgrades", icon: artUrl("w-flare"), onClick: () => workshopPanel(sh, meta, back), note: `${meta.embers} gold to spend` },
    { label: "Trinkets", icon: gearIcon("t-thimble"), onClick: () => trinketPanel(sh, meta, back), badge: b.trinkets, note: trinketsLine(meta) },
    { label: "Tasks", icon: artUrl("chest"), onClick: () => tasksPanel(sh, meta, back), badge: b.tasks, note: tasksLine(meta) },
    { label: "Calendar", icon: artUrl("prop-lantern"), onClick: () => calendarPanel(sh, meta, back), badge: b.calendar, note: calendarLine(meta) },
    { label: "Season", icon: artUrl("s-sunburst"), onClick: () => seasonPanel(sh, meta, back), note: seasonLine(meta) },
    { label: "Hall", icon: artUrl("s-vault"), onClick: () => hallPanel(sh, meta, lastKeeper(), back), note: online() ? "Leaderboards: renown, podiums and your best runs" : "Your renown and best runs on this device" },
    { label: "More", icon: relicIcon("star"), onClick: () => morePanel(sh, meta, back), note: "Synergies, bestiary and achievements" },
  ];
  lobby(sh, {
    meta,
    resume: d.resume,
    modes: d.modes,
    onMode: d.play,
    onNight,
    onMap: () => {
      const here = (key?: string) => stageMapPanel(sh, meta, playStage, back, key);
      const playStage = (n: number, moon: number) => {
        if (!d.replaceOk()) return;
        void loadNightArt(nightArt(n));
        keeperPanel(sh, meta, nightMode(n), d.begin, () => here(`${n}:${moon}`), [], moon);
      };
      here();
    },
    keeper: lastKeeper(),
    places,
    reopen: back,
  });
}

/** The rest of the menu: the reference panels and achievements. */
function morePanel(sh: Shell, meta: Meta, back: () => void): void {
  const here = () => morePanel(sh, meta, back);
  showPanel(sh, {
    kicker: "Lantern Night",
    title: "More",
    actions: [
      { label: "Synergies", sub: "Evolutions, bonds and relics", icon: relicIcon("star"), onClick: () => synergyPanel(sh, here) },
      { label: "Bestiary", sub: "Every enemy you have met", icon: artUrl("shade"), onClick: () => codexPanel(sh, meta, here) },
      { label: "Achievements", sub: `${meta.feats.length}/${FEATS.length}`, icon: artUrl("s-ward"), onClick: () => featsPanel(sh, meta, here) },
      { label: "Back", primary: true, onClick: back },
    ],
  });
}
