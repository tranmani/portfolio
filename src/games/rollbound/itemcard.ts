/**
 * The item card: tap a potion or relic on the belt and a card pops out under
 * it with the big picture, the name, what it does and, for potions, a Drink
 * button. A tap anywhere else puts it away. Drinking flies the bottle from
 * the belt to the hero.
 */
import { roundRect } from "../core/canvas";
import { CHARMS, POTIONS } from "./content";
import { INK } from "./foes";
import { itemCanvas, isRare, type ItemKind } from "./itemart";
import type { Run } from "./logic";
import { calm } from "./vfx";

type C = CanvasRenderingContext2D;
type Rect = [number, number, number, number];

const FONT = "Nunito, system-ui, sans-serif";

/** The open card: which belt slot, and how far its pop-in has played (0 to 1). */
export const card = { kind: null as ItemKind | null, i: -1, t: 0 };

/** Where the last card was drawn, for tap tests. */
let box: Rect | null = null;
let useBtn: Rect | null = null;
let closeBtn: Rect | null = null;

/** Drinks in flight: each bottle arcs from its belt slot to the hero, fading in the air. */
interface Flight {
  id: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  t: number;
}
const flights: Flight[] = [];
const FLY = 0.32;

export function openCard(kind: ItemKind, i: number): void {
  card.kind = kind;
  card.i = i;
  card.t = calm() ? 1 : 0;
}

/** True while a bottle is in the air: its effect has not landed, so the fight waits. */
export function flying(): boolean {
  return flights.length > 0;
}

/** Drops the open card and any bottles in the air, for a new fight or another run. */
export function resetCard(): void {
  closeCard();
  flights.length = 0;
}

export function closeCard(): void {
  card.kind = null;
  card.i = -1;
  box = useBtn = closeBtn = null;
}

export const cardOpen = (kind?: ItemKind, i?: number): boolean => card.kind !== null && (kind === undefined || (card.kind === kind && card.i === i));

/** Why a potion cannot be drunk right now, or null when it can. */
export function drinkBlock(r: Run, id: string): string | null {
  const inFight = r.phase === "fight" && !!r.fight;
  if (id === "heal") return r.hp >= r.max ? "HP full" : null;
  return inFight ? null : "Fights only";
}

export function launch(id: string, x0: number, y0: number, x1: number, y1: number): void {
  flights.push({ id, x0, y0, x1, y1, t: FLY });
}

/** Advances the pop-in and the flying bottle; true while either still moves. */
export function stepCard(dt: number): boolean {
  let busy = false;
  if (card.kind && card.t < 1) {
    card.t = Math.min(1, card.t + dt / 0.16);
    busy = true;
  }
  for (let i = flights.length - 1; i >= 0; i--) {
    const f = flights[i]!;
    f.t -= dt;
    if (f.t <= 0) flights.splice(i, 1);
    else busy = true;
  }
  return busy;
}

export type CardHit = "use" | "close" | "inside" | null;

export function cardHit(x: number, y: number): CardHit {
  if (!card.kind || !box) return null;
  const inR = (r: Rect | null, pad = 0) => !!r && x >= r[0] - pad && x <= r[0] + r[2] + pad && y >= r[1] - pad && y <= r[1] + r[3] + pad;
  // While it pops in, the card is drawn smaller than its hitboxes, so its buttons wait until it settles.
  if (card.t < 1) return inR(box) ? "inside" : null;
  if (inR(useBtn, 4)) return "use";
  if (inR(closeBtn, 6)) return "close";
  return inR(box) ? "inside" : null;
}

function wrap(c: C, s: string, w: number, max: number): string[] {
  const out: string[] = [];
  let line = "";
  for (const word of s.split(" ")) {
    const next = line ? `${line} ${word}` : word;
    if (c.measureText(next).width > w && line) {
      out.push(line);
      line = word;
    } else line = next;
  }
  if (line) out.push(line);
  if (out.length > max) {
    out.length = max;
    out[max - 1] = `${out[max - 1]!.replace(/\s*\S*$/, "")}…`;
  }
  return out;
}

function label(c: C, s: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = "left", weight = 800): void {
  c.font = `${weight} ${size}px ${FONT}`;
  c.textAlign = align;
  c.textBaseline = "middle";
  c.fillStyle = color;
  c.fillText(s, x, y);
}

/**
 * Draws the open card under its belt slot. `anchor` is the slot's rectangle;
 * the card stays inside the screen width and points back at the slot.
 */
export function drawCard(c: C, r: Run, anchor: Rect, w: number, pad: number): void {
  const kind = card.kind;
  const id = kind === "potion" ? r.potions[card.i] : kind === "charm" ? r.charms[card.i] : undefined;
  if (!kind || !id || r.phase !== "fight") {
    closeCard();
    return;
  }
  const item = kind === "charm" ? CHARMS.find((x) => x.id === id) : POTIONS.find((x) => x.id === id);
  if (!item) return;
  const rare = isRare(kind, id);
  const cw = Math.min(300, w - pad * 2);
  const art = 64;
  c.font = `700 13px ${FONT}`;
  const lines = wrap(c, item.text, cw - art - 40, 4);
  const textH = 50 + lines.length * 16;
  const ch = Math.max(art + 24, textH + 6) + (kind === "potion" ? 50 : 0);
  const ax = anchor[0] + anchor[2] / 2;
  const x = Math.max(pad, Math.min(w - pad - cw, ax - cw / 2));
  const y = anchor[1] + anchor[3] + 12;
  box = [x, y, cw, ch];
  const e = 1 - (1 - card.t) ** 3;
  c.save();
  c.globalAlpha = Math.min(1, card.t * 1.6);
  c.translate(ax, y);
  c.scale(0.86 + 0.14 * e, 0.86 + 0.14 * e);
  c.translate(-ax, -y + (1 - e) * -8);
  // Shadow, plate and the little pointer back to the slot.
  c.fillStyle = "rgba(10,6,16,0.45)";
  roundRect(c, x + 3, y + 6, cw, ch, 16);
  c.fill();
  const g = c.createLinearGradient(0, y, 0, y + ch);
  g.addColorStop(0, rare ? "#3e2c5e" : "#3a3048");
  g.addColorStop(1, rare ? "#24183a" : "#221b2c");
  c.fillStyle = g;
  c.strokeStyle = rare ? "#ffd75a" : "#c79a4a";
  c.lineWidth = 2.5;
  roundRect(c, x, y, cw, ch, 16);
  c.fill();
  c.stroke();
  c.beginPath();
  const px = Math.max(x + 18, Math.min(x + cw - 18, ax));
  c.moveTo(px - 9, y + 1);
  c.lineTo(px, y - 9);
  c.lineTo(px + 9, y + 1);
  c.closePath();
  c.fill();
  c.stroke();
  c.fillStyle = g;
  c.fillRect(px - 8, y, 16, 3);
  // Picture, name, rarity, effect.
  c.drawImage(itemCanvas(kind, id, art, true), x + 12, y + 12, art, art);
  const tx = x + art + 24;
  label(c, item.name, tx, y + 22, 16, rare ? "#ffe48a" : "#fff6dc", "left", 900);
  const tag = kind === "potion" ? `Potion · ${"QWE"[card.i] ?? ""} key` : rare ? "Rare relic · always on" : "Relic · always on";
  label(c, tag, tx, y + 40, 11, rare ? "#d9b6ff" : "#b9ad94", "left", 800);
  lines.forEach((ln, k) => label(c, ln, tx, y + 60 + k * 16, 13, "#efe6d4", "left", 700));
  // Close mark.
  closeBtn = [x + cw - 32, y + 6, 26, 26];
  c.strokeStyle = "#b9ad94";
  c.lineWidth = 2.5;
  c.beginPath();
  c.moveTo(x + cw - 25, y + 13);
  c.lineTo(x + cw - 13, y + 25);
  c.moveTo(x + cw - 13, y + 13);
  c.lineTo(x + cw - 25, y + 25);
  c.stroke();
  // Drink button, or why not.
  useBtn = null;
  if (kind === "potion") {
    const why = drinkBlock(r, id);
    const b: Rect = [x + 12, y + ch - 46, cw - 24, 36];
    c.fillStyle = why ? "#4a4256" : "#2f7a3a";
    roundRect(c, b[0], b[1] + 4, b[2], b[3], 12);
    c.fill();
    c.fillStyle = why ? "#6d6378" : "#6cc070";
    c.strokeStyle = INK;
    c.lineWidth = 2.5;
    roundRect(c, b[0], b[1], b[2], b[3], 12);
    c.fill();
    c.stroke();
    label(c, why ?? "DRINK", b[0] + b[2] / 2, b[1] + b[3] / 2 + 1, 16, why ? "#cfc6da" : "#10240f", "center", 900);
    if (!why) useBtn = b;
  }
  c.restore();
}

/** The bottle arcing from the belt to the hero while a drink is in flight. */
export function drawFlight(c: C): void {
  for (const f of flights) bottle(c, f);
}

function bottle(c: C, flight: Flight): void {
  const p = 1 - flight.t / FLY;
  const x = flight.x0 + (flight.x1 - flight.x0) * p;
  const y = flight.y0 + (flight.y1 - flight.y0) * p - Math.sin(p * Math.PI) * 60;
  const s = 30 + Math.sin(p * Math.PI) * 14;
  c.save();
  c.globalAlpha = p > 0.8 ? (1 - p) / 0.2 : 1;
  c.translate(x, y);
  c.rotate(p * Math.PI * 1.5);
  c.drawImage(itemCanvas("potion", flight.id, 44), -s / 2, -s / 2, s, s);
  c.restore();
}
