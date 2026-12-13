import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { NAMED, type Tree } from "./content";

/**
 * Every building, tree, crate and the gull is built here from a few
 * primitives with colours baked into the vertices, so the game ships without
 * model files. A model stands on y = 0, +y up, and fits a plot one unit
 * across. Parts that turn (windmill sails, the lighthouse beam) come back as a
 * second geometry with the point they turn around.
 */

type Geo = THREE.BufferGeometry;
type V3 = [number, number, number];

interface Part {
  g: Geo;
  c: number;
  p?: V3;
  r?: V3;
  s?: V3;
}

export interface Model {
  body: Geo;
  /** A part that turns around `at` on its local z axis (sails) or y axis (beam). */
  spin?: { g: Geo; at: V3; axis: "y" | "z" };
  /** Height of the roof top, for where coins rise from. */
  top: number;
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

const box = (x: number, y: number, z: number) => new THREE.BoxGeometry(x, y, z);
const cyl = (a: number, b: number, h: number, seg = 8) => new THREE.CylinderGeometry(a, b, h, seg);
const cone = (r: number, h: number, seg = 8) => new THREE.ConeGeometry(r, h, seg);
const ico = (r: number, d = 0) => new THREE.IcosahedronGeometry(r, d);
const dome = (r: number, seg = 10) => new THREE.SphereGeometry(r, seg, 5, 0, Math.PI * 2, 0, Math.PI / 2);

/** A gable roof: a triangle w wide and h tall, d deep, its base on y = 0. */
function gable(w: number, h: number, d: number): Geo {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0);
  s.lineTo(w / 2, 0);
  s.lineTo(0, h);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false });
  g.translate(0, 0, -d / 2);
  return g;
}

const WOOD = 0x9a6a3e;
const DARK = 0x5b3a24;
const STONE = 0xc9c2b4;
const GREY = 0x8d8a86;
const GLASS = 0x9fd8ff;
const GOLD = 0xf2c14e;
const STRAW = 0xe0b75c;
const DOOR = 0x6b4228;
const LAMP = 0xfff1a8;

/** A house body with a gable roof, door and windows facing the camera (+z). */
function house(w: number, h: number, d: number, wall: number, roof: number, at: V3 = [0, 0, 0], roofH = 0.32): Part[] {
  const [x, y, z] = at;
  return [
    { g: box(w, h, d), c: wall, p: [x, y + h / 2, z] },
    { g: gable(w + 0.08, roofH, d + 0.1), c: roof, p: [x, y + h, z] },
    { g: box(0.13, Math.min(0.22, h * 0.6), 0.02), c: DOOR, p: [x, y + Math.min(0.11, h * 0.3), z + d / 2 + 0.01] },
    ...(w > 0.36 ? ([-1, 1] as const).map<Part>((sx) => ({ g: box(0.09, 0.09, 0.02), c: GLASS, p: [x + sx * w * 0.3, y + h * 0.62, z + d / 2 + 0.01] })) : []),
  ];
}

function tent(roof: number): Model {
  return {
    body: build([
      { g: cone(0.3, 0.42, 4), c: roof, p: [0, 0.21, 0], r: [0, Math.PI / 4, 0] },
      { g: cone(0.1, 0.24, 3), c: DARK, p: [0, 0.12, 0.17], r: [0, Math.PI, 0] },
      { g: cyl(0.012, 0.012, 0.14, 4), c: DARK, p: [0, 0.48, 0] },
    ]),
    top: 0.5,
  };
}

function hut(): Model {
  return {
    body: build([
      { g: cyl(0.24, 0.26, 0.24, 9), c: WOOD, p: [0, 0.12, 0] },
      { g: cone(0.34, 0.3, 9), c: STRAW, p: [0, 0.39, 0] },
      { g: box(0.11, 0.17, 0.02), c: DOOR, p: [0, 0.085, 0.25] },
    ]),
    top: 0.55,
  };
}

function cabin(roof: number): Model {
  return {
    body: build([
      ...house(0.5, 0.26, 0.42, WOOD, roof),
      ...[0.06, 0.13, 0.2].map<Part>((y) => ({ g: box(0.52, 0.015, 0.44), c: DARK, p: [0, y, 0] })),
    ]),
    top: 0.6,
  };
}

function cottage(wall: number, roof: number): Model {
  return {
    body: build([...house(0.56, 0.32, 0.46, wall, roof, [0, 0, 0], 0.34), { g: box(0.08, 0.2, 0.08), c: 0xa0563c, p: [0.16, 0.58, -0.06] }, { g: box(0.3, 0.04, 0.1), c: 0x5fae4a, p: [0, 0.02, 0.3] }]),
    top: 0.7,
  };
}

function windmill(wall: number, roof: number): Model {
  const sails: Part[] = [];
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2;
    sails.push({ g: box(0.07, 0.36, 0.012), c: 0xf4ecdc, p: [Math.sin(a) * 0.2, Math.cos(a) * 0.2, 0], r: [0, 0, -a] });
    sails.push({ g: box(0.012, 0.4, 0.02), c: DARK, p: [Math.sin(a) * 0.2, Math.cos(a) * 0.2, 0.005], r: [0, 0, -a] });
  }
  sails.push({ g: cyl(0.04, 0.04, 0.06, 8), c: DARK, r: [Math.PI / 2, 0, 0] });
  return {
    body: build([
      { g: cyl(0.16, 0.25, 0.7, 8), c: wall, p: [0, 0.35, 0] },
      { g: cone(0.21, 0.26, 8), c: roof, p: [0, 0.83, 0] },
      { g: box(0.12, 0.2, 0.02), c: DOOR, p: [0, 0.1, 0.24] },
      { g: box(0.08, 0.08, 0.02), c: GLASS, p: [0, 0.42, 0.2] },
    ]),
    spin: { g: build(sails), at: [0, 0.72, 0.2], axis: "z" },
    top: 1.0,
  };
}

function farmhouse(wall: number, roof: number): Model {
  return {
    body: build([
      ...house(0.5, 0.34, 0.44, 0xc0463a, roof, [-0.1, 0, 0], 0.32),
      { g: box(0.36, 0.04, 0.02), c: wall, p: [-0.1, 0.25, 0.23] },
      { g: cyl(0.12, 0.12, 0.58, 10), c: STONE, p: [0.27, 0.29, -0.05] },
      { g: dome(0.12), c: GREY, p: [0.27, 0.58, -0.05] },
      { g: box(0.12, 0.08, 0.12), c: STRAW, p: [0.22, 0.04, 0.28] },
    ]),
    top: 0.8,
  };
}

function inn(wall: number, roof: number): Model {
  return {
    body: build([
      ...house(0.66, 0.56, 0.46, wall, roof, [0, 0, 0], 0.34),
      { g: box(0.66, 0.035, 0.03), c: DARK, p: [0, 0.29, 0.245] },
      ...([-1, 1] as const).map<Part>((sx) => ({ g: box(0.1, 0.1, 0.02), c: GLASS, p: [sx * 0.2, 0.42, 0.24] })),
      { g: box(0.02, 0.16, 0.02), c: DARK, p: [0.28, 0.2, 0.3] },
      { g: box(0.14, 0.09, 0.02), c: GOLD, p: [0.28, 0.24, 0.32] },
      { g: box(0.08, 0.16, 0.08), c: 0xa0563c, p: [-0.2, 0.92, -0.08] },
    ]),
    top: 1.0,
  };
}

function clockTower(wall: number, roof: number): Model {
  return {
    body: build([
      { g: box(0.62, 0.3, 0.5), c: STONE, p: [0, 0.15, 0] },
      { g: box(0.3, 0.85, 0.3), c: wall, p: [0, 0.6, 0] },
      { g: cyl(0.11, 0.11, 0.02, 14), c: 0xffffff, p: [0, 0.82, 0.16], r: [Math.PI / 2, 0, 0] },
      { g: box(0.012, 0.08, 0.01), c: DARK, p: [0, 0.85, 0.175] },
      { g: box(0.06, 0.012, 0.01), c: DARK, p: [0.025, 0.82, 0.175] },
      { g: cone(0.25, 0.36, 4), c: roof, p: [0, 1.21, 0], r: [0, Math.PI / 4, 0] },
      { g: ico(0.035), c: GOLD, p: [0, 1.42, 0] },
      { g: box(0.13, 0.2, 0.02), c: DOOR, p: [0, 0.1, 0.26] },
    ]),
    top: 1.45,
  };
}

function manor(wall: number, roof: number): Model {
  const pillars: Part[] = [-0.15, -0.05, 0.05, 0.15].map((x) => ({ g: cyl(0.02, 0.02, 0.36, 6), c: 0xffffff, p: [x, 0.18, 0.29] }));
  return {
    body: build([
      ...house(0.46, 0.52, 0.46, wall, roof, [0, 0, 0], 0.32),
      ...house(0.26, 0.38, 0.4, wall, roof, [-0.36, 0, 0.02], 0.22),
      ...house(0.26, 0.38, 0.4, wall, roof, [0.36, 0, 0.02], 0.22),
      ...pillars,
      { g: box(0.42, 0.04, 0.14), c: 0xffffff, p: [0, 0.37, 0.28] },
      { g: box(0.86, 0.03, 0.12), c: 0x5fae4a, p: [0, 0.015, 0.36] },
    ]),
    top: 0.95,
  };
}

function lighthouse(roof: number): Model {
  const parts: Part[] = [];
  const bands = 5;
  for (let k = 0; k < bands; k++) {
    const y0 = k * 0.2;
    const r0 = 0.22 - k * 0.022;
    parts.push({ g: cyl(r0 - 0.022, r0, 0.2, 12), c: k % 2 ? 0xffffff : 0xd9443c, p: [0, y0 + 0.1, 0] });
  }
  parts.push(
    { g: cyl(0.16, 0.16, 0.04, 12), c: DARK, p: [0, 1.02, 0] },
    { g: cyl(0.1, 0.1, 0.18, 10), c: LAMP, p: [0, 1.13, 0] },
    { g: cone(0.15, 0.18, 12), c: roof, p: [0, 1.31, 0] },
    { g: box(0.1, 0.16, 0.02), c: DOOR, p: [0, 0.08, 0.215] },
    { g: cyl(0.34, 0.36, 0.06, 10), c: STONE, p: [0, 0.03, 0] },
  );
  const beam = new THREE.ConeGeometry(0.16, 1.4, 10, 1, true);
  beam.rotateZ(Math.PI / 2);
  beam.translate(0.72, 0, 0);
  return { body: build(parts), spin: { g: build([{ g: beam, c: LAMP }]), at: [0, 1.13, 0], axis: "y" }, top: 1.45 };
}

function castle(wall: number, roof: number): Model {
  const parts: Part[] = [{ g: box(0.5, 0.6, 0.5), c: STONE, p: [0, 0.3, 0] }];
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
    parts.push({ g: cyl(0.11, 0.12, 0.78, 8), c: STONE, p: [x * 0.29, 0.39, z * 0.29] });
    parts.push({ g: cone(0.15, 0.3, 8), c: roof, p: [x * 0.29, 0.93, z * 0.29] });
  }
  for (let k = -2; k <= 2; k++) {
    parts.push({ g: box(0.07, 0.08, 0.07), c: STONE, p: [k * 0.1, 0.64, 0.22] });
    parts.push({ g: box(0.07, 0.08, 0.07), c: STONE, p: [k * 0.1, 0.64, -0.22] });
  }
  parts.push(
    { g: box(0.24, 0.42, 0.24), c: wall, p: [0, 0.8, 0] },
    { g: cone(0.2, 0.3, 4), c: roof, p: [0, 1.16, 0], r: [0, Math.PI / 4, 0] },
    { g: cyl(0.008, 0.008, 0.24, 4), c: DARK, p: [0, 1.4, 0] },
    { g: box(0.14, 0.08, 0.01), c: GOLD, p: [0.07, 1.47, 0] },
    { g: box(0.14, 0.2, 0.02), c: DOOR, p: [0, 0.1, 0.26] },
  );
  return { body: build(parts), top: 1.5 };
}

function palace(wall: number, roof: number): Model {
  const parts: Part[] = [
    { g: box(0.86, 0.36, 0.6), c: wall, p: [0, 0.18, 0] },
    { g: box(0.9, 0.04, 0.64), c: GOLD, p: [0, 0.38, 0] },
    { g: cyl(0.22, 0.24, 0.3, 12), c: wall, p: [0, 0.55, 0] },
    { g: dome(0.24, 14), c: GOLD, p: [0, 0.7, 0] },
    { g: cone(0.04, 0.2, 8), c: GOLD, p: [0, 1.02, 0] },
    { g: box(0.16, 0.24, 0.02), c: DOOR, p: [0, 0.12, 0.31] },
  ];
  for (const x of [-1, 1] as const) {
    parts.push({ g: cyl(0.07, 0.08, 0.92, 8), c: wall, p: [x * 0.4, 0.46, -0.2] });
    parts.push({ g: dome(0.09, 10), c: roof, p: [x * 0.4, 0.92, -0.2] });
    parts.push({ g: cone(0.025, 0.14, 6), c: GOLD, p: [x * 0.4, 1.06, -0.2] });
    for (const dx of [-0.11, 0.11]) parts.push({ g: box(0.07, 0.12, 0.02), c: GLASS, p: [x * 0.26 + dx * 0.6, 0.2, 0.31] });
  }
  return { body: build(parts), top: 1.15 };
}

/** Wonders past the Palace: a golden monument whose gem changes hue with every level. */
function wonder(n: number): Model {
  col.setHSL(((n * 0.137) % 1 + 1) % 1, 0.75, 0.6);
  const gem = col.getHex();
  const h = 0.9 + Math.min(0.5, n * 0.05);
  return {
    body: build([
      { g: cyl(0.4, 0.44, 0.1, 8), c: STONE, p: [0, 0.05, 0] },
      { g: cyl(0.3, 0.34, 0.1, 8), c: 0xffffff, p: [0, 0.15, 0] },
      { g: cyl(0.05, 0.13, h, 4), c: GOLD, p: [0, 0.2 + h / 2, 0], r: [0, Math.PI / 4, 0] },
      { g: ico(0.13, 0), c: gem, p: [0, 0.32 + h, 0] },
      ...[0, 1, 2, 3].map<Part>((k) => ({ g: ico(0.05, 0), c: gem, p: [Math.cos(k * 1.57) * 0.33, 0.24, Math.sin(k * 1.57) * 0.33] })),
    ]),
    top: 0.5 + h,
  };
}

/** The building for a level, in an island's wall and roof colours. */
export function buildingModel(lv: number, wall: number, roof: number): Model {
  switch (lv) {
    case 1:
      return tent(roof);
    case 2:
      return hut();
    case 3:
      return cabin(roof);
    case 4:
      return cottage(wall, roof);
    case 5:
      return windmill(wall, roof);
    case 6:
      return farmhouse(wall, roof);
    case 7:
      return inn(wall, roof);
    case 8:
      return clockTower(wall, roof);
    case 9:
      return manor(wall, roof);
    case 10:
      return lighthouse(roof);
    case 11:
      return castle(wall, roof);
    case 12:
      return palace(wall, roof);
    default:
      return wonder(lv - NAMED);
  }
}

export function treeModel(kind: Tree): Geo {
  switch (kind) {
    case "palm": {
      const parts: Part[] = [{ g: cyl(0.03, 0.045, 0.6, 6), c: 0x9a7348, p: [0.04, 0.3, 0], r: [0, 0, -0.15] }];
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2;
        parts.push({ g: box(0.32, 0.015, 0.09), c: 0x3f9a4a, p: [0.09 + Math.cos(a) * 0.14, 0.58, Math.sin(a) * 0.14], r: [0, -a, -0.35] });
      }
      return build(parts);
    }
    case "pine":
      return build([
        { g: cyl(0.03, 0.04, 0.16, 6), c: DARK, p: [0, 0.08, 0] },
        { g: cone(0.22, 0.3, 7), c: 0x2f6e4f, p: [0, 0.3, 0] },
        { g: cone(0.17, 0.26, 7), c: 0x3d8460, p: [0, 0.46, 0] },
        { g: cone(0.1, 0.2, 7), c: 0xeef6fa, p: [0, 0.6, 0] },
      ]);
    case "shroom":
      return build([
        { g: cyl(0.05, 0.07, 0.3, 7), c: 0xf2e6d0, p: [0, 0.15, 0] },
        { g: dome(0.2), c: 0xd84a6a, p: [0, 0.29, 0], s: [1, 0.7, 1] },
        ...[0, 2, 4].map<Part>((k) => ({ g: ico(0.03), c: 0xffffff, p: [Math.cos(k) * 0.11, 0.38, Math.sin(k) * 0.11] })),
      ]);
    case "ember":
      return build([
        { g: ico(0.18, 0), c: 0x3a3236, p: [0, 0.1, 0], s: [1, 0.6, 1] },
        { g: ico(0.08, 0), c: 0xff7a2e, p: [0.04, 0.2, 0.05] },
        { g: cone(0.06, 0.22, 5), c: 0x2a2427, p: [-0.08, 0.24, -0.04] },
      ]);
    case "cloud":
      return build([
        { g: cyl(0.025, 0.035, 0.34, 6), c: 0xe8a4c4, p: [0, 0.17, 0] },
        { g: ico(0.15, 1), c: 0xffe3f1, p: [0, 0.4, 0] },
        { g: ico(0.1, 1), c: 0xffffff, p: [0.11, 0.36, 0.04] },
        { g: ico(0.09, 1), c: 0xfff2fa, p: [-0.1, 0.37, -0.03] },
      ]);
    default:
      return build([
        { g: cyl(0.035, 0.05, 0.22, 6), c: DARK, p: [0, 0.11, 0] },
        { g: ico(0.2, 0), c: 0x4f9a3c, p: [0, 0.36, 0] },
        { g: ico(0.13, 0), c: 0x66b04a, p: [0.09, 0.44, 0.06] },
      ]);
  }
}

export function crateModel(): Geo {
  return build([
    { g: box(0.36, 0.3, 0.36), c: 0xb07a45, p: [0, 0.15, 0] },
    { g: box(0.38, 0.05, 0.38), c: 0x7a4f2a, p: [0, 0.27, 0] },
    { g: box(0.38, 0.05, 0.38), c: 0x7a4f2a, p: [0, 0.03, 0] },
    { g: box(0.05, 0.3, 0.38), c: 0x7a4f2a, p: [0, 0.15, 0] },
  ]);
}

/** The golden gull: a body facing +x, and one wing for each side that hinges at the body. */
export function gullModel(): { body: Geo; wingL: Geo; wingR: Geo } {
  const wing = (side: 1 | -1) =>
    build([
      { g: box(0.17, 0.022, 0.3), c: GOLD, p: [0, 0, 0.15 * side] },
      { g: box(0.13, 0.02, 0.2), c: 0xfff3c4, p: [-0.02, 0, 0.38 * side], r: [0, 0.25 * side, 0] },
    ]);
  return {
    body: build([
      { g: ico(0.12, 1), c: 0xffffff, s: [1.6, 0.8, 0.9] },
      { g: ico(0.07, 1), c: 0xffffff, p: [0.2, 0.05, 0] },
      { g: ico(0.014, 0), c: 0x202020, p: [0.25, 0.08, 0.05] },
      { g: ico(0.014, 0), c: 0x202020, p: [0.25, 0.08, -0.05] },
      { g: cone(0.03, 0.09, 5), c: 0xf2a33a, p: [0.3, 0.04, 0], r: [0, 0, -Math.PI / 2] },
      { g: box(0.12, 0.02, 0.14), c: GOLD, p: [-0.21, 0.02, 0], r: [0, 0, 0.2] },
    ]),
    wingL: wing(1),
    wingR: wing(-1),
  };
}

export function coinModel(): Geo {
  return build([{ g: cyl(0.07, 0.07, 0.02, 10), c: GOLD, r: [Math.PI / 2, 0, 0] }]);
}
