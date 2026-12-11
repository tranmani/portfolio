/**
 * A game's long-term journal: feats earned across runs and lifetime records.
 * It gives the shorter arcade and puzzle games goals that outlast one run,
 * and it rewards play, never payment: a feat can open a mode or a look.
 */
import { load, save } from "./store";
import { chime } from "./audio";
import { h, showPanel, toast, type Shell } from "./ui";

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

  /** Adds to a lifetime counter. */
  add(k: string, n = 1): void {
    this.data.stats[k] = this.stat(k) + n;
    this.persist();
  }

  /** Keeps the larger of the stored value and v. */
  max(k: string, v: number): void {
    if (v <= this.stat(k)) return;
    this.data.stats[k] = v;
    this.persist();
  }

  /** Tests every feat not yet earned, announces new ones and returns them. */
  check(sh: Shell, c: C): Feat<C>[] {
    const fresh = this.feats.filter((f) => !this.has(f.id) && f.test(c));
    if (!fresh.length) return fresh;
    for (const f of fresh) this.data.feats.push(f.id);
    this.persist();
    const f = fresh[0]!;
    toast(sh, fresh.length > 1 ? `Achievements: ${fresh.map((x) => x.name).join(", ")}` : `Achievement: ${f.name}${f.opens ? `. ${f.opens} unlocked` : ""}`, 2400);
    chime(660, 4, 0.07);
    return fresh;
  }

  /** The feats and records panel. */
  panel(sh: Shell, back: () => void, extra: Node[] = []): void {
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
      kicker: `${this.earned}/${this.feats.length} unlocked`,
      title: "Achievements",
      body: [...(facts ? [facts] : []), ...extra, h("ul", { class: "ln-list" }, ...items)],
      actions: [{ label: "Back", primary: true, onClick: back }],
    });
  }

  private persist(): void {
    save(this.key, this.data);
  }
}
