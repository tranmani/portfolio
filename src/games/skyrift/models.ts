import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { EnemyKind, ShipDef } from "./content";

/**
 * Every model in Skyrift is built here from a few primitives, with colours
 * baked into the vertices and flat shading, so the whole game ships without a
 * single model file. Models face -z (toward the player) unless they are the
 * player's own craft, which faces +z. One unit is one field unit.
 */

type Geo = THREE.BufferGeometry;

interface Part {
  g: Geo;
  c: number;
  p?: [number, number, number];
  r?: [number, number, number];
  s?: [number, number, number];
}

const tmp = new THREE.Object3D();
const col = new THREE.Color();

/** Bakes position, rotation, scale and colour into each part, then merges them into one geometry. */
export function build(parts: Part[]): Geo {
  const out: Geo[] = [];
  for (const q of parts) {
    const g = q.g.index ? q.g.toNonIndexed() : q.g.clone();
    q.g.dispose();
    tmp.position.set(...(q.p ?? [0, 0, 0]));
    tmp.rotation.set(...(q.r ?? [0, 0, 0]));
    tmp.scale.set(...(q.s ?? [1, 1, 1]));
    tmp.updateMatrix();
    g.applyMatrix4(tmp.matrix);
    // mergeGeometries needs the same attributes on every part.
    for (const k of Object.keys(g.attributes)) if (k !== "position") g.deleteAttribute(k);
    col.setHex(q.c);
    const n = g.attributes.position!.count;
    const c = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.set([col.r, col.g, col.b], i * 3);
    g.setAttribute("color", new THREE.BufferAttribute(c, 3));
    g.computeVertexNormals();
    out.push(g);
  }
  const m = mergeGeometries(out, false);
  for (const g of out) g.dispose();
  if (!m) throw new Error("model merge failed");
  m.computeBoundingSphere();
  return m;
}

const box = (x: number, y: number, z: number) => new THREE.BoxGeometry(x, y, z);
const cone = (r: number, h: number, seg = 6) => new THREE.ConeGeometry(r, h, seg);
const cyl = (a: number, b: number, h: number, seg = 8) => new THREE.CylinderGeometry(a, b, h, seg);
const ico = (r: number, d = 0) => new THREE.IcosahedronGeometry(r, d);
const oct = (r: number) => new THREE.OctahedronGeometry(r, 0);
const tet = (r: number) => new THREE.TetrahedronGeometry(r, 0);
const dod = (r: number) => new THREE.DodecahedronGeometry(r, 0);
const torus = (r: number, t: number, a = 6, b = 16) => new THREE.TorusGeometry(r, t, a, b);
const HALF = Math.PI / 2;

/** The player's craft, nose toward +z. Each hull has its own silhouette. */
export function shipModel(s: ShipDef): Geo {
  const body = s.color;
  const trim = s.trim;
  const dark = 0x23252e;
  const glass = 0x9fe8ff;
  if (s.id === "bulwark")
    return build([
      { g: box(0.9, 0.42, 1.7), c: body },
      { g: cone(0.42, 0.7, 4), c: body, p: [0, 0, 1.15], r: [HALF, Math.PI / 4, 0], s: [1.4, 1, 0.8] },
      { g: box(2.6, 0.16, 0.9), c: body, p: [0, -0.06, -0.1] },
      { g: box(0.36, 0.5, 0.9), c: trim, p: [1.3, 0, -0.1] },
      { g: box(0.36, 0.5, 0.9), c: trim, p: [-1.3, 0, -0.1] },
      { g: box(0.5, 0.18, 0.5), c: glass, p: [0, 0.28, 0.35] },
      { g: cyl(0.22, 0.26, 0.5), c: dark, p: [0.32, 0, -0.95], r: [HALF, 0, 0] },
      { g: cyl(0.22, 0.26, 0.5), c: dark, p: [-0.32, 0, -0.95], r: [HALF, 0, 0] },
    ]);
  if (s.id === "viper")
    return build([
      { g: cone(0.28, 2.3, 5), c: body, p: [0, 0, 0.35], r: [HALF, 0, 0] },
      { g: box(0.18, 0.06, 1.3), c: trim, p: [0.78, -0.05, 0.25], r: [0, -0.55, 0] },
      { g: box(0.18, 0.06, 1.3), c: trim, p: [-0.78, -0.05, 0.25], r: [0, 0.55, 0] },
      { g: box(1.9, 0.05, 0.42), c: body, p: [0, -0.05, -0.35] },
      { g: box(0.05, 0.42, 0.5), c: trim, p: [0.55, 0.16, -0.55] },
      { g: box(0.05, 0.42, 0.5), c: trim, p: [-0.55, 0.16, -0.55] },
      { g: box(0.22, 0.14, 0.5), c: glass, p: [0, 0.16, 0.35] },
      { g: cyl(0.16, 0.2, 0.35), c: dark, p: [0, 0, -0.85], r: [HALF, 0, 0] },
    ]);
  if (s.id === "halo")
    return build([
      { g: oct(0.5), c: body, s: [0.9, 0.6, 1.6] },
      { g: torus(0.95, 0.08, 5, 20), c: trim, r: [HALF * 0.25, 0, 0] },
      { g: box(1.7, 0.06, 0.45), c: body, p: [0, 0, -0.2] },
      { g: oct(0.22), c: glass, p: [0, 0.24, 0.3] },
      { g: cyl(0.16, 0.2, 0.3), c: dark, p: [0, 0, -0.85], r: [HALF, 0, 0] },
    ]);
  return build([
    { g: cone(0.34, 1.8, 6), c: body, p: [0, 0, 0.3], r: [HALF, 0, 0] },
    { g: box(2.2, 0.07, 0.7), c: body, p: [0, -0.05, -0.2] },
    { g: box(0.42, 0.07, 0.5), c: trim, p: [1.05, -0.02, -0.25] },
    { g: box(0.42, 0.07, 0.5), c: trim, p: [-1.05, -0.02, -0.25] },
    { g: box(0.06, 0.45, 0.45), c: trim, p: [0, 0.22, -0.5] },
    { g: box(0.26, 0.16, 0.55), c: glass, p: [0, 0.2, 0.25] },
    { g: cyl(0.2, 0.24, 0.35), c: dark, p: [0, 0, -0.7], r: [HALF, 0, 0] },
  ]);
}

export function droneModel(trim: number): Geo {
  return build([
    { g: oct(0.24), c: 0xe9edf2, s: [1, 0.6, 1.6] },
    { g: box(0.6, 0.04, 0.18), c: trim },
  ]);
}

/** Enemy hulls, sized to their hit radius of about 1 so the view scales them by r. */
export function enemyModel(k: EnemyKind): Geo {
  switch (k) {
    case "dart":
      return build([
        { g: cone(0.42, 1.5, 3), c: 0xff5a4e, r: [-HALF, 0, 0] },
        { g: box(1.5, 0.06, 0.45), c: 0x7a1d2a, p: [0, 0, 0.3] },
        { g: oct(0.16), c: 0xffe08a, p: [0, 0.12, -0.25] },
      ]);
    case "drone":
      return build([
        { g: oct(0.62), c: 0x7d8bff, s: [1, 0.7, 1] },
        { g: box(1.9, 0.12, 0.3), c: 0x2b2f6a },
        { g: box(0.3, 0.55, 0.3), c: 0x2b2f6a, p: [0.95, 0, 0] },
        { g: box(0.3, 0.55, 0.3), c: 0x2b2f6a, p: [-0.95, 0, 0] },
        { g: ico(0.22), c: 0xff4fd8, p: [0, 0, -0.45] },
      ]);
    case "spinner":
      return build([
        { g: torus(0.75, 0.16, 4, 10), c: 0xffb13d },
        { g: ico(0.38), c: 0x6a2a12 },
        { g: box(1.9, 0.14, 0.14), c: 0xffd27a },
        { g: box(0.14, 1.9, 0.14), c: 0xffd27a },
      ]);
    case "lancer":
      return build([
        { g: cone(0.36, 2, 5), c: 0x3fe0b0, r: [-HALF, 0, 0] },
        { g: box(1.6, 0.08, 0.6), c: 0x125a50, p: [0, 0, 0.4] },
        { g: box(0.08, 1.2, 0.6), c: 0x125a50, p: [0, 0, 0.4] },
        { g: ico(0.2), c: 0xff3b6b, p: [0, 0, -0.95] },
      ]);
    case "mine": {
      const parts: Part[] = [{ g: ico(0.5), c: 0x3a3440 }];
      const dirs: [number, number, number][] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
      for (const [x, y, z] of dirs) {
        const r: [number, number, number] = x ? [0, 0, -HALF * x] : y < 0 ? [Math.PI, 0, 0] : z ? [HALF * z, 0, 0] : [0, 0, 0];
        parts.push({ g: cone(0.14, 0.5, 4), c: 0xff6a3d, p: [x * 0.6, y * 0.6, z * 0.6], r });
      }
      return build(parts);
    }
    case "brute":
      return build([
        { g: dod(0.85), c: 0x8a5cff },
        { g: box(2.1, 0.5, 0.7), c: 0x3b2470, p: [0, -0.1, 0.1] },
        { g: box(0.6, 0.6, 0.6), c: 0xd0b8ff, p: [0.95, 0, -0.1] },
        { g: box(0.6, 0.6, 0.6), c: 0xd0b8ff, p: [-0.95, 0, -0.1] },
        { g: ico(0.25), c: 0xff4f8a, p: [0, 0.15, -0.78] },
      ]);
    case "rock":
      return rockModel(0x8a7a6a, 3);
    case "weaver":
      return build([
        { g: oct(0.35), c: 0xff7ad9, s: [0.8, 0.6, 1.4] },
        { g: tet(0.7), c: 0xc23aa0, p: [0.7, 0, 0.1], s: [1.2, 0.2, 0.9] },
        { g: tet(0.7), c: 0xc23aa0, p: [-0.7, 0, 0.1], s: [1.2, 0.2, 0.9] },
      ]);
  }
}

/** A lumpy rock: an icosahedron with every vertex pushed in or out. */
export function rockModel(c: number, seed: number): Geo {
  const g = new THREE.IcosahedronGeometry(1, 1);
  const p = g.attributes.position!;
  const seen = new Map<string, number>();
  for (let i = 0; i < p.count; i++) {
    const key = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
    let k = seen.get(key);
    if (k === undefined) {
      k = 0.75 + 0.45 * Math.abs(Math.sin(i * 12.9898 + seed * 78.233));
      seen.set(key, k);
    }
    p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.85, p.getZ(i) * k);
  }
  return build([{ g, c }]);
}

export function pickupModel(k: "scrap" | "repair" | "cell"): Geo {
  if (k === "repair")
    return build([
      { g: box(0.7, 0.22, 0.22), c: 0x5dff8a },
      { g: box(0.22, 0.7, 0.22), c: 0x5dff8a },
    ]);
  if (k === "cell") return build([{ g: oct(0.4), c: 0x7af7ff, s: [0.7, 1.3, 0.7] }]);
  return build([{ g: oct(0.24), c: 0xffd45a }]);
}

/** Boss cores, one look per boss. */
export function bossCore(id: string): Geo {
  if (id === "eye")
    return build([
      { g: ico(1, 1), c: 0xe8e2d6 },
      { g: cyl(0.62, 0.62, 0.2, 16), c: 0x2bd4ff, p: [0, 0, -0.9], r: [HALF, 0, 0] },
      { g: cyl(0.3, 0.3, 0.22, 12), c: 0x0b0b14, p: [0, 0, -0.97], r: [HALF, 0, 0] },
      { g: torus(1.25, 0.12, 4, 18), c: 0x8a6a4a },
    ]);
  if (id === "hydra")
    return build([
      { g: oct(1), c: 0x9ff3ff, s: [0.9, 1.4, 0.9] },
      { g: oct(0.6), c: 0x3a7fd6, p: [0, 0, -0.4], s: [1.6, 0.5, 0.6] },
      { g: torus(1.3, 0.08, 4, 6), c: 0xd8fbff, r: [HALF, 0, 0] },
    ]);
  if (id === "carrier")
    return build([
      { g: box(2.6, 0.9, 1.8), c: 0x6b6f86 },
      { g: box(1.4, 0.6, 1), c: 0x9ea4c4, p: [0, 0.6, 0.2] },
      { g: box(3.6, 0.2, 0.7), c: 0x3a3d52, p: [0, -0.3, -0.4] },
      { g: cyl(0.4, 0.4, 0.3, 10), c: 0xffcf5a, p: [0, 0, -0.95], r: [HALF, 0, 0] },
    ]);
  return build([
    { g: ico(0.9, 0), c: 0xff3fa8 },
    { g: dod(0.65), c: 0x2a0a2a, p: [0, 0, -0.2] },
    { g: torus(1.2, 0.1, 4, 12), c: 0xff9ae0, r: [0.4, 0.3, 0] },
    { g: torus(1.35, 0.08, 4, 12), c: 0xc85bff, r: [-0.5, 0.8, 0] },
  ]);
}

/** Boss parts: turrets for the eye and the carrier, crystals for the hydra, satellites for the heart. */
export function bossPart(id: string): Geo {
  if (id === "hydra")
    return build([
      { g: oct(0.8), c: 0x6fd8ff, s: [0.8, 1.3, 0.8] },
      { g: cone(0.3, 0.9, 5), c: 0xd8fbff, p: [0, 0, -0.7], r: [-HALF, 0, 0] },
    ]);
  if (id === "heart")
    return build([
      { g: ico(0.75), c: 0xc85bff },
      { g: torus(0.9, 0.06, 3, 10), c: 0xff9ae0 },
    ]);
  return build([
    { g: cyl(0.75, 0.9, 0.7, 8), c: 0x585c70, r: [HALF, 0, 0] },
    { g: box(0.25, 0.25, 1.1), c: 0x2a2c38, p: [0.25, 0, -0.6] },
    { g: box(0.25, 0.25, 1.1), c: 0x2a2c38, p: [-0.25, 0, -0.6] },
    { g: ico(0.3), c: 0xff5a4e, p: [0, 0.35, -0.2] },
  ]);
}

/** Ring and gate obstacles, flat in the x-y plane. A gate is a wall with a round hole of radius 1. */
export function ringModel(): Geo {
  return build([
    { g: torus(1, 0.09, 6, 28), c: 0xffd45a },
    { g: torus(1.14, 0.03, 3, 28), c: 0xfff2b0 },
  ]);
}

export function gateModel(): Geo {
  const shape = new THREE.Shape();
  shape.moveTo(-14, -12);
  shape.lineTo(14, -12);
  shape.lineTo(14, 12);
  shape.lineTo(-14, 12);
  shape.closePath();
  const hole = new THREE.Path();
  hole.absarc(0, 0, 1, 0, Math.PI * 2, true);
  shape.holes.push(hole);
  const wall = new THREE.ExtrudeGeometry(shape, { depth: 0.5, bevelEnabled: false, curveSegments: 24 });
  return build([
    { g: wall, c: 0x3d3350, p: [0, 0, -0.25] },
    { g: torus(1, 0.1, 4, 28), c: 0x7af7ff },
  ]);
}

/** A tall slab for pillars (along y) and beams (along x after a turn). Width 2 so it scales by r. */
export function slabModel(): Geo {
  return build([
    { g: box(2, 30, 1.2), c: 0x5a4a6a },
    { g: box(2.12, 30, 0.2), c: 0xff6a3d, p: [0, 0, -0.62] },
  ]);
}
