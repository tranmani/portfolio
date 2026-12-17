import * as THREE from "three";
import { demo, demoBounds } from "../core/demo";
import { COLS, ROWS, islandDef, type IslandDef } from "./content";
import { isOpen, lavaPlots } from "./rules";
import type { Fx, Game } from "./state";
import { buildingModel, coinModel, crateModel, treeModel, type Model } from "./models";
import { Gull } from "./gull3d";
import { Juice } from "./juice";
import { IsleMarks } from "./marks3d";

/** How far the foam ring floats above the sea. */
const FOAM_LIFT = 0.02;

const calm = typeof matchMedia === "function" ? matchMedia("(prefers-reduced-motion: reduce)") : ({ matches: false } as MediaQueryList);

/** Plot spacing in world units. */
const S = 1.12;
const LIFT = 0.32;

interface Bld {
  lv: number;
  group: THREE.Group;
  body: THREE.Mesh;
  spin: THREE.Mesh | null;
  axis: "y" | "z";
  top: number;
  /** Seconds into its pop-in animation, or -1 when settled. */
  pop: number;
  delay: number;
  /** Current and wanted lift, for the picked building. */
  lift: number;
}

interface Drop {
  mesh: THREE.Mesh;
  at: number;
  t: number;
}

/**
 * Draws a Game's island: the plots, the buildings, trees on land not yet
 * bought, crates falling in, the golden gull and the merge effects. It never
 * changes the game. sync() matches meshes to the plots, fx() plays effects.
 * Ambient motion (sails, the lighthouse beam, the sea) draws at a low frame
 * rate; effects draw at full rate.
 */
export class View {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(34, 1, 0.1, 120);
  private root = new THREE.Group();
  private mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  private beamMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide });
  private sun: THREE.DirectionalLight;
  private ground = new THREE.Group();
  private tiles: (THREE.Mesh | null)[] = [];
  private trees: THREE.Object3D[][] = [];
  private blds = new Map<number, Bld>();
  private models = new Map<number, Model>();
  private treeGeo: THREE.BufferGeometry | null = null;
  private crateGeo = crateModel();
  private drops: Drop[] = [];
  private gull: Gull;
  private sea: THREE.Mesh;
  private foam: THREE.Mesh;
  private pickRing: THREE.Mesh;
  private cursorMesh: THREE.Mesh;
  private matchRings: THREE.Mesh[] = [];
  private juice: Juice;
  private marks: IsleMarks;
  private def: IslandDef | null = null;
  private isleKey = "";
  private open: boolean[] = [];
  private rot = false;
  private w = 1;
  private h = 1;
  private top = 0;
  private bottom = 0;
  private framed = demoBounds();
  private sizeW = 0;
  private sizeH = 0;
  private ray = new THREE.Raycaster();
  private plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private t = 0;
  private idle = 0;
  private busy = 0;
  private shake = 0;
  private sel = -1;
  private cursor = -1;
  private matches: number[] = [];
  /** Plot the picked building is dragged over, and the point it follows. */
  private dragAt: THREE.Vector3 | null = null;
  /** The turn the stage asks for; it waits while a building is dragged so the plots stay put under the finger. */
  private wantRot = false;
  private thumbs = new Map<string, string>();

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: "low-power" });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.scene.add(this.root);
    this.scene.add(new THREE.HemisphereLight(0xeaf6ff, 0x5a6a4a, 1.6));
    this.sun = new THREE.DirectionalLight(0xfff0d8, 2.2);
    this.sun.position.set(-5, 9, 6);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    const sc = this.sun.shadow.camera;
    sc.left = -6;
    sc.right = 6;
    sc.top = 6;
    sc.bottom = -6;
    sc.near = 1;
    sc.far = 30;
    this.sun.shadow.bias = -0.002;
    this.scene.add(this.sun);
    this.scene.add(this.sun.target);
    this.root.add(this.ground);

    this.sea = new THREE.Mesh(new THREE.CircleGeometry(60, 48), new THREE.MeshLambertMaterial({ color: 0x3fb8d8 }));
    this.sea.rotation.x = -Math.PI / 2;
    this.sea.position.y = -0.34;
    this.sea.receiveShadow = true;
    this.scene.add(this.sea);
    this.foam = new THREE.Mesh(
      new THREE.RingGeometry(1, 1.06, 64),
      // Pulled toward the camera in depth too, so it never fights the sea under it.
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    );
    this.foam.rotation.x = -Math.PI / 2;
    this.foam.position.y = -0.34 + FOAM_LIFT;
    this.scene.add(this.foam);

    this.gull = new Gull(this.scene, this.mat);

    const ringGeo = new THREE.RingGeometry(0.4, 0.5, 32);
    ringGeo.rotateX(-Math.PI / 2);
    this.pickRing = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.95, depthWrite: false }));
    this.pickRing.visible = false;
    this.root.add(this.pickRing);
    const sq = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 0.01, 1));
    this.cursorMesh = new THREE.LineSegments(sq, new THREE.LineBasicMaterial({ color: 0xffffff })) as unknown as THREE.Mesh;
    this.cursorMesh.visible = false;
    this.root.add(this.cursorMesh);
    this.juice = new Juice(this.root, coinModel());
    this.marks = new IsleMarks({ size: S, centre: (p, out) => this.centre(p, out), model: (lv) => this.model(lv), scaleFor });
    this.root.add(this.marks.group);
  }

  // ---- Layout ----

  /** Centre of plot p on the ground, in world units. Portrait screens turn the grid a quarter. */
  centre(p: number, out = new THREE.Vector3()): THREE.Vector3 {
    const c = (p % COLS) - (COLS - 1) / 2;
    const r = Math.floor(p / COLS) - (ROWS - 1) / 2;
    return this.rot ? out.set(r * S, 0, -c * S) : out.set(c * S, 0, r * S);
  }

  /** Row from the top and column from the left of plot p as the player sees it, from 1. */
  cell(p: number): { row: number; col: number } {
    const c = p % COLS;
    const r = Math.floor(p / COLS);
    return this.rot ? { row: COLS - c, col: r + 1 } : { row: r + 1, col: c + 1 };
  }

  private plotAt(x: number, z: number): number {
    const c = this.rot ? Math.round(-z / S + (COLS - 1) / 2) : Math.round(x / S + (COLS - 1) / 2);
    const r = this.rot ? Math.round(x / S + (ROWS - 1) / 2) : Math.round(z / S + (ROWS - 1) / 2);
    if (c < 0 || c >= COLS || r < 0 || r >= ROWS) return -1;
    return r * COLS + c;
  }

  private span(): [number, number] {
    return this.rot ? [ROWS * S, COLS * S] : [COLS * S, ROWS * S];
  }

  resize(w: number, h: number, dpr: number, top: number, bottom: number): void {
    this.w = w;
    this.h = h;
    this.top = top;
    this.bottom = bottom;
    if (w !== this.sizeW || h !== this.sizeH || dpr !== this.renderer.getPixelRatio()) {
      this.sizeW = w;
      this.sizeH = h;
      this.renderer.setPixelRatio(dpr);
      this.renderer.setSize(w, h, false);
      this.camera.aspect = w / h;
    }
    this.wantRot = h - top - bottom > w * 1.08;
    if (!this.dragAt) this.turn();
    this.frame();
    this.busy = Math.max(this.busy, 0.05);
  }

  /** Applies a waiting quarter turn of the grid. */
  private turn(): void {
    if (this.wantRot === this.rot) return;
    this.rot = this.wantRot;
    this.relayout();
    this.frame();
  }

  /** Fits the island into the band between the top bar and the buttons. */
  private frame(): void {
    const [sx, sz] = this.span();
    const dir = new THREE.Vector3(0, 0.82, 0.58).normalize();
    const look = new THREE.Vector3(0, 0, 0.15);
    const pts = [
      [-sx / 2 - 0.3, 0, -sz / 2 - 0.3],
      [sx / 2 + 0.3, 0, -sz / 2 - 0.3],
      [-sx / 2 - 0.3, 0, sz / 2 + 0.4],
      [sx / 2 + 0.3, 0, sz / 2 + 0.4],
      [-sx / 2, 1.3, -sz / 2],
      [sx / 2, 1.3, -sz / 2],
    ].map(([x, y, z]) => new THREE.Vector3(x, y, z));
    // Keep the sea full screen. Fit the island to the gap between the actual lobby controls.
    const box = (this.framed = demoBounds());
    const left = box?.x ?? 0;
    const top = box?.y ?? this.top;
    const freeW = box?.w ?? this.w;
    const freeH = Math.max(60, box?.h ?? this.h - this.top - this.bottom);
    this.camera.setViewOffset(this.w, this.h, (this.w - freeW) / 2 - left, (this.h - freeH) / 2 - top, this.w, this.h);
    const p = new THREE.Vector3();
    const fits = (d: number) => {
      this.camera.position.copy(look).addScaledVector(dir, d);
      this.camera.lookAt(look);
      this.camera.updateMatrixWorld();
      this.camera.updateProjectionMatrix();
      for (const q of pts) {
        p.copy(q).project(this.camera);
        const x = (p.x * 0.5 + 0.5) * this.w;
        const y = (-p.y * 0.5 + 0.5) * this.h;
        if (x < left + 6 || x > left + freeW - 6 || y < top + 4 || y > top + freeH - 4) return false;
      }
      return true;
    };
    let lo = 4;
    let hi = 60;
    for (let k = 0; k < 22; k++) {
      const mid = (lo + hi) / 2;
      if (fits(mid)) hi = mid;
      else lo = mid;
    }
    fits(hi);
  }

  // ---- Island ----

  /** Builds the ground for an island, or rebuilds it when land opened. */
  setIsle(g: Game): void {
    // A merge or a falling crate belongs to the previous board, even on the same island.
    this.juice.clear();
    this.shake = 0;
    for (const drop of this.drops) this.root.remove(drop.mesh);
    this.drops = [];
    for (const b of this.blds.values()) {
      b.pop = -1;
      b.group.scale.setScalar(scaleFor(b.lv));
      b.group.visible = true;
    }
    const def = islandDef(g.isle.idx);
    const key = `${g.isle.idx}`;
    if (key !== this.isleKey) {
      this.isleKey = key;
      this.def = def;
      // The marks share building shapes with the old island's models, so they go first.
      this.marks.reset();
      for (const m of this.models.values()) {
        m.body.dispose();
        m.spin?.g.dispose();
      }
      this.models.clear();
      for (const b of this.blds.values()) this.root.remove(b.group);
      this.blds.clear();
      this.treeGeo?.dispose();
      this.treeGeo = treeModel(def.tree);
      (this.sea.material as THREE.MeshLambertMaterial).color.setHex(def.sea);
      this.setSky(def);
      this.open = [];
    }
    this.relayout(g);
    this.sync(g);
  }

  private setSky(def: IslandDef): void {
    const c = document.createElement("canvas");
    c.width = 2;
    c.height = 128;
    const x = c.getContext("2d");
    if (x) {
      const grad = x.createLinearGradient(0, 0, 0, 128);
      grad.addColorStop(0, `#${def.sky[0].toString(16).padStart(6, "0")}`);
      grad.addColorStop(1, `#${def.sky[1].toString(16).padStart(6, "0")}`);
      x.fillStyle = grad;
      x.fillRect(0, 0, 2, 128);
    }
    const old = this.scene.background;
    if (old instanceof THREE.Texture) old.dispose();
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.scene.background = tex;
    this.scene.fog = new THREE.Fog(def.sky[1], 16, 46);
  }

  private last: Game | null = null;

  /** Lays out the ground, tiles and trees for the current turn of the grid. */
  private relayout(g: Game | null = this.last): void {
    if (!g || !this.def) return;
    this.last = g;
    const def = this.def;
    for (const o of [...this.ground.children]) {
      this.ground.remove(o);
      const m = o as THREE.Mesh;
      if (m.geometry && m.geometry !== this.treeGeo) m.geometry.dispose();
      if (m.material && m.material !== this.mat) (m.material as THREE.Material).dispose();
    }
    const [sx, sz] = this.span();
    const slab = (w: number, d: number, r: number, h: number, color: number, y: number) => {
      const s = new THREE.Shape();
      const x0 = -w / 2;
      const z0 = -d / 2;
      s.moveTo(x0 + r, z0);
      s.lineTo(x0 + w - r, z0);
      s.quadraticCurveTo(x0 + w, z0, x0 + w, z0 + r);
      s.lineTo(x0 + w, z0 + d - r);
      s.quadraticCurveTo(x0 + w, z0 + d, x0 + w - r, z0 + d);
      s.lineTo(x0 + r, z0 + d);
      s.quadraticCurveTo(x0, z0 + d, x0, z0 + d - r);
      s.lineTo(x0, z0 + r);
      s.quadraticCurveTo(x0, z0, x0 + r, z0);
      const geo = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 6 });
      geo.rotateX(Math.PI / 2);
      geo.translate(0, y, 0);
      const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color }));
      m.receiveShadow = true;
      this.ground.add(m);
      return m;
    };
    slab(sx + 1.6, sz + 1.6, 1.1, 0.4, def.sand, -0.04);
    slab(sx + 0.5, sz + 0.5, 0.6, 0.3, def.grass, 0);
    const rad = Math.hypot(sx + 1.6, sz + 1.6) / 2 + 0.1;
    this.foam.scale.set(rad * 0.86, rad * 0.86, 1);

    // Palms and rocks around the shore, the same for every visit to this island.
    const shore = new THREE.Vector3();
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2 + 0.3;
      shore.set(Math.cos(a) * (sx / 2 + 0.55), -0.04, Math.sin(a) * (sz / 2 + 0.55));
      if (Math.abs(shore.z) > sz / 2 + 0.3 && Math.abs(shore.x) < sx / 2 - 0.6 && shore.z > 0) continue;
      const tr = new THREE.Mesh(this.treeGeo!, this.mat);
      tr.position.copy(shore);
      tr.rotation.y = a * 3;
      tr.scale.setScalar(0.8 + (k % 3) * 0.15);
      tr.castShadow = true;
      this.ground.add(tr);
    }

    const lava = new Set(lavaPlots(g.isle));
    const light = new THREE.Color(def.grass).offsetHSL(0, -0.04, 0.07).getHex();
    this.tiles = [];
    this.trees = [];
    const at = new THREE.Vector3();
    for (let p = 0; p < COLS * ROWS; p++) {
      this.centre(p, at);
      const open = isOpen(g.isle, p);
      this.trees[p] = [];
      if (open || lava.has(p)) {
        const t = new THREE.Mesh(new THREE.BoxGeometry(S * 0.9, 0.05, S * 0.9), new THREE.MeshLambertMaterial({ color: lava.has(p) ? 0xff6a2a : light, emissive: lava.has(p) ? 0x8a2200 : 0x000000 }));
        t.position.set(at.x, 0.025, at.z);
        t.receiveShadow = true;
        this.ground.add(t);
        this.tiles[p] = t;
      } else {
        this.tiles[p] = null;
        const n = 1 + ((p * 7) % 3 === 0 ? 1 : 0);
        for (let k = 0; k < n; k++) {
          const tr = new THREE.Mesh(this.treeGeo!, this.mat);
          tr.position.set(at.x + (n > 1 ? (k ? 0.22 : -0.2) : 0.05), 0, at.z + (n > 1 ? (k ? -0.15 : 0.18) : 0));
          tr.rotation.y = p * 1.7 + k;
          tr.scale.setScalar(0.95 + ((p + k) % 3) * 0.12);
          tr.castShadow = true;
          this.ground.add(tr);
          this.trees[p]!.push(tr);
        }
      }
      // A plot that just opened bursts its trees into leaves.
      if (open && this.open.length && this.open[p] === false) this.juice.puff(at, 0x9fdc6a, 10);
      this.open[p] = open;
    }
    for (const [p, b] of this.blds) this.centre(p, b.group.position);
    this.marks.update(g, true);
    // The grid may have turned: the rings follow their plots.
    this.setMarks(this.sel, this.matches, this.cursor);
    this.renderer.shadowMap.needsUpdate = true;
    this.busy = Math.max(this.busy, 0.3);
  }

  private model(lv: number): Model {
    let m = this.models.get(lv);
    if (!m) {
      const def = this.def!;
      m = buildingModel(lv, def.wall, def.roof);
      this.models.set(lv, m);
    }
    return m;
  }

  private place(p: number, lv: number): Bld {
    const m = this.model(lv);
    const group = new THREE.Group();
    const body = new THREE.Mesh(m.body, this.mat);
    body.castShadow = true;
    body.userData.plot = p;
    group.add(body);
    let spin: THREE.Mesh | null = null;
    if (m.spin) {
      spin = new THREE.Mesh(m.spin.g, m.spin.axis === "y" ? this.beamMat : this.mat);
      spin.position.set(...m.spin.at);
      group.add(spin);
    }
    this.centre(p, group.position);
    group.scale.setScalar(scaleFor(lv));
    this.root.add(group);
    const b: Bld = { lv, group, body, spin, axis: m.spin?.axis ?? "z", top: m.top * scaleFor(lv), pop: -1, delay: 0, lift: 0 };
    this.blds.set(p, b);
    return b;
  }

  private unplace(p: number): void {
    const b = this.blds.get(p);
    if (!b) return;
    this.root.remove(b.group);
    this.blds.delete(p);
  }

  /** Matches building meshes to the plots without effects. */
  sync(g: Game): void {
    this.last = g;
    if (g.isle.plots.some((_, p) => isOpen(g.isle, p) !== this.open[p])) this.relayout(g);
    g.isle.plots.forEach((lv, p) => {
      const b = this.blds.get(p);
      if (b && b.lv === lv) return;
      if (b) this.unplace(p);
      if (lv > 0) this.place(p, lv);
    });
    this.marks.update(g);
    this.renderer.shadowMap.needsUpdate = true;
    this.busy = Math.max(this.busy, 0.05);
  }

  /** Plays one rule effect. Call it after sync() for the same state. */
  fx(f: Fx): void {
    const at = new THREE.Vector3();
    const quiet = calm.matches;
    switch (f.k) {
      case "spawn": {
        const b = this.blds.get(f.at);
        if (!b) break;
        this.centre(f.at, at);
        if (f.how === "crate" && !quiet) {
          const crate = new THREE.Mesh(this.crateGeo, this.mat);
          crate.castShadow = true;
          crate.position.set(at.x, 4, at.z);
          this.root.add(crate);
          this.drops.push({ mesh: crate, at: f.at, t: 0 });
          b.group.visible = false;
        } else {
          b.pop = 0;
          b.delay = 0;
          this.juice.puff(at, 0xffffff, 8);
        }
        break;
      }
      case "merge": {
        const b = this.blds.get(f.at);
        this.centre(f.at, at);
        if (!quiet) {
          const from = this.centre(f.from);
          const ghost = new THREE.Mesh(this.model(f.lv - 1).body, this.mat);
          ghost.scale.setScalar(scaleFor(f.lv - 1));
          this.juice.slide(ghost, from, at, 0.14);
        }
        if (b) {
          b.pop = 0;
          b.delay = quiet ? 0 : 0.12;
        }
        const big = Math.min(1, f.lv / 12);
        this.juice.burst(at.clone().setY(0.4 + big * 0.6), f.lv, quiet);
        this.shake = quiet || demo() ? 0 : 0.08 + big * 0.12;
        break;
      }
      case "move": {
        const b = this.blds.get(f.at);
        if (b && !quiet) {
          b.pop = 0.18;
          b.delay = 0;
        }
        break;
      }
      case "coins": {
        const b = this.blds.get(f.at);
        this.centre(f.at, at);
        at.y = (b?.top ?? 0.5) + 0.1;
        if (!quiet) this.juice.coins(at, Math.min(6, 2 + Math.floor(Math.log10(Math.max(1, f.n)))));
        break;
      }
      case "gull":
        this.gull.caught(this.juice, quiet);
        break;
      case "order": {
        // The building lifts off its plot and away to the ship, leaving a puff and coins behind.
        this.centre(f.at, at);
        if (!quiet) {
          const ghost = new THREE.Mesh(this.model(f.lv).body, this.mat);
          ghost.scale.setScalar(scaleFor(f.lv));
          this.juice.slide(ghost, at, at.clone().setY(3.2), 0.45);
          this.juice.coins(at.clone().setY(0.6), 5);
        }
        this.juice.puff(at, 0xffffff, 8);
        break;
      }
      case "thaw": {
        // The ice bursts and the building inside pops up warm.
        this.centre(f.at, at);
        const b = this.blds.get(f.at);
        if (b) {
          b.pop = 0;
          b.delay = 0;
        }
        this.juice.puff(at.clone().setY(0.4), 0xd8f3ff, quiet ? 6 : 16);
        this.shake = quiet ? 0 : 0.1;
        break;
      }
      case "crack":
        this.juice.puff(this.centre(f.at, at).setY(0.5), 0xeefaff, quiet ? 3 : 8);
        break;
      case "dig":
        this.juice.puff(this.centre(f.at, at), 0x8a5a2b, quiet ? 4 : 12);
        if (!quiet) this.juice.coins(at.clone().setY(0.6), 4);
        break;
      case "cool":
        this.juice.puff(this.centre(f.at, at).setY(0.2), 0xb8b0a8, quiet ? 6 : 18);
        break;
      default:
        break;
    }
    this.busy = Math.max(this.busy, 0.8);
  }

  /** The picked plot, the plots it could merge with, and the keyboard cursor. */
  setMarks(sel: number, matches: number[], cursor: number): void {
    this.sel = sel;
    this.matches = matches;
    this.cursor = cursor;
    while (this.matchRings.length < matches.length) {
      const r = new THREE.Mesh(this.pickRing.geometry, new THREE.MeshBasicMaterial({ color: 0x7dffa0, transparent: true, opacity: 0.8, depthWrite: false }));
      this.root.add(r);
      this.matchRings.push(r);
    }
    this.matchRings.forEach((r, k) => {
      r.visible = k < matches.length;
      if (r.visible) this.centre(matches[k]!, r.position).setY(0.07);
    });
    this.pickRing.visible = sel >= 0;
    if (sel >= 0) this.centre(sel, this.pickRing.position).setY(0.07);
    this.cursorMesh.visible = cursor >= 0;
    if (cursor >= 0) this.centre(cursor, this.cursorMesh.position).setY(0.08);
    if (sel < 0 && this.dragAt) {
      this.dragAt = null;
      this.turn();
    }
    this.busy = Math.max(this.busy, 0.3);
  }

  /** Moves the picked building with the pointer; null puts it back. Returns the plot under it. */
  drag(x: number | null, y = 0): number {
    if (x === null || this.sel < 0) {
      this.dragAt = null;
      this.turn();
      return -1;
    }
    const hit = this.ground3(x, y);
    if (!hit) return -1;
    this.dragAt = hit;
    this.busy = Math.max(this.busy, 0.1);
    // A tall building under the pointer wins over the ground behind it.
    const bodies = [...this.blds.entries()].filter(([p, b]) => p !== this.sel && b.group.visible).map(([, b]) => b.body);
    const over = this.ray.intersectObjects(bodies, false)[0] ?? this.ray.intersectObjects(this.marks.ice, false)[0];
    if (over) return over.object.userData.plot as number;
    return this.plotAt(hit.x, hit.z);
  }

  private ground3(x: number, y: number): THREE.Vector3 | null {
    this.ray.setFromCamera(new THREE.Vector2((x / this.w) * 2 - 1, -(y / this.h) * 2 + 1), this.camera);
    return this.ray.ray.intersectPlane(this.plane, new THREE.Vector3());
  }

  /**
   * Plot under a CSS pixel: what the player sees there wins. A building's body first, then an ice
   * block (a drop on it is refused and explained), then the ground. -1 for none.
   */
  pick(x: number, y: number): number {
    this.ray.setFromCamera(new THREE.Vector2((x / this.w) * 2 - 1, -(y / this.h) * 2 + 1), this.camera);
    const bodies = [...this.blds.values()].filter((b) => b.group.visible).map((b) => b.body);
    const hit = this.ray.intersectObjects(bodies, false)[0] ?? this.ray.intersectObjects(this.marks.ice, false)[0];
    if (hit) return hit.object.userData.plot as number;
    const g = this.ray.ray.intersectPlane(this.plane, new THREE.Vector3());
    return g ? this.plotAt(g.x, g.z) : -1;
  }

  /** True when a CSS pixel is near the gull. */
  hitsGull(x: number, y: number): boolean {
    if (!this.gull.catchable) return false;
    const s = this.screen(this.gull.position);
    return Math.hypot(s.x - x, s.y - y) < Math.max(36, this.w * 0.06);
  }

  screen(v: THREE.Vector3): { x: number; y: number } {
    const p = v.clone().project(this.camera);
    return { x: (p.x * 0.5 + 0.5) * this.w, y: (-p.y * 0.5 + 0.5) * this.h };
  }

  /** Screen point above plot p's roof, for numbers that rise off it. */
  project(p: number): { x: number; y: number } {
    const b = this.blds.get(p);
    const v = this.centre(p);
    v.y = (b?.top ?? 0.4) + 0.15;
    return this.screen(v);
  }

  /** Screen point of plot p's centre on the ground, for arrow-key moves. */
  floor(p: number): { x: number; y: number } {
    return this.screen(this.centre(p));
  }

  get gullShown(): boolean {
    return this.gull.catchable;
  }

  /** Draws a frame when something moves, or at a calm rate for the sails and the sea. */
  render(dt: number, g: Game | null): void {
    if (this.framed !== demoBounds()) {
      this.frame();
      this.busy = 0.1;
    }
    this.busy = Math.max(0, this.busy - dt);
    const fast = this.busy > 0 || this.drops.length > 0 || this.juice.busy || this.dragAt !== null || this.shake > 0;
    this.idle += dt;
    if (dt > 0 && !fast && this.idle < 1 / 30) return;
    // A paused redraw must not spend any time left over from throttled frames.
    const step = dt === 0 ? 0 : this.idle;
    this.idle = 0;
    this.t += step;
    const quiet = calm.matches;
    // True while a building's shadow moves on a calm frame: a lift easing, or the picked one bobbing.
    let settling = this.sel >= 0 && this.blds.has(this.sel) && !quiet;

    for (const b of this.blds.values()) {
      if (b.spin && !quiet) {
        if (b.axis === "z") b.spin.rotation.z -= step * 1.6;
        else b.spin.rotation.y += step * 1.1;
      }
      const want = this.blds.get(this.sel) === b ? LIFT : 0;
      if (Math.abs(want - b.lift) > 0.002) settling = true;
      b.lift += (want - b.lift) * Math.min(1, step * 14);
      const base = scaleFor(b.lv);
      if (b.pop >= 0) {
        if (b.delay > 0) {
          b.delay -= step;
          b.group.scale.setScalar(0.001);
        } else {
          b.pop += step;
          const k = Math.min(1, b.pop / 0.42);
          b.group.scale.setScalar(base * elastic(k));
          if (k >= 1) {
            b.pop = -1;
            b.group.scale.setScalar(base);
            this.renderer.shadowMap.needsUpdate = true;
          }
        }
      }
    }
    for (const [p, b] of this.blds) {
      this.centre(p, b.group.position);
      b.group.position.y = b.lift + (this.sel === p && !quiet ? Math.sin(this.t * 6) * 0.03 : 0);
      if (this.sel === p && this.dragAt) b.group.position.set(this.dragAt.x, LIFT + 0.1, this.dragAt.z);
    }
    for (let k = this.drops.length - 1; k >= 0; k--) {
      const d = this.drops[k]!;
      d.t += step;
      const at = this.centre(d.at);
      const k1 = Math.min(1, d.t / 0.32);
      d.mesh.position.set(at.x, 4 * (1 - k1 * k1), at.z);
      if (d.t >= 0.32) {
        this.root.remove(d.mesh);
        this.drops.splice(k, 1);
        this.juice.puff(at, 0xc89a62, 8);
        const b = this.blds.get(d.at);
        if (b) {
          b.group.visible = true;
          b.pop = 0;
          b.delay = 0;
        }
      }
    }
    // Crates still falling for a plot that changed: show the building anyway.
    for (const b of this.blds.values()) if (!b.group.visible && !this.drops.some((d) => this.blds.get(d.at) === b)) b.group.visible = true;

    const rings = 1 + (quiet ? 0 : Math.sin(this.t * 7) * 0.08);
    this.pickRing.scale.setScalar(rings);
    for (const r of this.matchRings) r.scale.setScalar(2 - rings);
    if (!quiet) {
      this.sea.position.y = -0.34 + Math.sin(this.t * 0.8) * 0.02;
      // The foam rides the swell. Fixed, the sea's crest reached it and hid it in patches.
      this.foam.position.y = this.sea.position.y + FOAM_LIFT;
      (this.foam.material as THREE.MeshBasicMaterial).opacity = 0.35 + Math.sin(this.t * 1.3) * 0.12;
    }

    this.gull.step(step, this.t, g ? g.isle.gull : 0, this.span(), quiet, this.juice);

    this.juice.step(step);
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - step);
      this.root.position.set((Math.random() - 0.5) * this.shake * 0.4, 0, (Math.random() - 0.5) * this.shake * 0.4);
    } else this.root.position.set(0, 0, 0);
    // Sails and the gull cast no shadow, so on calm frames only a lifted or bobbing building moves a
    // shadow. A stale shadow froze and then jumped; redrawing it on every calm frame cost too much.
    // Sparks and the gull's trail keep frames fast but cast no shadow, so they do not count here.
    if (this.busy > 0 || this.drops.length > 0 || this.dragAt !== null || this.shake > 0 || settling) this.renderer.shadowMap.needsUpdate = true;
    this.renderer.render(this.scene, this.camera);
  }

  /** A small picture of a building for panels, cached. */
  thumb(lv: number, def: IslandDef): string {
    const key = `${lv}:${def.wall}:${def.roof}`;
    const hit = this.thumbs.get(key);
    if (hit) return hit;
    const size = 128;
    const rt = new THREE.WebGLRenderTarget(size, size);
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xffffff, 0x667755, 2));
    const d = new THREE.DirectionalLight(0xffffff, 1.6);
    d.position.set(-2, 3, 3);
    scene.add(d);
    const m = buildingModel(lv, def.wall, def.roof);
    const mesh = new THREE.Mesh(m.body, this.mat);
    scene.add(mesh);
    if (m.spin) {
      const s = new THREE.Mesh(m.spin.g, m.spin.axis === "y" ? this.beamMat : this.mat);
      s.position.set(...m.spin.at);
      if (m.spin.axis === "y") s.visible = false;
      scene.add(s);
    }
    const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 20);
    const h = Math.max(0.6, m.top);
    cam.position.set(0, h * 0.9 + 0.6, 2.3 + h * 0.9);
    cam.lookAt(0, h * 0.42, 0);
    const old = this.renderer.getClearColor(new THREE.Color());
    const oldA = this.renderer.getClearAlpha();
    this.renderer.setRenderTarget(rt);
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.clear();
    this.renderer.render(scene, cam);
    const px = new Uint8Array(size * size * 4);
    this.renderer.readRenderTargetPixels(rt, 0, 0, size, size, px);
    this.renderer.setRenderTarget(null);
    this.renderer.setClearColor(old, oldA);
    rt.dispose();
    m.body.dispose();
    m.spin?.g.dispose();
    const c = document.createElement("canvas");
    c.width = size;
    c.height = size;
    const x = c.getContext("2d");
    let url = "";
    if (x) {
      const img = x.createImageData(size, size);
      // WebGL rows run bottom-up.
      for (let r = 0; r < size; r++) img.data.set(px.subarray((size - 1 - r) * size * 4, (size - r) * size * 4), r * size * 4);
      x.putImageData(img, 0, 0);
      url = c.toDataURL("image/png");
    }
    this.thumbs.set(key, url);
    this.busy = Math.max(this.busy, 0.05);
    return url;
  }
}

/** Taller buildings grow a little wider too, but never leave their plot. */
export function scaleFor(lv: number): number {
  // The first three models are small, so they get a boost to fill their plot.
  if (lv <= 3) return [1.45, 1.45, 1.25, 1.1][lv]!;
  return Math.min(1.12, 0.9 + lv * 0.02);
}

function elastic(k: number): number {
  if (k <= 0) return 0.001;
  if (k >= 1) return 1;
  return 1 + Math.pow(2, -9 * k) * Math.sin((k - 0.1) * 5 * Math.PI) * 1.1 - Math.pow(2, -9) * 0;
}
