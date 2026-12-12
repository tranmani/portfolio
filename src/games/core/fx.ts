/**
 * Shared screen effects for the 2D games: particle bursts, expanding rings,
 * floating text and screen shake. Every effect lives in a fixed pool that is
 * filled once, so a busy frame makes no garbage for the phone to collect.
 */

interface Part {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  grav: number;
  spin: number;
  color: string;
  /** 0 a square chip, 1 a soft glow drawn with additive light, 2 a spinning shard. */
  kind: number;
}
interface Ring {
  x: number;
  y: number;
  r: number;
  max: number;
  life: number;
  dur: number;
  color: string;
  width: number;
}
interface Text {
  x: number;
  y: number;
  life: number;
  dur: number;
  text: string;
  color: string;
  size: number;
}

export interface BurstOpts {
  speed?: number;
  size?: number;
  grav?: number;
  life?: number;
  /** 0 chips, 1 glowing motes, 2 spinning shards. */
  kind?: number;
  /** Throws the burst mostly in one direction, in radians, with this spread. */
  dir?: number;
  spread?: number;
}

const glows = new Map<string, HTMLCanvasElement>();

/** A soft round glow in one colour, made once and reused for every mote. */
export function glowSprite(color: string): HTMLCanvasElement {
  let g = glows.get(color);
  if (g) return g;
  g = document.createElement("canvas");
  g.width = g.height = 64;
  const c = g.getContext("2d")!;
  const gr = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, color);
  gr.addColorStop(0.4, color);
  gr.addColorStop(1, "rgba(0,0,0,0)");
  c.globalAlpha = 1;
  c.fillStyle = gr;
  c.fillRect(0, 0, 64, 64);
  // Soften the middle stop so the glow falls off smoothly instead of a hard disc.
  c.globalCompositeOperation = "destination-in";
  const fade = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  fade.addColorStop(0, "rgba(0,0,0,1)");
  fade.addColorStop(0.5, "rgba(0,0,0,0.45)");
  fade.addColorStop(1, "rgba(0,0,0,0)");
  c.fillStyle = fade;
  c.fillRect(0, 0, 64, 64);
  glows.set(color, g);
  return g;
}

export class Fx {
  private parts: Part[] = [];
  private nParts = 0;
  private rings: Ring[] = [];
  private nRings = 0;
  private texts: Text[] = [];
  private nTexts = 0;
  shake = 0;
  /** Seconds of hit-stop left: the game skips its simulation while this runs. */
  freeze = 0;

  constructor(
    private maxParts = 220,
    private maxRings = 16,
    private maxTexts = 20,
  ) {}

  get busy(): boolean {
    return this.nParts > 0 || this.nRings > 0 || this.nTexts > 0 || this.shake > 0.2;
  }

  clear(): void {
    this.nParts = this.nRings = this.nTexts = 0;
    this.shake = this.freeze = 0;
  }

  kick(n: number): void {
    this.shake = Math.min(18, Math.max(this.shake, n));
  }

  /** A short pause on a big hit, capped so it never feels like lag. */
  stop(s: number): void {
    this.freeze = Math.min(0.12, Math.max(this.freeze, s));
  }

  burst(x: number, y: number, n: number, color: string, o: BurstOpts = {}): void {
    const speed = o.speed ?? 120;
    for (let i = 0; i < n; i++) {
      if (this.nParts >= this.maxParts) return;
      let p = this.parts[this.nParts];
      if (!p) {
        p = { x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, size: 3, grav: 0, spin: 0, color, kind: 0 };
        this.parts.push(p);
      }
      this.nParts++;
      const a = o.dir !== undefined ? o.dir + (Math.random() - 0.5) * (o.spread ?? 1.2) : Math.random() * Math.PI * 2;
      const v = speed * (0.35 + Math.random() * 0.75);
      p.x = x;
      p.y = y;
      p.vx = Math.cos(a) * v;
      p.vy = Math.sin(a) * v;
      p.max = p.life = (o.life ?? 0.6) * (0.6 + Math.random() * 0.6);
      p.size = (o.size ?? 3) * (0.6 + Math.random() * 0.8);
      p.grav = o.grav ?? 0;
      p.spin = (Math.random() - 0.5) * 14;
      p.color = color;
      p.kind = o.kind ?? 0;
    }
  }

  ring(x: number, y: number, color: string, max = 40, dur = 0.4, width = 3): void {
    if (this.nRings >= this.maxRings) return;
    let r = this.rings[this.nRings];
    if (!r) {
      r = { x: 0, y: 0, r: 0, max, life: 0, dur, color, width };
      this.rings.push(r);
    }
    this.nRings++;
    Object.assign(r, { x, y, r: 0, max, life: dur, dur, color, width });
  }

  text(x: number, y: number, text: string, color = "#fff6dc", size = 14, dur = 0.8): void {
    if (this.nTexts >= this.maxTexts) return;
    let t = this.texts[this.nTexts];
    if (!t) {
      t = { x: 0, y: 0, life: 0, dur, text, color, size };
      this.texts.push(t);
    }
    this.nTexts++;
    Object.assign(t, { x, y, life: dur, dur, text, color, size });
  }

  step(dt: number): void {
    this.shake *= Math.exp(-10 * dt);
    if (this.shake < 0.2) this.shake = 0;
    this.freeze = Math.max(0, this.freeze - dt);
    for (let i = 0; i < this.nParts; ) {
      const p = this.parts[i]!;
      p.life -= dt;
      if (p.life <= 0) {
        this.swap(this.parts, i, --this.nParts);
        continue;
      }
      p.vy += p.grav * dt;
      p.vx *= 1 - 1.5 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      i++;
    }
    for (let i = 0; i < this.nRings; ) {
      const r = this.rings[i]!;
      r.life -= dt;
      if (r.life <= 0) {
        this.swap(this.rings, i, --this.nRings);
        continue;
      }
      const k = 1 - r.life / r.dur;
      r.r = r.max * (1 - (1 - k) * (1 - k));
      i++;
    }
    for (let i = 0; i < this.nTexts; ) {
      const t = this.texts[i]!;
      t.life -= dt;
      if (t.life <= 0) {
        this.swap(this.texts, i, --this.nTexts);
        continue;
      }
      t.y -= 34 * dt;
      i++;
    }
  }

  /** The shake offset to add to the camera this frame. */
  offset(): [number, number] {
    if (!this.shake) return [0, 0];
    return [(Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake];
  }

  draw(c: CanvasRenderingContext2D, font = "Nunito, system-ui, sans-serif"): void {
    for (let i = 0; i < this.nRings; i++) {
      const r = this.rings[i]!;
      c.globalAlpha = Math.max(0, r.life / r.dur);
      c.strokeStyle = r.color;
      c.lineWidth = r.width;
      c.beginPath();
      c.arc(r.x, r.y, r.r, 0, Math.PI * 2);
      c.stroke();
    }
    let glowing = false;
    for (let i = 0; i < this.nParts; i++) {
      const p = this.parts[i]!;
      const k = p.life / p.max;
      if (p.kind === 1) {
        if (!glowing) {
          c.globalCompositeOperation = "lighter";
          glowing = true;
        }
        c.globalAlpha = Math.min(1, k * 1.6);
        const s = p.size * 4 * (0.5 + k * 0.5);
        c.drawImage(glowSprite(p.color), p.x - s / 2, p.y - s / 2, s, s);
        continue;
      }
      if (glowing) {
        c.globalCompositeOperation = "source-over";
        glowing = false;
      }
      c.globalAlpha = Math.min(1, k * 2);
      c.fillStyle = p.color;
      const s = p.size * (0.4 + k * 0.6);
      if (p.kind === 2) {
        const a = p.spin * (p.max - p.life);
        const cs = Math.cos(a) * s;
        const sn = Math.sin(a) * s;
        c.beginPath();
        c.moveTo(p.x + cs, p.y + sn);
        c.lineTo(p.x - sn * 0.6, p.y + cs * 0.6);
        c.lineTo(p.x - cs, p.y - sn);
        c.closePath();
        c.fill();
      } else c.fillRect(p.x - s / 2, p.y - s / 2, s, s);
    }
    if (glowing) c.globalCompositeOperation = "source-over";
    if (this.nTexts) {
      c.textAlign = "center";
      c.textBaseline = "middle";
      for (let i = 0; i < this.nTexts; i++) {
        const t = this.texts[i]!;
        const k = t.life / t.dur;
        // Pops in big, then settles and fades.
        const pop = k > 0.8 ? 1 + (k - 0.8) * 2.5 : 1;
        c.globalAlpha = Math.min(1, k * 2.5);
        c.font = `800 ${Math.round(t.size * pop)}px ${font}`;
        c.lineWidth = 3;
        c.strokeStyle = "rgba(20,12,30,0.75)";
        c.strokeText(t.text, t.x, t.y);
        c.fillStyle = t.color;
        c.fillText(t.text, t.x, t.y);
      }
    }
    c.globalAlpha = 1;
  }

  private swap<T>(arr: T[], i: number, last: number): void {
    const tmp = arr[i]!;
    arr[i] = arr[last]!;
    arr[last] = tmp;
  }
}
