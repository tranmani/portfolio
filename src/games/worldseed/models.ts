import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { CardId } from "./content";

/**
 * Every living thing on a Worldseed planet is built here from a few
 * primitives with colours baked into the vertices, so the game ships without
 * model files. A model stands on y = 0 with +y up and fits a tile one unit
 * across; the view scales it to the planet's tile size.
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

function build(parts: Part[]): Geo {
  const out: Geo[] = [];
  for (const q of parts) {
    const g = q.g.index ? q.g.toNonIndexed() : q.g.clone();
    q.g.dispose();
    tmp.position.set(...(q.p ?? [0, 0, 0]));
    tmp.rotation.set(...(q.r ?? [0, 0, 0]));
    tmp.scale.set(...(q.s ?? [1, 1, 1]));
    tmp.updateMatrix();
    g.applyMatrix4(tmp.matrix);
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

const cone = (r: number, h: number, seg = 6) => new THREE.ConeGeometry(r, h, seg);
const cyl = (a: number, b: number, h: number, seg = 7) => new THREE.CylinderGeometry(a, b, h, seg);
const ico = (r: number, d = 0) => new THREE.IcosahedronGeometry(r, d);
const dome = (r: number) => new THREE.SphereGeometry(r, 7, 4, 0, Math.PI * 2, 0, Math.PI / 2);
const torus = (r: number, t: number) => new THREE.TorusGeometry(r, t, 5, 12);
const box = (x: number, y: number, z: number) => new THREE.BoxGeometry(x, y, z);

/** Points around a ring, for scattering the parts of a model. */
const around = (k: number, r: number, turn = 0): [number, number][] =>
  Array.from({ length: k }, (_, i) => {
    const a = (i / k) * Math.PI * 2 + turn;
    return [Math.cos(a) * r, Math.sin(a) * r];
  });

function lichen(): Geo {
  const spots = [[0, 0, 0.16], ...around(4, 0.22, 0.4).map(([x, z], i) => [x, z, 0.09 + (i % 2) * 0.04])] as [number, number, number][];
  return build(spots.map(([x, z, r], i) => ({ g: cyl(r, r * 1.15, 0.05, 7), c: [0xc7cf6a, 0xd9b85a, 0xa9c060][i % 3]!, p: [x, 0.025, z] })));
}

function algae(): Geo {
  return build(around(5, 0.2, 0.3).map(([x, z], i) => ({ g: cyl(0.1 + (i % 3) * 0.03, 0.12, 0.03, 6), c: i % 2 ? 0x46c08a : 0x2f9f74, p: [x, 0.015, z] })));
}

function dunegrass(): Geo {
  const parts: Part[] = [];
  for (const [x, z] of [[0, 0] as [number, number], ...around(3, 0.2, 0.5)]) {
    for (let k = 0; k < 3; k++) parts.push({ g: cone(0.025, 0.3, 4), c: k ? 0xd8c56c : 0xb8a24a, p: [x + (k - 1) * 0.03, 0.15, z], r: [(k - 1) * 0.3, 0, (k - 1) * 0.25] });
  }
  return build(parts);
}

function moss(): Geo {
  return build([
    { g: dome(0.24), c: 0x5f9e3a, s: [1, 0.55, 1] },
    { g: dome(0.15), c: 0x77b448, p: [0.2, 0, 0.08], s: [1, 0.6, 1] },
    { g: dome(0.13), c: 0x4f8a32, p: [-0.16, 0, -0.14], s: [1, 0.6, 1] },
  ]);
}

function kelp(): Geo {
  const parts: Part[] = [];
  around(3, 0.13, 0.2).forEach(([x, z], i) => {
    const h = 0.5 + i * 0.12;
    parts.push({ g: cyl(0.025, 0.035, h, 5), c: 0x2e8b6a, p: [x, h / 2, z], r: [0.1 * (i - 1), 0, 0.12] });
    parts.push({ g: ico(0.06), c: 0x49a86f, p: [x + 0.03, h * 0.7, z], s: [1.5, 0.6, 0.6] });
  });
  return build(parts);
}

function meadow(): Geo {
  const parts: Part[] = [{ g: cyl(0.34, 0.36, 0.05, 8), c: 0x8cc94a, p: [0, 0.025, 0] }];
  around(7, 0.24, 0.1).forEach(([x, z], i) => parts.push({ g: cone(0.04, 0.16, 4), c: i % 3 ? 0x9fd858 : 0x6fb03a, p: [x, 0.11, z] }));
  parts.push({ g: ico(0.035), c: 0xfff2a0, p: [0.1, 0.09, -0.05] }, { g: ico(0.035), c: 0xffffff, p: [-0.12, 0.09, 0.08] });
  return build(parts);
}

function tree(): Geo {
  return build([
    { g: cyl(0.045, 0.07, 0.34, 6), c: 0x7a5232, p: [0, 0.17, 0] },
    { g: cone(0.26, 0.44, 7), c: 0x2f7d3b, p: [0, 0.48, 0] },
    { g: cone(0.2, 0.36, 7), c: 0x3a944a, p: [0, 0.7, 0] },
    { g: cone(0.12, 0.24, 7), c: 0x4aa858, p: [0, 0.88, 0] },
  ]);
}

function blossom(): Geo {
  const parts: Part[] = [{ g: cyl(0.3, 0.32, 0.04, 8), c: 0x8cc94a, p: [0, 0.02, 0] }];
  around(5, 0.18, 0.2).forEach(([x, z], i) => {
    parts.push({ g: cyl(0.012, 0.012, 0.22, 4), c: 0x5a9a3a, p: [x, 0.13, z] });
    parts.push({ g: ico(0.07), c: [0xef7fb0, 0xffb3d1, 0xd8609a][i % 3]!, p: [x, 0.26, z] });
  });
  parts.push({ g: ico(0.05), c: 0xffe08a, p: [0, 0.18, 0] });
  return build(parts);
}

function coral(): Geo {
  const parts: Part[] = [];
  const cols = [0xff8a6a, 0xff6f91, 0xffb36a];
  around(4, 0.14, 0.6).forEach(([x, z], i) => {
    const h = 0.26 + (i % 2) * 0.1;
    parts.push({ g: cyl(0.025, 0.05, h, 5), c: cols[i % 3]!, p: [x, h / 2, z], r: [x * 1.6, 0, -z * 1.6] });
    parts.push({ g: ico(0.045), c: cols[(i + 1) % 3]!, p: [x * 1.5, h, z * 1.5] });
  });
  parts.push({ g: dome(0.12), c: 0xff9a7a });
  return build(parts);
}

function cactus(): Geo {
  return build([
    { g: cyl(0.08, 0.09, 0.5, 7), c: 0x6fae5a, p: [0, 0.25, 0] },
    { g: dome(0.08), c: 0x6fae5a, p: [0, 0.5, 0] },
    { g: cyl(0.05, 0.05, 0.16, 6), c: 0x5f9e4a, p: [0.13, 0.28, 0], r: [0, 0, Math.PI / 2] },
    { g: cyl(0.045, 0.05, 0.16, 6), c: 0x5f9e4a, p: [0.2, 0.36, 0] },
    { g: cyl(0.045, 0.05, 0.12, 6), c: 0x5f9e4a, p: [-0.12, 0.2, 0], r: [0, 0, Math.PI / 2] },
    { g: cyl(0.04, 0.045, 0.14, 6), c: 0x5f9e4a, p: [-0.18, 0.27, 0] },
    { g: ico(0.04), c: 0xff7aa8, p: [0, 0.57, 0] },
  ]);
}

function fern(): Geo {
  const parts: Part[] = [{ g: dome(0.18), c: 0x4f8a32, s: [1, 0.4, 1] }];
  around(6, 0.0, 0).forEach((_, i) => {
    const a = (i / 6) * Math.PI * 2;
    parts.push({ g: cone(0.06, 0.42, 4), c: i % 2 ? 0x4caf6e : 0x3d9a5a, p: [Math.cos(a) * 0.12, 0.18, Math.sin(a) * 0.12], r: [Math.sin(a) * 0.7, 0, -Math.cos(a) * 0.7], s: [1, 1, 0.35] });
  });
  return build(parts);
}

function hive(): Geo {
  return build([
    { g: cyl(0.06, 0.06, 0.3, 5), c: 0x7a5232, p: [0, 0.15, 0] },
    { g: cyl(0.12, 0.17, 0.1, 8), c: 0xf2b632, p: [0, 0.32, 0] },
    { g: cyl(0.16, 0.18, 0.1, 8), c: 0xe0a020, p: [0, 0.42, 0] },
    { g: cyl(0.12, 0.16, 0.1, 8), c: 0xf2b632, p: [0, 0.52, 0] },
    { g: dome(0.12), c: 0xe0a020, p: [0, 0.57, 0] },
    { g: cyl(0.04, 0.04, 0.02, 6), c: 0x3a2a10, p: [0, 0.42, 0.17], r: [Math.PI / 2, 0, 0] },
  ]);
}

function burrow(): Geo {
  return build([
    { g: dome(0.26), c: 0xb07a4f, s: [1, 0.45, 1] },
    { g: cyl(0.08, 0.09, 0.03, 8), c: 0x3a2418, p: [0.06, 0.11, 0.06] },
    { g: dome(0.07), c: 0xc9a080, p: [-0.16, 0.06, 0.02] },
  ]);
}

function nest(): Geo {
  return build([
    { g: torus(0.16, 0.06), c: 0xa9824a, p: [0, 0.06, 0], r: [Math.PI / 2, 0, 0] },
    { g: cyl(0.16, 0.12, 0.05, 8), c: 0x8a6a3a, p: [0, 0.03, 0] },
    { g: ico(0.06, 1), c: 0xd8f0ff, p: [0.04, 0.09, 0.02], s: [1, 1.25, 1] },
    { g: ico(0.055, 1), c: 0xb8e0ff, p: [-0.05, 0.09, -0.03], s: [1, 1.25, 1] },
  ]);
}

function shoal(): Geo {
  const parts: Part[] = [];
  around(5, 0.2, 0).forEach(([x, z], i) => {
    const a = (i / 5) * Math.PI * 2;
    parts.push({ g: cone(0.04, 0.13, 4), c: i % 2 ? 0x6ad0e8 : 0xffd06a, p: [x, 0.05 + (i % 2) * 0.03, z], r: [0, -a, Math.PI / 2] });
  });
  return build(parts);
}

const MAKERS: Record<string, () => Geo> = { lichen, algae, dunegrass, moss, kelp, meadow, tree, blossom, coral, cactus, fern, hive, burrow, nest, shoal };

const cache = new Map<string, Geo>();
export function lifeModel(id: CardId): Geo {
  let g = cache.get(id);
  if (!g) {
    const make = MAKERS[id];
    g = make ? make() : build([{ g: ico(0.1), c: 0xffffff }]);
    cache.set(id, g);
  }
  return g;
}

/** The falling rock of a meteor. */
export function meteorModel(): Geo {
  return build([
    { g: ico(0.5, 0), c: 0x6a5a52 },
    { g: ico(0.3, 0), c: 0x8a6a5a, p: [0.25, 0.2, 0.1] },
    { g: ico(0.25, 0), c: 0x5a4a44, p: [-0.2, -0.2, 0.15] },
  ]);
}

/** A small rock pile placed on rock tiles so stone worlds do not look flat. */
export function pebbleModel(): Geo {
  return build([
    { g: ico(0.09, 0), c: 0x8a8378, p: [0.12, 0.04, 0.05] },
    { g: ico(0.06, 0), c: 0x9a9388, p: [-0.1, 0.03, -0.08] },
    { g: box(0.08, 0.06, 0.07), c: 0x7a7368, p: [0.02, 0.03, 0.14], r: [0.3, 0.5, 0.2] },
  ]);
}
