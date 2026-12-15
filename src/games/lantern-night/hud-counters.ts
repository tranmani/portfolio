import { sprite, roundRect, shortNum } from "../core/canvas";
import { embersFor, moonScore } from "./content";
import { baseScore, type World } from "./sim";
import type { Screen } from "./draw";

/**
 * The kill and gold counters in the top right corner. Gold is what the run
 * would bank if it ended now, the same number the results screen pays, so the
 * player can watch a boss or a chest turn into workshop money. From generation 7
 * the ember coins picked up on the way are added on top.
 */

let skull: HTMLCanvasElement | null = null;
let coin: HTMLCanvasElement | null = null;

/** A small bone-white skull, drawn once. */
function skullIcon(): HTMLCanvasElement {
  return (skull ??= sprite(12, (c) => {
    c.fillStyle = "#f4ead8";
    c.beginPath();
    c.arc(6, 5, 4.6, Math.PI * 0.85, Math.PI * 0.15);
    c.lineTo(8.6, 11);
    c.lineTo(3.4, 11);
    c.closePath();
    c.fill();
    c.fillStyle = "#1b1530";
    c.beginPath();
    c.arc(4.2, 5.4, 1.3, 0, Math.PI * 2);
    c.arc(7.8, 5.4, 1.3, 0, Math.PI * 2);
    c.fill();
    c.fillRect(5.6, 7.4, 0.8, 1.4);
    c.fillRect(4.6, 9.6, 0.6, 1.4);
    c.fillRect(6.8, 9.6, 0.6, 1.4);
  }));
}

/** A gold coin with a stamped rim, drawn once. The night's ember coins use it too. */
export function coinIcon(): HTMLCanvasElement {
  return (coin ??= sprite(12, (c) => {
    c.fillStyle = "#8a5a12";
    c.beginPath();
    c.arc(6, 6.4, 5.2, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = "#ffd36b";
    c.beginPath();
    c.arc(6, 6, 5, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = "#c98a1e";
    c.lineWidth = 1;
    c.beginPath();
    c.arc(6, 6, 3.3, 0, Math.PI * 2);
    c.stroke();
    c.fillStyle = "rgba(255,255,255,0.7)";
    c.beginPath();
    c.arc(4.4, 4.2, 1.1, 0, Math.PI * 2);
    c.fill();
  }));
}

// The gold counter swells for a moment each time it goes up.
let lastGold = -1;
let bumpAt = -1;

/** Draws both counters, right aligned at the top of the night. */
export function counters(c: CanvasRenderingContext2D, w: World, S: Screen, now: number): void {
  const gold = embersFor(moonScore(baseScore(w), w.moon)) + (w.coins ?? 0);
  if (lastGold >= 0 && gold > lastGold) bumpAt = now;
  lastGold = gold;
  const bump = bumpAt >= 0 ? Math.max(0, 1 - (now - bumpAt) / 350) : 0;
  c.setTransform(S.dpr, 0, 0, S.dpr, 0, 0);
  c.textBaseline = "middle";
  c.textAlign = "right";
  row(c, S.w - 8, 21, shortNum(w.kills), skullIcon(), "#fff4e0", 0);
  row(c, S.w - 8, 39, shortNum(gold), coinIcon(), "#ffd77a", bump);
}

function row(c: CanvasRenderingContext2D, right: number, y: number, text: string, icon: HTMLCanvasElement, color: string, bump: number): void {
  c.font = "800 12px Nunito, system-ui, sans-serif";
  const tw = c.measureText(text).width;
  const pw = tw + 26;
  c.fillStyle = "rgba(10,8,26,0.62)";
  roundRect(c, right - pw, y - 8, pw, 16, 8);
  c.fill();
  const k = 1 + bump * 0.35;
  c.drawImage(icon, right - pw + 4 - (12 * (k - 1)) / 2, y - 6 - (12 * (k - 1)) / 2, 12 * k, 12 * k);
  c.fillStyle = "rgba(10,8,26,0.85)";
  c.fillText(text, right - 5.5, y + 0.5);
  c.fillStyle = color;
  c.fillText(text, right - 6, y);
}
