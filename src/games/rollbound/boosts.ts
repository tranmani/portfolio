/**
 * The row of chips under the damage line: every special (charm, die face,
 * potion, foe rule) that changed the attack the dice show now.
 */
import { roundRect } from "../core/canvas";
import type { Boost } from "./score";

const GAP = 5;
const PAD = 6;

/** One chip's text: a single line, or the name over its effect. */
interface Chip {
  top: string;
  sub: string;
  color: string;
  more: boolean;
}

/** How the row is drawn: font sizes and whether the effect sits under the name. */
interface Look {
  size: number;
  stack: boolean;
}

function chips(list: Boost[], mode: "line" | "stack" | "name"): Chip[] {
  return list.map((b) => ({
    top: mode === "line" ? `${b.name} ${b.effect}` : b.name,
    sub: mode === "stack" ? b.effect : "",
    color: b.color,
    more: false,
  }));
}

function chipW(c: CanvasRenderingContext2D, ch: Chip, look: Look, font: string): number {
  c.font = `800 ${look.size}px ${font}`;
  let w = c.measureText(ch.top).width;
  if (ch.sub) {
    c.font = `700 ${look.size - 1}px ${font}`;
    w = Math.max(w, c.measureText(ch.sub).width);
  }
  return w + PAD * 2;
}

function rowW(c: CanvasRenderingContext2D, row: Chip[], look: Look, font: string): number {
  return row.reduce((a, ch) => a + chipW(c, ch, look, font), 0) + GAP * Math.max(0, row.length - 1);
}

/** The chosen row for one list, width and font, kept between frames. */
interface Fit {
  key: string;
  row: Chip[];
  look: Look;
  widths: number[];
  total: number;
}

let fit: Fit | null = null;
/** Where the row was drawn this frame, and the full list, so a tap can read every special. */
let shown: { x: number; y: number; w: number; h: number; list: Boost[] } | null = null;

/** Called before each frame: a row not drawn again cannot be tapped. */
export function clearBoosts(): void {
  shown = null;
}

/** The full specials list when (x, y) is on the row drawn last frame. */
export function boostsAt(x: number, y: number): Boost[] | null {
  const s = shown;
  return s && x >= s.x - 4 && x <= s.x + s.w + 4 && y >= s.y - 4 && y <= s.y + s.h + 4 ? s.list : null;
}

/**
 * Picks the row: each effect on one line, then under its name, then names
 * only, then the names that fit beside a "+N more" chip.
 */
function choose(c: CanvasRenderingContext2D, list: Boost[], avail: number, font: string): Fit {
  const key = `${avail}|${font}|${list.map((b) => `${b.name}:${b.effect}:${b.color}`).join("|")}`;
  if (fit && fit.key === key) return fit;
  const tries: [Chip[], Look][] = [
    [chips(list, "line"), { size: 11, stack: false }],
    [chips(list, "line"), { size: 10, stack: false }],
    [chips(list, "stack"), { size: 10, stack: true }],
    [chips(list, "stack"), { size: 9, stack: true }],
    [chips(list, "name"), { size: 10, stack: false }],
    [chips(list, "name"), { size: 9, stack: false }],
  ];
  let pick = tries.find(([row, look]) => rowW(c, row, look, font) <= avail);
  if (!pick) {
    const look: Look = { size: 9, stack: false };
    const names = chips(list, "name");
    const more = (k: number): Chip => ({ top: `+${list.length - k} more`, sub: "", color: "#cfe6d8", more: true });
    let k = names.length - 1;
    while (k > 0 && rowW(c, [...names.slice(0, k), more(k)], look, font) > avail) k--;
    pick = [[...names.slice(0, k), more(k)], look];
  }
  const [row, look] = pick;
  const widths = row.map((ch) => chipW(c, ch, look, font));
  fit = { key, row, look, widths, total: widths.reduce((a, w) => a + w, 0) + GAP * Math.max(0, row.length - 1) };
  return fit;
}

/**
 * Draws the chips centred on cx. Tapping the row lists every special in full.
 * Short stages have no room for the row (line is set): the damage line it
 * would sit under takes the tap instead.
 */
export function drawBoosts(c: CanvasRenderingContext2D, list: Boost[], cx: number, y: number, avail: number, font: string, line: { y: number; w: number; h: number } | null = null): void {
  if (!list.length) return;
  if (line) {
    shown = { x: cx - line.w / 2, y: line.y - line.h / 2, w: line.w, h: line.h, list };
    return;
  }
  const { row, look, widths, total } = choose(c, list, avail, font);
  const h = look.stack ? look.size * 2 + 5 : look.size + 7;
  let x = cx - total / 2;
  shown = { x, y: y - h / 2, w: total, h, list };
  c.textAlign = "center";
  c.textBaseline = "middle";
  row.forEach((ch, i) => {
    const w = widths[i]!;
    roundRect(c, x, y - h / 2, w, h, Math.min(h / 2, 9));
    c.fillStyle = "rgba(20,14,30,0.72)";
    c.fill();
    c.lineWidth = 1.5;
    c.strokeStyle = ch.color;
    c.stroke();
    c.font = `800 ${look.size}px ${font}`;
    c.fillStyle = ch.more ? ch.color : "#fff6dc";
    if (ch.sub) {
      c.fillText(ch.top, x + w / 2, y - look.size / 2 + 0.5);
      c.font = `700 ${look.size - 1}px ${font}`;
      c.fillStyle = "#e8dcc4";
      c.fillText(ch.sub, x + w / 2, y + look.size / 2 + 1);
    } else c.fillText(ch.top, x + w / 2, y + 0.5);
    x += w + GAP;
  });
}
