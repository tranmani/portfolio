/**
 * Online leaderboards for the games on tranmani.com.
 *
 * GET  /top?game=&board=&pid=   top 20 of a board, plus the caller's own rank
 * POST /score {game, board, pid, name, score, detail, rules}
 *
 * There are no accounts. A player is a random id kept in their browser, and each
 * player keeps one row per board: their best score. Scores come from the browser,
 * so they can be faked; the limits below keep the boards tidy, not cheat-proof.
 */

/** The modes each game has (src/games/catalog.ts); every game also has a daily board. */
export const MODES = {
  // Survival has one board per Night (src/games/lantern-night/nights.ts): dusk is Night 1.
  // renown is the lifetime board (src/games/lantern-night/renown.ts), not a mode.
  "lantern-night": ["dusk", "dusk2", "dusk3", "dusk4", "dusk5", "dusk6", "endless", "shadow", "renown"],
  deepwell: ["dive"],
  "bloom-drop": ["classic", "zen", "wild"],
  // Levels (trail) count stars, not scores, so it has no board.
  "petal-grid": ["classic", "zen"],
  brickwild: ["run"],
  rollbound: ["run"],
  "merge-isle": ["run"],
  // Skyrift and Worldseed were replaced by Merge Isle; kept so their old boards still work.
  worldseed: ["run"],
  skyrift: ["run"],
};
/** Games that also have a weekly board, one per ISO week (src/games/catalog.ts, mode "weekly"). */
export const WEEKLY = ["lantern-night"];
const GAMES = new Set(Object.keys(MODES));
/**
 * The rules generation a Daily or Weekly board needs, from the day or week the game
 * switched (src/games/lantern-night/rules.ts). A tab left open on an older build posts
 * a lower generation, or none, and is refused, so one board never mixes two rule sets.
 */
export const RULES = {
  "lantern-night": {
    daily: [["2026-12-26", 8], ["2026-12-28", 9]],
    weekly: [["2026-W53", 8], ["2027-W01", 9]],
  },
};

/** True when a post's rules generation is new enough for its board. Boards without a switch take any post. */
export function rulesOk(game, board, rules) {
  const r = RULES[game];
  const kind = board.startsWith("daily:") ? "daily" : board.startsWith("weekly:") ? "weekly" : "";
  if (!r || !kind) return true;
  const key = board.slice(kind.length + 1);
  let need = 0;
  for (const [from, gen] of r[kind]) if (key >= from) need = gen;
  return (Number.isInteger(rules) ? rules : 0) >= need;
}
const ORIGINS = [/^https:\/\/(www\.)?tranmani\.com$/, /^http:\/\/localhost:\d+$/, /^http:\/\/127\.0\.0\.1:\d+$/];

/** Site origins plus any exact preview origins listed, comma separated, in the EXTRA_ORIGINS variable. */
export function originAllowed(origin, extra = "") {
  if (ORIGINS.some((r) => r.test(origin))) return true;
  return extra
    .split(",")
    .map((s) => s.trim())
    .some((s) => s !== "" && s === origin);
}
const TOP = 20;
const MAX_SCORE = 1e12;
const HOUR = 3600_000;
/** Posts allowed per hour, per player id and per network address. */
const PER_PID = 40;
const PER_IP = 120;

/** Names on a public board: the worst words are swapped for "Player". Leetspeak and spacing are folded first. */
const BLOCK = /n[i1!]gg|f[a@4]gg?[o0]t|r[e3]t[a@4]rd|k[i1]ke|sp[i1]c\b|ch[i1]nk|tr[a@4]nn|c[u\*]nt|wh[o0]re|sl[u\*]t|n[a@4]z[i1]|h[i1]tl[e3]r/;
const BOARD = /^(?:[a-z0-9-]{1,16}|daily:\d{4}-\d{2}-\d{2}|weekly:\d{4}-W\d{2})$/;
const PID = /^[a-z0-9]{12,32}$/;

export default {
  async fetch(req, env) {
    const origin = req.headers.get("Origin") || "";
    const allowed = originAllowed(origin, env.EXTRA_ORIGINS || "");
    const cors = allowed ? { "Access-Control-Allow-Origin": origin, Vary: "Origin" } : {};
    if (req.method === "OPTIONS") {
      return new Response(null, {
        status: allowed ? 204 : 403,
        headers: { ...cors, "Access-Control-Allow-Methods": "GET, POST", "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Max-Age": "86400" },
      });
    }
    const url = new URL(req.url);
    try {
      if (req.method === "GET" && url.pathname === "/top") return json(await top(env, url.searchParams), cors, 200, 10);
      if (req.method === "POST" && url.pathname === "/score") {
        if (!allowed) return json({ error: "origin" }, cors, 403);
        return await post(env, req, cors);
      }
      return json({ error: "not found" }, cors, 404);
    } catch (e) {
      console.error(e);
      return json({ error: "server" }, cors, 500);
    }
  },
};

function json(body, cors, status = 200, maxAge = 0) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json", "Cache-Control": maxAge ? `public, max-age=${maxAge}` : "no-store" },
  });
}

/** The ISO week of a moment in UTC, such as "2026-W51" (the same as src/games/core/rng.ts). */
export function weekKey(ms) {
  const n = new Date(ms);
  const d = new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const y = d.getUTCFullYear();
  const week = Math.ceil(((d.getTime() - Date.UTC(y, 0, 1)) / 86400_000 + 1) / 7);
  return `${y}-W${String(week).padStart(2, "0")}`;
}

/**
 * Daily boards take only today and yesterday (UTC), so a run that crossed midnight
 * still counts. Weekly boards take this week, and last week while today is still
 * Monday, for a run dealt late on Sunday.
 */
export function boardOk(game, board, now = Date.now()) {
  if (!BOARD.test(board)) return false;
  if (board.startsWith("weekly:")) {
    const week = board.slice(7);
    return WEEKLY.includes(game) && (week === weekKey(now) || week === weekKey(now - 86400_000));
  }
  if (!board.startsWith("daily:")) return MODES[game]?.includes(board) ?? false;
  const day = board.slice(6);
  const today = new Date(now).toISOString().slice(0, 10);
  const yesterday = new Date(now - 86400_000).toISOString().slice(0, 10);
  return day === today || day === yesterday;
}

/**
 * The games write details like "Knight · floor 12 · P3". Anything else (other
 * characters, or words the name filter blocks) is dropped, since it shows publicly.
 */
export function cleanDetail(raw) {
  if (raw == null) return null;
  const s = String(raw).replace(/\s+/g, " ").trim();
  if (!s || s.length > 60 || !/^[\p{L}\p{N} ·:'+.-]+$/u.test(s)) return null;
  return BLOCK.test(s.toLowerCase().replace(/[\s._-]+/g, "")) ? null : s;
}

export function cleanName(raw) {
  const s = String(raw ?? "")
    .replace(/[\u0000-\u001f\u007f<>]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 14);
  const folded = s.toLowerCase().replace(/[\s._-]+/g, "");
  return s && !BLOCK.test(folded) ? s : "Player";
}

async function top(env, q) {
  const game = q.get("game") || "";
  const board = q.get("board") || "";
  if (!GAMES.has(game) || !BOARD.test(board)) return { top: [], total: 0 };
  const pid = PID.test(q.get("pid") || "") ? q.get("pid") : "";
  // One batch is one transaction, so the rows, the count and the player's rank agree.
  const [rows, count, mine] = await env.DB.batch([
    env.DB.prepare("SELECT pid, name, score, detail, at FROM scores WHERE game = ? AND board = ? ORDER BY score DESC, at ASC, pid ASC LIMIT ?").bind(game, board, TOP),
    countStmt(env, game, board),
    rankStmt(env, game, board, pid),
  ]);
  const total = count.results[0]?.n ?? 0;
  const me = pid ? rankRow(mine) : null;
  return {
    top: rows.results.map((r) => ({ name: r.name, score: r.score, detail: r.detail || undefined, date: new Date(r.at).toISOString(), me: r.pid === pid || undefined })),
    total,
    me,
  };
}

function countStmt(env, game, board) {
  return env.DB.prepare("SELECT COUNT(*) AS n FROM scores WHERE game = ? AND board = ?").bind(game, board);
}

/** The player's score and rank, with the same tie-break as the board: earlier first, then by id. */
function rankStmt(env, game, board, pid) {
  return env.DB.prepare(
    `SELECT s.score, 1 + (SELECT COUNT(*) FROM scores o WHERE o.game = s.game AND o.board = s.board
       AND (o.score > s.score OR (o.score = s.score AND (o.at < s.at OR (o.at = s.at AND o.pid < s.pid))))) AS rank
     FROM scores s WHERE s.game = ? AND s.board = ? AND s.pid = ?`,
  ).bind(game, board, pid);
}

function rankRow(res) {
  const r = res.results[0];
  return r ? { rank: r.rank, score: r.score } : null;
}

async function post(env, req, cors) {
  let b;
  try {
    b = await req.json();
  } catch {
    return json({ error: "body" }, cors, 400);
  }
  const game = String(b?.game ?? "");
  const board = String(b?.board ?? "");
  const pid = String(b?.pid ?? "");
  const score = Number(b?.score);
  if (!GAMES.has(game) || !boardOk(game, board) || !PID.test(pid) || !Number.isInteger(score) || score <= 0 || score > MAX_SCORE) {
    return json({ error: "invalid" }, cors, 400);
  }
  if (!rulesOk(game, board, b?.rules)) return json({ error: "rules" }, cors, 409);
  const name = cleanName(b?.name);
  const detail = cleanDetail(b?.detail);
  const now = Date.now();

  const ip = req.headers.get("CF-Connecting-IP") || "none";
  const ipKey = `ip:${await hash(`${env.SALT || ""}:${ip}`)}`;
  // Check the quota and record the hit in one statement, so parallel posts cannot all slip under it.
  const reserved = await env.DB.prepare(
    `WITH ok AS (SELECT (SELECT COUNT(*) FROM hits WHERE k = ?1 AND at > ?3) < ?4
                    AND (SELECT COUNT(*) FROM hits WHERE k = ?2 AND at > ?3) < ?5 AS y)
     INSERT INTO hits (k, at) SELECT ?1, ?6 FROM ok WHERE y UNION ALL SELECT ?2, ?6 FROM ok WHERE y`,
  )
    .bind(`pid:${pid}`, ipKey, now - HOUR, PER_PID, PER_IP, now)
    .run();
  if ((reserved.meta?.changes ?? 0) < 2) return json({ error: "slow down" }, cors, 429);

  // Keep the best score; a lower score still updates the name, so a rename shows up.
  // On the renown board an equal score also updates the detail (the keeper shown), keeping the tie-break time.
  const written = await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO scores (game, board, pid, name, score, detail, at) VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (game, board, pid) DO UPDATE SET
         name = excluded.name,
         detail = CASE WHEN excluded.score > scores.score OR (excluded.board = 'renown' AND excluded.score = scores.score) THEN excluded.detail ELSE scores.detail END,
         at = CASE WHEN excluded.score > scores.score THEN excluded.at ELSE scores.at END,
         score = MAX(scores.score, excluded.score)`,
    ).bind(game, board, pid, name, score, detail, now),
    rankStmt(env, game, board, pid),
    countStmt(env, game, board),
  ]);
  // Now and then, drop old rate-limit rows, daily boards past their day and weekly boards three weeks old.
  if (Math.random() < 0.02) {
    const cutoff = new Date(now - 3 * 86400_000).toISOString().slice(0, 10);
    const weekCutoff = weekKey(now - 21 * 86400_000);
    // The score is already saved; a failed cleanup must not turn that into an error.
    await env.DB.batch([
      env.DB.prepare("DELETE FROM hits WHERE at < ?").bind(now - HOUR),
      env.DB.prepare("DELETE FROM scores WHERE board LIKE 'daily:%' AND substr(board, 7) < ?").bind(cutoff),
      env.DB.prepare("DELETE FROM scores WHERE board LIKE 'weekly:%' AND substr(board, 8) < ?").bind(weekCutoff),
    ]).catch(() => {});
  }
  const me = rankRow(written[1]);
  const total = written[2].results[0]?.n ?? 0;
  return json({ ok: true, me, total }, cors);
}

async function hash(s) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(d).slice(0, 12)].map((x) => x.toString(16).padStart(2, "0")).join("");
}
