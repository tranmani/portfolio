/**
 * Item illustrations for Rollbound: one small drawing per relic and potion,
 * painted in a 100-unit box with the game's thick ink outline. Drawn in code
 * so they stay sharp at any screen density and cost no download. Each picture
 * is cached as a canvas per pixel size, so the HUD only blits it.
 */
import { roundRect } from "../core/canvas";
import { CHARMS, POTIONS } from "./content";
import { INK } from "./foes";

type C = CanvasRenderingContext2D;
type Paint = (c: C) => void;

const TAU = Math.PI * 2;

function fs(c: C, fill: string, lw = 4): void {
  c.fillStyle = fill;
  c.fill();
  c.lineWidth = lw;
  c.strokeStyle = INK;
  c.stroke();
}

function circle(c: C, x: number, y: number, r: number): void {
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
}

const rrect = roundRect;

function shine(c: C, x: number, y: number, w: number, h: number): void {
  c.fillStyle = "rgba(255,255,255,0.45)";
  c.beginPath();
  c.ellipse(x, y, w, h, -0.5, 0, TAU);
  c.fill();
}

function pips(c: C, cx: number, cy: number, n: number, d: number, r: number, color = INK): void {
  const at: Record<number, [number, number][]> = {
    1: [[0, 0]],
    2: [[-1, -1], [1, 1]],
    3: [[-1, -1], [0, 0], [1, 1]],
    4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
    5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]],
    6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]],
  };
  c.fillStyle = color;
  for (const [px, py] of at[n] ?? []) {
    circle(c, cx + px * d, cy + py * d, r);
    c.fill();
  }
}

function die(c: C, n: number, face: string, ink = INK, tilt = -0.18): void {
  c.save();
  c.translate(50, 52);
  c.rotate(tilt);
  rrect(c, -30, -30, 60, 60, 13);
  fs(c, face);
  shine(c, -14, -18, 10, 4);
  pips(c, 0, 0, n, 15, 6, ink);
  c.restore();
}

function spark(c: C, x: number, y: number, r: number, color = "#fff6c8"): void {
  c.fillStyle = color;
  c.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    const k = i % 2 ? r * 0.35 : r;
    c.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k);
  }
  c.closePath();
  c.fill();
}

function heart(c: C, x: number, y: number, s: number): void {
  c.beginPath();
  c.moveTo(x, y + s * 0.85);
  c.bezierCurveTo(x - s * 1.3, y - s * 0.1, x - s * 0.6, y - s * 1.05, x, y - s * 0.35);
  c.bezierCurveTo(x + s * 0.6, y - s * 1.05, x + s * 1.3, y - s * 0.1, x, y + s * 0.85);
  c.closePath();
}

function flame(c: C, x: number, y: number, s: number, outer: string, inner: string): void {
  c.beginPath();
  c.moveTo(x, y - s);
  c.bezierCurveTo(x + s * 0.9, y - s * 0.2, x + s * 0.7, y + s * 0.8, x, y + s * 0.8);
  c.bezierCurveTo(x - s * 0.7, y + s * 0.8, x - s * 0.9, y - s * 0.2, x, y - s);
  fs(c, outer, 3.5);
  c.beginPath();
  c.moveTo(x, y - s * 0.3);
  c.bezierCurveTo(x + s * 0.45, y + s * 0.15, x + s * 0.35, y + s * 0.65, x, y + s * 0.65);
  c.bezierCurveTo(x - s * 0.35, y + s * 0.65, x - s * 0.45, y + s * 0.15, x, y - s * 0.3);
  c.fillStyle = inner;
  c.fill();
}

function shield(c: C, x: number, y: number, w: number, h: number, fill: string): void {
  c.beginPath();
  c.moveTo(x - w / 2, y - h / 2);
  c.lineTo(x + w / 2, y - h / 2);
  c.lineTo(x + w / 2, y);
  c.quadraticCurveTo(x + w / 2, y + h * 0.35, x, y + h / 2);
  c.quadraticCurveTo(x - w / 2, y + h * 0.35, x - w / 2, y);
  c.closePath();
  fs(c, fill);
}

function coinAt(c: C, x: number, y: number, r: number): void {
  circle(c, x, y, r);
  fs(c, "#f4c542", 3.5);
  circle(c, x, y, r * 0.62);
  c.strokeStyle = "#b8860b";
  c.lineWidth = 2.5;
  c.stroke();
}

const CHARM_ART: Record<string, Paint> = {
  whet(c) {
    c.save();
    c.translate(50, 54);
    c.rotate(-0.5);
    rrect(c, -34, -11, 68, 22, 8);
    fs(c, "#8d97a6");
    c.fillStyle = "#b9c2cf";
    c.fillRect(-30, -8, 60, 6);
    c.restore();
    c.beginPath();
    c.moveTo(18, 30);
    c.lineTo(46, 18);
    c.lineWidth = 6;
    c.strokeStyle = INK;
    c.stroke();
    c.lineWidth = 3;
    c.strokeStyle = "#e9edf2";
    c.stroke();
    spark(c, 66, 22, 10);
    spark(c, 80, 36, 6);
  },
  spare(c) {
    c.beginPath();
    c.moveTo(30, 86);
    c.lineTo(28, 50);
    for (const [x, top] of [[32, 18], [46, 12], [60, 16], [72, 26]] as const) {
      c.lineTo(x - 6, 46);
      c.lineTo(x - 6, top + 6);
      c.quadraticCurveTo(x, top - 4, x + 6, top + 6);
      c.lineTo(x + 6, 46);
    }
    c.lineTo(80, 50);
    c.quadraticCurveTo(86, 40, 92, 46);
    c.lineTo(76, 72);
    c.lineTo(72, 86);
    c.closePath();
    fs(c, "#5aa8e6");
    c.fillStyle = "#2f6fa8";
    c.fillRect(30, 76, 42, 10);
    shine(c, 44, 30, 4, 10);
  },
  sixth(c) {
    die(c, 6, "#f4c542", "#7a5600", 0.15);
    spark(c, 82, 20, 11);
    spark(c, 18, 82, 7);
  },
  fang(c) {
    c.beginPath();
    c.moveTo(26, 18);
    c.quadraticCurveTo(50, 10, 74, 18);
    c.quadraticCurveTo(66, 44, 52, 84);
    c.quadraticCurveTo(46, 60, 26, 18);
    fs(c, "#fbf3e2");
    shine(c, 40, 30, 5, 10);
    c.beginPath();
    c.moveTo(52, 84);
    c.quadraticCurveTo(62, 90, 56, 96);
    c.quadraticCurveTo(48, 92, 52, 84);
    c.fillStyle = "#c8203a";
    c.fill();
    circle(c, 68, 70, 5);
    c.fill();
  },
  thorns(c) {
    c.beginPath();
    c.moveTo(24, 26);
    c.lineTo(40, 18);
    c.quadraticCurveTo(50, 28, 60, 18);
    c.lineTo(76, 26);
    c.lineTo(80, 84);
    c.lineTo(20, 84);
    c.closePath();
    fs(c, "#6b8f3a");
    c.strokeStyle = "rgba(0,0,0,0.25)";
    c.lineWidth = 2;
    for (let y = 36; y < 84; y += 10) {
      c.beginPath();
      c.moveTo(24, y);
      c.lineTo(76, y);
      c.stroke();
    }
    c.fillStyle = "#e8e2c8";
    c.strokeStyle = INK;
    c.lineWidth = 2.5;
    for (const [x, y, d] of [[20, 44, -1], [80, 44, 1], [20, 68, -1], [80, 68, 1], [50, 52, 0]] as const) {
      c.beginPath();
      if (d === 0) {
        c.moveTo(44, y + 8);
        c.lineTo(50, y - 8);
        c.lineTo(56, y + 8);
      } else {
        c.moveTo(x, y - 6);
        c.lineTo(x + d * 14, y);
        c.lineTo(x, y + 6);
      }
      c.closePath();
      c.fill();
      c.stroke();
    }
  },
  bulwark(c) {
    shield(c, 50, 50, 64, 76, "#3d6fa8");
    c.beginPath();
    c.moveTo(50, 16);
    c.lineTo(50, 86);
    c.moveTo(20, 40);
    c.lineTo(80, 40);
    c.lineWidth = 6;
    c.strokeStyle = "#f2c35c";
    c.stroke();
    shine(c, 34, 26, 6, 4);
  },
  piggy(c) {
    c.beginPath();
    c.ellipse(50, 58, 34, 26, 0, 0, TAU);
    fs(c, "#f08fb8");
    for (const x of [30, 64]) {
      rrect(c, x, 76, 10, 12, 3);
      fs(c, "#d86f9c", 3);
    }
    c.beginPath();
    c.moveTo(28, 40);
    c.lineTo(30, 22);
    c.lineTo(42, 34);
    fs(c, "#f08fb8", 3.5);
    c.beginPath();
    c.ellipse(82, 60, 8, 10, 0, 0, TAU);
    fs(c, "#f7b3d0", 3.5);
    circle(c, 66, 50, 3.5);
    c.fillStyle = INK;
    c.fill();
    rrect(c, 40, 34, 20, 5, 2);
    c.fill();
    coinAt(c, 50, 20, 11);
  },
  ember(c) {
    heart(c, 50, 56, 30);
    fs(c, "#c8303e");
    shine(c, 36, 42, 6, 5);
    flame(c, 50, 28, 18, "#f07a3c", "#ffd75a");
  },
  glass(c) {
    c.save();
    c.translate(50, 54);
    c.rotate(-0.45);
    rrect(c, -36, -13, 60, 26, 10);
    fs(c, "rgba(159,227,240,0.85)");
    rrect(c, 22, -17, 14, 34, 4);
    fs(c, "#6fc3dc");
    c.beginPath();
    c.moveTo(-20, -12);
    c.lineTo(-10, 2);
    c.lineTo(-16, 12);
    c.moveTo(-10, 2);
    c.lineTo(4, -4);
    c.strokeStyle = "#fff";
    c.lineWidth = 2.5;
    c.stroke();
    c.restore();
    circle(c, 30, 82, 8);
    fs(c, "#7a5a3a");
    circle(c, 70, 82, 8);
    fs(c, "#7a5a3a");
    spark(c, 84, 22, 9, "#e6fbff");
  },
  loaded(c) {
    die(c, 6, "#fbf3e2", INK, -0.25);
    rrect(c, 58, 64, 30, 22, 5);
    fs(c, "#6d6875");
    c.fillStyle = "#fff";
    c.font = "900 14px Nunito, system-ui, sans-serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText("+3", 73, 76);
  },
  odd(c) {
    die(c, 3, "#c58cf0", "#4a1d70", -0.12);
    spark(c, 80, 20, 8);
  },
  even(c) {
    die(c, 4, "#7d7bf0", "#20206a", 0.12);
    spark(c, 20, 20, 8);
  },
  twins(c) {
    for (const [x, col] of [[36, "#f2c35c"], [64, "#e9b53c"]] as const) {
      circle(c, x, 52, 22);
      c.lineWidth = 14;
      c.strokeStyle = INK;
      c.stroke();
      c.lineWidth = 8;
      c.strokeStyle = col;
      c.stroke();
    }
    spark(c, 50, 24, 9);
  },
  edge(c) {
    c.save();
    c.translate(50, 56);
    c.rotate(-0.5);
    rrect(c, -40, -10, 80, 20, 4);
    fs(c, "#8fd18b");
    c.strokeStyle = INK;
    c.lineWidth = 2;
    for (let x = -32; x <= 32; x += 8) {
      c.beginPath();
      c.moveTo(x, -10);
      c.lineTo(x, x % 16 === 0 ? 0 : -4);
      c.stroke();
    }
    c.restore();
    c.beginPath();
    c.moveTo(70, 14);
    c.lineTo(88, 14);
    c.lineTo(88, 32);
    c.moveTo(88, 14);
    c.lineTo(64, 38);
    c.lineWidth = 5;
    c.strokeStyle = "#2f7a3a";
    c.stroke();
  },
  eye(c) {
    c.beginPath();
    c.moveTo(50, 12);
    c.lineTo(88, 82);
    c.lineTo(12, 82);
    c.closePath();
    fs(c, "#6fc3dc");
    c.beginPath();
    c.moveTo(28, 60);
    c.quadraticCurveTo(50, 36, 72, 60);
    c.quadraticCurveTo(50, 80, 28, 60);
    fs(c, "#fffaf0", 3);
    circle(c, 50, 60, 9);
    fs(c, "#3a4a9a", 2.5);
    circle(c, 50, 60, 4);
    c.fillStyle = INK;
    c.fill();
  },
  under(c) {
    for (const x of [24, 76]) {
      c.beginPath();
      c.ellipse(x, 44, 11, 22, x < 50 ? 0.4 : -0.4, 0, TAU);
      fs(c, "#7a5a3a");
    }
    c.beginPath();
    c.ellipse(50, 54, 28, 30, 0, 0, TAU);
    fs(c, "#a07a5a");
    c.beginPath();
    c.ellipse(50, 68, 15, 12, 0, 0, TAU);
    fs(c, "#e8d2b0", 3);
    circle(c, 50, 62, 5);
    c.fillStyle = INK;
    c.fill();
    for (const x of [39, 61]) {
      circle(c, x, 46, 4);
      c.fill();
    }
  },
  tower(c) {
    rrect(c, 24, 14, 52, 74, 8);
    fs(c, "#5aa8e6");
    rrect(c, 32, 22, 36, 58, 4);
    c.strokeStyle = "#2f6fa8";
    c.lineWidth = 3;
    c.stroke();
    c.fillStyle = "#f2c35c";
    for (const [x, y] of [[30, 20], [70, 20], [30, 82], [70, 82]] as const) {
      circle(c, x, y, 3.5);
      c.fill();
    }
    shine(c, 38, 30, 4, 9);
    c.font = "900 22px Nunito, system-ui, sans-serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillStyle = "#fff";
    c.fillText("+3", 50, 52);
  },
  coin(c) {
    coinAt(c, 50, 54, 34);
    c.fillStyle = "#4f9a3a";
    c.strokeStyle = INK;
    c.lineWidth = 2.5;
    for (const [dx, dy] of [[-8, -8], [8, -8], [-8, 8], [8, 8]] as const) {
      circle(c, 50 + dx, 54 + dy, 9);
      c.fill();
      c.stroke();
    }
    shine(c, 34, 36, 7, 4);
  },
  stand(c) {
    c.beginPath();
    c.moveTo(30, 90);
    c.lineTo(30, 12);
    c.lineWidth = 7;
    c.strokeStyle = INK;
    c.stroke();
    c.lineWidth = 3.5;
    c.strokeStyle = "#a07a5a";
    c.stroke();
    c.beginPath();
    c.moveTo(32, 16);
    c.lineTo(84, 22);
    c.lineTo(70, 36);
    c.lineTo(84, 50);
    c.lineTo(32, 48);
    c.closePath();
    fs(c, "#e0505a");
    c.beginPath();
    c.moveTo(48, 22);
    c.lineTo(42, 34);
    c.lineTo(52, 34);
    c.lineTo(46, 44);
    c.strokeStyle = "#fff";
    c.lineWidth = 3;
    c.stroke();
    rrect(c, 16, 84, 32, 8, 3);
    fs(c, "#6d6875", 3);
  },
  gambit(c) {
    c.beginPath();
    c.moveTo(28, 86);
    c.lineTo(72, 86);
    c.lineTo(66, 70);
    c.quadraticCurveTo(76, 44, 64, 24);
    c.lineTo(58, 12);
    c.lineTo(52, 20);
    c.quadraticCurveTo(30, 24, 24, 50);
    c.lineTo(34, 56);
    c.lineTo(48, 48);
    c.quadraticCurveTo(36, 62, 34, 70);
    c.closePath();
    fs(c, "#f0a24b");
    circle(c, 50, 32, 3.5);
    c.fillStyle = INK;
    c.fill();
    rrect(c, 22, 82, 56, 10, 4);
    fs(c, "#c97a2a", 3);
    spark(c, 82, 20, 8);
  },
  patience(c) {
    c.beginPath();
    c.ellipse(50, 56, 36, 28, 0, Math.PI, 0);
    c.lineTo(86, 66);
    c.lineTo(14, 66);
    c.closePath();
    fs(c, "#5fb58a");
    c.strokeStyle = "#2f7a54";
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(38, 66);
    c.lineTo(42, 44);
    c.lineTo(58, 44);
    c.lineTo(62, 66);
    c.moveTo(42, 44);
    c.lineTo(32, 34);
    c.moveTo(58, 44);
    c.lineTo(68, 34);
    c.stroke();
    circle(c, 88, 60, 9);
    fs(c, "#8fd18b", 3);
    circle(c, 90, 58, 2.5);
    c.fillStyle = INK;
    c.fill();
    for (const x of [26, 70]) {
      rrect(c, x, 64, 10, 14, 4);
      fs(c, "#8fd18b", 3);
    }
  },
  berserk(c) {
    for (const d of [-1, 1]) {
      c.beginPath();
      c.moveTo(50 + d * 22, 46);
      c.quadraticCurveTo(50 + d * 46, 36, 50 + d * 40, 10);
      c.quadraticCurveTo(50 + d * 32, 30, 50 + d * 14, 34);
      c.closePath();
      fs(c, "#f3e7c9", 3.5);
    }
    c.beginPath();
    c.arc(50, 58, 30, Math.PI, 0);
    c.lineTo(80, 76);
    c.lineTo(20, 76);
    c.closePath();
    fs(c, "#8d97a6");
    rrect(c, 46, 50, 8, 30, 3);
    fs(c, "#6d6875", 3);
    rrect(c, 16, 72, 68, 12, 5);
    fs(c, "#b0304a");
    shine(c, 36, 44, 6, 4);
  },
  frost(c) {
    c.strokeStyle = INK;
    c.lineCap = "round";
    for (const w of [11, 6]) {
      c.lineWidth = w;
      c.strokeStyle = w > 6 ? INK : "#bff0fa";
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI;
        c.beginPath();
        c.moveTo(50 - Math.cos(a) * 36, 52 - Math.sin(a) * 36);
        c.lineTo(50 + Math.cos(a) * 36, 52 + Math.sin(a) * 36);
        c.stroke();
      }
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU;
        const bx = 50 + Math.cos(a) * 24;
        const by = 52 + Math.sin(a) * 24;
        c.beginPath();
        c.moveTo(bx + Math.cos(a + 0.9) * 10, by + Math.sin(a + 0.9) * 10);
        c.lineTo(bx, by);
        c.lineTo(bx + Math.cos(a - 0.9) * 10, by + Math.sin(a - 0.9) * 10);
        c.stroke();
      }
    }
    c.lineCap = "butt";
  },
  midas(c) {
    c.beginPath();
    c.moveTo(16, 70);
    c.lineTo(12, 28);
    c.lineTo(32, 46);
    c.lineTo(50, 18);
    c.lineTo(68, 46);
    c.lineTo(88, 28);
    c.lineTo(84, 70);
    c.closePath();
    fs(c, "#e9b53c");
    rrect(c, 14, 68, 72, 16, 4);
    fs(c, "#c99a24");
    for (const [x, col] of [[30, "#ef5b6b"], [50, "#5aa8e6"], [70, "#6cc070"]] as const) {
      circle(c, x, 76, 4.5);
      c.fillStyle = col;
      c.fill();
    }
    shine(c, 34, 44, 5, 8);
  },
  echo(c) {
    c.beginPath();
    c.moveTo(50, 14);
    c.quadraticCurveTo(28, 16, 28, 44);
    c.lineTo(22, 70);
    c.lineTo(78, 70);
    c.lineTo(72, 44);
    c.quadraticCurveTo(72, 16, 50, 14);
    fs(c, "#c58cf0");
    circle(c, 50, 78, 7);
    fs(c, "#8a5ab8", 3);
    shine(c, 40, 32, 4, 9);
    c.strokeStyle = "#e6c8ff";
    c.lineWidth = 4;
    for (const r of [10, 18]) {
      c.beginPath();
      c.arc(80, 40, r, -0.8, 0.8);
      c.stroke();
      c.beginPath();
      c.arc(20, 40, r, Math.PI - 0.8, Math.PI + 0.8);
      c.stroke();
    }
  },
  hunter(c) {
    // A target with an arrow through the bullseye.
    circle(c, 50, 52, 34);
    fs(c, "#fbf3e0");
    circle(c, 50, 52, 23);
    fs(c, "#d0603a", 3);
    circle(c, 50, 52, 12);
    fs(c, "#fbf3e0", 3);
    circle(c, 50, 52, 5);
    fs(c, "#d0603a", 2.5);
    c.strokeStyle = INK;
    c.lineWidth = 6;
    c.lineCap = "round";
    c.beginPath();
    c.moveTo(50, 52);
    c.lineTo(88, 14);
    c.stroke();
    c.strokeStyle = "#8a5a2e";
    c.lineWidth = 3;
    c.stroke();
    c.beginPath();
    c.moveTo(80, 14);
    c.lineTo(90, 12);
    c.lineTo(88, 22);
    c.closePath();
    fs(c, "#e6dcc4", 2.5);
  },
  snake(c) {
    // Snake eyes: two dice, each showing a single red pip.
    for (const [x, y, t] of [[30, 56, -0.22], [70, 48, 0.18]] as const) {
      c.save();
      c.translate(x, y);
      c.rotate(t);
      rrect(c, -22, -22, 44, 44, 10);
      fs(c, "#8fd07a");
      shine(c, -10, -13, 7, 3);
      circle(c, 0, 0, 8);
      fs(c, "#d23a3a", 2.5);
      c.restore();
    }
  },
  ledger(c) {
    // A bound book of bounties with a gold coin on its cover.
    rrect(c, 22, 18, 56, 70, 6);
    fs(c, "#7a4a2a");
    rrect(c, 22, 18, 10, 70, 4);
    fs(c, "#5a3418", 3);
    c.strokeStyle = "#c9a24a";
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(38, 30);
    c.lineTo(70, 30);
    c.moveTo(38, 76);
    c.lineTo(70, 76);
    c.stroke();
    coinAt(c, 55, 53, 14);
    spark(c, 78, 20, 7);
  },
};

function bottle(c: C, body: Paint, liquid: string): void {
  body(c);
  c.save();
  c.clip();
  c.fillStyle = liquid;
  c.fillRect(0, 50, 100, 50);
  c.fillStyle = "rgba(255,255,255,0.25)";
  c.fillRect(0, 50, 100, 5);
  c.restore();
  body(c);
  c.lineWidth = 4;
  c.strokeStyle = INK;
  c.stroke();
}

function cork(c: C, x: number, y: number, w: number): void {
  rrect(c, x - w / 2, y, w, 14, 3);
  fs(c, "#b08654", 3.5);
}

const POTION_ART: Record<string, Paint> = {
  heal(c) {
    bottle(c, (k) => {
      k.beginPath();
      k.moveTo(42, 22);
      k.lineTo(42, 38);
      k.arc(50, 64, 28, -Math.PI / 2 - 0.3, Math.PI * 1.5 + 0.3);
      k.lineTo(58, 22);
      k.closePath();
    }, "#6cc070");
    cork(c, 50, 10, 20);
    c.fillStyle = "#fff";
    c.fillRect(46, 56, 8, 22);
    c.fillRect(39, 63, 22, 8);
    shine(c, 36, 54, 4, 8);
  },
  sharp(c) {
    bottle(c, (k) => {
      k.beginPath();
      k.moveTo(44, 20);
      k.lineTo(44, 34);
      k.lineTo(32, 48);
      k.lineTo(32, 88);
      k.lineTo(68, 88);
      k.lineTo(68, 48);
      k.lineTo(56, 34);
      k.lineTo(56, 20);
      k.closePath();
    }, "#ef5b6b");
    cork(c, 50, 8, 18);
    c.beginPath();
    c.moveTo(50, 54);
    c.quadraticCurveTo(60, 68, 50, 78);
    c.quadraticCurveTo(40, 68, 50, 54);
    c.fillStyle = "#fff";
    c.fill();
    shine(c, 38, 60, 3, 10);
  },
  sand(c) {
    rrect(c, 22, 10, 56, 10, 4);
    fs(c, "#a07a5a", 3.5);
    rrect(c, 22, 80, 56, 10, 4);
    fs(c, "#a07a5a", 3.5);
    c.beginPath();
    c.moveTo(30, 20);
    c.lineTo(70, 20);
    c.quadraticCurveTo(70, 42, 54, 50);
    c.quadraticCurveTo(70, 58, 70, 80);
    c.lineTo(30, 80);
    c.quadraticCurveTo(30, 58, 46, 50);
    c.quadraticCurveTo(30, 42, 30, 20);
    fs(c, "rgba(220,240,255,0.7)");
    c.beginPath();
    c.moveTo(38, 32);
    c.lineTo(62, 32);
    c.lineTo(50, 48);
    c.closePath();
    c.moveTo(34, 78);
    c.quadraticCurveTo(50, 60, 66, 78);
    c.closePath();
    c.fillStyle = "#f2c35c";
    c.fill();
    c.fillRect(49, 48, 2, 22);
  },
  flask(c) {
    bottle(c, (k) => {
      k.beginPath();
      k.moveTo(42, 26);
      k.lineTo(42, 44);
      k.lineTo(22, 84);
      k.lineTo(78, 84);
      k.lineTo(58, 44);
      k.lineTo(58, 26);
      k.closePath();
    }, "#f07a3c");
    cork(c, 50, 14, 20);
    flame(c, 50, 8, 9, "#f07a3c", "#ffd75a");
    shine(c, 36, 66, 3, 8);
  },
  iron(c) {
    bottle(c, (k) => {
      k.beginPath();
      k.moveTo(42, 22);
      k.lineTo(42, 32);
      k.lineTo(26, 36);
      k.lineTo(26, 88);
      k.lineTo(74, 88);
      k.lineTo(74, 36);
      k.lineTo(58, 32);
      k.lineTo(58, 22);
      k.closePath();
    }, "#5aa8e6");
    cork(c, 50, 10, 20);
    shield(c, 50, 64, 26, 30, "#d8e4f0");
  },
};

/** Card back for an item: dark felt for common, a gold-rimmed plate for rare. */
export function paintTile(c: C, s: number, rare: boolean, empty = false): void {
  const r = s * 0.2;
  const g = c.createLinearGradient(0, 0, 0, s);
  g.addColorStop(0, empty ? "rgba(255,255,255,0.06)" : rare ? "#4a3470" : "#2e4a3e");
  g.addColorStop(1, empty ? "rgba(255,255,255,0.02)" : rare ? "#2a1c44" : "#1c2e26");
  roundRect(c, s * 0.04, s * 0.04, s * 0.92, s * 0.92, r);
  c.fillStyle = g;
  c.fill();
  c.lineWidth = Math.max(1.5, s * 0.05);
  c.strokeStyle = empty ? "rgba(255,255,255,0.18)" : rare ? "#ffd75a" : "#0f1a15";
  c.stroke();
}

export type ItemKind = "charm" | "potion";

export const isRare = (kind: ItemKind, id: string): boolean => kind === "charm" && !!CHARMS.find((x) => x.id === id)?.rare;

/** Paints one item at (x, y) in an s-pixel box: the illustration, or a lettered token if none exists. */
export function paintItem(c: C, kind: ItemKind, id: string, x: number, y: number, s: number, tile = false): void {
  c.save();
  c.translate(x, y);
  if (tile) paintTile(c, s, isRare(kind, id));
  const art = (kind === "charm" ? CHARM_ART : POTION_ART)[id];
  const inset = tile ? 0.14 : 0;
  c.translate(s * inset, s * inset);
  c.scale((s * (1 - inset * 2)) / 100, (s * (1 - inset * 2)) / 100);
  c.lineJoin = "round";
  if (art) art(c);
  else {
    const item = kind === "charm" ? CHARMS.find((x) => x.id === id) : POTIONS.find((x) => x.id === id);
    circle(c, 50, 50, 40);
    fs(c, item?.color ?? "#999");
  }
  c.restore();
}

const cache = new Map<string, HTMLCanvasElement>();

/** A cached canvas of the item at a given CSS size, drawn at the screen's pixel density. */
export function itemCanvas(kind: ItemKind, id: string, css: number, tile = false): HTMLCanvasElement {
  const dpr = Math.min(3, typeof devicePixelRatio === "number" ? devicePixelRatio : 1);
  const px = Math.max(8, Math.round(css * dpr));
  const key = `${kind}:${id}:${px}:${tile ? 1 : 0}`;
  let cv = cache.get(key);
  if (!cv) {
    cv = document.createElement("canvas");
    cv.width = cv.height = px;
    const c = cv.getContext("2d");
    if (c) paintItem(c, kind, id, 0, 0, px, tile);
    if (cache.size > 160) cache.clear();
    cache.set(key, cv);
  }
  return cv;
}

/** A PNG data address of the item for HTML panels. */
export function itemUrl(kind: ItemKind, id: string, css = 64, tile = true): string {
  return itemCanvas(kind, id, css, tile).toDataURL("image/png");
}

/** Ids with a drawn illustration, so tests can check every item has one. */
export const ART_IDS = { charm: Object.keys(CHARM_ART), potion: Object.keys(POTION_ART) };
