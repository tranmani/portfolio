import { chime } from "../core/audio";
import { showPanel, toast, h, type Action, type Shell } from "../core/ui";
import { FEATS } from "./content";
import { gearIcon } from "./art";
import { metaRev, storeMeta, syncMeta, type Meta } from "./meta";
import { staleView } from "./workshop-menu";
import { newPals, palNow, palUnlocked } from "./loadout";
import { PALS, palById } from "./pals";

/**
 * The Companion panel (phase 8): four moths, each won through an achievement,
 * one of them taken into Survival, Endless and Long Shadow runs. Choosing one
 * takes it; choosing it again leaves it at home.
 */

const featName = (id: string) => FEATS.find((f) => f.id === id)?.name ?? id;

/** The hero list's line: who flies with you, and any companion newly won. */
export function palLine(meta: Meta): string {
  const now = palNow(meta);
  const fresh = newPals(meta).length;
  const won = PALS.filter((p) => palUnlocked(meta, p)).length;
  const who = now ? `${palById(now)!.name} flies with you.` : won ? "None chosen." : "Earn achievements to win a moth.";
  return fresh ? `${who} ${fresh} new.` : who;
}

/** `shadow` is set when the panel opens on the way into Long Shadow, to flag a moth that idles there. */
export function palPanel(sh: Shell, meta: Meta, back: () => void, keep?: { idx: number; scroll: number }, shadow = false): void {
  // Opening the panel shows every newly won moth, so the hero list stops calling them new.
  // The profile is read again first, so a moth just won in another tab counts too.
  syncMeta(meta);
  const fresh = newPals(meta);
  if (fresh.length) {
    meta.seenP.push(...fresh);
    storeMeta(meta);
  }
  const seen = metaRev();
  // After a choice the moth stays focused and the list keeps its scroll.
  const again = (idx: number) => palPanel(sh, meta, back, { idx, scroll: sh.panel.scrollTop }, shadow);
  const now = palNow(meta);
  const actions: Action[] = PALS.map((p, idx) => {
    const won = palUnlocked(meta, p);
    const on = now === p.id;
    const idle = shadow && p.shadowIdle ? `Does nothing in Long Shadow: ${p.shadowIdle}. ` : "";
    return {
      label: won ? `${p.name}${on ? " · with you" : ""}${fresh.includes(p.id) ? " · new" : ""}` : `${p.name} · locked`,
      sub: won ? `${idle}${p.text}` : `Earn the achievement "${featName(p.feat)}" to unlock. ${p.text}`,
      icon: gearIcon(`p-${p.id}`),
      dim: !won,
      onClick: () => {
        if (staleView(sh, meta, seen, () => again(idx))) return;
        if (!won) return toast(sh, `Earn "${featName(p.feat)}" to win the ${p.name}.`, 2200);
        meta.pal = on ? null : p.id;
        storeMeta(meta);
        chime(on ? 523 : 659, 2, 0.05);
        again(idx);
      },
    };
  });
  actions.push({ label: "Back", primary: true, onClick: back });
  showPanel(sh, {
    kicker: now ? palById(now)!.name : "No companion",
    title: "Companion",
    body: [
      h(
        "p",
        { class: "gx-blurb" },
        "One moth flies with you. Choose one to take it, choose it again to leave it at home. Companions go with you into Survival, Endless and Long Shadow; the Daily and the Weekly leave them at home.",
      ),
    ],
    actions,
  });
  if (keep) {
    sh.panel.scrollTop = keep.scroll;
    sh.panel.querySelectorAll<HTMLButtonElement>(".gx-act")[keep.idx]?.focus({ preventScroll: true });
  }
}
