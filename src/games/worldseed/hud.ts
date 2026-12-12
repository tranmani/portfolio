/**
 * The DOM layer over the planet: the top bar (world, season, Life bar, sun,
 * Stardust, forecast) and the hand of cards with End Season and Undo. Real
 * buttons, so the hand works with a keyboard and a screen reader.
 */
import { h } from "../core/ui";
import { biomeDef, cardDef, targets, wildDef } from "./content";
import { blightEvery, canPlay, costOf, droughtEvery, frostEvery, seasonYield, spots } from "./rules";
import type { Voyage, World } from "./state";
import { stageName } from "./voyage";
import { cardIcon } from "./icons";

export interface HudCallbacks {
  pick: (h: number) => void;
  end: () => void;
  undo: () => void;
  bag: () => void;
  wonders: () => void;
}

/** Next season (from s) whose end a hazard that strikes every `e` seasons hits, or -1. */
function nextStrike(s: number, e: number, last: number): number {
  if (!e) return -1;
  const t = Math.ceil(s / e) * e;
  return t > last ? -1 : t;
}

/** What the sky holds, soonest first, as short phrases. */
export function forecast(v: Voyage, w: World): string[] {
  const out: [number, string][] = [];
  const add = (t: number, what: string) => {
    if (t >= 0) out.push([t, t === w.season ? `${what} this season` : `${what} after season ${t}`]);
  };
  add(nextStrike(w.season, frostEvery(v, w), w.seasons), "Frost");
  add(nextStrike(w.season, droughtEvery(v, w), w.seasons), "Drought");
  if (w.life.some((p) => p?.blight) && !v.wonders.includes("lantern")) add(nextStrike(w.season, blightEvery(w), w.seasons), "Blight spreads");
  if (v.bloomLv >= 5 && w.season <= 4 && !w.life.some((p) => p?.blight)) add(4, "Blight wakes");
  for (const m of w.meteors) add(w.season + m.in - 1, "Meteor lands");
  return out.sort((a, b) => a[0] - b[0]).map(([, t]) => t);
}

export class Hud {
  readonly top: HTMLElement;
  readonly bottom: HTMLElement;
  private where = h("span", { class: "ws-where" });
  private season = h("span", { class: "ws-season" });
  private fill = h("span", { class: "ws-fill" });
  private ghost = h("span", { class: "ws-ghost" });
  private barText = h("span", { class: "ws-bartext" });
  private bar = h("div", { class: "ws-bar", role: "img" }, this.fill, this.ghost, this.barText);
  private sun = h("span", { class: "ws-sun" });
  private dust = h("span", { class: "ws-dust" });
  private wondersBtn = h("button", { type: "button", class: "ws-chip" }) as HTMLButtonElement;
  private bagBtn = h("button", { type: "button", class: "ws-chip" }) as HTMLButtonElement;
  private sky = h("p", { class: "ws-sky" });
  private tip = h("p", { class: "ws-tip" });
  private hand = h("div", { class: "ws-hand", role: "group", "aria-label": "Your hand" });
  private undoBtn = h("button", { type: "button", class: "ws-btn ws-undo", "aria-keyshortcuts": "U" }, "Undo") as HTMLButtonElement;
  private endBtn = h("button", { type: "button", class: "ws-btn ws-end", "aria-keyshortcuts": "Space" }, "End season") as HTMLButtonElement;
  private cards: HTMLButtonElement[] = [];
  private sig = "";

  constructor(stage: HTMLElement, before: Element, private cb: HudCallbacks) {
    this.top = h(
      "div",
      { class: "ws-top" },
      h("div", { class: "ws-row" }, this.where, this.season),
      this.bar,
      h("div", { class: "ws-row" }, this.sun, this.dust, h("span", { class: "ws-gap" }), this.wondersBtn, this.bagBtn),
      this.sky,
    );
    this.bottom = h("div", { class: "ws-bottom" }, this.tip, this.hand, h("div", { class: "ws-acts" }, this.undoBtn, this.endBtn));
    stage.insertBefore(this.top, before);
    stage.insertBefore(this.bottom, before);
    this.undoBtn.addEventListener("click", () => cb.undo());
    this.endBtn.addEventListener("click", () => cb.end());
    this.bagBtn.addEventListener("click", () => cb.bag());
    this.wondersBtn.addEventListener("click", () => cb.wonders());
    this.show(false);
  }

  show(on: boolean): void {
    this.top.hidden = !on;
    this.bottom.hidden = !on;
  }

  /** Space the planet must leave free above and below, in CSS pixels. */
  heights(): { top: number; bottom: number } {
    if (this.top.hidden) return { top: 0, bottom: 0 };
    return { top: this.top.offsetHeight + 4, bottom: this.bottom.offsetHeight + 4 };
  }

  update(v: Voyage, sel: number, canUndo: boolean, busy: boolean): void {
    const w = v.world;
    if (!w) return;
    const name = w.wild ? wildDef(w.wild).name : biomeDef(w.biome).name;
    this.where.textContent = `${stageName(v)} · ${name}`;
    this.season.textContent = `Season ${w.season}/${w.seasons}`;
    const next = w.bloomed || w.failed ? 0 : seasonYield(v, w).total;
    const pct = (n: number) => `${Math.min(100, (n / w.target) * 100).toFixed(1)}%`;
    this.fill.style.width = pct(w.total);
    this.ghost.style.left = pct(w.total);
    this.ghost.style.width = pct(Math.max(0, Math.min(next, w.target - w.total)));
    this.barText.textContent = `Life ${w.total} / ${w.target}${next ? ` · +${next} this season` : ""}`;
    this.bar.setAttribute("aria-label", this.barText.textContent);
    this.bar.classList.toggle("ws-full", w.total + next >= w.target);
    this.sun.textContent = `Sun ${v.sun}`;
    this.sun.setAttribute("aria-label", `${v.sun} sun left this season`);
    this.dust.textContent = `Stardust ${v.dust}`;
    this.wondersBtn.textContent = `Wonders ${v.wonders.length}`;
    this.bagBtn.textContent = `Bag ${v.bag.length}`;
    const sky = forecast(v, w);
    this.sky.textContent = sky.length ? sky.slice(0, 2).join(" · ") : "Calm skies";

    const live = v.step === "world" && !w.bloomed && !w.failed && !busy;
    const sig = v.hand.map((i) => `${v.bag[i]!.id}${v.bag[i]!.plus ? "+" : ""}`).join(",");
    if (sig !== this.sig || this.cards.length !== v.hand.length) {
      this.sig = sig;
      this.hand.replaceChildren();
      this.cards = v.hand.map((_, k) => {
        const b = h("button", { type: "button", class: "ws-card" }) as HTMLButtonElement;
        b.addEventListener("click", () => this.cb.pick(k));
        this.hand.append(b);
        return b;
      });
    }
    v.hand.forEach((idx, k) => {
      const c = v.bag[idx]!;
      const d = cardDef(c.id);
      const cost = costOf(v, c);
      const ok = live && cost <= v.sun && (targets(c.id) ? spots(v, c).length > 0 : canPlay(v, c, -1));
      const b = this.cards[k]!;
      b.style.setProperty("--c", d.hue);
      b.disabled = !ok;
      b.setAttribute("aria-pressed", String(k === sel));
      b.setAttribute("aria-keyshortcuts", String(k + 1));
      b.setAttribute("aria-label", `${d.name}${c.plus ? " plus" : ""}, ${cost} sun. ${c.plus ? d.textPlus : d.text}${ok ? "" : cost > v.sun ? " Not enough sun." : " No place for it."}`);
      b.replaceChildren(
        h("span", { class: "ws-cost" }, String(cost)),
        h("img", { class: "ws-art", src: cardIcon(c.id, c.plus), alt: "" }),
        h("span", { class: "ws-name" }, d.name + (c.plus ? "+" : "")),
      );
    });
    const pickd = sel >= 0 ? v.bag[v.hand[sel]!] : undefined;
    if (pickd) {
      const d = cardDef(pickd.id);
      this.tip.textContent = `${d.name}${pickd.plus ? "+" : ""}: ${pickd.plus ? d.textPlus : d.text}${targets(pickd.id) ? " Tap a lit tile." : " Tap the card again to play it."}`;
    } else this.tip.textContent = v.hand.length ? "Pick a card, then a lit tile. Drag to turn the planet." : "No cards left. End the season.";
    this.endBtn.disabled = !live;
    this.undoBtn.disabled = !live || !canUndo;
  }
}
