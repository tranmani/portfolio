import { sprite, roundRect, shortNum } from "../core/canvas";
import { ENEMIES, KEEPERS, WEAPONS, CHARMS, DAWN, xpNeed, lv, weaponFinal, type EnemyKind } from "./content";
import { lightRadius, statsOf, bossAlive, type World } from "./sim";

/**
 * Lantern Night on a canvas. The camera follows the keeper; the night is a
 * dark wash with a hole of lantern light, and shadows outside it show only
 * their eyes. Every body is a pre-rendered sprite, so a crowd of three hundred
 * costs three hundred drawImage calls and nothing more.
 */

export interface Screen {
  w: number;
  h: number;
  dpr: number;
  /** World units to CSS pixels. */
  s: number;
}

export interface Stick {
  on: boolean;
  ox: number;
  oy: number;
  x: number;
  y: number;
}

const bodies = new Map<string, HTMLCanvasElement>();
let groundPat: CanvasPattern | null = null;
let patFor: CanvasRenderingContext2D | null = null;

function body(kind: EnemyKind, r: number, flash: boolean, elite: boolean): HTMLCanvasElement {
  const key = `${kind}:${Math.round(r)}:${flash ? 1 : 0}:${elite ? 1 : 0}`;
  let sp = bodies.get(key);
  if (sp) return sp;
  const d = ENEMIES[kind];
  const size = r * 2 + 8;
  sp = sprite(size, (c, s) => {
    const m = s / 2;
    if (elite) {
      c.fillStyle = "rgba(255,211,107,0.55)";
      c.beginPath();
      c.arc(m, m, r + 3.5, 0, Math.PI * 2);
      c.fill();
    }
    c.fillStyle = flash ? "#ffffff" : d.color;
    c.beginPath();
    if (kind === "bat") {
      c.moveTo(m - r, m);
      c.quadraticCurveTo(m - r * 0.5, m - r * 0.9, m, m - r * 0.2);
      c.quadraticCurveTo(m + r * 0.5, m - r * 0.9, m + r, m);
      c.quadraticCurveTo(m, m + r * 0.7, m - r, m);
    } else if (kind === "wisp") {
      c.arc(m, m, r * 0.8, 0, Math.PI * 2);
    } else if (kind === "brute" || kind === "warden") {
      roundRect(c, m - r, m - r * 0.9, r * 2, r * 1.9, r * 0.5);
    } else if (kind === "moth") {
      c.ellipse(m - r * 0.45, m, r * 0.6, r, -0.4, 0, Math.PI * 2);
      c.ellipse(m + r * 0.45, m, r * 0.6, r, 0.4, 0, Math.PI * 2);
    } else {
      // A hooded blob with a ragged hem.
      c.arc(m, m - r * 0.15, r * 0.85, Math.PI, 0);
      const n = 5;
      for (let i = 0; i <= n; i++) {
        const x = m + r * 0.85 - (i / n) * r * 1.7;
        c.lineTo(x, m + r * (i % 2 ? 0.65 : 0.9));
      }
    }
    c.closePath();
    c.fill();
    if (kind === "eclipse") {
      c.strokeStyle = "#ffb36b";
      c.lineWidth = 2.5;
      c.beginPath();
      c.arc(m, m, r - 1, 0, Math.PI * 2);
      c.stroke();
    }
  });
  bodies.set(key, sp);
  return sp;
}

function ground(c: CanvasRenderingContext2D): CanvasPattern | null {
  if (groundPat && patFor === c) return groundPat;
  const t = sprite(288, (g, s) => {
    g.fillStyle = "#2b3a2c";
    g.fillRect(0, 0, s, s);
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 60; i++) {
      g.fillStyle = rnd() < 0.5 ? "#33452f" : "#243324";
      g.beginPath();
      g.arc(rnd() * s, rnd() * s, 3 + rnd() * 9, 0, Math.PI * 2);
      g.fill();
    }
    g.strokeStyle = "#4b6a3e";
    g.lineWidth = 1.2;
    for (let i = 0; i < 70; i++) {
      const x = rnd() * s;
      const y = rnd() * s;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x - 2, y - 5);
      g.moveTo(x, y);
      g.lineTo(x + 2, y - 4);
      g.stroke();
    }
    for (let i = 0; i < 9; i++) {
      g.fillStyle = "#5a5a62";
      g.beginPath();
      g.ellipse(rnd() * s, rnd() * s, 4 + rnd() * 3, 2.5 + rnd() * 2, 0, 0, Math.PI * 2);
      g.fill();
    }
    for (let i = 0; i < 9; i++) {
      g.fillStyle = ["#e2b6ff", "#ffe08a", "#ffffff"][i % 3]!;
      g.beginPath();
      g.arc(rnd() * s, rnd() * s, 1.4, 0, Math.PI * 2);
      g.fill();
    }
  }, 1);
  groundPat = c.createPattern(t, "repeat");
  patFor = c;
  return groundPat;
}

const GEM_COL = ["#8fe3ff", "#9cff9a", "#ffcf5a"];

export function draw(c: CanvasRenderingContext2D, w: World, S: Screen, stick: Stick, alpha: number): void {
  void alpha;
  const { s } = S;
  const hw = S.w / 2 / s;
  const hh = S.h / 2 / s;
  const camX = w.x;
  const camY = w.y;
  const inView = (x: number, y: number, pad: number) => Math.abs(x - camX) < hw + pad && Math.abs(y - camY) < hh + pad;

  c.setTransform(S.dpr * s, 0, 0, S.dpr * s, S.dpr * (S.w / 2 - camX * s), S.dpr * (S.h / 2 - camY * s));
  const pat = ground(c);
  c.fillStyle = pat ?? "#2b3a2c";
  c.fillRect(camX - hw - 2, camY - hh - 2, hw * 2 + 4, hh * 2 + 4);

  // Embers on the ground
  for (const p of w.patches) {
    if (!inView(p.x, p.y, p.r)) continue;
    c.globalAlpha = Math.min(1, p.life * 1.5) * 0.75;
    c.fillStyle = "#ff7a45";
    c.beginPath();
    c.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = "#ffd36b";
    c.beginPath();
    c.arc(p.x, p.y, p.r * 0.45, 0, Math.PI * 2);
    c.fill();
  }
  c.globalAlpha = 1;

  // Falling-star warnings
  c.strokeStyle = "rgba(255,179,107,0.8)";
  c.lineWidth = 1.5;
  for (const st of w.strikes) {
    c.beginPath();
    c.arc(st.x, st.y, st.r * (1 - st.t), 0, Math.PI * 2);
    c.stroke();
  }

  // Shadows
  for (const e of w.enemies) {
    if (!inView(e.x, e.y, e.r + 4)) continue;
    const sp = body(e.k, e.r, e.flash > 0, e.elite);
    const sz = e.r * 2 + 8;
    const bob = e.k === "bat" ? Math.sin(w.t * 18 + e.id) * 2 : Math.sin(w.t * 4 + e.id) * 1;
    c.drawImage(sp, e.x - sz / 2, e.y - sz / 2 + bob, sz, sz);
  }

  // Keeper
  const k = KEEPERS.find((x) => x.id === w.keeper)!;
  const blink = w.inv > 0 && Math.floor(w.t * 20) % 2 === 0;
  if (!blink) {
    c.fillStyle = "rgba(0,0,0,0.35)";
    c.beginPath();
    c.ellipse(w.x, w.y + 9, 9, 3.5, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = k.color;
    c.beginPath();
    c.arc(w.x, w.y - 1, 9, Math.PI, 0);
    c.lineTo(w.x + 9, w.y + 8);
    c.lineTo(w.x - 9, w.y + 8);
    c.closePath();
    c.fill();
    c.fillStyle = "#f6dcc0";
    c.beginPath();
    c.arc(w.x + w.fx0 * 2, w.y - 2 + w.fy0 * 1.5, 5, 0, Math.PI * 2);
    c.fill();
  }

  // Thorns
  const th = lv(w.weapons, "thorns");
  if (th) {
    const f = weaponFinal("thorns", th, statsOf(w), w.awake.includes("thorns"));
    const n = f.count;
    const area = f.area;
    c.fillStyle = "#9be07a";
    for (let i = 0; i < n; i++) {
      const a = w.thornA + (i / n) * Math.PI * 2;
      const x = w.x + Math.cos(a) * area;
      const y = w.y + Math.sin(a) * area;
      c.beginPath();
      c.moveTo(x + Math.cos(a + 1.6) * 9, y + Math.sin(a + 1.6) * 9);
      c.lineTo(x + Math.cos(a) * 4, y + Math.sin(a) * 4);
      c.lineTo(x - Math.cos(a + 1.6) * 9, y - Math.sin(a + 1.6) * 9);
      c.lineTo(x - Math.cos(a) * 4, y - Math.sin(a) * 4);
      c.closePath();
      c.fill();
    }
  }

  // Darkness with a hole of lantern light.
  c.setTransform(S.dpr, 0, 0, S.dpr, 0, 0);
  const px = S.w / 2;
  const py = S.h / 2;
  const lr = lightRadius(w) * s * (1 + Math.sin(w.t * 3) * 0.02);
  const g = c.createRadialGradient(px, py, lr * 0.3, px, py, lr);
  g.addColorStop(0, "rgba(10,8,26,0)");
  g.addColorStop(0.6, "rgba(10,8,26,0.35)");
  g.addColorStop(1, "rgba(10,8,26,0.86)");
  c.fillStyle = g;
  c.fillRect(0, 0, S.w, S.h);
  const warm = c.createRadialGradient(px, py, 0, px, py, lr * 0.6);
  warm.addColorStop(0, "rgba(255,200,110,0.16)");
  warm.addColorStop(1, "rgba(255,200,110,0)");
  c.fillStyle = warm;
  c.fillRect(px - lr, py - lr, lr * 2, lr * 2);

  // Everything that glows sits above the dark.
  c.setTransform(S.dpr * s, 0, 0, S.dpr * s, S.dpr * (S.w / 2 - camX * s), S.dpr * (S.h / 2 - camY * s));
  c.fillStyle = "#ff8b8b";
  for (const e of w.enemies) {
    if (!inView(e.x, e.y, 4)) continue;
    const eo = e.r * 0.32;
    const es = Math.max(1.4, e.r * 0.16);
    const ey = e.y - e.r * 0.2;
    c.fillStyle = e.elite ? "#ffd36b" : e.boss ? "#ffb36b" : "#ff8b8b";
    c.fillRect(e.x - eo - es / 2, ey - es / 2, es, es);
    c.fillRect(e.x + eo - es / 2, ey - es / 2, es, es);
  }
  for (const gm of w.gems) {
    if (!inView(gm.x, gm.y, 6)) continue;
    const tier = gm.v >= 25 ? 2 : gm.v >= 5 ? 1 : 0;
    c.fillStyle = GEM_COL[tier]!;
    const r = 2.6 + tier * 1.3;
    c.beginPath();
    c.moveTo(gm.x, gm.y - r);
    c.lineTo(gm.x + r * 0.75, gm.y);
    c.lineTo(gm.x, gm.y + r);
    c.lineTo(gm.x - r * 0.75, gm.y);
    c.closePath();
    c.fill();
  }
  for (const it of w.items) {
    if (!inView(it.x, it.y, 12)) continue;
    const b = Math.sin(w.t * 4) * 1.5;
    if (it.k === "chest") {
      c.fillStyle = it.big ? "#ffd36b" : "#d9a441";
      roundRect(c, it.x - 9, it.y - 7 + b, 18, 13, 3);
      c.fill();
      c.fillStyle = "#6a4a1a";
      c.fillRect(it.x - 9, it.y - 2 + b, 18, 2);
    } else if (it.k === "heart") {
      c.fillStyle = "#ff6b81";
      c.font = "14px system-ui, sans-serif";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText("♥", it.x, it.y + b);
    } else {
      c.strokeStyle = "#8fe3ff";
      c.lineWidth = 3;
      c.beginPath();
      c.arc(it.x, it.y + b, 6, Math.PI, 0);
      c.stroke();
    }
  }

  // Lantern
  c.fillStyle = "#ffe9b0";
  c.beginPath();
  c.arc(w.x + 10, w.y + 1, 3.5, 0, Math.PI * 2);
  c.fill();

  // Shots
  for (const sh of w.shots) {
    if (!inView(sh.x, sh.y, 10)) continue;
    if (sh.k === "arrow") {
      const l = Math.hypot(sh.vx, sh.vy) || 1;
      c.strokeStyle = "#c9f0ff";
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(sh.x, sh.y);
      c.lineTo(sh.x - (sh.vx / l) * 12, sh.y - (sh.vy / l) * 12);
      c.stroke();
    } else if (sh.k === "fly") {
      c.fillStyle = "#f4ff7a";
      c.beginPath();
      c.arc(sh.x, sh.y, 3, 0, Math.PI * 2);
      c.fill();
    } else if (sh.k === "kite") {
      c.save();
      c.translate(sh.x, sh.y);
      c.rotate(w.t * 9);
      c.fillStyle = "#ff9ac4";
      c.beginPath();
      c.moveTo(0, -sh.r);
      c.lineTo(sh.r * 0.7, 0);
      c.lineTo(0, sh.r);
      c.lineTo(-sh.r * 0.7, 0);
      c.closePath();
      c.fill();
      c.restore();
    } else {
      c.fillStyle = "#c44dff";
      c.beginPath();
      c.arc(sh.x, sh.y, sh.r, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = "#f0c0ff";
      c.beginPath();
      c.arc(sh.x, sh.y, sh.r * 0.45, 0, Math.PI * 2);
      c.fill();
    }
  }

  // Rings
  for (const r of w.rings) {
    if (r.r <= 0) continue;
    const f = Math.max(0, 1 - r.r / r.max);
    c.globalAlpha = 0.25 + f * 0.6;
    c.strokeStyle = r.k === "bell" ? "#ffe6a8" : r.k === "flare" ? "#ffd77a" : r.k === "wind" ? "#ffffff" : "#ffb36b";
    c.lineWidth = r.k === "bell" ? 4 : r.k === "wind" ? 8 : 3;
    c.beginPath();
    c.arc(r.x, r.y, r.r, 0, Math.PI * 2);
    c.stroke();
  }
  c.globalAlpha = 1;
  for (const f of w.fx) {
    c.globalAlpha = Math.min(1, f.life * 2.5);
    c.fillStyle = f.color;
    c.fillRect(f.x - f.size / 2, f.y - f.size / 2, f.size, f.size);
  }
  c.globalAlpha = 1;

  hud(c, w, S, stick);
}

function hud(c: CanvasRenderingContext2D, w: World, S: Screen, stick: Stick): void {
  c.setTransform(S.dpr, 0, 0, S.dpr, 0, 0);
  const st = statsOf(w);
  // Health bar under the keeper
  const px = S.w / 2;
  const py = S.h / 2 + 16 * S.s;
  c.fillStyle = "rgba(0,0,0,0.6)";
  c.fillRect(px - 17, py, 34, 4);
  c.fillStyle = w.hp / st.maxHp < 0.3 ? "#ff5a5a" : "#7ee08a";
  c.fillRect(px - 17, py, 34 * Math.max(0, w.hp / st.maxHp), 4);

  // Spark bar across the top
  const need = xpNeed(w.level);
  c.fillStyle = "rgba(10,8,26,0.75)";
  c.fillRect(0, 0, S.w, 8);
  c.fillStyle = "#8fe3ff";
  c.fillRect(0, 0, S.w * Math.min(1, w.xp / need), 8);

  c.textBaseline = "middle";
  c.fillStyle = "#fff4e0";
  c.font = "800 13px Nunito, system-ui, sans-serif";
  c.textAlign = "left";
  c.fillText(`Lv ${w.level}`, 10, 22);
  c.textAlign = "right";
  c.fillText(`${shortNum(w.kills)} ✦`, S.w - 10, 22);
  c.textAlign = "center";
  c.font = "700 20px Fraunces, Georgia, serif";
  const t = Math.floor(w.t);
  c.fillText(`${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`, S.w / 2, 24);
  if (w.mode !== "endless" && !w.dawn) {
    c.font = "700 10px Nunito, system-ui, sans-serif";
    c.fillStyle = "rgba(255,244,224,0.7)";
    c.fillText(t < DAWN ? `dawn in ${Math.ceil((DAWN - t) / 60)} min` : "beat the Eclipse", S.w / 2, 40);
  } else if (w.dawn) {
    c.font = "700 10px Nunito, system-ui, sans-serif";
    c.fillStyle = "#ffd77a";
    c.fillText("after dawn", S.w / 2, 40);
  }

  // Slots: weapons then charms
  let x = 10;
  const y = 34;
  for (const wp of WEAPONS) {
    const l = lv(w.weapons, wp.id);
    if (!l) continue;
    slot(c, x, y, wp.color, l, w.awake.includes(wp.id));
    x += 20;
  }
  x = 10;
  for (const ch of CHARMS) {
    const l = lv(w.charms, ch.id);
    if (!l) continue;
    slot(c, x, y + 20, "#c8b8ff", l, false);
    x += 20;
  }

  const boss = bossAlive(w);
  if (boss) {
    const bw = Math.min(S.w - 40, 320);
    const bx = (S.w - bw) / 2;
    const by = S.h - 30;
    c.fillStyle = "rgba(10,8,26,0.8)";
    roundRect(c, bx - 4, by - 16, bw + 8, 26, 6);
    c.fill();
    c.fillStyle = "#c44dff";
    c.fillRect(bx, by, bw * Math.max(0, boss.hp / boss.max), 6);
    c.fillStyle = "#fff4e0";
    c.font = "800 10px Nunito, system-ui, sans-serif";
    c.textAlign = "center";
    c.fillText(ENEMIES[boss.k].name, S.w / 2, by - 7);
  }

  if (stick.on) {
    c.strokeStyle = "rgba(255,244,224,0.35)";
    c.lineWidth = 2;
    c.beginPath();
    c.arc(stick.ox, stick.oy, 44, 0, Math.PI * 2);
    c.stroke();
    c.fillStyle = "rgba(255,244,224,0.45)";
    c.beginPath();
    c.arc(stick.x, stick.y, 18, 0, Math.PI * 2);
    c.fill();
  }
}

function slot(c: CanvasRenderingContext2D, x: number, y: number, col: string, l: number, awake: boolean): void {
  c.fillStyle = awake ? "#ffd36b" : "rgba(10,8,26,0.7)";
  roundRect(c, x, y, 17, 17, 4);
  c.fill();
  c.fillStyle = col;
  c.beginPath();
  c.arc(x + 8.5, y + 7.5, 4.5, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = "#fff4e0";
  c.font = "800 7px Nunito, system-ui, sans-serif";
  c.textAlign = "center";
  c.fillText(String(l), x + 8.5, y + 14);
}
