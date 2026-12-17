/**
 * The Orders panel: ships waiting at the dock and this week's festival track.
 * It stays open while the island keeps working and updates in place, so a
 * ship that docks or a building that gets merged shows up without a reopen.
 */
import { h, showPanel, toast, type Action, type Shell } from "../core/ui";
import { actGroups } from "../core/acts";
import { aBuilding, buildingName, shortCoins } from "./content";
import { FEST_TIERS, ORDER_SLOTS, ORDER_WAIT, ORDERS_FROM, RELIC_BONUS, featured, festLeft, festName, festNow, tierText, totalStars, STAR_BONUS } from "./endgame";
import { canDeliver, orderCoins } from "./rules";
import type { Game, Order } from "./state";
import { livePanel, setSub } from "./panels";

const blurb = (text: string) => h("p", { class: "gx-blurb" }, text);

function slot(g: Game, k: number): { label: string; sub: string; poor: boolean } {
  const i = g.isle;
  const o = i.orders?.[k];
  if (!o) {
    if (i.best < ORDERS_FROM) return { label: "No ship yet", sub: `Ships come once you build ${aBuilding(ORDERS_FROM)}`, poor: true };
    const wait = Math.max(1, Math.ceil(i.shipT ?? 0));
    // Only the first empty dock counts down; ships arrive one at a time.
    const first = (i.orders?.length ?? 0) === k;
    return { label: "Empty dock", sub: first ? `Next ship in ${wait} s` : "Waiting for a ship", poor: true };
  }
  const pay = `+${shortCoins(orderCoins(g, o.lv))} coins${o.pearls ? ` · +${o.pearls} Pearl${o.pearls > 1 ? "s" : ""}` : ""}`;
  const left = `leaves in ${Math.max(1, Math.ceil((o.t ?? ORDER_WAIT) / 60))} min`;
  if (canDeliver(g, k)) return { label: `Ship ${aBuilding(o.lv)}`, sub: `${pay} · ${left}`, poor: false };
  return { label: `Wants ${aBuilding(o.lv)}`, sub: `${pay} · ${left}`, poor: true };
}

function daysLeft(ms: number): string {
  const d = Math.floor(ms / 86_400_000);
  if (d >= 1) return `${d} day${d > 1 ? "s" : ""} left`;
  const hrs = Math.max(1, Math.ceil(ms / 3_600_000));
  return `${hrs} h left`;
}

export function ordersPanel(sh: Shell, g: Game, onShip: (k: number) => void, back: () => void): void {
  // The order each button showed at the last refresh. A ship can sail off between press and release,
  // shifting the list; a click then must not ship whatever order slid into that button.
  const shown: (Order | undefined)[] = [];
  // When each button last changed order, and the order under a pointer press: a click that lands
  // right after a change, or on a different order than the one pressed, is cancelled.
  const changedAt: number[] = [];
  const pressed = new Map<number, Order | undefined>();
  // A button whose order changed under keyboard focus: its next key press only announces the change.
  // Pointing at it again, or moving focus to it, shows the new order and clears this.
  const dirty: boolean[] = [];
  const ship = (k: number) => {
    const o = g.isle.orders?.[k];
    const want = pressed.has(k) ? pressed.get(k) : shown[k];
    pressed.delete(k);
    const changed = dirty[k];
    dirty[k] = false;
    if (changed || o !== want || o !== shown[k] || performance.now() - (changedAt[k] ?? 0) < 600) {
      refresh();
      toast(sh, "That order just changed. Check it and tap again.", 1600);
      return;
    }
    if (!o) {
      toast(sh, g.isle.best < ORDERS_FROM ? `Build ${aBuilding(ORDERS_FROM)} and ships will come` : "No ship at this dock yet", 1400);
      return;
    }
    if (!canDeliver(g, k)) {
      toast(sh, `Merge ${aBuilding(o.lv)} first`, 1400);
      return;
    }
    onShip(k);
    refresh();
  };
  const actions: Action[] = Array.from({ length: ORDER_SLOTS }, (_, k) => ({ ...slot(g, k), onClick: () => ship(k) }));

  const festTitle = h("p", { class: "mi-fest-name" });
  const festFeat = h("p", { class: "mi-fest-feat" });
  const bar = h("span", { class: "mi-fest-fill" });
  const meter = h("div", { class: "mi-fest-bar", role: "progressbar", "aria-label": "Festival rewards reached", "aria-valuemin": "0" }, bar);
  const festNext = h("p", { class: "mi-fest-next" });
  const bonus = h("p", { class: "mi-fest-bonus" });
  showPanel(sh, {
    modal: { kind: "orders", scroll: true },
    kicker: "Orders and festival",
    title: "Ship orders",
    body: [
      blurb("Trade a building for coins. Larger orders also pay Pearls."),
      // Filling in the festival details below must not move the focused dock off screen.
      ...actGroups(actions, false),
      h("section", { class: "mi-fest", "aria-label": "This week's festival" }, festTitle, festFeat, meter, festNext, bonus),
    ],
    actions: [{ label: "Back to the island", primary: true, onClick: back }],
  });
  const btns = [...sh.panel.querySelectorAll<HTMLButtonElement>(".gx-acts > .gx-act")];
  btns.slice(0, ORDER_SLOTS).forEach((b, k) => {
    b.addEventListener("pointerdown", () => {
      dirty[k] = false;
      pressed.set(k, g.isle.orders?.[k]);
    });
    b.addEventListener("focus", () => (dirty[k] = false));
    // Space ships on release, so the order under a keyboard press is held the same way.
    b.addEventListener("keydown", (e) => {
      if (!e.repeat && (e.key === " " || e.key === "Enter")) pressed.set(k, g.isle.orders?.[k]);
    });
    const drop = () => pressed.delete(k);
    b.addEventListener("pointerleave", drop);
    b.addEventListener("pointercancel", drop);
    b.addEventListener("blur", drop);
  });
  let first = true;
  const refresh = () => {
    for (let k = 0; k < ORDER_SLOTS; k++) {
      const o = g.isle.orders?.[k];
      if (o !== shown[k] && !first) {
        changedAt[k] = performance.now();
        if (document.activeElement === btns[k]) dirty[k] = true;
      }
      shown[k] = o;
      const s = slot(g, k);
      setSub(btns[k], s.label, s.sub, s.poor);
    }
    const f = festNow(g);
    const done = f.got >= FEST_TIERS.length;
    const prev = f.got ? FEST_TIERS[f.got - 1]!.at : 0;
    const next = FEST_TIERS[f.got];
    const text = (el: HTMLElement, t: string) => {
      if (el.textContent !== t) el.textContent = t;
    };
    text(festTitle, `${festName(f.week)} · ${daysLeft(festLeft(f.week, Date.now()))}`);
    text(festFeat, `Featured: ${buildingName(featured(f.week))}. A merge you make scores 1, ${aBuilding(featured(f.week))} merge 5, a shipped order 20.`);
    const part = done ? 1 : Math.min(1, (f.pts - prev) / (next!.at - prev));
    bar.style.width = `${Math.round(part * 100)}%`;
    meter.setAttribute("aria-valuemax", String(FEST_TIERS.length));
    meter.setAttribute("aria-valuenow", String(f.got));
    meter.setAttribute("aria-valuetext", `Reward ${f.got} of ${FEST_TIERS.length}, ${f.pts} points`);
    text(festNext, done ? `Track complete with ${f.pts} points. A new festival starts on Monday.` : `Reward ${f.got + 1} of ${FEST_TIERS.length} at ${next!.at} points (${f.pts} now): ${tierText(next!)}`);
    const stars = totalStars(g);
    const relics = g.relics ?? 0;
    text(bonus, `For good: ${stars} mastery star${stars === 1 ? "" : "s"} (+${Math.round(STAR_BONUS * 100 * stars)}%) · ${relics} Golden Shell${relics === 1 ? "" : "s"} (+${Math.round(RELIC_BONUS * 100 * relics)}%)`);
  };
  refresh();
  first = false;
  livePanel("orders", refresh);
}
