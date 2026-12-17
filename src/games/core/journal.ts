/**
 * A game's long-term journal: feats earned across runs and lifetime records.
 * It gives the shorter arcade and puzzle games goals that outlast one run,
 * and it rewards play, never payment: a feat can open a mode or a look.
 */
import { load, save } from "./store";
import { chime } from "./audio";
import { h, showPanel, toast, type PanelOpts, type Shell } from "./ui";
import { track } from "./telemetry";
import { muted } from "./demo";

export interface Feat<C> {
  id: string;
  name: string;
  text: string;
  /** What this feat opens, shown once it is earned. */
  opens?: string;
  test: (c: C) => boolean;
}

export interface Rec {
  key: string;
  label: string;
  /** How the value reads in the panel; plain number by default. */
  show?: (n: number) => string;
}

interface Stored {
  feats: string[];
  stats: { [k: string]: number };
}

export class Journal<C> {
  private data: Stored;
  private readonly key: string;
  /** The last write failed, so storage holds an older copy than memory. */
  private unsaved = false;

  constructor(
    game: string,
    readonly feats: readonly Feat<C>[],
    readonly records: readonly Rec[] = [],
  ) {
    this.key = `${game}:journal`;
    const d = load<Partial<Stored> | null>(this.key, null);
    this.data = {
      feats: Array.isArray(d?.feats) ? d.feats.filter((x) => typeof x === "string") : [],
      stats: d?.stats && typeof d.stats === "object" ? { ...d.stats } : {},
    };
  }

  has(id: string): boolean {
    return this.data.feats.includes(id);
  }

  get earned(): number {
    return this.data.feats.length;
  }

  stat(k: string): number {
    const v = this.data.stats[k];
    return typeof v === "number" && Number.isFinite(v) ? v : 0;
  }

  /**
   * Rereads the saved journal, so a change made in another open tab is not
   * overwritten by this tab's older copy. Every write starts with it.
   */
  sync(): void {
    // Rereading would drop progress that storage refused to take.
    if (this.unsaved) return;
    const d = load<Partial<Stored> | null>(this.key, null);
    if (!d) return;
    if (Array.isArray(d.feats)) this.data.feats = d.feats.filter((x) => typeof x === "string");
    if (d.stats && typeof d.stats === "object") this.data.stats = { ...d.stats };
  }

  /** Adds to a lifetime counter. */
  add(k: string, n = 1): void {
    if (muted()) return;
    this.sync();
    this.data.stats[k] = this.stat(k) + n;
    this.persist();
  }

  /** Keeps the larger of the stored value and v. */
  max(k: string, v: number): void {
    if (muted()) return;
    this.sync();
    if (v <= this.stat(k)) return;
    this.data.stats[k] = v;
    this.persist();
  }

  /** Tests every feat not yet earned, announces new ones and returns them. */
  check(sh: Shell, c: C): Feat<C>[] {
    if (muted()) return [];
    this.sync();
    const fresh = this.feats.filter((f) => !this.has(f.id) && f.test(c));
    if (!fresh.length) return fresh;
    for (const f of fresh) {
      this.data.feats.push(f.id);
      track("feat", { id: f.id });
    }
    this.persist();
    const f = fresh[0]!;
    toast(sh, fresh.length > 1 ? `Achievements: ${fresh.map((x) => x.name).join(", ")}` : `Achievement: ${f.name}${f.opens ? `. ${f.opens} unlocked` : ""}`, 2400);
    chime(660, 4, 0.07);
    return fresh;
  }

  /** The feats and records panel. */
  panel(sh: Shell, back: () => void, extra: Node[] = [], modal?: PanelOpts["modal"]): void {
    const rec = this.records.filter((r) => this.stat(r.key) > 0);
    const facts = rec.length
      ? h("dl", { class: "gx-facts" }, ...rec.flatMap((r) => [h("dt", null, r.label), h("dd", null, (r.show ?? String)(this.stat(r.key)))]))
      : null;
    const items = this.feats.map((f) => {
      const done = this.has(f.id);
      const opens = f.opens ? ` Opens ${f.opens}.` : "";
      return h("li", { class: done ? "ln-done" : "" }, h("b", null, `${done ? "✓ " : ""}${f.name}`), ` ${f.text}${opens}`);
    });
    showPanel(sh, {
      modal,
      kicker: `${this.earned}/${this.feats.length} unlocked`,
      title: "Achievements",
      body: [...(facts ? [facts] : []), ...extra, h("ul", { class: "ln-list" }, ...items)],
      actions: [{ label: "Back", primary: true, onClick: back }],
    });
  }

  /**
   * Changes several stats in one write, so a price and what it bought are
   * saved together or not at all. `fn` may return false to cancel.
   */
  update(fn: (stats: Record<string, number>) => boolean | void): boolean {
    if (muted()) return false;
    this.sync();
    const next = { ...this.data.stats };
    if (fn(next) === false) return false;
    const before = this.data.stats;
    const wasUnsaved = this.unsaved;
    this.data.stats = next;
    this.persist();
    if (this.unsaved) {
      // Storage refused the whole change: keep the old values so nothing half-applies,
      // and keep the earlier unsaved flag so progress held only in memory is not dropped.
      this.data.stats = before;
      this.unsaved = wasUnsaved;
      return false;
    }
    return true;
  }

  /**
   * Adds n to `key` for run `id` once: the payout and the record that it was
   * paid are one write. Remembers the last eight run ids, so finishing other
   * runs in between does not reopen an old one. id 0 means no id (pays).
   */
  payOnce(id: number, key: string, n: number): boolean {
    return this.update((s) => {
      if (id) {
        for (let i = 0; i < 8; i++) if (s[`paid${i}`] === id) return false;
        const at = (s.paidN ?? 0) % 8;
        s[`paid${at}`] = id;
        s.paidN = at + 1;
      }
      s[key] = (s[key] ?? 0) + n;
    });
  }

  private persist(): void {
    this.unsaved = !save(this.key, this.data);
  }
}
