/**
 * Small pictures for cards, Wonders and gardeners, drawn in code and cached as
 * data URLs, so the game ships no image files for them.
 */
import { roundRect } from "../core/canvas";
import { biomeDef, cardDef, gardenerDef, type BiomeId, type CardId, type GardenerId, type WonderId } from "./content";

const cache = new Map<string, string>();

function icon(key: string, paint: (c: CanvasRenderingContext2D, s: number) => void): string {
  const got = cache.get(key);
  if (got) return got;
  const s = 96;
  const cv = document.createElement("canvas");
  cv.width = cv.height = s;
  const c = cv.getContext("2d");
  if (!c) return "";
  paint(c, s);
  const url = cv.toDataURL("image/png");
  cache.set(key, url);
  return url;
}

/** One glyph per card, drawn in white over the card colour. */
function glyph(c: CanvasRenderingContext2D, id: CardId, s: number): void {
  const m = s / 2;
  c.fillStyle = "#fff";
  c.strokeStyle = "#fff";
  c.lineWidth = s * 0.06;
  c.lineCap = "round";
  const dot = (x: number, y: number, r: number) => {
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
  };
  const blade = (x: number, h: number, lean: number) => {
    c.beginPath();
    c.moveTo(x - s * 0.04, m + s * 0.2);
    c.quadraticCurveTo(x, m, x + lean, m + s * 0.2 - h);
    c.quadraticCurveTo(x + s * 0.02, m, x + s * 0.04, m + s * 0.2);
    c.fill();
  };
  switch (id) {
    case "lichen":
      dot(m - s * 0.12, m + s * 0.04, s * 0.11);
      dot(m + s * 0.12, m - s * 0.06, s * 0.08);
      dot(m + s * 0.08, m + s * 0.15, s * 0.06);
      break;
    case "algae":
      for (let i = 0; i < 3; i++) dot(m + (i - 1) * s * 0.18, m + ((i % 2) - 0.5) * s * 0.12, s * 0.08);
      break;
    case "dunegrass":
      blade(m - s * 0.12, s * 0.34, -s * 0.08);
      blade(m, s * 0.42, s * 0.02);
      blade(m + s * 0.12, s * 0.32, s * 0.1);
      break;
    case "moss":
      c.beginPath();
      c.arc(m, m + s * 0.14, s * 0.24, Math.PI, 0);
      c.fill();
      break;
    case "kelp":
      for (let i = -1; i <= 1; i++) {
        c.beginPath();
        c.moveTo(m + i * s * 0.14, m + s * 0.26);
        c.bezierCurveTo(m + i * s * 0.14 + s * 0.1, m, m + i * s * 0.14 - s * 0.1, m - s * 0.1, m + i * s * 0.14, m - s * 0.26);
        c.stroke();
      }
      break;
    case "meadow":
      for (let i = -2; i <= 2; i++) blade(m + i * s * 0.1, s * (0.2 + (i % 2 ? 0.06 : 0.12)), i * s * 0.02);
      break;
    case "tree":
      c.fillRect(m - s * 0.04, m + s * 0.08, s * 0.08, s * 0.2);
      c.beginPath();
      c.moveTo(m, m - s * 0.3);
      c.lineTo(m + s * 0.22, m + s * 0.1);
      c.lineTo(m - s * 0.22, m + s * 0.1);
      c.fill();
      break;
    case "blossom":
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        dot(m + Math.cos(a) * s * 0.14, m + Math.sin(a) * s * 0.14, s * 0.1);
      }
      c.fillStyle = "#ffe08a";
      dot(m, m, s * 0.07);
      break;
    case "coral":
      c.beginPath();
      c.moveTo(m, m + s * 0.28);
      c.lineTo(m, m - s * 0.05);
      c.moveTo(m, m + s * 0.08);
      c.lineTo(m - s * 0.18, m - s * 0.18);
      c.moveTo(m, m);
      c.lineTo(m + s * 0.2, m - s * 0.22);
      c.moveTo(m, m - s * 0.05);
      c.lineTo(m + s * 0.02, m - s * 0.28);
      c.stroke();
      break;
    case "cactus":
      c.fillRect(m - s * 0.06, m - s * 0.26, s * 0.12, s * 0.52);
      c.fillRect(m - s * 0.22, m - s * 0.06, s * 0.16, s * 0.08);
      c.fillRect(m - s * 0.22, m - s * 0.18, s * 0.08, s * 0.14);
      c.fillRect(m + s * 0.06, m + s * 0.02, s * 0.14, s * 0.08);
      c.fillRect(m + s * 0.12, m - s * 0.12, s * 0.08, s * 0.16);
      break;
    case "fern":
      c.beginPath();
      c.moveTo(m - s * 0.2, m + s * 0.26);
      c.quadraticCurveTo(m + s * 0.1, m, m + s * 0.18, m - s * 0.26);
      c.stroke();
      for (let i = 0; i < 4; i++) dot(m - s * 0.08 + i * s * 0.07, m + s * 0.12 - i * s * 0.11, s * 0.05);
      break;
    case "hive":
      for (let i = 0; i < 3; i++) roundRect(c, m - s * (0.2 - i * 0.03), m - s * 0.22 + i * s * 0.15, s * (0.4 - i * 0.06), s * 0.12, s * 0.05);
      c.fill();
      break;
    case "burrow":
      c.beginPath();
      c.arc(m, m + s * 0.16, s * 0.26, Math.PI, 0);
      c.fill();
      c.fillStyle = "#3a2418";
      dot(m, m + s * 0.08, s * 0.08);
      break;
    case "nest":
      c.beginPath();
      c.arc(m, m, s * 0.24, 0.1, Math.PI - 0.1);
      c.stroke();
      dot(m - s * 0.08, m + s * 0.04, s * 0.08);
      dot(m + s * 0.08, m + s * 0.04, s * 0.08);
      break;
    case "shoal":
      for (let i = 0; i < 3; i++) {
        const y = m + (i - 1) * s * 0.16;
        const x = m + (i % 2 ? s * 0.08 : -s * 0.06);
        c.beginPath();
        c.ellipse(x, y, s * 0.12, s * 0.05, 0, 0, Math.PI * 2);
        c.moveTo(x - s * 0.1, y);
        c.lineTo(x - s * 0.2, y - s * 0.06);
        c.lineTo(x - s * 0.2, y + s * 0.06);
        c.fill();
      }
      break;
    case "spring":
    case "thaw":
      c.beginPath();
      c.moveTo(m, m - s * 0.28);
      c.quadraticCurveTo(m + s * 0.22, m + s * 0.02, m, m + s * 0.24);
      c.quadraticCurveTo(m - s * 0.22, m + s * 0.02, m, m - s * 0.28);
      c.fill();
      if (id === "thaw") {
        c.fillStyle = "#5ab4e8";
        dot(m, m + s * 0.06, s * 0.06);
      }
      break;
    case "ashfall":
      for (let i = 0; i < 6; i++) dot(m + ((i % 3) - 1) * s * 0.16, m + (Math.floor(i / 3) - 0.5) * s * 0.2 + (i % 2) * s * 0.05, s * 0.05);
      break;
    case "compost":
      c.beginPath();
      c.moveTo(m - s * 0.24, m + s * 0.22);
      c.lineTo(m, m - s * 0.22);
      c.lineTo(m + s * 0.24, m + s * 0.22);
      c.fill();
      break;
    case "sprout":
      c.beginPath();
      c.moveTo(m, m + s * 0.28);
      c.lineTo(m, m - s * 0.04);
      c.stroke();
      c.beginPath();
      c.ellipse(m - s * 0.1, m - s * 0.1, s * 0.12, s * 0.06, -0.5, 0, Math.PI * 2);
      c.ellipse(m + s * 0.1, m - s * 0.14, s * 0.12, s * 0.06, 0.5, 0, Math.PI * 2);
      c.fill();
      break;
    case "sunflare":
      dot(m, m, s * 0.13);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        c.beginPath();
        c.moveTo(m + Math.cos(a) * s * 0.18, m + Math.sin(a) * s * 0.18);
        c.lineTo(m + Math.cos(a) * s * 0.28, m + Math.sin(a) * s * 0.28);
        c.stroke();
      }
      break;
    case "seedwind":
      for (let i = 0; i < 3; i++) {
        c.beginPath();
        c.moveTo(m - s * 0.26, m - s * 0.14 + i * s * 0.14);
        c.quadraticCurveTo(m, m - s * 0.26 + i * s * 0.14, m + s * 0.24, m - s * 0.12 + i * s * 0.14);
        c.stroke();
      }
      break;
  }
}

export function cardIcon(id: CardId, plus: boolean): string {
  return icon(`c${id}${plus}`, (c, s) => {
    const d = cardDef(id);
    roundRect(c, s * 0.06, s * 0.06, s * 0.88, s * 0.88, s * 0.2);
    c.fillStyle = d.hue;
    c.fill();
    c.lineWidth = s * 0.06;
    c.strokeStyle = plus ? "#ffe27a" : "rgba(0,0,0,0.25)";
    c.stroke();
    c.save();
    c.shadowColor = "rgba(0,0,0,0.35)";
    c.shadowBlur = s * 0.04;
    glyph(c, id, s);
    c.restore();
  });
}

/** Wonders get a round gold medal with their initials. */
export function wonderIcon(id: WonderId, name: string): string {
  return icon(`w${id}`, (c, s) => {
    const m = s / 2;
    const g = c.createRadialGradient(m - s * 0.12, m - s * 0.14, s * 0.05, m, m, s * 0.46);
    g.addColorStop(0, "#fff3c4");
    g.addColorStop(1, "#d39a2a");
    c.fillStyle = g;
    c.beginPath();
    c.arc(m, m, s * 0.44, 0, Math.PI * 2);
    c.fill();
    c.lineWidth = s * 0.05;
    c.strokeStyle = "#7a5218";
    c.stroke();
    c.fillStyle = "#4a2f08";
    c.font = `900 ${s * 0.3}px Nunito, system-ui, sans-serif`;
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText(name.split(" ").map((x) => x[0]).join("").slice(0, 2).toUpperCase(), m, m + s * 0.02);
  });
}

export function gardenerIcon(id: GardenerId): string {
  return icon(`g${id}`, (c, s) => {
    const d = gardenerDef(id);
    const m = s / 2;
    c.fillStyle = "#14202c";
    c.beginPath();
    c.arc(m, m, s * 0.46, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = d.hue;
    // A hat, a face and a leaf: every gardener in their own colour.
    c.beginPath();
    c.arc(m, m + s * 0.06, s * 0.2, 0, Math.PI * 2);
    c.fill();
    c.beginPath();
    c.ellipse(m, m - s * 0.12, s * 0.32, s * 0.08, 0, 0, Math.PI * 2);
    c.fill();
    c.beginPath();
    c.arc(m, m - s * 0.16, s * 0.15, Math.PI, 0);
    c.fill();
    c.fillStyle = "#14202c";
    c.beginPath();
    c.arc(m - s * 0.07, m + s * 0.06, s * 0.03, 0, Math.PI * 2);
    c.arc(m + s * 0.07, m + s * 0.06, s * 0.03, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = "#9fe08a";
    c.beginPath();
    c.ellipse(m + s * 0.2, m - s * 0.26, s * 0.09, s * 0.04, -0.7, 0, Math.PI * 2);
    c.fill();
  });
}

/** A route's world as a small planet in its biome colours. */
export function biomeIcon(id: BiomeId): string {
  const COL: Record<BiomeId, [string, string]> = {
    green: ["#3f8fd0", "#6fbf5a"],
    ocean: ["#2a6fc0", "#e2cb8c"],
    dune: ["#d8b066", "#3f8fd0"],
    glacier: ["#e4f5ff", "#3f8fd0"],
    ember: ["#4c4549", "#ff7a3a"],
    stone: ["#8f8a7f", "#3f8fd0"],
  };
  return icon(`b${id}`, (c, s) => {
    const m = s / 2;
    const [base, spot] = COL[id];
    c.fillStyle = `#${biomeDef(id).sky.toString(16).padStart(6, "0")}`;
    roundRect(c, 0, 0, s, s, s * 0.2);
    c.fill();
    c.save();
    c.beginPath();
    c.arc(m, m, s * 0.34, 0, Math.PI * 2);
    c.clip();
    c.fillStyle = base;
    c.fillRect(0, 0, s, s);
    c.fillStyle = spot;
    for (let i = 0; i < 5; i++) {
      c.beginPath();
      c.arc(m + Math.cos(i * 2.4) * s * 0.2, m + Math.sin(i * 2.4) * s * 0.2, s * (0.06 + (i % 3) * 0.03), 0, Math.PI * 2);
      c.fill();
    }
    const g = c.createRadialGradient(m - s * 0.12, m - s * 0.12, s * 0.05, m, m, s * 0.36);
    g.addColorStop(0, "rgba(255,255,255,0.25)");
    g.addColorStop(1, "rgba(0,0,0,0.45)");
    c.fillStyle = g;
    c.fillRect(0, 0, s, s);
    c.restore();
  });
}
