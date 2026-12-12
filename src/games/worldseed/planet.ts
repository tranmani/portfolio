import { Rand } from "../core/rng";
import type { BiomeDef, Terrain } from "./content";

/**
 * A world's shape: points spread evenly over a unit sphere, each the centre of
 * a tile. The tiles are the sphere's Voronoi cells, so they fit together with
 * no gaps, mostly six-sided with a few five- and seven-sided ones. Built from
 * the world's seed, so it is never saved: the same seed always gives the same
 * planet.
 */
export interface Shape {
  n: number;
  /** Tile centres, unit length, x y z per tile. */
  pos: Float64Array;
  /** Touching tiles, per tile. */
  nb: number[][];
  /** Tile corners on the unit sphere, in order around the tile, per tile. */
  poly: [number, number, number][][];
}

type V3 = [number, number, number];

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (a: V3): V3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

const cache = new Map<string, Shape>();

export function shapeFor(seed: number, n: number): Shape {
  const k = `${seed}:${n}`;
  const hit = cache.get(k);
  if (hit) return hit;
  const s = build(seed, n);
  if (cache.size > 12) cache.delete(cache.keys().next().value!);
  cache.set(k, s);
  return s;
}

function build(seed: number, n: number): Shape {
  const r = new Rand(seed ^ 0x5eed);
  // A Fibonacci spiral spreads points evenly; a small nudge makes the tiles look grown, not machined.
  const pts: V3[] = [];
  const golden = Math.PI * (3 - Math.sqrt(5));
  const turn = r.next() * Math.PI * 2;
  for (let i = 0; i < n; i++) {
    const y = 1 - ((i + 0.5) / n) * 2;
    const rad = Math.sqrt(1 - y * y);
    const th = golden * i + turn;
    pts.push([Math.cos(th) * rad, y, Math.sin(th) * rad]);
  }
  const step = Math.sqrt((4 * Math.PI) / n);
  for (const p of pts) {
    const q = norm([p[0] + r.range(-1, 1) * step * 0.18, p[1] + r.range(-1, 1) * step * 0.18, p[2] + r.range(-1, 1) * step * 0.18]);
    p[0] = q[0];
    p[1] = q[1];
    p[2] = q[2];
  }

  // Nearest points first: the hull faces of evenly spread points only join near neighbours.
  const near: number[][] = pts.map((p, i) =>
    pts
      .map((q, j) => [j, dot(p, q)] as const)
      .filter(([j]) => j !== i)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 14)
      .map(([j]) => j),
  );

  // Convex hull faces = spherical Delaunay triangles. A triangle is a face when no other point lies outside its plane.
  const faces: [number, number, number][] = [];
  const seen = new Set<string>();
  for (let i = 0; i < n; i++) {
    const cand = near[i]!.slice(0, 10);
    for (let a = 0; a < cand.length; a++) {
      for (let b = a + 1; b < cand.length; b++) {
        const j = cand[a]!;
        const k = cand[b]!;
        const key = [i, j, k].sort((x, y) => x - y).join(",");
        if (seen.has(key)) continue;
        const P = pts[i]!;
        let nrm = cross(sub(pts[j]!, P), sub(pts[k]!, P));
        let d = dot(nrm, P);
        if (Math.abs(d) < 1e-12) continue;
        if (d < 0) {
          nrm = [-nrm[0], -nrm[1], -nrm[2]];
          d = -d;
        }
        let ok = true;
        for (const m of near[i]!) {
          if (m === j || m === k) continue;
          if (dot(nrm, pts[m]!) > d + 1e-12) {
            ok = false;
            break;
          }
        }
        if (!ok) continue;
        seen.add(key);
        // Keep each face counter-clockwise seen from outside.
        const out = dot(cross(sub(pts[j]!, P), sub(pts[k]!, P)), P) > 0;
        faces.push(out ? [i, j, k] : [i, k, j]);
      }
    }
  }

  const nbSet: Set<number>[] = pts.map(() => new Set());
  const around: number[][] = pts.map(() => []);
  const centre: V3[] = faces.map(([a, b, c]) => {
    const A = pts[a]!;
    return norm(cross(sub(pts[b]!, A), sub(pts[c]!, A)));
  });
  faces.forEach(([a, b, c], f) => {
    nbSet[a]!.add(b).add(c);
    nbSet[b]!.add(a).add(c);
    nbSet[c]!.add(a).add(b);
    around[a]!.push(f);
    around[b]!.push(f);
    around[c]!.push(f);
  });

  const poly: V3[][] = pts.map((p, i) => {
    // Order the corners by angle in the tile's tangent plane.
    const up: V3 = Math.abs(p[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    const e1 = norm(cross(up, p));
    const e2 = cross(p, e1);
    return around[i]!
      .map((f) => centre[f]!)
      .map((c) => [c, Math.atan2(dot(c, e2), dot(c, e1))] as const)
      .sort((x, y) => x[1] - y[1])
      .map(([c]) => c);
  });

  const pos = new Float64Array(n * 3);
  pts.forEach((p, i) => pos.set(p, i * 3));
  // Neighbours in the same order as the corners, so a tile's sides line up with them.
  const nb = pts.map((_, i) => [...nbSet[i]!].sort((x, y) => x - y));
  return { n, pos, nb, poly };
}

/** Smooth noise on the sphere from a few seeded waves, for terrain that forms seas and ranges instead of salt and pepper. */
function field(r: Rand): (p: V3) => number {
  const waves = Array.from({ length: 7 }, (_, i) => {
    const d = norm([r.range(-1, 1), r.range(-1, 1), r.range(-1, 1)]);
    return { d, f: 1.6 + i * 0.9, ph: r.next() * Math.PI * 2, a: 1 / (1 + i * 0.55) };
  });
  return (p) => waves.reduce((s, w) => s + Math.sin(dot(p, w.d) * w.f * Math.PI + w.ph) * w.a, 0);
}

/**
 * Deals terrain by rank: the lowest share of tiles become water, ice gathers
 * at the poles, and the rest sorts into sand, ash and rock by a second field.
 */
export function terrainFor(shape: Shape, biome: BiomeDef, seed: number): Terrain[] {
  const r = new Rand(seed ^ 0x7e44);
  const height = field(r);
  const dry = field(r);
  const n = shape.n;
  const p = (i: number): V3 => [shape.pos[i * 3]!, shape.pos[i * 3 + 1]!, shape.pos[i * 3 + 2]!];
  const out: (Terrain | null)[] = new Array(n).fill(null);
  const count = (share: number) => Math.round(share * n);

  // Ice: the tiles nearest the poles, a little ragged.
  const ice = count(biome.mix.ice);
  const byPole = [...Array(n).keys()].sort((a, b) => Math.abs(p(b)[1]) + height(p(b)) * 0.08 - (Math.abs(p(a)[1]) + height(p(a)) * 0.08));
  for (let k = 0; k < ice; k++) out[byPole[k]!] = "ice";

  const rest = [...Array(n).keys()].filter((i) => !out[i]);
  const water = count(biome.mix.water);
  rest.sort((a, b) => height(p(a)) - height(p(b)));
  for (let k = 0; k < water && k < rest.length; k++) out[rest[k]!] = "water";

  const land = rest.filter((i) => !out[i]).sort((a, b) => dry(p(b)) - dry(p(a)));
  const sand = count(biome.mix.sand);
  const ash = count(biome.mix.ash);
  land.forEach((i, k) => {
    out[i] = k < sand ? "sand" : k < sand + ash ? "ash" : "rock";
  });
  return out as Terrain[];
}
