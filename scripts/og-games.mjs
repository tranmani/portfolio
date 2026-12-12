/**
 * Generates the link preview pictures for the games: public/games/og/<slug>.jpg
 * for each game and public/games/og/games.jpg for the library, 1200 by 630, from
 * each game's cover art and the catalog text. Like scripts/og.mjs it needs a
 * browser, so it is NOT part of the build: run `npm run og:games` after adding
 * a game or changing a title or tagline, and commit the pictures.
 * tests/seo.test.ts fails if a game has no picture.
 */
import { chromium } from "playwright";
import { mkdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { games } from "../src/games/catalog.ts";

const here = dirname(fileURLToPath(import.meta.url));
const pub = resolve(here, "../public");
const outDir = resolve(pub, "games/og");
await mkdir(outDir, { recursive: true });

const b64 = async (path) => (await readFile(resolve(pub, path))).toString("base64");
const serif = await b64("fonts/postcards/fraunces-latin-full-normal.woff2");
const round = await b64("fonts/postcards/nunito-latin-wght-normal.woff2");
const cover = async (slug) => `data:image/webp;base64,${await b64(`games/covers/${slug}.webp`)}`;
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const head = `<meta charset="utf-8"><style>
  @font-face { font-family: F; font-weight: 100 900; src: url(data:font/woff2;base64,${serif}) format('woff2'); }
  @font-face { font-family: N; font-weight: 200 1000; src: url(data:font/woff2;base64,${round}) format('woff2'); }
  * { margin:0; padding:0; box-sizing:border-box; }
  body { width:1200px; height:630px; overflow:hidden; font-family:N, sans-serif; color:#fffaf2; background:#1b1626; }
  .pill { display:inline-block; padding:10px 20px; border-radius:999px; background:rgb(255 250 242 / .16);
    border:2px solid rgb(255 250 242 / .35); font:800 22px/1 N, sans-serif; letter-spacing:.04em; }
  .url { font:600 28px/1 F, serif; color:#ffe2c4; }
</style>`;

const gameHtml = (g, img) => `<!doctype html><html><head>${head}<style>
  .art { position:absolute; inset:0; background:url(${img}) center 40% / cover no-repeat; }
  .shade { position:absolute; inset:0; background:
    linear-gradient(90deg, ${g.hue} 0%, ${g.hue}e6 30%, ${g.hue}66 58%, transparent 80%),
    linear-gradient(0deg, rgb(0 0 0 / .45) 0%, transparent 40%); }
  .txt { position:absolute; left:64px; top:70px; width:640px; }
  .kick { font:800 24px/1 N, sans-serif; letter-spacing:.16em; text-transform:uppercase; color:#ffd7a8; }
  h1 { margin-top:18px; font:700 108px/0.95 F, serif; letter-spacing:-0.02em; font-variation-settings:"SOFT" 100;
    text-shadow:0 4px 24px rgb(0 0 0 / .35); }
  .tag { margin-top:24px; font:600 32px/1.3 N, sans-serif; max-width:600px; text-shadow:0 2px 12px rgb(0 0 0 / .4); }
  .row { position:absolute; left:64px; bottom:56px; display:flex; gap:12px; }
  .url { position:absolute; right:56px; bottom:62px; text-shadow:0 2px 10px rgb(0 0 0 / .6); }
</style></head><body>
  <div class="art"></div><div class="shade"></div>
  <div class="txt"><div class="kick">${esc(g.genre)}</div><h1>${esc(g.title)}</h1><p class="tag">${esc(g.tagline)}</p></div>
  <div class="row"><span class="pill">Free</span><span class="pill">No ads</span><span class="pill">Phone + desktop</span></div>
  <div class="url">tranmani.com/games</div>
</body></html>`;

const libraryHtml = (imgs) => `<!doctype html><html><head>${head}<style>
  .grid { position:absolute; inset:0; display:grid; grid-template-columns:repeat(4, 1fr); grid-template-rows:repeat(2, 1fr); gap:6px; background:#1b1626; }
  .grid div { background-position:center 40%; background-size:cover; }
  .panel { display:flex; flex-direction:column; justify-content:center; padding:0 28px; background:#a3434b !important; }
  .panel b { font:700 58px/0.95 F, serif; font-variation-settings:"SOFT" 100; }
  .panel span { margin-top:14px; font:700 22px/1.3 N, sans-serif; }
  .panel .url { margin-top:22px; font-size:24px; }
</style></head><body>
  <div class="grid">
    ${imgs.map((i) => `<div style="background-image:url(${i})"></div>`).join("")}
    <div class="panel"><b>${games.length} free games</b><span>For your phone or desktop. No ads, no account.</span><span class="url">tranmani.com/games</span></div>
  </div>
</body></html>`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
const shoot = async (html, name) => {
  await page.setContent(html, { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
  const path = resolve(outDir, name);
  await page.screenshot({ path, type: "jpeg", quality: 84 });
  console.log(`wrote ${path}`);
};

const imgs = [];
for (const g of games) {
  const img = await cover(g.slug);
  imgs.push(img);
  await shoot(gameHtml(g, img), `${g.slug}.jpg`);
}
await shoot(libraryHtml(imgs.slice(0, 7)), "games.jpg");
await browser.close();
