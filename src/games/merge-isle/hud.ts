/**
 * The DOM layer over the island: coins and income on top with the goal
 * ladder, and the big Build button between Shop and Orders below. Real buttons,
 * so everything works with a keyboard and a screen reader. Coins earned by a
 * tap or the gull fly up into the counter.
 */
import { h } from "../core/ui";
import { glyphSvg } from "../core/glyphs";
import { aBuilding, buildingName, islandDef, shortCoins, shortRate } from "./content";
import { buildCost, buildLevel, canDeliver, emptyPlot, findPair, goalMet, income, sailPearls } from "./rules";
import { DAILY_TASKS, gameDay, shellReady } from "./daily";
import { boatHome } from "./voyage";
import type { Game } from "./state";

/** Writes text only when it changed, so a steady HUD costs no style or layout work. */
function set(el: HTMLElement, text: string): void {
  if (el.textContent !== text) el.textContent = text;
}

/** The one-line hint under the island. `held` is the picked-up building's match count, or -1 with none held. */
export function tipFor(g: Game, held: number, firstMerge: boolean): string {
  const i = g.isle;
  if (i.gull > 0) return "A golden gull! Tap it in the sky for double income.";
  if (held >= 0) return held ? "Drop it on a glowing match to merge, or on any plot to move it." : "No match yet. Drop it anywhere to move it.";
  if (i.queue.length) return `${i.queue.length} crate${i.queue.length > 1 ? "s" : ""} waiting for room. Merge to free a plot.`;
  if (firstMerge) return "Drag a Tent onto the other Tent to merge them.";
  const pair = findPair(i);
  if (pair) return `Two ${buildingName(i.plots[pair[0]]!)}s! Drag one onto the other.`;
  if (g.mode === "run" && goalMet(g)) return "Goal reached! Sail on for Pearls, or stay and earn more.";
  const k = (i.orders ?? []).findIndex((_, n) => canDeliver(g, n));
  if (k >= 0) return `A ship wants your ${buildingName(i.orders![k]!.lv)}. Open Orders to ship it.`;
  if (emptyPlot(i) < 0) return "The island is full. Merge, or open land in the Shop.";
  if (i.coins >= buildCost(i)) return `Build ${aBuilding(buildLevel(i))}. Tap a building for bonus coins.`;
  return `Next free crate in ${Math.max(1, Math.ceil(i.crateT))} s. Tap buildings for bonus coins.`;
}

function attr(el: HTMLElement, label: string): void {
  if (el.getAttribute("aria-label") !== label) el.setAttribute("aria-label", label);
}

export interface HudCallbacks {
  build: () => void;
  shop: () => void;
  sail: () => void;
  gull: () => void;
  perks: () => void;
  book: () => void;
  orders: () => void;
  daily: () => void;
}

export class Hud {
  readonly top: HTMLElement;
  readonly bottom: HTMLElement;
  private where = h("span", { class: "mi-where" });
  private clock = h("span", { class: "mi-clock" });
  readonly panelClock = h("span", { class: "mi-clock", role: "timer", "aria-label": "Time left in Island Rush" });
  private coins = h("span", { class: "mi-coins" });
  private rate = h("span", { class: "mi-rate" });
  private pearlsN = h("span", null);
  private pearls = h("button", { type: "button", class: "mi-chip mi-pearls" }, glyphSvg("pearl"), this.pearlsN) as HTMLButtonElement;
  private bookBtn = h("button", { type: "button", class: "mi-chip" }, glyphSvg("book"), "Book") as HTMLButtonElement;
  private dailyN = h("span", { class: "mi-badge", "aria-hidden": "true" });
  private dailyBtn = h("button", { type: "button", class: "mi-chip mi-daily", "aria-keyshortcuts": "L" }, glyphSvg("gift"), "Daily", this.dailyN) as HTMLButtonElement;
  private ladder = h("div", { class: "mi-ladder", role: "img" });
  private goalPic = h("img", { class: "mi-goalpic", alt: "", width: "40", height: "40" }) as HTMLImageElement;
  private goalText = h("span", { class: "mi-goaltext" });
  private tip = h("p", { class: "mi-tip" });
  private buildPic = h("img", { class: "mi-buildpic", alt: "", width: "44", height: "44" }) as HTMLImageElement;
  private buildName = h("span", { class: "mi-bname" });
  private buildCost = h("span", { class: "mi-bcost" });
  private buildBtn = h("button", { type: "button", class: "mi-btn mi-build", "aria-keyshortcuts": "B" }, this.buildPic, h("span", { class: "mi-bstack" }, this.buildName, this.buildCost)) as HTMLButtonElement;
  private shopBtn = h("button", { type: "button", class: "mi-btn mi-icobtn mi-shop", "aria-keyshortcuts": "U" }, glyphSvg("shop"), "Shop") as HTMLButtonElement;
  private ordersN = h("span", { class: "mi-badge", "aria-hidden": "true" });
  private ordersBtn = h("button", { type: "button", class: "mi-btn mi-icobtn mi-orders", "aria-keyshortcuts": "O", hidden: "" }, glyphSvg("ship"), "Orders", this.ordersN) as HTMLButtonElement;
  private sailBtn = h("button", { type: "button", class: "mi-chip mi-sail", "aria-keyshortcuts": "S", hidden: "" }) as HTMLButtonElement;
  // Off screen until it takes keyboard focus, so it never moves the island; screen readers and switch users still reach it.
  private gullBtn = h("button", { type: "button", class: "mi-gullbtn", "aria-keyshortcuts": "G", hidden: "" }, "Catch the golden gull") as HTMLButtonElement;
  private coinIcon = h("span", { class: "mi-coin", "aria-hidden": "true" });
  private pips: HTMLElement[] = [];
  private goalLv = -1;
  private flying = 0;
  private calm = window.matchMedia("(prefers-reduced-motion: reduce)");

  constructor(private stage: HTMLElement, before: Element, cb: HudCallbacks, private thumb: (lv: number) => string) {
    this.top = h(
      "div",
      { class: "mi-top" },
      h("div", { class: "mi-row" }, this.where, h("span", { class: "mi-gap" }), this.clock, this.pearls, this.dailyBtn, this.bookBtn),
      h("div", { class: "mi-row mi-money" }, this.coinIcon, this.coins, this.rate),
      // Sail takes the goal text's place in this fixed-height row, so it never moves the island.
      h("div", { class: "mi-goal" }, this.ladder, this.goalPic, this.goalText, this.sailBtn),
      this.gullBtn,
    );
    this.bottom = h("div", { class: "mi-bottom" }, this.tip, h("div", { class: "mi-acts" }, this.shopBtn, this.buildBtn, this.ordersBtn));
    stage.insertBefore(this.top, before);
    stage.insertBefore(this.bottom, before);
    this.buildBtn.addEventListener("click", () => cb.build());
    this.shopBtn.addEventListener("click", () => cb.shop());
    this.ordersBtn.addEventListener("click", () => cb.orders());
    this.sailBtn.addEventListener("click", () => cb.sail());
    this.gullBtn.addEventListener("click", () => cb.gull());
    this.pearls.addEventListener("click", () => cb.perks());
    this.bookBtn.addEventListener("click", () => cb.book());
    this.dailyBtn.addEventListener("click", () => cb.daily());
    this.show(false);
  }

  show(on: boolean): void {
    this.top.hidden = !on;
    this.bottom.hidden = !on;
  }

  /** Space the island must leave free above and below, in CSS pixels. */
  heights(): { top: number; bottom: number } {
    if (this.top.hidden) return { top: 0, bottom: 0 };
    return { top: this.top.offsetHeight + 6, bottom: this.bottom.offsetHeight + 6 };
  }

  /** The Build button, for a short shake when it cannot be pressed. */
  nudge(which: "build" | "shop"): void {
    const b = which === "build" ? this.buildBtn : this.shopBtn;
    b.classList.remove("mi-nudge");
    void b.offsetWidth;
    b.classList.add("mi-nudge");
  }

  /** Gold coins that arc from a point on the stage into the coin counter. */
  fly(from: { x: number; y: number }, n: number): void {
    if (this.top.hidden) return;
    if (this.calm.matches) {
      this.bump();
      return;
    }
    const s = this.stage.getBoundingClientRect();
    const c = this.coinIcon.getBoundingClientRect();
    const tx = c.left + c.width / 2 - s.left;
    const ty = c.top + c.height / 2 - s.top;
    for (let k = 0; k < n && this.flying < 24; k++) {
      this.flying++;
      const el = h("span", { class: "mi-fly", "aria-hidden": "true" });
      this.stage.append(el);
      const x0 = from.x + (Math.random() - 0.5) * 30;
      const y0 = from.y + (Math.random() - 0.5) * 16;
      const mx = x0 + (tx - x0) * 0.35 + (Math.random() - 0.5) * 60;
      const my = Math.min(y0, ty) - 30 - Math.random() * 40;
      const a = el.animate(
        [
          { transform: `translate(${x0}px, ${y0}px) scale(0.4)`, opacity: 0 },
          { transform: `translate(${x0}px, ${y0 - 18}px) scale(1.1)`, opacity: 1, offset: 0.15 },
          { transform: `translate(${mx}px, ${my}px) scale(1)`, opacity: 1, offset: 0.55 },
          { transform: `translate(${tx}px, ${ty}px) scale(0.7)`, opacity: 1 },
        ],
        { duration: 620 + Math.random() * 160, delay: k * 55, easing: "cubic-bezier(0.45, 0, 0.7, 1)", fill: "backwards" },
      );
      a.onfinish = a.oncancel = () => {
        el.remove();
        this.flying--;
        this.bump();
      };
    }
  }

  /** A pop on the income rate, for the gull's doubling and new mastery stars. */
  pulseRate(): void {
    if (this.calm.matches) return;
    this.rate.classList.remove("mi-bump");
    void this.rate.offsetWidth;
    this.rate.classList.add("mi-bump");
  }

  /** A bounce of the Orders button when a ship docks. */
  ordersNews(): void {
    if (this.calm.matches || this.ordersBtn.hidden) return;
    this.ordersBtn.classList.remove("mi-bump");
    void this.ordersBtn.offsetWidth;
    this.ordersBtn.classList.add("mi-bump");
  }

  /** A quick squash of the coin counter when coins land in it. */
  private bump(): void {
    if (this.calm.matches) return;
    for (const el of [this.coinIcon, this.coins]) {
      el.classList.remove("mi-bump");
      void el.offsetWidth;
      el.classList.add("mi-bump");
    }
  }

  update(g: Game, tip: string, rushLeft: number | null, canAffordShop: boolean): void {
    const i = g.isle;
    const def = islandDef(i.idx);
    set(this.where, g.mode === "daily" ? `Island Rush · ${def.name}` : `${def.name}`);
    this.clock.hidden = rushLeft === null;
    if (rushLeft !== null) {
      const s = Math.max(0, Math.ceil(rushLeft));
      const time = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
      for (const clock of [this.clock, this.panelClock]) {
        set(clock, time);
        clock.classList.toggle("mi-late", s <= 30);
      }
    }
    this.pearls.hidden = g.mode !== "run";
    set(this.pearlsN, shortCoins(g.pearls));
    attr(this.pearls, `${g.pearls} Pearls. Open the Pearl perks.`);
    set(this.coins, shortCoins(i.coins));
    const inc = income(g);
    set(this.rate, `+${shortRate(inc)}/s${i.boost > 0 ? ` · gull ×2 ${Math.ceil(i.boost)}s` : ""}`);
    this.rate.classList.toggle("mi-boost", i.boost > 0);

    // The goal ladder: one pip per building level up to the goal.
    const goal = def.goal;
    if (goal !== this.goalLv) {
      this.goalLv = goal;
      this.pips = Array.from({ length: goal }, () => h("span", { class: "mi-pip" }));
      this.ladder.replaceChildren(...this.pips);
      this.goalPic.src = this.thumb(goal);
    }
    this.pips.forEach((p, k) => {
      p.classList.toggle("on", k < i.best);
      p.classList.toggle("top", k === i.best - 1);
    });
    const met = goalMet(g);
    if (g.mode === "daily") set(this.goalText, `Best: ${buildingName(i.best)}`);
    else set(this.goalText, met ? `${buildingName(goal)} built! Sail on when ready` : `Goal: ${buildingName(goal)} · best ${buildingName(i.best)}`);
    attr(this.ladder, `Best building ${buildingName(i.best)}, level ${i.best} of ${goal}`);

    const lv = buildLevel(i);
    const cost = buildCost(i);
    const full = emptyPlot(i) < 0;
    const pic = this.thumb(lv);
    if (this.buildPic.getAttribute("src") !== pic) this.buildPic.src = pic;
    set(this.buildName, `Build ${buildingName(lv)}`);
    set(this.buildCost, full ? "No room" : shortCoins(cost));
    this.buildCost.classList.toggle("mi-nocoin", full);
    this.buildBtn.classList.toggle("mi-poor", full || i.coins < cost);
    attr(this.buildBtn, `Build ${aBuilding(lv)} for ${shortCoins(cost)} coins${full ? ". No empty plot." : i.coins < cost ? ". Not enough coins." : ""}`);
    this.shopBtn.classList.toggle("mi-ready", canAffordShop);
    // Island Rush has no orders; on the long game the button stays put from the start, so it never moves the others.
    this.ordersBtn.hidden = g.mode !== "run";
    const orders = i.orders ?? [];
    const ready = orders.some((_, n) => canDeliver(g, n));
    set(this.ordersN, orders.length ? String(orders.length) : "");
    this.ordersN.hidden = !orders.length;
    this.ordersBtn.classList.toggle("mi-ready", ready);
    attr(this.ordersBtn, `Orders. ${orders.length ? `${orders.length} ship${orders.length > 1 ? "s" : ""} waiting${ready ? ", one you can fill now" : ""}.` : "No ships yet."}`);
    this.gullBtn.hidden = !(i.gull > 0);
    // Daily: a glowing chip while today's shell waits or the boat is home, else a count of
    // what is still open today: tasks, and the boat if it sits in the harbor.
    this.dailyBtn.hidden = g.mode !== "run";
    if (g.mode === "run") {
      const shell = shellReady(g);
      const home = boatHome(g, g.seen);
      const idle = !g.voyage;
      const d = g.daily;
      // Tasks dealt for an earlier day are stale: today's three are all still open.
      // A later stored day (the clock moved back) keeps its tasks, as dailyNow() does.
      const open = d && d.tday >= gameDay(g) && d.tasks.length ? d.tasks.filter((t) => !t.paid).length : DAILY_TASKS;
      const glow = shell || home;
      const n = open + (idle ? 1 : 0);
      set(this.dailyN, glow ? "!" : n ? String(n) : "");
      this.dailyN.hidden = !glow && !n;
      this.dailyBtn.classList.toggle("mi-ready", glow);
      attr(
        this.dailyBtn,
        `Daily. ${shell ? "Your daily gift is ready. " : ""}${home ? "The boat is back. " : idle ? "The boat is ready to sail. " : ""}${open ? `${open} of ${DAILY_TASKS} tasks still open.` : "All tasks done today."}`,
      );
    }
    const sailing = g.mode === "run" && met;
    this.sailBtn.hidden = !sailing;
    this.goalText.hidden = sailing;
    set(this.sailBtn, `Sail on · +${sailPearls(g)} Pearls`);
    set(this.tip, tip);
  }
}
