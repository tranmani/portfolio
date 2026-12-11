/**
 * The top bar and the build tray, drawn on the canvas so the game feels like
 * a game. The tray is laid out as a list of buttons; the same list is used to
 * draw them and to hit-test taps, so the two can never disagree.
 */
import { picAt, roundRect, shortNum } from "../core/canvas";
import { CELL, COLS, ROWS, TOWERS, SPELLS, TARGET_NAME, type TowerKind } from "./content";
import { towerStats, type Tower, type World } from "./sim";
import { spellUrl, towerUrl, url } from "./paint";

export const W = COLS * CELL;
export const HUD_H = 46;
export const FIELD_H = ROWS * CELL;
export const TRAY_Y = HUD_H + FIELD_H;
export const TRAY_H = 116;
export const TOTAL_H = TRAY_Y + TRAY_H;

export interface Btn {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
  sub?: string;
  icon?: string;
  on?: boolean;
  off?: boolean;
  /** 0..1 cooldown still to run, drawn as a dark sweep. */
  cd?: number;
  tone?: "gold" | "red" | "blue";
}

export interface UiState {
  armed: TowerKind | null;
  aiming: number;
  sel: Tower | null;
  speed: number;
  hint: string;
}

const ROW_A = TRAY_Y + 4;
const ROW_B = TRAY_Y + 26;
const ROW_C = TRAY_Y + 76;

export function trayButtons(w: World, ui: UiState): Btn[] {
  const out: Btn[] = [];
  const t = ui.sel;
  if (t) {
    const cells: Btn[] = [];
    if (t.lvl === 3) {
      t.def.branches.forEach((b, i) => {
        const cost = w.upCost(t, (i + 1) as 1 | 2)!;
        cells.push({ id: `branch${i + 1}`, x: 0, y: 0, w: 0, h: 0, label: b.name, sub: `${cost}g`, off: w.gold < cost, tone: "gold" });
      });
    } else {
      const cost = w.upCost(t);
      cells.push(cost == null ? { id: "max", x: 0, y: 0, w: 0, h: 0, label: "MAX", sub: "Level 5", off: true } : { id: "up", x: 0, y: 0, w: 0, h: 0, label: `Level ${t.lvl + 1}`, sub: `${cost}g`, off: w.gold < cost, tone: "gold" });
      cells.push({ id: "info", x: 0, y: 0, w: 0, h: 0, label: "Stats", sub: "Details" });
    }
    cells.push({ id: "target", x: 0, y: 0, w: 0, h: 0, label: TARGET_NAME[t.target], sub: "Target", tone: "blue" });
    cells.push({ id: "sell", x: 0, y: 0, w: 0, h: 0, label: "Sell", sub: `+${w.refund(t)}g`, tone: "red" });
    const cw = (W - 8 - (cells.length - 1) * 4) / cells.length;
    cells.forEach((b, i) => {
      b.x = 4 + i * (cw + 4);
      b.y = ROW_B;
      b.w = cw;
      b.h = 46;
      out.push(b);
    });
  } else {
    const bw = (W - 8 - 5 * 4) / 6;
    TOWERS.forEach((d, i) => {
      const cost = w.price(d.cost);
      const allowed = w.canBuild(d.kind);
      out.push({ id: `t:${d.kind}`, x: 4 + i * (bw + 4), y: ROW_B, w: bw, h: 46, label: allowed ? `${cost}` : "Locked", icon: towerUrl(d.kind), on: ui.armed === d.kind, off: !allowed || w.gold < cost });
    });
  }
  // Bottom row: spells, speed and the wave button.
  const sw = 50;
  SPELLS.forEach((s, i) => {
    const cd = w.cds[i]! / w.spellCd(i);
    out.push({ id: `s:${i}`, x: 4 + i * (sw + 4), y: ROW_C, w: sw, h: 36, label: s.name, icon: spellUrl(s.id), on: ui.aiming === i, off: !w.spellReady(i), cd: w.cds[i]! > 0 ? cd : 0 });
  });
  const spx = 4 + 3 * (sw + 4);
  out.push({ id: "speed", x: spx, y: ROW_C, w: 42, h: 36, label: `${ui.speed}x`, sub: "Speed", on: ui.speed > 1 });
  const wx = spx + 46;
  out.push({ id: "wave", x: wx, y: ROW_C, w: W - 4 - wx, h: 36, ...waveLabel(w) });
  return out;
}

function waveLabel(w: World): { label: string; sub?: string; off?: boolean; tone?: "gold" } {
  if (w.wave === 0) return { label: "Start Wave 1", sub: "Build first, then start", tone: "gold" };
  if (w.wave >= w.total) return { label: "Final wave", sub: "Hold the gate", off: true };
  if (!w.canCall()) return { label: `Wave ${w.wave}`, sub: "Incoming", off: true };
  const bonus = w.earlyBonus();
  return { label: `Next wave${w.countdown > 0 ? ` ${Math.ceil(w.countdown)}s` : ""}`, sub: bonus > 0 ? `Call now: +${bonus}g` : "Call now", tone: "gold" };
}

export function hitButton(btns: Btn[], x: number, y: number): Btn | null {
  for (const b of btns) if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return b;
  return null;
}

const FILL = {
  base: ["#4a3a2a", "#2a2018"],
  on: ["#8a6a2a", "#4a3410"],
  gold: ["#6a5020", "#3a2a10"],
  red: ["#6a2a24", "#3a1612"],
  blue: ["#24405a", "#142434"],
} as const;

function button(c: CanvasRenderingContext2D, b: Btn, px: number): void {
  const pal = b.on ? FILL.on : b.tone ? FILL[b.tone] : FILL.base;
  const g = c.createLinearGradient(0, b.y, 0, b.y + b.h);
  g.addColorStop(0, pal[0]);
  g.addColorStop(1, pal[1]);
  c.fillStyle = g;
  roundRect(c, b.x, b.y, b.w, b.h, 7);
  c.fill();
  c.strokeStyle = b.on ? "#ffe9a8" : "rgba(255,233,168,0.35)";
  c.lineWidth = b.on ? 2 : 1;
  c.stroke();
  c.globalAlpha = b.off ? 0.45 : 1;
  c.textAlign = "center";
  c.textBaseline = "middle";
  if (b.icon) {
    const big = b.h > 40;
    const isz = big ? 30 : 24;
    const im = picAt(b.icon, isz * px);
    if (im) {
      const iw = im.width / px;
      c.drawImage(im, b.x + b.w / 2 - iw / 2, b.y + (big ? 2 : 1), iw, isz);
    }
    c.fillStyle = "#ffe9a8";
    c.font = `800 ${big ? 11 : 9}px Nunito, system-ui, sans-serif`;
    c.fillText(b.label, b.x + b.w / 2, b.y + b.h - (big ? 8 : 6));
  } else {
    c.fillStyle = "#fff4e0";
    c.font = `800 ${b.label.length > 9 ? 11 : 13}px Nunito, system-ui, sans-serif`;
    c.fillText(b.label, b.x + b.w / 2, b.y + (b.sub ? b.h * 0.36 : b.h / 2));
    if (b.sub) {
      c.fillStyle = "rgba(255,233,168,0.8)";
      c.font = "700 10px Nunito, system-ui, sans-serif";
      c.fillText(b.sub, b.x + b.w / 2, b.y + b.h * 0.72);
    }
  }
  c.globalAlpha = 1;
  if (b.cd && b.cd > 0) {
    c.fillStyle = "rgba(0,0,0,0.55)";
    c.beginPath();
    const cx = b.x + b.w / 2;
    const cy = b.y + b.h / 2;
    c.moveTo(cx, cy);
    c.arc(cx, cy, b.w, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * b.cd);
    c.closePath();
    c.save();
    roundRect(c, b.x, b.y, b.w, b.h, 7);
    c.clip();
    c.beginPath();
    c.moveTo(cx, cy);
    c.arc(cx, cy, b.w, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * b.cd);
    c.closePath();
    c.fill();
    c.restore();
  }
}

/** Top bar: lives, gold, wave and score. */
export function drawTop(c: CanvasRenderingContext2D, w: World, shownGold: number, title: string, px: number): void {
  const g = c.createLinearGradient(0, 0, 0, HUD_H);
  g.addColorStop(0, "#2a1e14");
  g.addColorStop(1, "#1a120c");
  c.fillStyle = g;
  c.fillRect(0, 0, W, HUD_H);
  c.fillStyle = "rgba(255,233,168,0.3)";
  c.fillRect(0, HUD_H - 1, W, 1);
  c.textBaseline = "middle";
  // Lives
  const gate = picAt(url("gate"), 26 * px);
  if (gate) c.drawImage(gate, 6, 9, gate.width / px, 26);
  c.textAlign = "left";
  c.font = "800 17px Nunito, system-ui, sans-serif";
  c.fillStyle = w.lives <= Math.max(1, w.maxLives * 0.25) ? "#ff7a6a" : "#fff4e0";
  c.fillText(String(w.lives), 38, 18);
  c.font = "700 9px Nunito, system-ui, sans-serif";
  c.fillStyle = "rgba(255,233,168,0.7)";
  c.fillText("LIVES", 38, 34);
  // Gold
  const coin = picAt(url("s-gold"), 24 * px);
  if (coin) c.drawImage(coin, 82, 10, coin.width / px, 24);
  c.font = "800 17px Nunito, system-ui, sans-serif";
  c.fillStyle = "#ffd75a";
  c.fillText(shortNum(shownGold), 110, 18);
  c.font = "700 9px Nunito, system-ui, sans-serif";
  c.fillStyle = "rgba(255,233,168,0.7)";
  c.fillText("GOLD", 110, 34);
  // Wave
  c.textAlign = "center";
  c.font = "800 15px Fraunces, Georgia, serif";
  c.fillStyle = "#fff4e0";
  c.fillText(Number.isFinite(w.total) ? `Wave ${w.wave}/${w.total}` : `Wave ${w.wave}`, 214, 18);
  c.font = "700 9px Nunito, system-ui, sans-serif";
  c.fillStyle = "rgba(255,233,168,0.7)";
  c.fillText(title.toUpperCase(), 214, 34);
  c.textAlign = "right";
  c.font = "800 15px Nunito, system-ui, sans-serif";
  c.fillStyle = "#fff4e0";
  c.fillText(shortNum(w.score), W - 8, 18);
  c.font = "700 9px Nunito, system-ui, sans-serif";
  c.fillStyle = "rgba(255,233,168,0.7)";
  c.fillText("SCORE", W - 8, 34);
}

/** Bottom tray: a line of info, then the buttons. */
export function drawTray(c: CanvasRenderingContext2D, w: World, ui: UiState, btns: Btn[], px: number): void {
  const g = c.createLinearGradient(0, TRAY_Y, 0, TOTAL_H);
  g.addColorStop(0, "#22180f");
  g.addColorStop(1, "#140e09");
  c.fillStyle = g;
  c.fillRect(0, TRAY_Y, W, TRAY_H);
  c.fillStyle = "rgba(255,233,168,0.3)";
  c.fillRect(0, TRAY_Y, W, 1);
  c.textBaseline = "middle";
  c.textAlign = "left";
  c.font = "700 11px Nunito, system-ui, sans-serif";
  c.fillStyle = "#ffe9a8";
  c.fillText(infoLine(w, ui), 8, ROW_A + 10, W - 16);
  for (const b of btns) button(c, b, px);
}

function infoLine(w: World, ui: UiState): string {
  if (ui.hint) return ui.hint;
  const t = ui.sel;
  if (t) {
    const s = towerStats(t.def.kind, t.lvl, t.branch, w.cfg.runes);
    const name = t.branch ? t.def.branches[t.branch - 1]!.name : t.def.name;
    const dps = s.beam ? `DPS ${Math.round(s.dmg)}-${Math.round(s.dmg * 4)}` : `DMG ${Math.round(s.dmg)} · SPD ${s.rate.toFixed(1)}`;
    return `${name} Lv ${t.lvl} · ${dps} · RNG ${s.range.toFixed(1)} · ${t.kills} kills`;
  }
  if (ui.armed) {
    const d = TOWERS.find((x) => x.kind === ui.armed)!;
    return `${d.name}: ${d.role} Tap a free tile.`;
  }
  if (ui.aiming >= 0) return `${SPELLS[ui.aiming]!.name}: tap the field to cast.`;
  return w.wave === 0 ? "Pick a tower, then tap a free tile to build it." : "Tap a tower to upgrade it. Tap a spell to cast it.";
}
