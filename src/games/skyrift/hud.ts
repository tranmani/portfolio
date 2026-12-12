import { roundRect, shortNum } from "../core/canvas";
import { WEAPONS, biomeOf, isBossSector, type WeaponId } from "./content";
import { comboMul } from "./combat";
import { bossDef } from "./boss";
import { odLength, sectorProgress } from "./sim";
import { contractText, dealProgress, rewardText } from "./contracts";
import type { Fx, World } from "./world";

/**
 * The 2D layer over the 3D view: HP and Shield, the sector or boss bar, score
 * and combo, scrap and weapon levels, the Overdrive button, damage numbers,
 * banners and the red edge when hurt. It has its own transparent canvas that
 * lets every touch through to the game canvas below.
 */

const FONT = "Nunito, system-ui, sans-serif";

interface Num {
  x: number;
  y: number;
  z: number;
  n: number;
  crit: boolean;
  t: number;
}

interface Banner {
  text: string;
  sub: string;
  color: string;
  t: number;
  life: number;
}

const SHORT: Record<WeaponId, string> = { pulse: "PLS", seeker: "MSL", rail: "RAIL", aegis: "ORB", arc: "ARC", flak: "FLK", drones: "DRN" };
const WCOL: Record<WeaponId, string> = { pulse: "#7ef3ff", seeker: "#ffa54a", rail: "#9ff3ff", aegis: "#ffd27a", arc: "#bfe8ff", flak: "#ffe35a", drones: "#c79bff" };

export class Hud {
  readonly canvas: HTMLCanvasElement;
  private c: CanvasRenderingContext2D;
  w = 1;
  h = 1;
  private dpr = 1;
  private nums: Num[] = [];
  private banners: Banner[] = [];
  private hurtT = 0;
  private odFlash = 0;
  private scoreShown = 0;
  /** Shown until the player first moves in a run. */
  hint = "";
  /** A one-off lesson that stays for lessonT seconds, even while the player steers. */
  lesson = "";
  lessonT = 0;
  /** True once the lesson has been on screen; it then is not queued again on this page. */
  taught = false;

  constructor(under: HTMLElement) {
    this.canvas = document.createElement("canvas");
    this.canvas.className = "gx-canvas sr-hud";
    this.canvas.setAttribute("aria-hidden", "true");
    this.canvas.style.pointerEvents = "none";
    under.after(this.canvas);
    this.c = this.canvas.getContext("2d")!;
  }

  resize(w: number, h: number, dpr: number): void {
    this.w = w;
    this.h = h;
    this.dpr = dpr;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
  }

  reset(w: World | null): void {
    this.nums.length = 0;
    this.banners.length = 0;
    this.hurtT = 0;
    this.scoreShown = w?.score ?? 0;
  }

  banner(text: string, sub = "", color = "#ffffff", life = 2): void {
    this.banners = this.banners.filter((b) => b.text !== text);
    this.banners.push({ text, sub, color, t: 0, life });
  }

  fx(f: Fx): void {
    if (f.k === "hit") {
      if (this.nums.length > 60) this.nums.shift();
      this.nums.push({ x: f.x, y: f.y, z: f.z, n: f.n, crit: f.crit, t: 0 });
    } else if (f.k === "hurt" && !f.shield) this.hurtT = 0.5;
    else if (f.k === "od") {
      this.odFlash = 0.6;
      this.banner("OVERDRIVE", "x2 score · bullets wiped", "#ff5fd2", 1.6);
    } else if (f.k === "boss") this.banner("WARNING", f.name, "#ff4f6d", 2.6);
    else if (f.k === "bossDown") this.banner("BOSS DOWN", "", "#ffe2a0", 2.2);
    else if (f.k === "revive") this.banner("SECOND WIND", "Revived with 50% HP", "#5dff8a", 2);
    else if (f.k === "repair") this.banner("EMERGENCY REPAIR", "+40% HP · used for this run", "#5dff8a", 2);
    else if (f.k === "deal") this.banner(f.paid ? "CONTRACT PAID" : f.ok ? "CONTRACT MET" : "CONTRACT LOST", f.paid ?? (f.ok ? "Paid at the gate" : ""), f.ok ? "#5dff8a" : "#ff8a9a", 1.6);
  }

  /** The Overdrive button, in CSS px. */
  odSpot(): { x: number; y: number; r: number } {
    const r = Math.max(30, Math.min(42, Math.min(this.w, this.h) * 0.075));
    return { x: this.w - r - 18, y: this.h - r - 22, r };
  }

  odHit(x: number, y: number): boolean {
    const o = this.odSpot();
    return Math.hypot(x - o.x, y - o.y) < o.r + 14;
  }

  draw(w: World, dt: number, project: (x: number, y: number, z: number) => { x: number; y: number } | null): void {
    const c = this.c;
    const W = this.w;
    const H = this.h;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    c.clearRect(0, 0, W, H);
    c.textBaseline = "middle";
    this.hurtT = Math.max(0, this.hurtT - dt);
    this.odFlash = Math.max(0, this.odFlash - dt);
    this.edges(w);
    this.numbers(dt, project);
    this.topLeft(w);
    this.top(w);
    this.topRight(w, dt);
    this.bottomLeft(w);
    this.overdrive(w);
    this.drawBanners(dt);
    // The lesson waits for the steering hint to clear, then runs its clock.
    if (!this.hint) this.lessonT = Math.max(0, this.lessonT - dt);
    const text = this.hint || (this.lessonT > 0 ? this.lesson : "");
    if (text && text === this.lesson) this.taught = true;
    if (text) {
      c.textAlign = "center";
      let px = Math.min(18, W / 24);
      c.font = `800 ${px}px ${FONT}`;
      // Shrink the hint until it fits a narrow phone with a margin on both sides.
      const wide = c.measureText(text).width;
      if (wide > W * 0.9) c.font = `800 ${(px = (px * W * 0.9) / wide)}px ${FONT}`;
      c.fillStyle = `rgba(255,255,255,${0.65 + 0.3 * Math.sin(performance.now() / 300)})`;
      c.fillText(text, W / 2, H * 0.72);
    }
  }

  private edges(w: World): void {
    const c = this.c;
    const low = w.hp < w.st.maxHp * 0.3 ? 0.25 + 0.15 * Math.sin(performance.now() / 160) : 0;
    const a = Math.max(this.hurtT * 1.1, low);
    if (a > 0.01) {
      const g = c.createRadialGradient(this.w / 2, this.h / 2, Math.min(this.w, this.h) * 0.35, this.w / 2, this.h / 2, Math.hypot(this.w, this.h) * 0.6);
      g.addColorStop(0, "rgba(255,30,50,0)");
      g.addColorStop(1, `rgba(255,30,50,${Math.min(0.7, a)})`);
      c.fillStyle = g;
      c.fillRect(0, 0, this.w, this.h);
    }
    if (w.odT > 0 || this.odFlash > 0) {
      const g = c.createRadialGradient(this.w / 2, this.h / 2, Math.min(this.w, this.h) * 0.4, this.w / 2, this.h / 2, Math.hypot(this.w, this.h) * 0.6);
      g.addColorStop(0, "rgba(255,95,210,0)");
      g.addColorStop(1, `rgba(255,95,210,${0.25 + this.odFlash * 0.5})`);
      c.fillStyle = g;
      c.fillRect(0, 0, this.w, this.h);
    }
  }

  private numbers(dt: number, project: (x: number, y: number, z: number) => { x: number; y: number } | null): void {
    const c = this.c;
    c.textAlign = "center";
    let j = 0;
    for (const n of this.nums) {
      n.t += dt;
      if (n.t > 0.7) continue;
      this.nums[j++] = n;
      const p = project(n.x, n.y, n.z);
      if (!p) continue;
      const k = n.t / 0.7;
      const pop = n.t < 0.08 ? 1.35 - n.t * 4 : 1;
      const size = (n.crit ? 20 : 14) * pop;
      c.globalAlpha = 1 - k * k;
      c.font = `900 ${size}px ${FONT}`;
      const text = n.crit ? `${Math.round(n.n)}!` : String(Math.round(n.n));
      c.lineWidth = 3;
      c.strokeStyle = "rgba(10,6,20,.85)";
      c.strokeText(text, p.x, p.y - 14 - k * 26);
      c.fillStyle = n.crit ? "#ffe35a" : "#ffffff";
      c.fillText(text, p.x, p.y - 14 - k * 26);
    }
    this.nums.length = j;
    c.globalAlpha = 1;
  }

  private bar(x: number, y: number, bw: number, bh: number, f: number, fill: string, back = "rgba(10,6,20,.6)"): void {
    const c = this.c;
    c.fillStyle = back;
    roundRect(c, x, y, bw, bh, bh / 2);
    c.fill();
    if (f > 0) {
      c.fillStyle = fill;
      roundRect(c, x, y, Math.max(bh, bw * Math.min(1, f)), bh, bh / 2);
      c.fill();
    }
  }

  private label(text: string, x: number, y: number, size: number, color = "#fff", align: CanvasTextAlign = "left", weight = 900): void {
    const c = this.c;
    c.textAlign = align;
    c.font = `${weight} ${size}px ${FONT}`;
    c.lineWidth = 3;
    c.strokeStyle = "rgba(10,6,20,.75)";
    c.strokeText(text, x, y);
    c.fillStyle = color;
    c.fillText(text, x, y);
  }

  private topLeft(w: World): void {
    const bw = Math.min(170, this.w * 0.3);
    const x = 12;
    const y = 14;
    const hpF = Math.max(0, w.hp) / w.st.maxHp;
    this.label("HP", x, y + 6, 11, "#ff8a9a");
    this.bar(x + 22, y, bw, 12, hpF, hpF < 0.3 ? "#ff4f4f" : "#5dff8a");
    this.label(`${Math.max(0, Math.ceil(w.hp))}/${w.st.maxHp}`, x + 26, y + 22, 11, "#fff", "left", 800);
    if (w.st.shieldMax > 0) {
      this.bar(x + 22, y + 32, bw * 0.75, 6, w.shield / w.st.shieldMax, "#7ef3ff");
      this.label("SH", x, y + 35, 9, "#7ef3ff");
    }
    if (w.st.armor > 0) this.label(`ARM ${w.st.armor}`, x + 26 + bw * 0.55, y + 22, 10, "#c8c0d8", "left", 800);
  }

  private top(w: World): void {
    const W = this.w;
    const b = w.boss;
    const bw = Math.min(260, W * 0.36);
    const x = W / 2 - bw / 2;
    if (b && b.hp > 0 && b.z < 100) {
      const def = bossDef(b);
      // On narrow screens the side HUD fills the top row, so the boss block moves below it.
      const y0 = W < 480 ? 62 : 14;
      this.label(def.name.toUpperCase(), W / 2, y0, 12, "#ffb3c0", "center");
      this.bar(x, y0 + 10, bw, 10, b.hp / b.max, "#ff4f6d");
      const c = this.c;
      c.fillStyle = "rgba(10,6,20,.8)";
      for (const t of [0.33, 0.66]) c.fillRect(x + bw * t - 1, y0 + 10, 2, 10);
      // Parts as small pips under the bar.
      b.parts.forEach((p, i) => {
        c.fillStyle = p.hp > 0 ? "#ffd27a" : "rgba(255,255,255,.2)";
        c.beginPath();
        c.arc(W / 2 + (i - (b.parts.length - 1) / 2) * 14, y0 + 30, 4, 0, Math.PI * 2);
        c.fill();
      });
      this.deal(w, y0 + 46);
      return;
    }
    const bio = biomeOf(w.sector);
    this.label(`SECTOR ${w.sector}`, W / 2, 14, 13, "#fff", "center");
    this.label(bio.name.toUpperCase(), W / 2, 29, 9, `#${bio.accent.toString(16).padStart(6, "0")}`, "center", 800);
    this.bar(x + bw * 0.15, 38, bw * 0.7, 5, sectorProgress(w), isBossSector(w.sector) ? "#ff4f6d" : "#ffd45a");
    // Narrow screens: the shield bar sits at the left of this row, so the contract drops a little lower.
    this.deal(w, W < 480 ? 64 : 56);
  }

  /** The sector contract and its progress, under the top block. */
  private deal(w: World, y: number): void {
    if (w.phase !== "fly" && w.phase !== "clear") return;
    const W = this.w;
    const s = w.dealSaid;
    const prog = s === "on" ? dealProgress(w) : "";
    const mark = s === "met" ? "✓ " : s === "lost" ? "✗ " : "";
    const color = s === "met" ? "#5dff8a" : s === "lost" ? "#8a8398" : "#ffd45a";
    const size = Math.min(11, W / 34);
    this.label(`${mark}${contractText(w.deal)}${prog ? `  ${prog}` : ""}`, W / 2, y, size, color, "center", 800);
    if (s !== "lost") this.label(rewardText(w.deal, w.sector), W / 2, y + size + 3, size - 1, "#c8c0d8", "center", 700);
  }

  private topRight(w: World, dt: number): void {
    const W = this.w;
    this.scoreShown += (w.score - this.scoreShown) * Math.min(1, dt * 10);
    this.label(shortNum(Math.round(this.scoreShown)), W - 12, 18, 20, "#fff", "right");
    if (w.combo >= 2) {
      const k = Math.max(0, w.comboT / 2.5);
      this.label(`${w.combo} COMBO  x${comboMul(w).toFixed(2)}`, W - 12, 38, 11, w.combo >= 20 ? "#ffe35a" : "#ffd27a", "right");
      this.bar(W - 92, 47, 80, 3, k, "#ffd27a");
    }
  }

  private bottomLeft(w: World): void {
    const H = this.h;
    const c = this.c;
    this.label(`◆ ${w.scrap}`, 14, H - 66, 14, "#ffd45a");
    let x = 12;
    const y = H - 44;
    for (const d of WEAPONS) {
      const lv = w.weapons[d.id] ?? 0;
      if (!lv) continue;
      const evo = w.evo.includes(d.id);
      c.fillStyle = "rgba(10,6,20,.6)";
      roundRect(c, x, y, 44, 30, 7);
      c.fill();
      if (evo) {
        c.strokeStyle = "#ffd27a";
        c.lineWidth = 2;
        c.stroke();
      }
      this.label(SHORT[d.id], x + 22, y + 11, 10, WCOL[d.id], "center");
      for (let i = 0; i < 5; i++) {
        c.fillStyle = i < lv ? (evo ? "#ffd27a" : WCOL[d.id]) : "rgba(255,255,255,.18)";
        c.fillRect(x + 6 + i * 7, y + 21, 5, 4);
      }
      x += 48;
    }
  }

  private overdrive(w: World): void {
    const c = this.c;
    const o = this.odSpot();
    const full = w.od >= 100 && w.odT <= 0;
    const t = performance.now() / 1000;
    c.fillStyle = "rgba(10,6,20,.55)";
    c.beginPath();
    c.arc(o.x, o.y, o.r, 0, Math.PI * 2);
    c.fill();
    const f = w.odT > 0 ? w.odT / odLength(w) : w.od / 100;
    c.strokeStyle = full ? `hsl(${(t * 200) % 360} 100% 70%)` : "#ff5fd2";
    c.lineWidth = 5;
    c.beginPath();
    c.arc(o.x, o.y, o.r - 4, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, f));
    c.stroke();
    if (full) {
      c.strokeStyle = `rgba(255,95,210,${0.4 + 0.4 * Math.sin(t * 8)})`;
      c.lineWidth = 2;
      c.beginPath();
      c.arc(o.x, o.y, o.r + 4 + 3 * Math.sin(t * 8), 0, Math.PI * 2);
      c.stroke();
    }
    this.label("OD", o.x, o.y - 3, full ? 17 : 14, full ? "#fff" : "#ffb3ea", "center");
    this.label(w.odT > 0 ? "ON" : `${Math.floor(w.od)}%`, o.x, o.y + 13, 9, "#ffb3ea", "center", 800);
  }

  private drawBanners(dt: number): void {
    const W = this.w;
    const H = this.h;
    this.banners = this.banners.filter((b) => (b.t += dt) < b.life);
    let y = H * 0.36;
    for (const b of this.banners) {
      const inT = Math.min(1, b.t / 0.18);
      const out = Math.min(1, (b.life - b.t) / 0.3);
      this.c.globalAlpha = Math.min(inT, out);
      const size = Math.min(40, W / 11) * (1.4 - 0.4 * inT);
      this.label(b.text, W / 2, y, size, b.color, "center");
      if (b.sub) this.label(b.sub, W / 2, y + size * 0.8, Math.min(15, W / 26), "#fff", "center", 800);
      y += size * 1.7;
    }
    this.c.globalAlpha = 1;
  }
}
