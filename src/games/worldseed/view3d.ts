import * as THREE from "three";
import { biomeDef, cardDef, type Terrain } from "./content";
import { shapeFor, type Shape } from "./planet";
import { lifeModel, meteorModel, pebbleModel } from "./models";
import type { Fx, World } from "./state";

const calm = matchMedia("(prefers-reduced-motion: reduce)");

/**
 * Draws a World as a small planet of raised tiles. It never changes the
 * world: sync() copies terrain and life into meshes, fx() plays short
 * animations, and the player turns the planet by dragging. Life is one mesh
 * per living tile (a planet has at most ~84 tiles), sharing one geometry per
 * species. Draws only while something moves, so an idle planet costs nothing.
 */

const HEIGHT: Record<Terrain, number> = { water: 0.962, sand: 1.0, ash: 1.006, rock: 1.03, ice: 1.022 };
const COLOR: Record<Terrain, number> = { water: 0x2f86c8, sand: 0xe2cb8c, rock: 0x8f8a7f, ice: 0xe4f5ff, ash: 0x4c4549 };
const GREEN = new THREE.Color(0x5f9a3c);
const BASE = 0.9;
const INSET = 0.94;

const v3 = new THREE.Vector3();
const v3b = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
const qa = new THREE.Quaternion();
const col = new THREE.Color();

interface Live {
  mesh: THREE.Mesh;
  id: string;
  blight: boolean;
  /** Seconds since it appeared, for the grow-in. */
  t: number;
}

interface Flash {
  obj: THREE.Object3D;
  t: number;
  life: number;
  grow: number;
  mat: THREE.MeshBasicMaterial;
}

export class View {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(36, 1, 0.1, 200);
  readonly globe = new THREE.Group();
  private ground: THREE.Mesh | null = null;
  private marks: THREE.Mesh | null = null;
  private core: THREE.Mesh;
  private air: THREE.Mesh;
  private airMat: THREE.ShaderMaterial;
  private lifeMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  private sickMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, color: 0x9a6ab8 });
  private groundMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  private markMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.55, depthWrite: false });
  private rockGeo = meteorModel();
  private pebbleGeo = pebbleModel();
  private pebbles: THREE.InstancedMesh | null = null;
  private live = new Map<number, Live>();
  private rocks: THREE.Object3D[] = [];
  private flashes: Flash[] = [];
  private shape: Shape | null = null;
  private seed = -1;
  private terrain: Terrain[] = [];
  private faceTile: number[] = [];
  private step = 0.5;
  private dist = 4;
  private zoom = 1;
  private spin = new THREE.Vector2();
  private aim: THREE.Quaternion | null = null;
  private focus = -1;
  private pulse = 0;
  private w = 1;
  private h = 1;
  private sizeW = 0;
  private sizeH = 0;
  private top = 0;
  private bottom = 0;
  private ray = new THREE.Raycaster();
  /** Seconds the planet keeps drawing for running animations. */
  private busy = 0;
  private bloomT = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: "low-power" });
    this.renderer.setClearColor(0x0b1424);
    this.scene.add(this.globe);
    this.scene.add(new THREE.HemisphereLight(0xcfe6ff, 0x2a2238, 1.25));
    const sun = new THREE.DirectionalLight(0xfff1d6, 2.1);
    sun.position.set(-3, 3, 4);
    this.scene.add(sun);

    this.core = new THREE.Mesh(new THREE.IcosahedronGeometry(BASE + 0.01, 3), new THREE.MeshLambertMaterial({ color: 0x1c1a22, flatShading: true }));
    this.globe.add(this.core);

    this.airMat = new THREE.ShaderMaterial({
      uniforms: { tint: { value: new THREE.Color(0x6fb6ff) }, glow: { value: 0.55 } },
      vertexShader: "varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }",
      fragmentShader: "uniform vec3 tint; uniform float glow; varying vec3 vN; varying vec3 vV; void main(){ float f = pow(1.0 - abs(dot(vN, vV)), 2.4); gl_FragColor = vec4(tint * f * glow * 1.6, f * glow); }",
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.BackSide,
    });
    this.air = new THREE.Mesh(new THREE.SphereGeometry(1.2, 40, 24), this.airMat);
    this.scene.add(this.air);
    this.scene.add(stars());
    this.camera.position.set(0, 0, this.dist);
  }

  resize(w: number, h: number, dpr: number, top: number, bottom: number): void {
    this.w = w;
    this.h = h;
    this.top = top;
    this.bottom = bottom;
    // A same-size call only reframes: resetting the drawing buffer on every hover is wasted work.
    if (w !== this.sizeW || h !== this.sizeH || dpr !== this.renderer.getPixelRatio()) {
      this.sizeW = w;
      this.sizeH = h;
      this.renderer.setPixelRatio(dpr);
      this.renderer.setSize(w, h, false);
      this.camera.aspect = w / h;
    }
    this.frame();
    this.busy = Math.max(this.busy, 0.05);
  }

  /** Fits the planet into the free band between the top bar and the hand. */
  private frame(): void {
    const freeH = Math.max(48, this.h - this.top - this.bottom);
    const fit = Math.min(this.w, freeH) / this.h;
    const half = THREE.MathUtils.degToRad(this.camera.fov / 2);
    // Planet plus air about 1.25 across in radius; fill ~88% of the free band.
    this.dist = (1.25 / Math.tan(half)) / (fit * 0.94) / this.zoom;
    this.camera.position.set(0, 0, this.dist);
    const shift = (this.top - this.bottom) / 2;
    this.camera.setViewOffset(this.w, this.h, 0, -shift, this.w, this.h);
    this.camera.updateProjectionMatrix();
  }

  zoomBy(f: number): void {
    this.zoom = THREE.MathUtils.clamp(this.zoom * f, 0.8, 2.2);
    this.frame();
    this.busy = Math.max(this.busy, 0.05);
  }

  /** Turns the planet by a screen drag in CSS pixels. */
  rotateBy(dx: number, dy: number, fling = false): void {
    const k = (2.4 / Math.max(240, Math.min(this.w, this.h))) / this.zoom;
    this.turn(dx * k, dy * k);
    if (fling) this.spin.set(dx * k, dy * k);
    this.aim = null;
  }

  stopSpin(): void {
    this.spin.set(0, 0);
  }

  private turn(ax: number, ay: number): void {
    const a = Math.hypot(ax, ay);
    if (a < 1e-6) return;
    v3.set(ay, ax, 0).normalize();
    qa.setFromAxisAngle(v3, a);
    this.globe.quaternion.premultiply(qa);
    this.busy = Math.max(this.busy, 0.05);
  }

  /** Swings the planet so tile i faces the camera. */
  focusOn(i: number): void {
    if (!this.shape || i < 0) return;
    const p = this.centre(i, 1);
    const q = new THREE.Quaternion().setFromUnitVectors(p.normalize(), new THREE.Vector3(0, 0.12, 1).normalize());
    this.aim = q;
    this.spin.set(0, 0);
    this.busy = Math.max(this.busy, 0.6);
  }

  /** Builds the planet for a new world. */
  setWorld(w: World): void {
    if (w.seed === this.seed && this.shape?.n === w.n) {
      this.sync(w);
      return;
    }
    this.seed = w.seed;
    this.shape = shapeFor(w.seed, w.n);
    this.step = Math.sqrt((4 * Math.PI) / w.n);
    for (const l of this.live.values()) this.globe.remove(l.mesh);
    this.live.clear();
    this.clearRocks();
    this.terrain = [];
    this.globe.quaternion.identity();
    this.renderer.setClearColor(biomeDef(w.biome).sky);
    this.bloomT = 0;
    this.sync(w);
    this.focusOn(firstLand(w));
  }

  private centre(i: number, r: number): THREE.Vector3 {
    const s = this.shape!;
    return new THREE.Vector3(s.pos[i * 3]!, s.pos[i * 3 + 1]!, s.pos[i * 3 + 2]!).multiplyScalar(r);
  }

  private height(w: World, i: number): number {
    return HEIGHT[w.terrain[i]!];
  }

  /** Copies the world's terrain, life and meteors into the scene. */
  sync(w: World): void {
    if (!this.shape || w.seed !== this.seed) return;
    const changed = w.terrain.some((t, i) => t !== this.terrain[i]) || this.greenDirty(w);
    if (changed) {
      this.terrain = w.terrain.slice();
      this.buildGround(w);
    }
    // Life: add, swap and remove meshes to match.
    for (let i = 0; i < w.n; i++) {
      const p = w.life[i];
      const cur = this.live.get(i);
      if (!p) {
        if (cur) {
          this.globe.remove(cur.mesh);
          this.live.delete(i);
        }
        continue;
      }
      if (cur && cur.id === p.id && cur.blight === p.blight) {
        this.place(cur.mesh, w, i);
        continue;
      }
      if (cur) this.globe.remove(cur.mesh);
      const mesh = new THREE.Mesh(lifeModel(p.id), p.blight ? this.sickMat : this.lifeMat);
      this.place(mesh, w, i);
      this.globe.add(mesh);
      this.live.set(i, { mesh, id: p.id, blight: p.blight, t: cur && cur.id === p.id ? 1 : 0 });
      this.busy = Math.max(this.busy, 0.6);
    }
    this.clearRocks();
    for (const m of w.meteors) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(this.step * 0.34, this.step * 0.035, 4, 20), new THREE.MeshBasicMaterial({ color: m.in <= 1 ? 0xff4a3a : 0xffa03a, transparent: true, opacity: 0.9 }));
      const n = this.centre(m.cell, 1);
      ring.position.copy(n).multiplyScalar(this.height(w, m.cell) + 0.012);
      ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
      const rock = new THREE.Mesh(this.rockGeo, this.lifeMat);
      rock.scale.setScalar(this.step * 0.22);
      rock.position.copy(n).multiplyScalar(m.in <= 1 ? 1.45 : 1.85);
      rock.userData.spin = 1;
      this.globe.add(ring, rock);
      this.rocks.push(ring, rock);
    }
    const prog = Math.min(1, w.total / Math.max(1, w.target));
    col.set(0x8aa0c8).lerp(new THREE.Color(0x7fe0b0), prog);
    this.airMat.uniforms.tint!.value.copy(col);
    this.busy = Math.max(this.busy, 0.05);
  }

  private greenSig = "";
  private greenDirty(w: World): boolean {
    const sig = w.life.map((p) => (p ? (p.blight ? "b" : "l") : "-")).join("");
    if (sig === this.greenSig) return false;
    this.greenSig = sig;
    return true;
  }

  private clearRocks(): void {
    for (const o of this.rocks) {
      this.globe.remove(o);
      if (o instanceof THREE.Mesh && o.geometry !== this.rockGeo) {
        o.geometry.dispose();
        (o.material as THREE.Material).dispose();
      }
    }
    this.rocks = [];
  }

  private place(mesh: THREE.Object3D, w: World, i: number): void {
    const n = this.centre(i, 1);
    mesh.position.copy(n).multiplyScalar(this.height(w, i));
    mesh.quaternion.setFromUnitVectors(UP, n);
    qa.setFromAxisAngle(UP, (i * 2.399) % (Math.PI * 2));
    mesh.quaternion.multiply(qa);
    mesh.userData.size = this.step * 0.92;
  }

  /** Raised tiles: a top fan per tile, walls down to the dark core, colours by terrain. */
  private buildGround(w: World): void {
    const s = this.shape!;
    const pos: number[] = [];
    const cols: number[] = [];
    this.faceTile = [];
    const pebble: number[] = [];
    for (let i = 0; i < s.n; i++) {
      const t = w.terrain[i]!;
      const hgt = HEIGHT[t];
      const c = this.centre(i, 1);
      const corners = s.poly[i]!.map(([x, y, z]) => new THREE.Vector3(x, y, z).lerp(c, 1 - INSET).normalize());
      col.setHex(COLOR[t]);
      const life = w.life[i];
      if (life && t !== "water" && t !== "ice") col.lerp(life.blight ? new THREE.Color(0x6a4a7a) : GREEN, 0.45);
      const jit = 0.94 + (((i * 7919) % 13) / 13) * 0.12;
      const top = [col.r * jit, col.g * jit, col.b * jit];
      const side = [col.r * 0.55, col.g * 0.55, col.b * 0.6];
      const k = corners.length;
      const tc = c.clone().multiplyScalar(hgt);
      for (let e = 0; e < k; e++) {
        const a = corners[e]!.clone().multiplyScalar(hgt);
        const b = corners[(e + 1) % k]!.clone().multiplyScalar(hgt);
        pos.push(tc.x, tc.y, tc.z, a.x, a.y, a.z, b.x, b.y, b.z);
        cols.push(...top, ...top, ...top);
        this.faceTile.push(i);
        const a0 = corners[e]!.clone().multiplyScalar(BASE);
        const b0 = corners[(e + 1) % k]!.clone().multiplyScalar(BASE);
        pos.push(a.x, a.y, a.z, a0.x, a0.y, a0.z, b.x, b.y, b.z, b.x, b.y, b.z, a0.x, a0.y, a0.z, b0.x, b0.y, b0.z);
        cols.push(...side, ...side, ...side, ...side, ...side, ...side);
        this.faceTile.push(i, i);
      }
      if (t === "rock" && !life && i % 3 === 0) pebble.push(i);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(cols, 3));
    g.computeVertexNormals();
    g.computeBoundingSphere();
    if (this.ground) {
      this.globe.remove(this.ground);
      this.ground.geometry.dispose();
    }
    this.ground = new THREE.Mesh(g, this.groundMat);
    this.globe.add(this.ground);

    if (this.pebbles) {
      this.globe.remove(this.pebbles);
      this.pebbles.dispose();
    }
    this.pebbles = new THREE.InstancedMesh(this.pebbleGeo, this.lifeMat, Math.max(1, pebble.length));
    const m = new THREE.Matrix4();
    const o = new THREE.Object3D();
    pebble.forEach((i, k) => {
      this.place(o, w, i);
      o.scale.setScalar(this.step * 0.8);
      o.updateMatrix();
      m.copy(o.matrix);
      this.pebbles!.setMatrixAt(k, m);
    });
    this.pebbles.count = pebble.length;
    this.globe.add(this.pebbles);
  }

  /**
   * Marks the tiles a picked card can go on, tinted by how much each adds,
   * and outlines the focused tile.
   */
  setMarks(w: World, tiles: readonly number[], gains: ReadonlyMap<number, number> | null, focus: number): void {
    this.focus = focus;
    if (this.marks) {
      this.globe.remove(this.marks);
      this.marks.geometry.dispose();
      this.marks = null;
    }
    if (!this.shape || (!tiles.length && focus < 0)) {
      this.busy = Math.max(this.busy, 0.05);
      return;
    }
    const s = this.shape;
    const top = Math.max(1, ...tiles.map((i) => gains?.get(i) ?? 0));
    const pos: number[] = [];
    const cols: number[] = [];
    const add = (i: number, rgb: [number, number, number], inset: number) => {
      const c = this.centre(i, 1);
      const hgt = this.height(w, i) + 0.004;
      const corners = s.poly[i]!.map(([x, y, z]) => new THREE.Vector3(x, y, z).lerp(c, 1 - inset).normalize().multiplyScalar(hgt));
      const tc = c.multiplyScalar(hgt);
      for (let e = 0; e < corners.length; e++) {
        const a = corners[e]!;
        const b = corners[(e + 1) % corners.length]!;
        pos.push(tc.x, tc.y, tc.z, a.x, a.y, a.z, b.x, b.y, b.z);
        cols.push(...rgb, ...rgb, ...rgb);
      }
    };
    for (const i of tiles) {
      const g = gains?.get(i) ?? 0;
      const f = Math.max(0, g) / top;
      add(i, g > 0 ? [0.55 + 0.45 * f, 0.95, 0.45 - 0.3 * f] : [0.7, 0.85, 1], INSET * 0.86);
    }
    if (focus >= 0) add(focus, [1, 1, 1], INSET * 0.6);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(cols, 3));
    this.marks = new THREE.Mesh(geo, this.markMat);
    this.marks.renderOrder = 2;
    this.globe.add(this.marks);
    this.busy = Math.max(this.busy, 0.05);
  }

  /** Plays one effect from the rules. */
  fx(f: Fx, w: World): void {
    if (!this.shape) return;
    const at = (i: number, up = 0.03) => this.centre(i, 1).multiplyScalar(this.height(w, i) + up);
    switch (f.k) {
      case "impact":
        this.flash(at(f.cell), 0xffa040, this.step * 0.4, 2.4, 0.7);
        break;
      case "frost":
        this.flash(at(f.cell), 0xcfefff, this.step * 0.3, 1.6, 0.8);
        break;
      case "drought":
        this.flash(at(f.cell), 0xe8c070, this.step * 0.3, 1.6, 0.8);
        break;
      case "blight":
        this.flash(at(f.cell), 0xa060d0, this.step * 0.3, 1.6, 0.8);
        break;
      case "terrain":
        this.flash(at(f.cell), 0x9fd8ff, this.step * 0.25, 1.5, 0.5);
        break;
      case "clear":
        this.flash(at(f.cell), 0xb08a5a, this.step * 0.25, 1.5, 0.5);
        break;
      case "bloom":
        this.bloomT = 1.6;
        break;
      default:
        break;
    }
    this.busy = Math.max(this.busy, 0.8);
  }

  private flash(p: THREE.Vector3, color: number, size: number, grow: number, life: number): void {
    if (calm.matches) life *= 0.5;
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
    const obj = new THREE.Mesh(new THREE.IcosahedronGeometry(size, 1), mat);
    obj.position.copy(p);
    this.globe.add(obj);
    this.flashes.push({ obj, t: 0, life, grow, mat });
  }

  /** Draws a frame; returns true while anything is still moving. */
  render(dt: number): boolean {
    dt = Math.min(0.05, dt);
    this.busy = Math.max(0, this.busy - dt);
    let moving = this.busy > 0;
    if (this.aim) {
      this.globe.quaternion.slerp(this.aim, calm.matches ? 1 : 1 - Math.pow(0.0005, dt));
      if (this.globe.quaternion.angleTo(this.aim) < 0.002) this.aim = null;
      moving = true;
    } else if (this.spin.lengthSq() > 1e-7) {
      // spin is a turn per 60 Hz frame; scale by dt so a fling goes as far at 120 Hz.
      this.turn(this.spin.x * dt * 60, this.spin.y * dt * 60);
      this.spin.multiplyScalar(Math.pow(0.02, dt));
      moving = true;
    }
    for (const l of this.live.values()) {
      const size = (l.mesh.userData.size as number) ?? 0.4;
      if (l.t < 1) {
        l.t = Math.min(1, l.t + dt * (calm.matches ? 10 : 2.6));
        const e = l.t < 1 ? 1 - Math.pow(1 - l.t, 3) * Math.cos(l.t * 6) * 0.9 : 1;
        l.mesh.scale.setScalar(size * Math.max(0.05, e));
        moving = true;
      } else if (this.bloomT > 0) {
        l.mesh.scale.setScalar(size * (1 + Math.sin(this.bloomT * 8) * 0.08 * this.bloomT));
      } else l.mesh.scale.setScalar(size);
    }
    if (this.bloomT > 0) {
      this.bloomT = Math.max(0, this.bloomT - dt);
      this.airMat.uniforms.glow!.value = 0.55 + this.bloomT * 0.5;
      moving = true;
    }
    for (const r of this.rocks) {
      if (r.userData.spin) {
        r.rotation.x += dt * 0.8;
        r.rotation.y += dt * 0.5;
      }
    }
    for (const f of this.flashes) {
      f.t += dt;
      const k = f.t / f.life;
      f.obj.scale.setScalar(1 + k * f.grow);
      f.mat.opacity = 0.85 * (1 - k);
    }
    const done = this.flashes.filter((f) => f.t >= f.life);
    for (const f of done) {
      this.globe.remove(f.obj);
      (f.obj as THREE.Mesh).geometry.dispose();
      f.mat.dispose();
    }
    this.flashes = this.flashes.filter((f) => f.t < f.life);
    if (this.flashes.length) moving = true;
    if (this.focus >= 0 && this.marks) {
      this.pulse += dt;
      this.markMat.opacity = 0.5 + Math.sin(this.pulse * 4) * 0.12;
      moving = moving || !calm.matches;
    }
    this.renderer.render(this.scene, this.camera);
    return moving;
  }

  /** Tile under a CSS pixel, or -1. */
  pick(x: number, y: number): number {
    if (!this.ground) return -1;
    const nd = new THREE.Vector2((x / this.w) * 2 - 1, -(y / this.h) * 2 + 1);
    this.ray.setFromCamera(nd, this.camera);
    const hit = this.ray.intersectObject(this.ground, false)[0];
    return hit?.faceIndex != null ? (this.faceTile[hit.faceIndex] ?? -1) : -1;
  }

  /** Screen spot of a tile's top in CSS pixels, and whether it faces the camera. */
  /** Screen point above tile i; `front` when the tile faces the camera by at least `minDot`. */
  project(i: number, lift = 0.05, minDot = 0.2): { x: number; y: number; front: boolean } {
    if (!this.shape || !this.terrain.length) return { x: 0, y: 0, front: false };
    const p = this.centre(i, HEIGHT[this.terrain[i]!] + lift).applyQuaternion(this.globe.quaternion);
    const n = v3b.copy(p).normalize();
    const toCam = v3.copy(this.camera.position).sub(p).normalize();
    const front = n.dot(toCam) > minDot;
    p.project(this.camera);
    return { x: (p.x * 0.5 + 0.5) * this.w, y: (-p.y * 0.5 + 0.5) * this.h, front };
  }

  /** Tiles facing the camera, nearest the middle of the view first. */
  facing(tiles: readonly number[]): number[] {
    return tiles
      .map((i) => [i, this.project(i)] as const)
      .filter(([, p]) => p.front)
      .sort((a, b) => Math.hypot(a[1].x - this.w / 2, a[1].y - (this.top + (this.h - this.top - this.bottom) / 2)) - Math.hypot(b[1].x - this.w / 2, b[1].y - (this.top + (this.h - this.top - this.bottom) / 2)))
      .map(([i]) => i);
  }

  get animating(): boolean {
    return this.busy > 0 || !!this.aim || this.flashes.length > 0;
  }

  dispose(): void {
    this.renderer.dispose();
  }
}

function stars(): THREE.Points {
  const n = 700;
  const p = new Float32Array(n * 3);
  let s = 12345;
  const r = () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
  for (let i = 0; i < n; i++) {
    const u = r() * 2 - 1;
    const a = r() * Math.PI * 2;
    const q = Math.sqrt(1 - u * u);
    p.set([Math.cos(a) * q * 60, u * 60, Math.sin(a) * q * 60], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(p, 3));
  return new THREE.Points(g, new THREE.PointsMaterial({ color: 0xcfe0ff, size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0.8 }));
}

/** A land tile to face at the start, so the first view is not open sea. */
function firstLand(w: World): number {
  const i = w.terrain.findIndex((t) => t === "rock" || t === "sand");
  return i < 0 ? 0 : i;
}

/** Colour of a card, as a number for materials. */
export const cardColor = (id: Parameters<typeof cardDef>[0]): number => parseInt(cardDef(id).hue.slice(1), 16);
