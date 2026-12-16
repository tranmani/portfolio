import { artImg } from "../core/canvas";
import { chime } from "../core/audio";
import { showPanel, toast, h, type Action, type Shell } from "../core/ui";
import { FEATS } from "./content";
import { gearIcon } from "./art";
import { metaRev, storeMeta, syncMeta, type Meta } from "./meta";
import { staleView } from "./workshop-menu";
import { buyStar, isUnlocked, newTrinkets, slotsOpen, starCost, starReady, trinketRank, undoStar, unlockText, wornNow } from "./loadout";
import { SHADOW_IDLE, TRINKETS, TRINKET_MAX, TRINKET_TOP, SLOTS_MAX, starText, trinketCost, trinketText, type Trinket } from "./trinkets";

/**
 * The Trinkets panel (phase 7): twelve small keepsakes, won through
 * achievements and Nights, worn into Survival, Endless and Long Shadow runs.
 * One slot is open from the start, a second after the first dawn and a third
 * after winning Night 2. Each trinket has three ranks bought with gold, then
 * two starred ranks bought with shards and gold (gap plan L3).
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

/** "Rank 4 (starred)" for a starred rank, "Rank 2" for a gold one. */
const rankName = (r: number) => `Rank ${r}${r > TRINKET_MAX ? " (starred)" : ""}`;

/** The menu button's second line: what is worn, any trinket newly won, and a star that can be bought. */
export function trinketsLine(meta: Meta): string {
  const fresh = newTrinkets(meta).length;
  const worn = `${wornNow(meta).length}/${slotsOpen(meta)} worn`;
  const star = TRINKETS.some((t) => starReady(meta, t.id));
  return [worn, fresh ? `${fresh} new` : "", star ? "star ready" : ""].filter(Boolean).join(" · ");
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
    // Long Shadow plays starred trinkets at rank 3, so its list shows the rule that applies there.
    const plays = shadow ? Math.min(TRINKET_MAX, r) : r;
    return {
      label: unlocked ? `${t.name} ${r}/${TRINKET_TOP}${plays < r ? " · plays at 3" : ""}${on ? " · worn" : ""}${fresh.includes(t.id) ? " · new" : ""}${starReady(meta, t.id) ? " · star ready" : ""}` : `${t.name} · locked`,
      sub: unlocked ? (idle ? `${idle} ${trinketText(t, plays)}` : trinketText(t, plays)) : unlockText(t, featName),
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
  // Stars are mentioned once a trinket reaches rank 3 or shards are held, when they can matter.
  const starsDue = meta.depth.shards > 0 || TRINKETS.some((t) => trinketRank(meta, t.id) >= TRINKET_MAX);
  showPanel(sh, {
    kicker: `${meta.embers} gold${starsDue ? ` · ${meta.depth.shards} shards` : ""}`,
    title: "Trinkets",
    body: [
      h(
        "p",
        { class: "gx-blurb" },
        `Worn: ${worn.length}/${open} ${open === 1 ? "slot" : "slots"}.${slotHint(meta)} Trinkets go with you into Survival, Endless and Long Shadow; the Daily leaves them at home so the leaderboard stays fair.${starsDue ? " Ranks 4 and 5 are starred: they cost shards too, and add a second part to the rule." : ""}`,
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
    const list = h("ul", { class: "ln-list" }, h("li", { class: "ln-done" }, h("b", null, `${rankName(r)}: `), trinketText(t, r)));
    if (r < TRINKET_TOP) list.append(h("li", null, h("b", null, `${rankName(r + 1)}: `), trinketText(t, r + 1)));
    body.push(list);
    const idle = idleNote(t, shadow);
    if (idle) body.push(h("p", { class: "gx-blurb" }, idle));
    if (shadow && r >= TRINKET_MAX) body.push(h("p", { class: "gx-blurb" }, r > TRINKET_MAX ? "Long Shadow is ranked, so it plays this trinket at rank 3." : "Long Shadow is ranked, so stars do nothing there: it plays trinkets at rank 3 at most."));
    if (r >= TRINKET_MAX && r < TRINKET_TOP && meta.depth.shards < starCost(r).shards)
      body.push(h("p", { class: "gx-blurb" }, "Shards come from stage chests and from Survival bosses, both at difficulty 3 and up."));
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
    } else if (r < TRINKET_TOP) {
      const cost = starCost(r);
      actions.push({
        label: `Star to rank ${r + 1} · ${cost.shards} shards, ${cost.gold} gold`,
        sub: r === TRINKET_MAX ? `Adds ${starText(t.id, r + 1)}` : `The starred part grows from ${starText(t.id, r)} to ${starText(t.id, r + 1)}`,
        onClick: () => {
          if (staleView(sh, meta, seen, again)) return;
          const short = [cost.shards > meta.depth.shards ? `${cost.shards - meta.depth.shards} shards` : "", cost.gold > meta.embers ? `${cost.gold - meta.embers} gold` : ""].filter(Boolean);
          if (short.length) return toast(sh, `Need ${short.join(" and ")} more`, 1800);
          const paid = buyStar(meta, t.id);
          if (!paid) return;
          // A star changes two records; if either cannot be saved, nothing is spent.
          if (!storeMeta(meta)) {
            undoStar(meta, t.id, paid);
            return toast(sh, "Your browser storage is full, so the star was not bought. Free some space and try again.", 3200);
          }
          chime(880, 4, 0.07);
          again();
        },
      });
    }
  }
  actions.push({ label: "Back", primary: !unlocked, onClick: back });
  showPanel(sh, {
    kicker: unlocked ? `${meta.embers} gold${r >= TRINKET_MAX ? ` · ${meta.depth.shards} shards` : ""}${on ? " · worn" : ""}` : "Locked",
    title: t.name,
    body: [artImg(h("img", { class: "ln-trinket", alt: "", width: "96", height: "96", decoding: "async" }), gearIcon(`t-${t.id}`)), ...body],
    actions,
  });
}
