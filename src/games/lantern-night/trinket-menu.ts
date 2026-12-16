import { artImg } from "../core/canvas";
import { chime } from "../core/audio";
import { showPanel, toast, h, type Action, type Shell } from "../core/ui";
import { FEATS } from "./content";
import { gearIcon } from "./art";
import { metaRev, storeMeta, syncMeta, type Meta } from "./meta";
import { staleView } from "./workshop-menu";
import { isUnlocked, newTrinkets, slotsOpen, trinketRank, unlockText, wornNow } from "./loadout";
import { SHADOW_IDLE, TRINKETS, TRINKET_MAX, SLOTS_MAX, trinketCost, type Trinket } from "./trinkets";

/**
 * The Trinkets panel (phase 7): twelve small keepsakes, won through
 * achievements and Nights, worn into Survival, Endless and Long Shadow runs.
 * One slot is open from the start, a second after the first dawn and a third
 * after winning Night 2. Each trinket has three ranks, bought with gold.
 */

const featName = (id: string) => FEATS.find((f) => f.id === id)?.name ?? id;

type Keep = { idx: number; scroll: number };

/** "Does nothing in Long Shadow: it has no XP gems." when the panel was opened for Long Shadow. */
function idleNote(t: Trinket, shadow: boolean): string {
  const why = shadow ? SHADOW_IDLE[t.id] : undefined;
  return why ? `Does nothing in Long Shadow: ${why}.` : "";
}

/** How a player opens the next slot, or nothing once all three are open. */
function slotHint(meta: Meta): string {
  const open = slotsOpen(meta);
  if (open >= SLOTS_MAX) return "";
  return open === 1 ? " Survive a night to dawn to open a second slot." : " Win Night 2 to open the third slot.";
}

/** The menu button's second line: what is worn, and any trinket newly won. */
export function trinketsLine(meta: Meta): string {
  const fresh = newTrinkets(meta).length;
  const worn = `${wornNow(meta).length}/${slotsOpen(meta)} worn`;
  return fresh ? `${worn} · ${fresh} new` : worn;
}

/** `shadow` is set when the panel opens on the way into Long Shadow, to flag what does nothing there. */
export function trinketPanel(sh: Shell, meta: Meta, back: () => void, keep?: Keep, shadow = false): void {
  // Opening the panel shows every newly won trinket, so the menu stops calling them new.
  // The profile is read again first, so a trinket just won in another tab counts too.
  syncMeta(meta);
  const fresh = newTrinkets(meta);
  if (fresh.length) {
    meta.seenT.push(...fresh);
    storeMeta(meta);
  }
  const worn = wornNow(meta);
  const open = slotsOpen(meta);
  const actions: Action[] = TRINKETS.map((t, idx) => {
    const r = trinketRank(meta, t.id);
    const on = worn.includes(t.id);
    const unlocked = isUnlocked(meta, t);
    const idle = idleNote(t, shadow);
    return {
      label: unlocked ? `${t.name} ${r}/${TRINKET_MAX}${on ? " · worn" : ""}${fresh.includes(t.id) ? " · new" : ""}` : `${t.name} · locked`,
      sub: unlocked ? (idle ? `${idle} ${t.text(r)}` : t.text(r)) : unlockText(t, featName),
      icon: gearIcon(`t-${t.id}`),
      dim: !unlocked,
      onClick: () => {
        // Back from the trinket lands where the list was, the trinket still focused.
        const scroll = sh.panel.scrollTop;
        trinketDetail(sh, meta, t, () => trinketPanel(sh, meta, back, { idx, scroll }, shadow), shadow);
      },
    };
  });
  actions.push({ label: "Back", primary: true, onClick: back });
  showPanel(sh, {
    kicker: `${meta.embers} gold`,
    title: "Trinkets",
    body: [
      h(
        "p",
        { class: "gx-blurb" },
        `Worn: ${worn.length}/${open} ${open === 1 ? "slot" : "slots"}.${slotHint(meta)} Trinkets go with you into Survival, Endless and Long Shadow; the Daily leaves them at home so the leaderboard stays fair.`,
      ),
    ],
    actions,
  });
  if (keep) {
    sh.panel.scrollTop = keep.scroll;
    sh.panel.querySelectorAll<HTMLButtonElement>(".gx-act")[keep.idx]?.focus({ preventScroll: true });
  }
}

/** One trinket: what it does now and next, wear or take it off, and buy a rank. */
function trinketDetail(sh: Shell, meta: Meta, t: Trinket, back: () => void, shadow: boolean): void {
  const again = () => trinketDetail(sh, meta, t, back, shadow);
  const seen = metaRev();
  const unlocked = isUnlocked(meta, t);
  const r = trinketRank(meta, t.id);
  const on = wornNow(meta).includes(t.id);
  const actions: Action[] = [];
  const body: HTMLElement[] = [];
  if (!unlocked) {
    body.push(h("p", { class: "gx-blurb" }, `${unlockText(t, featName)} At rank 1: ${t.text(1)}`));
  } else {
    const list = h("ul", { class: "ln-list" }, h("li", { class: "ln-done" }, h("b", null, `Rank ${r}: `), t.text(r)));
    if (r < TRINKET_MAX) list.append(h("li", null, h("b", null, `Rank ${r + 1}: `), t.text(r + 1)));
    body.push(list);
    const idle = idleNote(t, shadow);
    if (idle) body.push(h("p", { class: "gx-blurb" }, idle));
    actions.push({
      label: on ? "Take off" : "Wear",
      sub: on ? "Frees a slot for another trinket." : `${wornNow(meta).length}/${slotsOpen(meta)} slots in use.`,
      primary: true,
      onClick: () => {
        if (staleView(sh, meta, seen, again)) return;
        if (on) meta.worn = meta.worn.filter((id) => id !== t.id);
        else {
          const worn = wornNow(meta);
          if (worn.length >= slotsOpen(meta)) return toast(sh, `All ${slotsOpen(meta)} ${slotsOpen(meta) === 1 ? "slot is" : "slots are"} full. Take a trinket off first.`, 2200);
          // Only the trinkets that count stay in the list, so a stale entry never blocks a slot.
          meta.worn = [...worn, t.id];
        }
        storeMeta(meta);
        chime(on ? 523 : 659, 2, 0.05);
        again();
      },
    });
    if (r < TRINKET_MAX) {
      const cost = trinketCost(r);
      actions.push({
        label: `Upgrade to rank ${r + 1} · ${cost} gold`,
        sub: t.text(r + 1),
        onClick: () => {
          if (staleView(sh, meta, seen, again)) return;
          if (meta.embers < cost) return toast(sh, `Need ${cost - meta.embers} more gold`, 1600);
          meta.embers -= cost;
          meta.trk[t.id] = r + 1;
          storeMeta(meta);
          chime(784, 3, 0.06);
          again();
        },
      });
    }
  }
  actions.push({ label: "Back", primary: !unlocked, onClick: back });
  showPanel(sh, {
    kicker: unlocked ? `${meta.embers} gold${on ? " · worn" : ""}` : "Locked",
    title: t.name,
    body: [artImg(h("img", { class: "ln-trinket", alt: "", width: "96", height: "96", decoding: "async" }), gearIcon(`t-${t.id}`)), ...body],
    actions,
  });
}
