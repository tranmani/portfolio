/**
 * One small set of line icons shared by every game: menu tiles, pause tiles and the
 * buttons drawn on the canvas. Each is a 24 by 24 path, stroked with round ends; a few
 * are filled too. The same path draws as an inline SVG in the DOM and as a Path2D on a canvas.
 */
const GLYPHS = {
  pause: { d: "M9 5v14M15 5v14" },
  ban: { d: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM5.7 5.7l12.6 12.6" },
  speaker: { d: "M3 9h4l5-4v14l-5-4H3zM16 9a4 4 0 0 1 0 6M19 6a8 8 0 0 1 0 12" },
  vibrate: { d: "M8 5h8v14H8zM4 8v8M20 8v8M1 11v2M23 11v2" },
  play: { d: "M8 5.5v13l10.5-6.5z", fill: true },
  calendar: { d: "M4 7.5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM4 10.5h16M8.5 3.5v4M15.5 3.5v4M8.5 14.5h3" },
  leaf: { d: "M5 19c0-8 5-13 14-14 0 9-5 14-13 14zM5 19l7-7" },
  flag: { d: "M6 21V4M6 4.5h11l-2.5 4 2.5 4H6" },
  bolt: { d: "M13.5 3 5.5 13.5h6l-1 7.5 8-10.5h-6z", fill: true },
  trophy: { d: "M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3.5 5M16 6h3a3 3 0 0 1-3.5 5M12 13v3.5M8.5 20h7M10 20l.5-3.5h3L14 20" },
  medal: { d: "M9 9.5 6.5 3.5h3.8L12 7.5l1.7-4h3.8L15 9.5M16.5 15a4.5 4.5 0 1 1-9 0a4.5 4.5 0 1 1 9 0zM12 13.2v3.6" },
  help: { d: "M21 12a9 9 0 1 1-18 0a9 9 0 1 1 18 0zM9.6 9.4a2.5 2.5 0 1 1 3.4 2.4c-.6.3-1 .8-1 1.5v.5M12 17v.1" },
  book: { d: "M5 5.5A2.5 2.5 0 0 1 7.5 3H19v14.5H7.5A2.5 2.5 0 0 0 5 20zM5 20a1.5 1.5 0 0 0 1.5 1H19v-3.5M9 7.5h6" },
  skull: { d: "M12 3a7.5 7.5 0 0 0-5 13.2V20h10v-3.8A7.5 7.5 0 0 0 12 3zM9.2 11.5v.1M14.8 11.5v.1M10.5 20v-2M13.5 20v-2" },
  star: { d: "M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.8l-5.2 2.8 1-5.8-4.3-4.1 5.9-.9z" },
  home: { d: "M4 11.5 12 4l8 7.5M6.5 9.5V20h11V9.5M10 20v-5h4v5" },
  restart: { d: "M4.5 12a7.5 7.5 0 1 0 2.2-5.3M4.5 3.5v4h4" },
  bag: { d: "M5.5 8.5h13l-1.2 11.5H6.7zM9 8.5V7a3 3 0 0 1 6 0v1.5" },
  undo: { d: "M9 5.5 4.5 10 9 14.5M4.5 10H14a5 5 0 0 1 0 10h-3" },
  swap: { d: "M7.5 4v13M4.5 14l3 3 3-3M16.5 20V7M13.5 10l3-3 3 3" },
  hammer: { d: "M13 4.5l6.5 6.5-3 3L10 7.5zM13 10.5 4.8 18.7a1.6 1.6 0 0 0 2.3 2.3l8.2-8.2" },
  columns: { d: "M4.5 5h5v14h-5zM14.5 5h5v14h-5zM9.5 9.5h5M12.5 7.5l2 2-2 2M11.5 16.5l-2-2 2-2M9.5 14.5h5" },
  rotate: { d: "M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 3.5v4h-4" },
  refresh: { d: "M5 9.5A7.5 7.5 0 0 1 18.5 7.5M19 3.5v4.5h-4.5M19 14.5A7.5 7.5 0 0 1 5.5 16.5M5 20.5V16h4.5" },
  shop: { d: "M4 10h16l-1.6-5H5.6zM5.5 10v10h13V10M10 20v-5h4v5M4 10a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0 2.7 2.7 0 0 0 5.3 0" },
  ship: { d: "M3.5 15.5h17l-3 4.5h-11zM12 3.5v12M12 4.5l6 8h-6M12 7l-4.5 5.5H12" },
  gift: { d: "M4 9h16v4H4zM5.5 13v7.5h13V13M12 9v11.5M12 9C10 5 6 5 6 7.5S10 9 12 9zM12 9c2-4 6-4 6-1.5S14 9 12 9z" },
  pearl: { d: "M18 12a6 6 0 1 1-12 0a6 6 0 1 1 12 0z", fill: true },
  heart: { d: "M12 20s-7.5-4.6-7.5-10.2A4.2 4.2 0 0 1 12 7.3a4.2 4.2 0 0 1 7.5 2.5C19.5 15.4 12 20 12 20z", fill: true },
  shield: { d: "M12 3.5l7 2.8v5.6c0 4.4-3 7.4-7 8.8-4-1.4-7-4.4-7-8.8V6.3z" },
  hourglass: { d: "M7 3.5h10M7 20.5h10M8 3.5c0 4.5 8 4.5 8 8.5s-8 4-8 8.5M16 3.5c0 4.5-8 4.5-8 8.5s8 4 8 8.5" },
  globe: { d: "M21 12a9 9 0 1 1-18 0a9 9 0 1 1 18 0zM3 12h18M12 3c3.2 3 3.2 15 0 18M12 3c-3.2 3-3.2 15 0 18" },
  dice: { d: "M5 7a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2zM9 9v.1M15 15v.1M12 12v.1M15 9v.1M9 15v.1" },
  sword: { d: "M14.5 4H20v5.5L10 19.5 4.5 14zM7 16.5l-3 3M6 13l5 5" },
} satisfies Record<string, { d: string; fill?: boolean }>;

export type Glyph = keyof typeof GLYPHS;

const SVG = "http://www.w3.org/2000/svg";

/** The icon as an inline SVG, hidden from screen readers: the button's own text names it. */
export function glyphSvg(name: Glyph, cls = "gx-glyph"): SVGSVGElement {
  const g = GLYPHS[name] as { d: string; fill?: boolean };
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("class", cls);
  const p = document.createElementNS(SVG, "path");
  p.setAttribute("d", g.d);
  if ("fill" in g && g.fill) p.setAttribute("class", "gx-glyph-fill");
  svg.append(p);
  return svg;
}

const paths = new Map<Glyph, Path2D>();

/** Draws the icon on a canvas, centred on (x, y) and `size` pixels across. */
export function drawGlyph(c: CanvasRenderingContext2D, name: Glyph, x: number, y: number, size: number, color: string): void {
  let p = paths.get(name);
  if (!p) {
    p = new Path2D(GLYPHS[name].d);
    paths.set(name, p);
  }
  const k = size / 24;
  c.save();
  c.translate(x - size / 2, y - size / 2);
  c.scale(k, k);
  c.strokeStyle = color;
  c.lineWidth = 2.3;
  c.lineCap = "round";
  c.lineJoin = "round";
  const g = GLYPHS[name] as { d: string; fill?: boolean };
  if (g.fill) {
    c.fillStyle = color;
    c.fill(p);
  }
  c.stroke(p);
  c.restore();
}

/** The icon a common menu or pause button gets by its label, so every game's menus match. */
export function glyphFor(label: string): Glyph | null {
  const l = label.toLowerCase();
  if (l === "menu" || l === "main menu") return "home";
  if (l.startsWith("new game") || l === "start over" || l === "restart stage" || l === "try again") return "restart";
  if (l === "inventory") return "bag";
  if (l === "how to play") return "help";
  if (l === "achievements") return "medal";
  if (l === "leaderboard" || l === "world board") return "trophy";
  if (l === "building book") return "book";
  if (l === "bestiary") return "skull";
  if (l === "talents") return "star";
  if (l === "end game") return "flag";
  return null;
}

/** The icon for a game mode, by its id. */
export function modeGlyph(id: string): Glyph {
  if (id === "daily") return "calendar";
  if (id === "weekly") return "calendar";
  if (id === "zen") return "leaf";
  if (id === "levels" || id === "trail") return "flag";
  if (id === "rush" || id === "blitz") return "bolt";
  if (id === "wild" || id === "hard") return "skull";
  return "play";
}
