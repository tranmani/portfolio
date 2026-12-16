import { shortNum } from "../core/canvas";
import { fetchWorld, online, postWorld, POSTED_EVENT, worldBoard, worldName, type WorldBoard, type WorldEntry } from "../core/online";
import { todayKey, weekKey } from "../core/rng";
import { load, save } from "../core/store";
import { getBoard } from "../core/scores";
import { autoPostToggle, h, showPanel, type Mode, type Shell } from "../core/ui";
import { keeperArt, url as artUrl } from "./art";
import { KEEPERS, type KeeperId } from "./content";
import type { Meta } from "./meta";
import { nameLine } from "./name-edit";
import { NIGHTS, nightMode } from "./nights";
import { PER, RENOWN_BOARD, rankOf, readLine, renownDetail, renownOf, type RunLine } from "./renown";

/**
 * The Hall of Keepers (leaderboard rework): the leaderboards as a hall rather
 * than a list of numbers. The top three stand on a podium with the keeper they
 * played; every row shows that keeper, how long the run lasted and whether it
 * reached dawn, with the score small beside it. A Renown board ranks lifetime
 * progress, and the player's own card sits on top of every tab.
 */

const POSTED_KEY = "lantern-night-renown-posted";
/** The player's own yes to the Renown board, asked on its tab. Posting run scores does not cover it. */
const JOIN_KEY = "lantern-night-renown-join";

/** A choice this device could not save, kept for the page's life so an opt-out still holds. Saved choices are read fresh, so another tab's opt-out counts. */
let joinedNow: boolean | null = null;
const joined = (): boolean => joinedNow ?? load<unknown>(JOIN_KEY, false) === true;

/** The last Renown sent: a post is due when the score grew, or the nickname or the keeper shown changed. */
function lastSent(): { score: number; name: string; detail: string } {
  const v = load<unknown>(POSTED_KEY, null);
  const o = v && typeof v === "object" ? (v as Record<string, unknown>) : {};
  const str = (x: unknown) => (typeof x === "string" ? x : "");
  return { score: typeof o.score === "number" ? o.score : 0, name: str(o.name), detail: str(o.detail) };
}

/** What a Renown post did: sent, nothing new to send (or not joined), or failed. */
export type RenownPost = "sent" | "current" | "failed";

/** The post in flight, so the lobby and the Hall never send the same one twice. */
let inflight: { key: string; p: Promise<RenownPost> } | null = null;

/**
 * Posts the player's Renown when it grew, or their nickname or keeper changed,
 * since the last post. Only after the player joined the Renown board on its
 * tab and has a nickname.
 */
export function postRenown(game: string, meta: Meta, keeper: KeeperId): Promise<RenownPost> {
  const name = worldName();
  const r = renownOf(meta);
  const last = lastSent();
  const detail = renownDetail(keeper, r);
  if (!online() || !joined() || !name || r.score <= 0) return Promise.resolve("current");
  // A lower score than the last post (progress from another device) cannot change the entry.
  if (r.score < last.score) return Promise.resolve("current");
  const key = `${r.score}|${name}|${detail}`;
  if (inflight?.key === key) return inflight.p;
  // With a different post on its way, matching the last acknowledged entry is not enough: that post would replace it.
  if (!inflight && r.score === last.score && name === last.name && detail === last.detail) return Promise.resolve("current");
  // Consent is checked again when a queued post is about to leave, so unticking stops it.
  const p = postWorld(game, RENOWN_BOARD, r.score, name, detail, undefined, joined)
    .then((ok): RenownPost => {
      if (ok) save(POSTED_KEY, { score: r.score, name, detail });
      return ok ? "sent" : "failed";
    })
    .finally(() => {
      if (inflight?.p === p) inflight = null;
    });
  inflight = { key, p };
  return p;
}

/**
 * The Renown board's own consent: what it shares, a box to join or stop, and
 * a status line that reports a failed post with a retry. The board keeps no
 * delete, so the label says that stopping leaves the last entry in place.
 */
function joinToggle(post: () => Promise<RenownPost>): HTMLElement {
  const status = h("p", { class: "ln-hall-join-status", role: "status" });
  const send = () => {
    status.replaceChildren("Posting your renown...");
    void post().then((res) => {
      if (res !== "failed" || !joined()) return status.replaceChildren();
      const retry = h("button", { type: "button", class: "gx-act" }, "Try again");
      retry.addEventListener("click", send);
      status.replaceChildren("Your renown could not be posted just now. ", retry);
    });
  };
  const box = h("input", { type: "checkbox" });
  box.checked = joined();
  // A choice made in another tab shows here too, since this tab posts by it.
  const synced = () => (box.isConnected ? (box.checked = joined()) : removeEventListener("storage", synced));
  addEventListener("storage", synced);
  box.addEventListener("change", () => {
    const kept = save(JOIN_KEY, box.checked);
    joinedNow = kept ? null : box.checked;
    if (box.checked) send();
    else status.replaceChildren(kept ? "" : "This device could not save that, so the Hall stops posting only until the page closes.");
  });
  return h(
    "div",
    { class: "ln-hall-join-box" },
    h(
      "label",
      { class: "gx-check ln-hall-join" },
      box,
      h("span", null, `Post my renown to this board${worldName() ? ` as ${worldName()}` : ""} and keep it up to date: my nickname, renown, stars, levels and the keeper I last played. Unticking stops the updates; the last entry stays on the board.`),
    ),
    status,
  );
}

type Tab = { id: string; label: string };
const TABS: readonly Tab[] = [
  { id: "renown", label: "Renown" },
  { id: "nights", label: "Nights" },
  { id: "daily", label: "Daily" },
  { id: "weekly", label: "Weekly" },
  { id: "endless", label: "Endless" },
  { id: "shadow", label: "Long Shadow" },
];

/** The tab and Night on show, kept while the page lives so Back and return land on the same board. */
let tabAt = "renown";
let nightAt = 1;

const medal = ["gold", "silver", "bronze"] as const;

function face(k: KeeperId | null, cls: string): HTMLElement {
  const name = k ? (KEEPERS.find((x) => x.id === k)?.name ?? "") : "";
  return h("img", { class: cls, src: k ? keeperArt(k) : artUrl("prop-lantern"), alt: name, width: "48", height: "48", decoding: "async" });
}

/** What a row says under the name: the run's time and ending, or the Renown title. */
function lineOf(board: string, score: number, l: RunLine): { main: string; badge: string | null } {
  if (board === RENOWN_BOARD) return { main: rankOf(score).name, badge: null };
  const time = l.clock ? `${l.clock} survived` : "";
  if (l.end === "dawn") return { main: time, badge: "Dawn" };
  // Long Shadow's Eclipse cannot fall; a clear run is one that lasted the whole three minutes.
  if (l.end === "clear") return { main: "Lasted all 3 minutes", badge: "Clear" };
  if (l.end === "fell") return { main: `Fell at ${l.clock}`, badge: null };
  if (l.end === "left") return { main: `Left at ${l.clock}`, badge: null };
  return { main: time || l.rest, badge: null };
}

const scoreText = (board: string, score: number) => (board === RENOWN_BOARD ? `${score.toLocaleString("en")} renown` : `${shortNum(score)} pts`);

function badgeEl(b: string | null): HTMLElement | string {
  return b ? h("span", { class: `ln-hall-badge ln-hall-${b.toLowerCase()}` }, b) : "";
}

/** The top three, second and third either side of the first. */
function podium(board: string, top: readonly WorldEntry[]): HTMLElement {
  const spots = top.slice(0, 3).map((e, i) => {
    const l = readLine(e.detail, board);
    const t = lineOf(board, e.score, l);
    return h(
      "li",
      { class: `ln-pod ln-pod-${i + 1}${e.me ? " ln-hall-me" : ""}` },
      h("span", { class: `ln-medal ln-medal-${medal[i]}` }, h("span", { class: "gx-sr" }, "Place "), String(i + 1)),
      face(l.keeper, "ln-pod-face"),
      h("span", { class: "ln-pod-name" }, e.name),
      h("span", { class: "ln-pod-main" }, t.main, badgeEl(t.badge)),
      h("span", { class: "ln-pod-score" }, scoreText(board, e.score)),
    );
  });
  return h("ol", { class: "ln-podium", "aria-label": "Top three" }, ...spots);
}

/** One row below the podium: place, keeper, name, how it went, then the score. */
function row(board: string, rank: number, name: string, score: number, detail: string | undefined, me: boolean): HTMLElement {
  const l = readLine(detail, board);
  const t = lineOf(board, score, l);
  return h(
    "li",
    { class: `ln-hall-row${me ? " ln-hall-me" : ""}`, value: String(rank) },
    h("span", { class: "ln-hall-rank" }, h("span", { class: "gx-sr" }, "Rank "), String(rank)),
    face(l.keeper, "ln-face"),
    h("span", { class: "ln-hall-who" }, h("span", { class: "ln-hall-name" }, name), h("span", { class: "ln-hall-main" }, t.main, badgeEl(t.badge))),
    h("span", { class: "ln-hall-score" }, scoreText(board, score)),
  );
}

function worldView(board: string, w: WorldBoard | null): HTMLElement[] {
  if (!w) return [h("p", { class: "gx-empty" }, "The world board is out of reach right now. Your runs still count on this device.")];
  if (!w.top.length) return [h("p", { class: "gx-empty" }, board === RENOWN_BOARD ? "No keeper has posted their renown yet. Yours can be the first." : "No world runs yet. The first one is yours.")];
  const rest = w.top.slice(3).map((e, i) => row(board, i + 4, e.name, e.score, e.detail, !!e.me));
  if (w.me && w.me.rank > w.top.length) rest.push(row(board, w.me.rank, "You", w.me.score, undefined, true));
  return [
    podium(board, w.top),
    rest.length ? h("ol", { class: "ln-hall-rows", start: "4" }, ...rest) : "",
    h("p", { class: "ln-hall-count" }, `${w.total.toLocaleString("en")} ${w.total === 1 ? "keeper" : "keepers"} on this board`),
  ].filter((x): x is HTMLElement => typeof x !== "string");
}

/** Fills a world board when the server answers; also used to refresh it in place. */
function fillWorld(host: HTMLElement, game: string, board: string, fresh: boolean): void {
  // Only the latest request for a board fills it, so a slow older answer cannot undo a refresh.
  const n = (asked.get(host) ?? 0) + 1;
  asked.set(host, n);
  void fetchWorld(game, board, fresh).then((w) => host.isConnected && asked.get(host) === n && host.replaceChildren(...worldView(board, w)));
}
const asked = new WeakMap<HTMLElement, number>();

/** A world board that fills in when the server answers. */
function worldHost(game: string, board: string, fresh: boolean): HTMLElement {
  // data-board lets a score that lands later find the board it belongs to.
  const host = h("div", { class: "ln-hall-world", "aria-live": "polite", "data-board": board }, h("p", { class: "gx-empty" }, "Lighting the hall..."));
  fillWorld(host, game, board, fresh);
  return host;
}

/** This device's best runs on a board, in the same rows as the world's. */
function deviceRows(game: string, mode: string, when = new Date()): HTMLElement {
  const b = getBoard(game, mode, when);
  if (!b.top.length) return h("p", { class: "gx-empty" }, "No runs here yet on this device.");
  return h("ol", { class: "ln-hall-rows" }, ...b.top.map((e, i) => row(mode, i + 1, e.name, e.score, e.detail, false)));
}

/** The player's card: their keeper, their Renown title and what it is made of. */
function meCard(meta: Meta, keeper: KeeperId, renamed: () => void): HTMLElement {
  const r = renownOf(meta);
  const rank = rankOf(r.score);
  const part = (n: number, what: string, per: number) => h("li", null, h("b", null, String(n)), ` ${what}`, h("small", null, ` ×${per}`));
  return h(
    "section",
    { class: "ln-me-card", "aria-label": "Your renown" },
    face(keeper, "ln-me-face"),
    h(
      "div",
      { class: "ln-me-text" },
      nameLine(renamed),
      h("p", { class: "ln-me-rank" }, rank.name, h("span", null, ` · ${r.score.toLocaleString("en")} renown`)),
      h("p", { class: "ln-me-next" }, rank.next ? `${rank.next.need.toLocaleString("en")} more to ${rank.next.name}` : "The highest title there is."),
    ),
    h("ul", { class: "ln-me-parts" }, part(r.stars, "stars", PER.star), part(r.levels, "levels", PER.level), part(r.feats, "feats", PER.feat), part(r.lamps, "lamps", PER.lamp)),
  );
}

function tabButtons(items: readonly { id: string; label: string }[], at: string, label: string, onPick: (id: string) => void, cls = "ln-hall-tab"): HTMLElement {
  return h(
    "div",
    { class: `gx-tabs ${cls}s`, role: "group", "aria-label": label },
    ...items.map((t) => {
      const b = h("button", { type: "button", class: `gx-act ${cls}${t.id === at ? " gx-primary" : ""}`, "aria-pressed": String(t.id === at), "data-tab": t.id }, h("span", null, t.label));
      b.addEventListener("click", () => onPick(t.id));
      return b;
    }),
  );
}

/** The board a tab shows: its world view (online), this device's runs, and the tab's own note. */
function boardBody(game: string, tab: string, fresh: boolean, post: () => Promise<RenownPost>): HTMLElement[] {
  const out: HTMLElement[] = [];
  if (tab === "renown") {
    out.push(h("p", { class: "gx-empty" }, "Lifetime renown: stars, mastery levels, feats and lamps. It only grows, so it ranks the keepers who keep coming back."));
    out.push(online() ? worldHost(game, RENOWN_BOARD, fresh) : h("p", { class: "gx-empty" }, "The Renown board lives online. Your card above shows where you stand."));
    if (online()) out.push(worldName() ? joinToggle(post) : h("p", { class: "gx-empty" }, "Set a nickname on your card above to join this board."));
    return out;
  }
  const mode: Mode = tab === "nights" ? nightMode(nightAt) : { id: tab, label: tab, blurb: "" };
  if (tab === "daily") out.push(h("p", { class: "gx-empty" }, "Today's board. It resets at midnight UTC."));
  if (tab === "weekly") out.push(h("p", { class: "gx-empty" }, "This week's board. It resets on Monday at midnight UTC."));
  if (online()) out.push(h("h4", null, "World"), worldHost(game, worldBoard(mode.id), fresh));
  out.push(h("h4", null, "Your best runs"), deviceRows(game, mode.id));
  // On Monday (UTC), last week's board still takes runs dealt on Sunday.
  const prev = new Date(Date.now() - 86400000);
  if (tab === "weekly" && weekKey(prev) !== weekKey()) {
    out.push(h("h4", null, "Last week"), h("p", { class: "gx-empty" }, "Runs begun last week still count here until midnight UTC tonight."));
    if (online()) out.push(worldHost(game, worldBoard("weekly", prev), fresh));
    out.push(deviceRows(game, "weekly", prev));
  }
  return out;
}

/** The leaderboards panel. keeper: the one on the player's card. */
export function hallPanel(sh: Shell, meta: Meta, keeper: KeeperId, back: () => void): void {
  const host = h("div", { class: "ln-hall-board" });
  const tabsHost = h("div", null);
  let day = todayKey();
  // Joining posts at once; the board refreshes when the post lands (the posted event below).
  const join = () => postRenown(sh.game, meta, keeper);
  const draw = (fresh = false, focusTab?: string) => {
    day = todayKey();
    const parts: HTMLElement[] = [tabButtons(TABS, tabAt, "Board", (id) => ((tabAt = id), draw(false, id)))];
    if (tabAt === "nights")
      parts.push(tabButtons(NIGHTS.map((d) => ({ id: String(d.n), label: `${d.n}` })), String(nightAt), "Night", (id) => ((nightAt = Number(id)), draw(false, `night:${id}`)), "ln-hall-night"));
    tabsHost.replaceChildren(...parts);
    host.replaceChildren(...(tabAt === "nights" ? [h("p", { class: "ln-hall-title" }, `Night ${nightAt}: ${NIGHTS[nightAt - 1]!.name}`)] : []), ...boardBody(sh.game, tabAt, fresh, join));
    if (focusTab) {
      const sel = focusTab.startsWith("night:") ? `.ln-hall-night[data-tab="${focusTab.slice(6)}"]` : `.ln-hall-tab[data-tab="${focusTab}"]`;
      tabsHost.querySelector<HTMLElement>(sel)?.focus({ preventScroll: true });
    }
  };
  draw();
  showPanel(sh, {
    kicker: sh.title,
    title: "Hall of Keepers",
    // A new nickname redraws the board, so the join box names it.
    body: [h("div", { class: "ln-hall" }, meCard(meta, keeper, () => draw()), tabsHost, host), online() ? autoPostToggle() : h("span", null)],
    actions: [{ label: "Back", primary: true, onClick: back }],
  });
  // A score that lands while the Hall is open (a run's, or this card's renown) redraws the board it belongs to.
  const landed = (e: Event) => {
    if (!host.isConnected) return removeEventListener(POSTED_EVENT, landed);
    const d = (e as CustomEvent<{ game: string; board: string }>).detail;
    // Only the results refill, so the tabs and the join box keep keyboard focus.
    if (d?.game === sh.game) host.querySelectorAll<HTMLElement>(`[data-board="${CSS.escape(d.board)}"]`).forEach((w) => fillWorld(w, sh.game, d.board, true));
  };
  addEventListener(POSTED_EVENT, landed);
  // Post the card's renown if it grew or the nickname changed.
  void postRenown(sh.game, meta, keeper);
  // A Daily or Weekly board left open past midnight UTC turns over to the new board,
  // checked every minute and as soon as the page comes back into view (background timers are slowed).
  const turn = () => {
    if (!host.isConnected) {
      removeEventListener(POSTED_EVENT, landed);
      document.removeEventListener("visibilitychange", turn);
      return clearInterval(timer);
    }
    if (!document.hidden && todayKey() !== day) draw();
  };
  const timer = setInterval(turn, 60_000);
  document.addEventListener("visibilitychange", turn);
}
