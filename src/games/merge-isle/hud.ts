/**
 * The DOM layer over the island: coins and income on top with the goal
 * ladder, and the big Build button with Shop, Sail and the gull below. Real
 * buttons, so everything works with a keyboard and a screen reader.
 */
import { h } from "../core/ui";
import { buildingName, islandDef, shortCoins } from "./content";
import { buildCost, buildLevel, emptyPlot, goalMet, income, sailPearls } from "./rules";
import type { Game } from "./state";

export interface HudCallbacks {
  build: () => void;
  shop: () => void;
  sail: () => void;
  gull: () => void;
  perks: () => void;
  book: () => void;
}

export class Hud {
  readonly top: HTMLElement;
  readonly bottom: HTMLElement;
  private where = h("span", { class: "mi-where" });
  private clock = h("span", { class: "mi-clock" });
  private coins = h("span", { class: "mi-coins" });
  private rate = h("span", { class: "mi-rate" });
  private pearls = h("button", { type: "button", class: "mi-chip mi-pearls" }) as HTMLButtonElement;
  private bookBtn = h("button", { type: "button", class: "mi-chip" }, "Book") as HTMLButtonElement;
  private ladder = h("div", { class: "mi-ladder", role: "img" });
  private goalPic = h("img", { class: "mi-goalpic", alt: "", width: "40", height: "40" }) as HTMLImageElement;
  private goalText = h("span", { class: "mi-goaltext" });
  private tip = h("p", { class: "mi-tip" });
  private buildPic = h("img", { class: "mi-buildpic", alt: "", width: "44", height: "44" }) as HTMLImageElement;
  private buildName = h("span", { class: "mi-bname" });
  private buildCost = h("span", { class: "mi-bcost" });
  private buildBtn = h("button", { type: "button", class: "mi-btn mi-build", "aria-keyshortcuts": "B" }, this.buildPic, h("span", { class: "mi-bstack" }, this.buildName, this.buildCost)) as HTMLButtonElement;
  private shopBtn = h("button", { type: "button", class: "mi-btn mi-shop", "aria-keyshortcuts": "U" }, "Shop") as HTMLButtonElement;
  private sailBtn = h("button", { type: "button", class: "mi-btn mi-sail", "aria-keyshortcuts": "S" }) as HTMLButtonElement;
  private gullBtn = h("button", { type: "button", class: "mi-btn mi-gull", "aria-keyshortcuts": "G" }, "Catch the gull") as HTMLButtonElement;
  private pips: HTMLElement[] = [];
  private goalLv = -1;

  constructor(stage: HTMLElement, before: Element, cb: HudCallbacks, private thumb: (lv: number) => string) {
    this.top = h(
      "div",
      { class: "mi-top" },
      h("div", { class: "mi-row" }, this.where, h("span", { class: "mi-gap" }), this.clock, this.pearls, this.bookBtn),
      h("div", { class: "mi-row mi-money" }, h("span", { class: "mi-coin", "aria-hidden": "true" }), this.coins, this.rate),
      h("div", { class: "mi-goal" }, this.ladder, this.goalPic, this.goalText),
    );
    this.bottom = h("div", { class: "mi-bottom" }, this.tip, h("div", { class: "mi-acts" }, this.shopBtn, this.buildBtn, this.sailBtn, this.gullBtn));
    stage.insertBefore(this.top, before);
    stage.insertBefore(this.bottom, before);
    this.buildBtn.addEventListener("click", () => cb.build());
    this.shopBtn.addEventListener("click", () => cb.shop());
    this.sailBtn.addEventListener("click", () => cb.sail());
    this.gullBtn.addEventListener("click", () => cb.gull());
    this.pearls.addEventListener("click", () => cb.perks());
    this.bookBtn.addEventListener("click", () => cb.book());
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

  update(g: Game, tip: string, rushLeft: number | null, canAffordShop: boolean): void {
    const i = g.isle;
    const def = islandDef(i.idx);
    this.where.textContent = g.mode === "daily" ? `Island Rush · ${def.name}` : `${def.name}`;
    this.clock.hidden = rushLeft === null;
    if (rushLeft !== null) {
      const s = Math.max(0, Math.ceil(rushLeft));
      this.clock.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
      this.clock.classList.toggle("mi-late", s <= 30);
    }
    this.pearls.hidden = g.mode !== "run";
    this.pearls.textContent = `Pearls ${shortCoins(g.pearls)}`;
    this.pearls.setAttribute("aria-label", `${g.pearls} Pearls. Open the Pearl perks.`);
    this.coins.textContent = shortCoins(i.coins);
    const inc = income(g);
    this.rate.textContent = `+${shortCoins(inc)}/s${i.boost > 0 ? ` · gull ×2 ${Math.ceil(i.boost)}s` : ""}`;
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
    if (g.mode === "daily") this.goalText.textContent = `Best: ${buildingName(i.best)}`;
    else this.goalText.textContent = met ? `${buildingName(goal)} built! Sail on when ready` : `Goal: ${buildingName(goal)} · best ${buildingName(i.best)}`;
    this.ladder.setAttribute("aria-label", `Best building ${buildingName(i.best)}, level ${i.best} of ${goal}`);

    const lv = buildLevel(i);
    const cost = buildCost(i);
    const full = emptyPlot(i) < 0;
    const pic = this.thumb(lv);
    if (this.buildPic.getAttribute("src") !== pic) this.buildPic.src = pic;
    this.buildName.textContent = `Build ${buildingName(lv)}`;
    this.buildCost.textContent = full ? "No room" : shortCoins(cost);
    this.buildBtn.classList.toggle("mi-poor", full || i.coins < cost);
    this.buildBtn.setAttribute("aria-label", `Build a ${buildingName(lv)} for ${shortCoins(cost)} coins${full ? ". No empty plot." : i.coins < cost ? ". Not enough coins." : ""}`);
    this.shopBtn.classList.toggle("mi-ready", canAffordShop);
    this.sailBtn.hidden = g.mode !== "run" || !met;
    this.sailBtn.textContent = `Sail on · +${sailPearls(g)} Pearls`;
    this.gullBtn.hidden = i.gull <= 0;
    this.tip.textContent = tip;
  }
}
