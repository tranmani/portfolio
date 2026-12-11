/**
 * Rollbound's fight screen, drawn flat on a canvas: the scene band with the
 * foe and its intent, the hand preview, the dice tray and the two big
 * buttons. Animation state lives here; the rules stay in logic.ts.
 */
import { Fx } from "../core/fx";
import { roundRect, type View } from "../core/canvas";
import { CHARMS, POTIONS, handById, modInfo, type Intent } from "./content";
import { bestScore, intentOf, potionSlots, actName, type Ev, type Run } from "./logic";
import { INK, drawFoe, foeShadow, foeTop, shade } from "./foes";

const FONT = "Nunito, system-ui, sans-serif";
const CREAM = "#fbf3e0";

export const fx = new Fx(200, 16, 24);

/** Layout in CSS pixels. */
export const L = {
  w: 360,
  h: 640,
  dpr: 1,
  hud: 64,
  sceneTop: 64,
  sceneH: 300,
  foeX: 180,
  foeY: 320,
  foeR: 60,
  previewY: 380,
  diceY: 430,
  die: 56,
  gap: 10,
  btnY: 520,
  btnH: 56,
  pad: 14,
  /** Wide, short screens put the foe on the left and the dice on the right. */
  side: false,
  /** Left edge of the control area in side layout (0 otherwise). */
  split: 0,
  /** Centre and width of the area that holds the preview, dice and buttons. */
  cx: 180,
  cw: 360,
};

export function layout(v: View, nDice: number): void {
  L.w = v.w;
  L.h = v.h;
  L.dpr = v.dpr;
  L.pad = Math.max(12, Math.min(24, v.w * 0.04));
  L.hud = 66;
  L.sceneTop = L.hud;
  L.side = v.h < 560 && v.w >= v.h * 1.25;
  L.split = L.side ? Math.round(v.w * 0.44) : 0;
  L.cw = L.side ? v.w - L.split : Math.min(v.w, 560);
  L.cx = L.side ? L.split + L.cw / 2 : v.w / 2;
  const btnH = Math.min(64, Math.max(46, v.h * 0.075));
  L.btnH = btnH;
  L.btnY = v.h - btnH - Math.max(12, v.h * 0.025);
  const inner = L.cw - L.pad * 2;
  L.gap = Math.max(6, inner * 0.025);
  // Short screens shrink the dice. Side layout needs the preview (84 px) above them;
  // stacked layout also needs the foe's HP bar and chips (67 px) and a small foe (118 px).
  const room = L.btnY - 34 - 84 - L.hud - (L.side ? 0 : 67 + 118 - 26);
  L.die = Math.max(34, Math.min(74, (inner - L.gap * (nDice - 1)) / nDice, room));
  L.diceY = L.btnY - L.die - 34;
  L.previewY = L.diceY - 58;
  if (L.side) {
    L.sceneH = v.h - L.sceneTop;
    L.foeX = L.split / 2;
    // Room below the foe for its HP bar and status chips (50 px).
    L.foeY = v.h - 54;
    L.foeR = Math.min(L.split * 0.26, (L.foeY - L.sceneTop - 34) / 2.8, 96);
  } else {
    // The foe stands where its HP bar and status chips (50 px) clear the hand title.
    // Tiny windows cannot fit everything; keep the scene at least 60 px tall so nothing inverts.
    L.foeY = Math.max(L.sceneTop + 60, L.previewY - 67);
    L.sceneH = L.foeY + 20 - L.sceneTop;
    L.foeR = Math.max(20, Math.min(v.w * 0.22, (L.foeY - L.sceneTop - 34) / 2.8, 96));
    L.foeX = v.w / 2;
  }
}

/** Animation state. */
export const A = {
  t: 0,
  roll: [] as number[],
  shown: [] as number[],
  hit: 0,
  lunge: 0,
  hurt: 0,
  die: 0,
  blink: 0,
  nextBlink: 2,
  strikeGlow: 0,
  heldPop: [] as number[],
  /** Faces and holds to show while the foe's answer plays out, before the new roll. */
  frozen: null as { faces: number[]; held: boolean[] } | null,
};

export function resetAnim(): void {
  A.hit = A.lunge = A.hurt = A.die = A.strikeGlow = 0;
  A.roll = [];
  A.frozen = null;
  fx.clear();
}

/** True while anything is still moving. */
export function tick(dt: number, r: Run | null): boolean {
  A.t += dt;
  fx.step(dt);
  A.hit = Math.max(0, A.hit - dt);
  A.lunge = Math.max(0, A.lunge - dt);
  A.hurt = Math.max(0, A.hurt - dt);
  A.strikeGlow = Math.max(0, A.strikeGlow - dt);
  if (A.die > 0) A.die = Math.min(1, A.die + dt * 1.6);
  for (let i = 0; i < A.roll.length; i++) A.roll[i] = Math.max(0, (A.roll[i] ?? 0) - dt);
  for (let i = 0; i < A.heldPop.length; i++) A.heldPop[i] = Math.max(0, (A.heldPop[i] ?? 0) - dt);
  A.nextBlink -= dt;
  if (A.nextBlink < 0) {
    A.blink = 0.18;
    A.nextBlink = 2 + Math.random() * 3;
  }
  A.blink = Math.max(0, A.blink - dt);
  // A fight on screen keeps idling (breathing foe, blinking eyes) at full rate.
  return !!r && (r.phase === "fight" || (A.die > 0 && A.die < 1) || fx.busy);
}

export function dieRect(i: number, n: number): [number, number, number] {
  const total = n * L.die + (n - 1) * L.gap;
  const x0 = L.cx - total / 2;
  return [x0 + i * (L.die + L.gap), L.diceY, L.die];
}

const btnRects = (): { reroll: [number, number, number, number]; strike: [number, number, number, number] } => {
  const inner = L.cw - L.pad * 2;
  const x0 = L.cx - inner / 2;
  const half = (inner - 12) / 2;
  return { reroll: [x0, L.btnY, half * 0.85, L.btnH], strike: [x0 + half * 0.85 + 12, L.btnY, inner - half * 0.85 - 12, L.btnH] };
};

export type Hit = { k: "die"; i: number } | { k: "reroll" } | { k: "strike" } | { k: "potion"; i: number } | { k: "charm"; i: number } | { k: "foe" } | { k: "stats" };

const inR = (x: number, y: number, r: [number, number, number, number], pad = 0) => x >= r[0] - pad && x <= r[0] + r[2] + pad && y >= r[1] - pad && y <= r[1] + r[3] + pad;

function potionRect(i: number): [number, number, number, number] {
  const s = 30;
  return [L.w - L.pad - (3 - i) * (s + 6) + 6, 33, s, s - 2];
}

/** Charm belt slot; a full belt on a narrow screen packs tighter to leave room for the counter. */
function charmRect(i: number, n: number): [number, number, number, number] {
  const belt = potionRect(0)[0] - L.pad - 84;
  const step = Math.max(18, Math.min(30, belt / Math.max(1, n)));
  const s = step - 4;
  return [L.pad + i * step, 36 + (26 - s) / 2, s, s];
}

export function hitTest(r: Run, x: number, y: number): Hit | null {
  if (!r.fight) return null;
  const n = r.dice.length;
  for (let i = 0; i < n; i++) {
    const [dx, dy, s] = dieRect(i, n);
    if (inR(x, y, [dx, dy - 10, s, s + 30], L.gap / 2)) return { k: "die", i };
  }
  const b = btnRects();
  if (inR(x, y, b.reroll, 4)) return { k: "reroll" };
  if (inR(x, y, b.strike, 4)) return { k: "strike" };
  for (let i = 0; i < potionSlots(r); i++) if (inR(x, y, potionRect(i), 3)) return { k: "potion", i };
  for (let i = 0; i < r.charms.length; i++) if (inR(x, y, charmRect(i, r.charms.length), 2)) return { k: "charm", i };
  if (Math.abs(x - L.foeX) < L.foeR * 1.4 && y < L.foeY + 10 && y > L.foeY - L.foeR * 2.8) return { k: "foe" };
  if (y < 34) return { k: "stats" };
  return null;
}

/** Turns rule events into motion, numbers and sparks. */
export function feed(r: Run, ev: Ev[]): void {
  const fx0 = L.foeX;
  const fy = L.foeY - L.foeR * 1.1;
  const py = L.hud + 6;
  for (const e of ev) {
    if (e.t === "roll") {
      A.roll = r.dice.map((_, i) => (r.fight?.held[i] ? 0 : 0.42 + i * 0.05));
      A.shown = r.dice.map(() => 0);
    } else if (e.t === "strike") {
      A.hit = 0.35;
      A.strikeGlow = 0.6;
      fx.shake = Math.min(14, 4 + e.n / 30);
      const label = e.n > 0 ? `${e.crit ? "CRIT " : ""}${e.n}${e.echo ? " Echo" : ""}` : "Blocked";
      fx.text(fx0, fy - L.foeR * 0.4, label, e.n > 0 && e.crit ? "#ffd75a" : e.n > 0 ? "#fff6dc" : "#8cc8ff", e.crit ? 30 : 24, 1);
      fx.burst(fx0, fy, e.crit ? 30 : 16, e.crit ? "#ffd75a" : "#ffffff", { speed: 220, kind: 2, size: 4 });
      fx.ring(fx0, fy, e.crit ? "#ffd75a" : "#fff6dc", L.foeR * 1.4, 0.35, 4);
    } else if (e.t === "burn") {
      if (e.who === "f") fx.text(fx0 + L.foeR * 0.8, fy, `Burn ${e.n}`, "#ff9a5a", 15, 0.9);
      else fx.text(L.cx, py + 40, `Burn -${e.n}`, "#ff9a5a", 16, 0.9);
      fx.burst(e.who === "f" ? fx0 : L.cx, e.who === "f" ? fy : py + 40, 10, "#f07a3c", { speed: 90, grav: -120, kind: 1 });
    } else if (e.t === "gold") fx.text(L.cx, L.diceY - 8, `+${e.n} gold`, "#f4c542", 16, 0.9);
    else if (e.t === "armor") fx.text(L.pad + 60, L.diceY - 30, `+${e.n} Armor`, "#8cc8ff", 15, 0.9);
    else if (e.t === "heal") {
      if (e.who === "p") fx.text(L.cx, py + 40, `+${e.n} HP`, "#8fe08f", 16, 0.9);
      else fx.text(fx0 - L.foeR, fy, `+${e.n}`, "#8fe08f", 16, 0.9);
    } else if (e.t === "chill") {
      fx.burst(fx0, fy, 14, "#bff3ff", { speed: 120, kind: 2 });
      fx.text(fx0 - L.foeR * 0.9, fy - 20, "Chill", "#bff3ff", 15, 0.9);
    } else if (e.t === "hurt") {
      A.lunge = 0.3;
      if (e.n > 0) {
        A.hurt = 0.35;
        fx.shake = Math.max(fx.shake, 6 + e.n / 4);
        fx.text(L.cx, py + 44, `-${e.n}`, "#ff6a6a", 22, 0.9);
      }
      if (e.blocked > 0) fx.text(L.cx + 60, py + 44, `Blocked ${e.blocked}`, "#8cc8ff", 14, 0.9);
    } else if (e.t === "thorns") fx.text(fx0 + L.foeR, fy + 16, `Thorns ${e.n}`, "#a6d86a", 14, 0.8);
    else if (e.t === "foe" && e.kind !== "attack") {
      const word = { guard: "Guard", buff: "Strength up", jinx: "Jinx", heal: "", burn: "Burn on you", attack: "" }[e.kind];
      if (word) fx.text(fx0, fy - L.foeR * 1.1, word, "#e6dcff", 16, 0.9);
      A.lunge = 0.2;
    } else if (e.t === "kill") {
      A.die = 0.01;
      fx.burst(fx0, fy, e.boss ? 60 : 32, r.fight?.foe.color ?? "#fff", { speed: 260, kind: 2, size: 5 });
      fx.ring(fx0, fy, "#fff6dc", L.foeR * 2.4, 0.6, 5);
    } else if (e.t === "potion") {
      const p = POTIONS.find((x) => x.id === e.id);
      if (p) fx.text(L.cx, L.previewY, p.name, p.color, 16, 0.9);
    }
  }
}

// ---- Drawing ----

const ACT_SKY: [string, string, string][] = [
  ["#f6d7a8", "#e8a27c", "#6b8a5a"],
  ["#b9b3e0", "#7d6fb0", "#4a4370"],
  ["#f2a47a", "#a64a4a", "#4a2a30"],
];

let bg: HTMLCanvasElement | null = null;
let bgKey = "";

function background(r: Run): HTMLCanvasElement {
  const key = `${L.w}x${L.h}@${L.dpr}:${r.act % 3}:${L.split}:${Math.round(L.foeY)}`;
  if (bg && bgKey === key) return bg;
  bgKey = key;
  bg = document.createElement("canvas");
  bg.width = Math.round(L.w * L.dpr);
  bg.height = Math.round(L.h * L.dpr);
  const c = bg.getContext("2d")!;
  c.scale(L.dpr, L.dpr);
  const [sky, hill, ground] = ACT_SKY[r.act % 3]!;
  c.fillStyle = "#2a2236";
  c.fillRect(0, 0, L.w, L.h);
  const top = L.sceneTop;
  const bottom = L.foeY + 20;
  c.fillStyle = sky;
  c.fillRect(0, top, L.w, bottom - top);
  // Flat sun and two hill bands, cut paper style.
  c.fillStyle = shade(sky, 0.45);
  c.beginPath();
  c.arc(L.w * 0.78, top + (bottom - top) * 0.3, Math.max(2, Math.min(L.w, bottom - top) * 0.12), 0, Math.PI * 2);
  c.fill();
  let seed = (r.act % 3) * 7 + 3;
  const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
  for (const [color, base, amp] of [
    [hill, 0.62, 0.16],
    [shade(hill, -0.2), 0.78, 0.1],
  ] as const) {
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(0, bottom);
    const steps = 6;
    for (let i = 0; i <= steps; i++) c.lineTo((L.w * i) / steps, top + (bottom - top) * (base - rnd() * amp));
    c.lineTo(L.w, bottom);
    c.fill();
  }
  c.fillStyle = ground;
  c.fillRect(0, L.foeY - 6, L.w, bottom - L.foeY + 6);
  c.fillStyle = shade(ground, -0.25);
  c.fillRect(0, bottom - 4, L.w, 4);
  // The tray: a felt table under the dice.
  c.fillStyle = "#1f3a33";
  c.fillRect(0, bottom, L.w, L.h - bottom);
  c.strokeStyle = "rgba(255,255,255,0.05)";
  c.lineWidth = 1;
  for (let y = bottom + 10; y < L.h; y += 12) {
    c.beginPath();
    c.moveTo(0, y);
    c.lineTo(L.w, y);
    c.stroke();
  }
  if (L.side) {
    // Side layout: the felt runs down the right-hand side instead.
    c.fillStyle = "#1f3a33";
    c.fillRect(L.split, L.hud, L.w - L.split, L.h - L.hud);
    c.fillStyle = "#16302a";
    c.fillRect(L.split, L.hud, 4, L.h - L.hud);
    for (let y = L.hud + 10; y < L.h; y += 12) {
      c.beginPath();
      c.moveTo(L.split + 4, y);
      c.lineTo(L.w, y);
      c.stroke();
    }
  }
  return bg;
}

function text(c: CanvasRenderingContext2D, s: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = "left", weight = 800): void {
  c.font = `${weight} ${size}px ${FONT}`;
  c.textAlign = align;
  c.textBaseline = "middle";
  c.fillStyle = color;
  c.fillText(s, x, y);
}

/** HP numbers: white with a dark outline, readable over any bar fill. */
function hpText(c: CanvasRenderingContext2D, s: string, x: number, y: number): void {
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

function bar(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, k: number, fill: string, back = "rgba(0,0,0,0.35)"): void {
  c.fillStyle = back;
    roundRect(c, x, y, w, h, h / 2);
  c.fill();
  if (k > 0) {
    c.fillStyle = fill;
        roundRect(c, x, y, Math.max(h, w * Math.min(1, k)), h, h / 2);
    c.fill();
  }
  c.strokeStyle = INK;
  c.lineWidth = 2;
    roundRect(c, x, y, w, h, h / 2);
  c.stroke();
}

function heart(c: CanvasRenderingContext2D, x: number, y: number, s: number, color: string): void {
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(x, y + s * 0.35);
  c.bezierCurveTo(x - s * 0.6, y - s * 0.1, x - s * 0.3, y - s * 0.55, x, y - s * 0.2);
  c.bezierCurveTo(x + s * 0.3, y - s * 0.55, x + s * 0.6, y - s * 0.1, x, y + s * 0.35);
  c.fill();
}

function shieldIcon(c: CanvasRenderingContext2D, x: number, y: number, s: number, color: string): void {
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

function coin(c: CanvasRenderingContext2D, x: number, y: number, s: number): void {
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

function hud(c: CanvasRenderingContext2D, r: Run): void {
  c.fillStyle = "#2a2236";
  c.fillRect(0, 0, L.w, L.hud);
  c.fillStyle = "#3a3048";
  c.fillRect(0, L.hud - 3, L.w, 3);
  const x = L.pad;
  heart(c, x + 9, 17, 18, "#ef5b6b");
  const bw = Math.min(170, L.w * 0.4);
  bar(c, x + 22, 9, bw, 16, r.hp / r.max, r.hp < r.max * 0.3 ? "#ff5a5a" : "#ef5b6b");
  hpText(c, `${r.hp}/${r.max}`, x + 22 + bw / 2, 17.5);
  let ax = x + 22 + bw + 16;
  if (r.armor > 0) {
    shieldIcon(c, ax, 17, 18, "#5aa8e6");
    text(c, String(r.armor), ax + 13, 17.5, 14, "#bfe2ff");
    ax += 40;
  }
  if (r.burn > 0) {
    c.fillStyle = "#f07a3c";
    c.beginPath();
    c.moveTo(ax, 26);
    c.quadraticCurveTo(ax - 8, 16, ax, 6);
    c.quadraticCurveTo(ax + 8, 16, ax, 26);
    c.fill();
    text(c, String(r.burn), ax + 8, 17.5, 14, "#ffc08a");
  }
  coin(c, L.w - L.pad - 54, 17, 16);
  text(c, String(r.gold), L.w - L.pad - 42, 17.5, 15, "#ffe48a");
  // Room progress sits on the second row, between the charms and the potions.
  const lastCharm = charmRect(Math.max(r.charms.length, 1) - 1, r.charms.length);
  const left = lastCharm[0] + lastCharm[2] + 4;
  const right = potionRect(0)[0] - 6;
  text(c, `${actName(r)} · ${r.room + 1}/6`, (left + right) / 2, 49, right - left < 100 ? 10 : 11, "#b9ad94", "center", 700);
  // Charms on the left, potions on the right.
  r.charms.forEach((id, i) => {
    const ch = CHARMS.find((x) => x.id === id);
    if (!ch) return;
    const [cx, cy, s] = charmRect(i, r.charms.length);
    c.fillStyle = ch.color;
    c.beginPath();
    c.arc(cx + s / 2, cy + s / 2, s / 2, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = INK;
    c.lineWidth = 2;
    c.stroke();
    text(c, ch.mark, cx + s / 2, cy + s / 2 + 0.5, ch.mark.length > 2 || s < 22 ? 8 : 11, INK, "center", 900);
  });
  for (let i = 0; i < potionSlots(r); i++) {
    const [px, py, s, h] = potionRect(i);
    const id = r.potions[i];
    const p = id ? POTIONS.find((x) => x.id === id) : null;
    c.strokeStyle = p ? INK : "rgba(255,255,255,0.18)";
    c.lineWidth = 2;
    c.fillStyle = p ? p.color : "rgba(255,255,255,0.04)";
    c.beginPath();
    c.arc(px + s / 2, py + h * 0.6, s * 0.36, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.beginPath();
    c.rect(px + s * 0.38, py + 1, s * 0.24, h * 0.3);
    c.fill();
    c.stroke();
  }
}

const INTENT_COLOR: Record<Intent["kind"], string> = {
  attack: "#ef5b6b",
  guard: "#5aa8e6",
  buff: "#f0a24b",
  jinx: "#c58cf0",
  heal: "#6cc070",
  burn: "#f07a3c",
};

function intentBubble(c: CanvasRenderingContext2D, m: Intent, x: number, y: number): void {
  const label = m.kind === "attack" ? `${m.n}${m.hits && m.hits > 1 ? `x${m.hits}` : ""}` : m.kind === "jinx" ? `-${m.n} reroll` : m.kind === "buff" ? `+${m.n} Str` : String(m.n);
  c.font = `900 15px ${FONT}`;
  const w = Math.max(44, c.measureText(label).width + 34);
  c.fillStyle = "#fffaf0";
  c.strokeStyle = INK;
  c.lineWidth = 2.5;
    roundRect(c, x - w / 2, y - 15, w, 30, 15);
  c.fill();
  c.stroke();
  const ix = x - w / 2 + 15;
  c.fillStyle = INTENT_COLOR[m.kind];
  c.strokeStyle = INK;
  c.lineWidth = 1.5;
  if (m.kind === "attack") {
    c.save();
    c.translate(ix, y);
    c.rotate(-0.8);
    c.fillRect(-2, -9, 4, 13);
    c.fillStyle = INK;
    c.fillRect(-5, 3, 10, 2.5);
    c.restore();
  } else if (m.kind === "guard") shieldIcon(c, ix, y, 16, INTENT_COLOR.guard);
  else if (m.kind === "heal") heart(c, ix, y, 16, INTENT_COLOR.heal);
  else {
    c.beginPath();
    c.arc(ix, y, 7, 0, Math.PI * 2);
    c.fill();
    c.stroke();
  }
  text(c, label, ix + 12, y + 0.5, 15, INK, "left", 900);
}

function foeBlock(c: CanvasRenderingContext2D, r: Run): void {
  const f = r.fight!;
  const foe = f.foe;
  const R = L.foeR;
  const [sx, sy] = fx.offset();
  c.save();
  const lunge = A.lunge > 0 ? Math.sin((A.lunge / 0.3) * Math.PI) * R * 0.25 : 0;
  const kick = A.hit > 0 ? (A.hit / 0.35) * R * 0.15 : 0;
  c.translate(L.foeX + sx, L.foeY + sy + lunge - kick * 0.3);
  foeShadow(c, R);
  const fade = A.die > 0 ? 1 - A.die : 1;
  c.globalAlpha = Math.max(0, fade);
  const squash = A.hit > 0 ? 1 + Math.sin((A.hit / 0.35) * Math.PI) * 0.12 : 1;
  c.scale(squash, 1 / squash);
  if (A.die > 0) c.translate(0, A.die * R * 0.4);
  drawFoe(c, foe.shape, A.hit > 0.22 ? "#ffffff" : foe.color, R, A.t, A.blink > 0 ? 1 : 0);
  c.restore();
  c.globalAlpha = 1;
  const top = L.foeY - R * (foeTop(foe.shape) + 0.15);
  // Name, HP and the statuses.
  const nameY = Math.max(L.sceneTop + (foe.rule ? 31 : 14), top - 16);
  text(c, foe.name, L.foeX, nameY, 15, "#2a1e30", "center", 900);
  const bw = Math.min(L.side ? L.split * 0.8 : L.w * 0.5, 210);
  const by = L.foeY + 12;
  bar(c, L.foeX - bw / 2, by, bw, 16, foe.hp / foe.max, "#ef5b6b");
  if (foe.guard > 0) {
    c.fillStyle = "rgba(90,168,230,0.75)";
        roundRect(c, L.foeX - bw / 2, by, bw * Math.min(1, foe.guard / foe.max), 16, 8);
    c.fill();
  }
  hpText(c, `${Math.max(0, foe.hp)}/${foe.max}`, L.foeX, by + 8.5);
  const chips: [string, string][] = [];
  if (foe.guard > 0) chips.push([`Guard ${foe.guard}`, "#5aa8e6"]);
  if (foe.armor > 0) chips.push([`Armor ${foe.armor}`, "#9aa4b8"]);
  if (foe.str > 0) chips.push([`Str +${foe.str}`, "#f0a24b"]);
  if (foe.burn > 0) chips.push([`Burn ${foe.burn}`, "#f07a3c"]);
  if (foe.chill) chips.push(["Chilled", "#9fe3f0"]);
  let cx = L.foeX - chips.length * 36;
  for (const [s, col] of chips) {
    c.font = `800 11px ${FONT}`;
    const w = c.measureText(s).width + 12;
    c.fillStyle = col;
        roundRect(c, cx, by + 21, w, 17, 8);
    c.fill();
    text(c, s, cx + w / 2, by + 30, 11, INK, "center");
    cx += w + 4;
  }
  if (r.phase === "fight" && foe.hp > 0) {
    const m = intentOf(r);
    if (m) intentBubble(c, m, Math.min((L.side ? L.split : L.w) - 60, L.foeX + R * 1.35), Math.max(L.sceneTop + 22, top + 4));
  }
  if (foe.rule) {
    const rule = { chain: "Chains", mirror: "Mirror", hollow: "Hollow", thorny: "Thorns", fog: "Fog", tithe: "Tithe" }[foe.rule] ?? foe.rule;
    text(c, `Boss rule: ${rule}`, L.foeX, nameY - 17, 11, "#4a2a3a", "center", 800);
  }
}

const PIPS: Record<number, [number, number][]> = {
  1: [[0, 0]],
  2: [[-1, -1], [1, 1]],
  3: [[-1, -1], [0, 0], [1, 1]],
  4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
  5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]],
  6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]],
};

export function drawFace(c: CanvasRenderingContext2D, x: number, y: number, s: number, n: number, mod: string | undefined, glow = false): void {
  const info = mod ? modInfo(mod as never) : null;
  c.fillStyle = "rgba(0,0,0,0.3)";
    roundRect(c, x + 2, y + 4, s, s, s * 0.2);
  c.fill();
  c.fillStyle = info ? info.color : CREAM;
  c.strokeStyle = glow ? "#ffd75a" : INK;
  c.lineWidth = glow ? 4 : 2.5;
    roundRect(c, x, y, s, s, s * 0.2);
  c.fill();
  c.stroke();
  c.fillStyle = "rgba(255,255,255,0.35)";
    roundRect(c, x + s * 0.1, y + s * 0.07, s * 0.8, s * 0.12, s * 0.06);
  c.fill();
  const ink = info ? info.ink : INK;
  if (mod === "wild") {
    text(c, "?", x + s / 2, y + s / 2 + 1, s * 0.55, ink, "center", 900);
    text(c, String(n), x + s * 0.82, y + s * 0.8, s * 0.2, ink, "center", 900);
    return;
  }
  const d = s * 0.25;
  const pr = s * 0.085;
  c.fillStyle = ink;
  for (const [px, py] of PIPS[n] ?? []) {
    c.beginPath();
    c.arc(x + s / 2 + px * d, y + s / 2 + py * d, pr, 0, Math.PI * 2);
    c.fill();
  }
}

// The hand search is costly with many Wild faces, so it is reused until the dice change.
let scoreKey = "";
let scoreVal: ReturnType<typeof bestScore> = null;
function score(r: Run): ReturnType<typeof bestScore> {
  const f = r.fight;
  if (!f) return null;
  const key = `${f.faces.join()}|${f.held.join()}|${f.rerolls}|${f.strikes}|${f.keen}|${f.foe.chill}|${f.foe.rule}|${r.hp}|${r.charms.join()}|${r.dice.length}|${f.foe.name}|${r.floors}`;
  if (key !== scoreKey) {
    scoreKey = key;
    scoreVal = bestScore(r);
  }
  return scoreVal;
}

function previewLine(c: CanvasRenderingContext2D, r: Run): void {
  // Tiny windows: the Strike button still shows the damage, so drop the line rather than overlap.
  if (L.side ? L.previewY - 13 < L.hud + 2 : L.previewY - 13 < L.foeY + 50) return;
  const s = score(r);
  if (!s) return;
  const h = handById(s.hand);
  const lv = r.tomes[s.hand] ?? 0;
  const y = L.previewY;
  text(c, `${h.name}${lv ? ` Lv${lv + 1}` : ""}`, L.cx, y, 22, "#fff6dc", "center", 900);
  const pct = Math.round((s.forced ? 1 : s.crit) * 100);
  const x = s.x !== 1 ? ` × ${s.x.toFixed(2)}` : "";
  text(c, `${s.base} × ${+s.mult.toFixed(1)}${x} = ${s.dmg} damage · Crit ${pct}%`, L.cx, y + 24, 13, "#cfe6d8", "center", 800);
}

function trayAndButtons(c: CanvasRenderingContext2D, r: Run): void {
  const f = r.fight!;
  const n = r.dice.length;
  const s = A.frozen ? null : score(r);
  const scoring = new Set(s?.dice ?? []);
  for (let i = 0; i < n; i++) {
    let [x, y, size] = dieRect(i, n);
    const rolling = !A.frozen && (A.roll[i] ?? 0) > 0;
    const held = A.frozen ? A.frozen.held[i] : f.held[i];
    if (held) y -= 8;
    let faceIdx = (A.frozen ? A.frozen.faces[i] : f.faces[i]) ?? 0;
    if (rolling) {
      const k = A.roll[i]!;
      y -= Math.abs(Math.sin(k * 14)) * size * 0.35 * (k / 0.5);
      faceIdx = Math.floor((A.t * 20 + i * 3) % 6);
    }
    const face = r.dice[i]![faceIdx]!;
    c.save();
    if (rolling) {
      c.translate(x + size / 2, y + size / 2);
      c.rotate(Math.sin(A.roll[i]! * 20) * 0.35);
      c.translate(-(x + size / 2), -(y + size / 2));
    }
    drawFace(c, x, y, size, face.n, face.mod, !rolling && scoring.has(i) && r.phase === "fight");
    c.restore();
    const label = i === f.chained ? "CHAINED" : held ? "HELD" : "";
    if (label) text(c, label, x + size / 2, L.diceY + size + 12, 10, i === f.chained ? "#ff9a9a" : "#ffd75a", "center", 900);
  }
  const b = btnRects();
  const canRe = f.rerolls > 0 && !f.held.every((x) => x);
  button(c, b.reroll, `Reroll ${f.rerolls}`, canRe ? "#5aa8e6" : "#3a4a5a", canRe ? INK : "#8a9aaa");
  button(c, b.strike, s ? `Strike ${s.dmg}` : "Strike", "#ef5b6b", INK, A.strikeGlow);
}

function button(c: CanvasRenderingContext2D, rc: [number, number, number, number], label: string, color: string, ink: string, glow = 0): void {
  const [x, y, w, h] = rc;
  c.fillStyle = shade(color.length === 7 ? color : "#888888", -0.4);
    roundRect(c, x, y + 4, w, h, 14);
  c.fill();
  c.fillStyle = color;
  c.strokeStyle = INK;
  c.lineWidth = 2.5;
    roundRect(c, x, y - glow * 4, w, h, 14);
  c.fill();
  c.stroke();
  text(c, label, x + w / 2, y + h / 2 - glow * 4 + 1, Math.min(22, h * 0.38), ink, "center", 900);
}

export function draw(c: CanvasRenderingContext2D, r: Run | null): void {
  c.setTransform(L.dpr, 0, 0, L.dpr, 0, 0);
  if (!r) {
    c.fillStyle = "#2a2236";
    c.fillRect(0, 0, L.w, L.h);
    return;
  }
  c.drawImage(background(r), 0, 0, L.w, L.h);
  hud(c, r);
  // The foe stays on screen while a lethal counterattack plays out.
  if (r.fight && (r.phase === "fight" || r.phase === "dead" || A.die > 0)) {
    foeBlock(c, r);
    if (r.phase === "fight") {
      if (!A.frozen) previewLine(c, r);
      trayAndButtons(c, r);
    }
  }
  if (A.hurt > 0) {
    c.fillStyle = `rgba(220,40,60,${(A.hurt / 0.35) * 0.25})`;
    c.fillRect(0, 0, L.w, L.h);
  }
  fx.draw(c, FONT);
}
