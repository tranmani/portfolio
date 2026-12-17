/**
 * Anonymous play counts for the games, sent to Beacon (t.thenextbeacon.com).
 *
 * Nothing is stored in the browser: no cookie, no local storage id. The ids
 * below live in memory for one page load, so a returning visitor is a new
 * visitor and no one can be followed across visits. That is the point: it
 * needs no consent banner, and it still answers which games get played, how
 * long a run lasts, where players quit and which errors they hit.
 *
 * It only runs on the live site, never in a test browser, and it stops for a
 * browser that sends Global Privacy Control or Do Not Track. Telemetry must
 * never break a game, so every call here swallows its own failures.
 *
 * The owner's own browser can opt out with ?beacon=off once (?beacon=on undoes
 * it). That flag is the one thing kept in storage, and only on request.
 */
import { muted } from "./demo";

const ENDPOINT = "https://t.thenextbeacon.com/v1/ingest";
const LIVE_HOSTS = ["tranmani.com", "www.tranmani.com"];
const OPT_OUT_KEY = "beacon:off";
/** Send what has queued up at least this often while the page is open. */
const FLUSH_MS = 30_000;
/** A broken game can throw every frame; a few reports say as much as thousands. */
const MAX_ERRORS = 8;
/** Batches kept for a retry while Beacon cannot be reached; the oldest go first. */
const MAX_OUTBOX = 20;
/** Events in one batch at most, and its size: a browser refuses a keepalive request over 64 KiB. */
const MAX_EVENTS = 400;
const MAX_BODY = 60_000;
/** Retry waits double from this after each failed send, up to MAX_BACKOFF_MS. */
const BACKOFF_MS = 15_000;
const MAX_BACKOFF_MS = 5 * 60_000;
/** Beacon's session rule: back after this long away is a new session, ended when the player left. */
const SESSION_GAP_MS = 30 * 60_000;

/** The build date and commit, set by astro.config.mjs; "dev" in tests. */
const VERSION = typeof __GAMES_VERSION__ === "string" ? __GAMES_VERSION__ : "dev";
const BUILD = typeof __GAMES_BUILD__ === "string" ? __GAMES_BUILD__ : "dev";

type Props = Record<string, string | number | boolean | null>;

interface Ev {
  /** The session it belongs to; stripped before sending, as the envelope carries it. */
  sid: string;
  id: string;
  name: string;
  at: string;
  seq: number;
  props: Props;
}

interface State {
  app: string;
  /** One page load: the visit. */
  id: string;
  /** One stretch of play; a page restored from the back-forward cache starts a new one. */
  sid: string;
  seq: number;
  queue: Ev[];
  /**
   * Batches written but not yet accepted. A retry sends the same bytes, so
   * Beacon, which names a batch by the hash of its bytes, stores it once.
   */
  outbox: string[];
  sending: boolean;
  /** This page load's draw against Beacon's sampling rate, 0 to 100. */
  roll: number;
  /** The first session has not begun: the page opened in a background tab. */
  waiting: boolean;
  opened: number;
  /** When the page was last hidden, or null while it is in view. */
  hiddenAt: number | null;
  runs: number;
  errors: number;
  stopped: boolean;
  ended: boolean;
  /** No send before this time, after a failed one. */
  retryAt: number;
  backoff: number;
}

let st: State | null = null;

function uuid(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
  }
}

/** The ?beacon= switch, matched exactly: "off", "on" or nothing. */
function beaconParam(query: string): "off" | "on" | null {
  try {
    const v = new URLSearchParams(query).get("beacon");
    return v === "off" || v === "on" ? v : null;
  } catch {
    return null;
  }
}

/** Whether this page load may report at all. Exported for the tests. */
export function allowed(host: string, nav: Partial<Navigator> & { globalPrivacyControl?: boolean }, query: string, optedOut: boolean): boolean {
  if (!LIVE_HOSTS.includes(host)) return false;
  if (nav.webdriver) return false;
  if (nav.globalPrivacyControl === true || nav.doNotTrack === "1") return false;
  const q = beaconParam(query);
  if (q === "off") return false;
  return !optedOut || q === "on";
}

/** Coarse device facts: nothing that tells one person from another. */
export function deviceFacts(ua: string, coarse: boolean, shortSide: number): { os: string; model: string } {
  const os = /iPhone|iPad|iPod/.test(ua) ? "ios"
    : /Android/.test(ua) ? "android"
    : /Windows/.test(ua) ? "windows"
    : /Mac OS X|Macintosh/.test(ua) ? (coarse ? "ios" : "macos")
    : /CrOS/.test(ua) ? "chromeos"
    : /Linux/.test(ua) ? "linux"
    : "other";
  const model = !coarse ? "desktop" : shortSide < 600 ? "phone" : "tablet";
  return { os, model };
}

/** Whether this browser has opted out, read fresh each time: another tab may have just done it. */
function optedOut(): boolean {
  try {
    return localStorage.getItem(OPT_OUT_KEY) === "1";
  } catch {
    return false;
  }
}

/** Remembers the owner's own opt-out from ?beacon=off / ?beacon=on. */
function optOut(query: string): boolean {
  try {
    const q = beaconParam(query);
    if (q === "off") localStorage.setItem(OPT_OUT_KEY, "1");
    else if (q === "on") localStorage.removeItem(OPT_OUT_KEY);
  } catch {
    /* storage blocked: nothing to remember */
  }
  return optedOut();
}

function envelope(s: State, sid: string, events: Ev[]): string {
  const coarse = matchMedia("(pointer: coarse)").matches;
  const f = deviceFacts(navigator.userAgent, coarse, Math.min(screen.width, screen.height));
  return JSON.stringify({
    sdk: 1,
    app_id: s.app,
    sent_at: new Date().toISOString(),
    session_id: sid,
    device: {
      vendor_id: "",
      install_id: s.id,
      platform: "web",
      os_version: f.os,
      model_class: f.model,
      locale: (navigator.language || "").slice(0, 16),
      tz_offset: -new Date().getTimezoneOffset(),
    },
    app: { version: VERSION, build: BUILD, channel: "production" },
    events: events.map(({ sid: _sid, ...e }) => e),
  });
}

/**
 * Writes the queue into batches. One batch is one session, since the envelope
 * names the session, and each stays under MAX_BODY so a closing tab can still
 * send it.
 */
function pack(s: State): void {
  while (s.queue.length > 0) {
    const sid = s.queue[0]!.sid;
    let n = 0;
    while (n < s.queue.length && n < MAX_EVENTS && s.queue[n]!.sid === sid) n++;
    let body = envelope(s, sid, s.queue.slice(0, n));
    while (body.length > MAX_BODY && n > 1) {
      n = Math.ceil(n / 2);
      body = envelope(s, sid, s.queue.slice(0, n));
    }
    s.queue.splice(0, n);
    // One event too big to send on its own is dropped, not retried for ever.
    if (body.length <= MAX_BODY) s.outbox.push(body);
  }
  if (s.outbox.length > MAX_OUTBOX) s.outbox.splice(0, s.outbox.length - MAX_OUTBOX);
}

/**
 * Applies Beacon's answer: stop, or keep only a sample of page loads. The
 * rate arrives with the first answer, so a visit left out of the sample has
 * already sent its opening batch. The games run at 100%, so none is left out.
 */
function obey(s: State, d: { stop?: boolean; sample?: number } | null): void {
  if (d?.stop || (typeof d?.sample === "number" && s.roll >= d.sample)) {
    s.stopped = true;
    s.queue.length = 0;
    s.outbox.length = 0;
  }
}

function send(body: string, leaving: boolean): Promise<Response> | null {
  // text/plain is a simple request: no CORS preflight, so it works from sendBeacon too.
  if (leaving && navigator.sendBeacon?.(ENDPOINT, new Blob([body], { type: "text/plain" }))) return null;
  // A browser can refuse to queue a beacon; then the keepalive fetch still tries.
  return fetch(ENDPOINT, { method: "POST", body, keepalive: true, headers: { "content-type": "text/plain" } });
}

/** Sends the queue. `leaving` uses sendBeacon, the one request a closing tab still delivers. */
function flush(leaving = false): void {
  const s = st;
  if (!s || s.stopped) return;
  if (optedOut()) {
    s.stopped = true;
    s.queue.length = 0;
    s.outbox.length = 0;
    return;
  }
  // An unseen tab's visit waits for its session, or for the page to close.
  if (s.waiting && !leaving) return;
  try {
    pack(s);
    if (s.outbox.length === 0) return;
    if (leaving) {
      // The page may not come back: hand every batch to the browser now.
      for (const body of s.outbox.splice(0)) void send(body, true)?.catch(() => undefined);
      return;
    }
    if (s.sending || Date.now() < s.retryAt) return;
    const body = s.outbox[0]!;
    s.sending = true;
    const done = (retry: boolean) => {
      s.sending = false;
      if (retry) {
        // Offline, overloaded or rate-limited: the same bytes go again later.
        s.retryAt = Date.now() + s.backoff;
        s.backoff = Math.min(s.backoff * 2, MAX_BACKOFF_MS);
        return;
      }
      const at = s.outbox.indexOf(body);
      if (at >= 0) s.outbox.splice(at, 1);
      s.backoff = BACKOFF_MS;
      if (s.outbox.length > 0 && !s.stopped) flush();
    };
    send(body, false)!
      .then(async (r) => {
        // Beacon's answer can stop this visit; it applies before the next batch goes.
        if (r.ok) obey(s, (await r.json().catch(() => null)) as { stop?: boolean; sample?: number } | null);
        // Any refusal other than these is final: resending it would be refused again.
        done(r.status >= 500 || r.status === 429);
      })
      .catch(() => done(true));
  } catch {
    s.sending = false;
    /* telemetry never breaks the game */
  }
}

function push(s: State, name: string, props: Props, at = Date.now()): void {
  // Beacon counts a session's events from one.
  s.queue.push({ sid: s.sid, id: uuid(), name, at: new Date(at).toISOString(), seq: ++s.seq, props });
  if (s.queue.length >= 200) flush();
}

/** Queues one event. Safe to call before start and on a page that does not report. */
export function track(name: string, props: Props = {}): void {
  const s = st;
  if (!s || s.stopped || (name !== "error" && muted())) return;
  push(s, name, props);
}

/** A run began. */
export function runStart(mode: string, props: Props = {}): void {
  if (muted()) return;
  if (st) st.runs++;
  track("run_start", { mode, ...props });
}

const ERROR_TYPES = new Set([
  "Error", "TypeError", "ReferenceError", "RangeError", "SyntaxError", "URIError", "EvalError", "AggregateError",
  "AbortError", "NetworkError", "NotAllowedError", "NotSupportedError", "InvalidStateError", "QuotaExceededError",
  "SecurityError", "DataCloneError", "NotFoundError", "TimeoutError",
]);

/**
 * The kind of an error, from a fixed list. The message itself is never sent:
 * it can hold a URL, stored data or typed text. Exported for the tests.
 */
export function errorType(err: unknown): string {
  const name = err && typeof err === "object" && "name" in err ? String((err as { name: unknown }).name) : "";
  return ERROR_TYPES.has(name) ? name : "other";
}

/** Where an error came from: a script file of this site by name, anything else as "external". */
export function errorWhere(file: string, line: number, col: number, origin: string): string {
  if (!file.startsWith(`${origin}/`)) return "external";
  const name = file.split(/[?#]/)[0]!.split("/").pop() ?? "";
  return /^[\w.-]{1,80}\.m?js$/.test(name) ? `${name}:${line || 0}:${col || 0}` : "page";
}

function onError(type: string, where: string): void {
  const s = st;
  if (!s || s.errors >= MAX_ERRORS) return;
  s.errors++;
  track("error", { kind: "js", type, where });
  flush();
}

/** Closes the current session, ended at `at`: when the player left, not when the page noticed. */
function endSession(s: State, at: number): void {
  if (s.ended) return;
  s.ended = true;
  if (s.stopped) return;
  push(s, "session_end", { duration_s: Math.max(0, Math.round((at - s.opened) / 1000)), runs: s.runs }, at);
}

/** Opens a new session on the same page load: the visit id stays, the session id is new. */
function newSession(s: State, props: Props): void {
  s.ended = false;
  s.waiting = false;
  s.sid = uuid();
  s.seq = 0;
  s.opened = Date.now();
  s.hiddenAt = null;
  s.runs = 0;
  track("session_start", props);
}

/** Starts reporting for one game. Called once by the game shell. */
export function startTelemetry(game: string): void {
  if (st || typeof window === "undefined") return;
  // Opened in a background tab: the visit counts now, the session once the player looks.
  const waiting = document.hidden;
  try {
    const query = location.search;
    if (!allowed(location.hostname, navigator, query, optOut(query))) return;
    const id = uuid();
    st = {
      app: `web-${game}`,
      id,
      // No session until the player looks: an unseen tab's visit carries none.
      sid: waiting ? "" : id,
      seq: 0,
      queue: [],
      outbox: [],
      sending: false,
      roll: Math.random() * 100,
      waiting,
      opened: Date.now(),
      hiddenAt: null,
      runs: 0,
      errors: 0,
      stopped: false,
      ended: waiting,
      retryAt: 0,
      backoff: BACKOFF_MS,
    };
  } catch {
    return;
  }
  let from = "";
  try {
    from = document.referrer ? new URL(document.referrer).hostname : "";
  } catch {
    from = "";
  }
  track("app_open", { game, from: from === location.hostname ? "" : from });
  if (!waiting) track("session_start", {});
  flush();

  setInterval(() => flush(), FLUSH_MS);
  window.addEventListener("error", (e) => {
    onError(errorType(e.error), errorWhere(e.filename || "", e.lineno, e.colno, location.origin));
  });
  window.addEventListener("unhandledrejection", (e) => {
    onError(errorType(e.reason), "promise");
  });
  window.addEventListener("pagehide", (e) => {
    const s = st;
    if (!s) return;
    // Closed while hidden: the player left when the page went out of view.
    endSession(s, s.hiddenAt ?? Date.now());
    // A page kept in the back-forward cache can come back and retry, so it
    // sends the normal way; only a page that is going for good hands its
    // batches to the browser.
    flush(!e.persisted);
  });
  document.addEventListener("visibilitychange", () => {
    const s = st;
    if (!s) return;
    if (document.hidden) {
      // A normal send, so a batch that fails can still be retried if the player comes back.
      s.hiddenAt = Date.now();
      flush();
      return;
    }
    if (s.waiting) {
      // First look at a tab opened in the background: the first session starts now,
      // and the visit's own events join it.
      s.waiting = false;
      s.ended = false;
      s.sid = uuid();
      for (const e of s.queue) if (e.sid === "") e.sid = s.sid;
      s.opened = Date.now();
      s.hiddenAt = null;
      track("session_start", {});
      flush();
    } else if (s.hiddenAt !== null && !s.ended && Date.now() - s.hiddenAt >= SESSION_GAP_MS) {
      // Back after a long time away: that session ended when the player left.
      endSession(s, s.hiddenAt);
      newSession(s, { returned: true });
      flush();
    }
    s.hiddenAt = null;
  });
  // Back from the browser's page cache: the same page carries on as a new session.
  window.addEventListener("pageshow", (e) => {
    const s = st;
    if (!e.persisted || !s || !s.ended || s.waiting || optedOut()) return;
    newSession(s, { restored: true });
  });
}
