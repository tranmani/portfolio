/**
 * Small canvas drawing pieces for Rollbound's fight screen: outlined text,
 * bars and the little HUD icons. Split from draw.ts to keep it short.
 */
import { roundRect } from "../core/canvas";
import { INK, softFill } from "./foes";

const FONT = "Nunito, system-ui, sans-serif";

export function text(c: CanvasRenderingContext2D, s: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = "left", weight = 800): void {
  c.font = `${weight} ${size}px ${FONT}`;
  c.textAlign = align;
  c.textBaseline = "middle";
  c.fillStyle = color;
  c.fillText(s, x, y);
}

/** HP numbers: white with a dark outline, readable over any bar fill. */
export function hpText(c: CanvasRenderingContext2D, s: string, x: number, y: number): void {
  c.font = `900 12px ${FONT}`;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.lineJoin = "round";
  c.lineWidth = 3;
  c.strokeStyle = INK;
  c.strokeText(s, x, y);
  c.fillStyle = "#fff";
  c.fillText(s, x, y);
}

/** Light text with a dark outline, readable over any backdrop. */
export function otext(c: CanvasRenderingContext2D, s: string, x: number, y: number, size: number, color: string, weight = 900): void {
  c.font = `${weight} ${size}px ${FONT}`;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.lineJoin = "round";
  c.lineWidth = Math.max(3, size * 0.28);
  c.strokeStyle = INK;
  c.strokeText(s, x, y);
  c.fillStyle = color;
  c.fillText(s, x, y);
}

export function bar(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, k: number, fill: string, back = "rgba(0,0,0,0.35)"): void {
  c.fillStyle = back;
  roundRect(c, x, y, w, h, h / 2);
  c.fill();
  if (k > 0) {
    c.fillStyle = softFill(c, fill, y, y + h);
    roundRect(c, x, y, Math.max(h, w * Math.min(1, k)), h, h / 2);
    c.fill();
    c.fillStyle = "rgba(255,255,255,0.28)";
    roundRect(c, x + h / 3, y + 2, Math.max(1, w * Math.min(1, k) - h * 0.66), h * 0.22, h * 0.11);
    c.fill();
  }
  c.strokeStyle = INK;
  c.lineWidth = 2;
  roundRect(c, x, y, w, h, h / 2);
  c.stroke();
}

export function heart(c: CanvasRenderingContext2D, x: number, y: number, s: number, color: string): void {
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(x, y + s * 0.35);
  c.bezierCurveTo(x - s * 0.6, y - s * 0.1, x - s * 0.3, y - s * 0.55, x, y - s * 0.2);
  c.bezierCurveTo(x + s * 0.3, y - s * 0.55, x + s * 0.6, y - s * 0.1, x, y + s * 0.35);
  c.fill();
}

export function shieldIcon(c: CanvasRenderingContext2D, x: number, y: number, s: number, color: string): void {
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(x - s * 0.4, y - s * 0.4);
  c.lineTo(x + s * 0.4, y - s * 0.4);
  c.lineTo(x + s * 0.4, y);
  c.quadraticCurveTo(x + s * 0.3, y + s * 0.35, x, y + s * 0.48);
  c.quadraticCurveTo(x - s * 0.3, y + s * 0.35, x - s * 0.4, y);
  c.closePath();
  c.fill();
  c.strokeStyle = INK;
  c.lineWidth = 1.5;
  c.stroke();
}

export function coin(c: CanvasRenderingContext2D, x: number, y: number, s: number): void {
  c.fillStyle = "#f4c542";
  c.beginPath();
  c.arc(x, y, s / 2, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = "#7a5600";
  c.lineWidth = 1.5;
  c.stroke();
  c.fillStyle = "#ffe48a";
  c.fillRect(x - 1, y - s * 0.25, 2, s * 0.5);
}

/** Small padlock over a locked die. */
export function lock(c: CanvasRenderingContext2D, x: number, y: number, s: number): void {
  c.strokeStyle = INK;
  c.lineWidth = 2;
  c.beginPath();
  c.arc(x, y - s * 0.18, s * 0.26, Math.PI, 0);
  c.stroke();
  c.strokeStyle = "#ffd75a";
  c.lineWidth = 1.2;
  c.stroke();
  c.fillStyle = "#ffd75a";
  roundRect(c, x - s * 0.38, y - s * 0.2, s * 0.76, s * 0.6, s * 0.12);
  c.fill();
  c.strokeStyle = INK;
  c.lineWidth = 1.5;
  c.stroke();
  c.fillStyle = INK;
  c.fillRect(x - s * 0.05, y - s * 0.02, s * 0.1, s * 0.22);
}

/** A four-point twinkle. */
export function twinkle(c: CanvasRenderingContext2D, x: number, y: number, s: number): void {
  c.fillStyle = "#fffbe0";
  c.beginPath();
  c.moveTo(x, y - s);
  c.quadraticCurveTo(x, y, x + s, y);
  c.quadraticCurveTo(x, y, x, y + s);
  c.quadraticCurveTo(x, y, x - s, y);
  c.quadraticCurveTo(x, y, x, y - s);
  c.fill();
}
