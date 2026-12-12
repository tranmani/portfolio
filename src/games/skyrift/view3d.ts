import * as THREE from "three";
import { biomeOf, scrollSpeed, shipDef, type EnemyKind } from "./content";
import { bossCore, bossPart, droneModel, enemyModel, gateModel, pickupModel, ringModel, rockModel, shipModel, slabModel } from "./models";
import { follow, makeStage, resizeStage, scrollStage, setBiome, type Stage } from "./scene";
import { Arcs, Beams, Particles, Pulses } from "./fx3d";
import { BEAM_REACH, bossLock, droneCount, droneSpot, locked, orbCount, usesLock } from "./weapons";
import { gateProgress } from "./sim";
import { bossDef } from "./boss";
import type { Fx, ShotKind, World } from "./world";

const calm = matchMedia("(prefers-reduced-motion: reduce)");

/**
 * Draws a World with three.js. It never changes the world: each frame it
 * copies positions into instanced meshes (one draw call per kind of thing),
 * and turns the world's fx events into particles, rings and flashes.
 * World x is mirrored into scene -x so the camera, behind the ship looking
 * down +z, shows world +x on the right of the screen.
 */

const KINDS: EnemyKind[] = ["dart", "drone", "spinner", "lancer", "mine", "brute", "rock", "weaver"];
const SHOT_COLOR: Record<ShotKind, number> = { pulse: 0x7ef3ff, drone: 0xc79bff, missile: 0xffa54a, flak: 0xffe35a, reflect: 0xffffff };

const lit = () => new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
const glow = (c: number, o = 1) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });

function inst(geo: THREE.BufferGeometry, mat: THREE.Material, n: number, scene: THREE.Scene): THREE.InstancedMesh {
  const m = new THREE.InstancedMesh(geo, mat, n);
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  m.count = 0;
  m.frustumCulled = false;
  scene.add(m);
  return m;
}

const m4 = new THREE.Matrix4();
const qt = new THREE.Quaternion();
const eu = new THREE.Euler();
const pv = new THREE.Vector3();
const sv = new THREE.Vector3();
const cl = new THREE.Color();
const WHITE = new THREE.Color(3, 3, 3);
const GOLD = new THREE.Color(1.5, 1.15, 0.45);
const PLAIN = new THREE.Color(1, 1, 1);
/** Depth and opacity of each ring that draws the Lock-on tube. */
const LOCK_RINGS: [number, number][] = [
  [14, 0.4],
  [32, 0.26],
  [56, 0.16],
];

function put(m: THREE.InstancedMesh, i: number, x: number, y: number, z: number, rx: number, ry: number, rz: number, s: number, sy = s, sz = s): void {
  pv.set(-x, y, z);
  qt.setFromEuler(eu.set(rx, ry, rz));
  m4.compose(pv, qt, sv.set(s, sy, sz));
  m.setMatrixAt(i, m4);
}

function done(m: THREE.InstancedMesh, n: number): void {
  m.count = n;
  m.instanceMatrix.needsUpdate = true;
  if (m.instanceColor) m.instanceColor.needsUpdate = true;
}

export class View {
  readonly st: Stage;
  private scene: THREE.Scene;
  private ship = new THREE.Group();
  private hull: THREE.Mesh;
  private engine: THREE.Mesh;
  private shipId = "";
  private drones: THREE.InstancedMesh;
  private orbs: THREE.InstancedMesh;
  private foes = new Map<EnemyKind, THREE.InstancedMesh>();
  private core: THREE.InstancedMesh;
  private halo: THREE.InstancedMesh;
  private shots: THREE.InstancedMesh;
  private pickups = new Map<string, THREE.InstancedMesh>();
  private slabs: THREE.InstancedMesh;
  private rings: THREE.InstancedMesh;
  private gates: THREE.Mesh[] = [];
  private gateGeo = gateModel();
  private lasers: { warn: THREE.Mesh; beam: THREE.Mesh; core: THREE.Mesh }[] = [];
  private boss = new THREE.Group();
  private bossCore: THREE.Mesh | null = null;
  private bossParts: THREE.Mesh[] = [];
  private bossId = "";
  private warp: THREE.Mesh;
  /** The Lock-on tube, as rings at several depths, and a diamond on each locked target. */
  private lockRings: THREE.Mesh[] = [];
  private marks: THREE.InstancedMesh;
  private shield: THREE.Mesh;
  readonly sparks = new Particles();
  private pulses: Pulses;
  private beams: Beams;
  private arcs: Arcs;
  private shake = 0;
  private sector = -1;
  private last = performance.now();
  private trail = 0;

  constructor(canvas: HTMLCanvasElement) {
    const st = makeStage(canvas);
    if (!st) throw new Error("WebGL is not available");
    this.st = st;
    const scene = (this.scene = st.scene);
    this.hull = new THREE.Mesh(new THREE.BufferGeometry(), lit());
    this.engine = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), glow(0x7ef3ff));
    this.engine.position.set(0, 0, -0.9);
    this.engine.scale.set(1, 1, 2.2);
    this.shield = new THREE.Mesh(new THREE.IcosahedronGeometry(0.95, 2), glow(0x7ef3ff, 0.18));
    this.ship.add(this.hull, this.engine, this.shield);
    scene.add(this.ship);
    this.drones = inst(droneModel(0xb07cff), lit(), 4, scene);
    this.orbs = inst(new THREE.IcosahedronGeometry(0.28, 1), glow(0xffd27a), 6, scene);
    for (const k of KINDS) this.foes.set(k, inst(k === "rock" ? rockModel(0x8a7a6a, 3) : enemyModel(k), lit(), 48, scene));
    for (const m of this.foes.values()) {
      m.setColorAt(0, PLAIN);
    }
    const ball = new THREE.IcosahedronGeometry(1, 1);
    this.halo = inst(ball, glow(0xff3f7a, 0.55), 900, scene);
    this.core = inst(ball, new THREE.MeshBasicMaterial({ color: 0xfff0f6, fog: false }), 900, scene);
    this.shots = inst(new THREE.BoxGeometry(0.12, 0.12, 1.4), glow(0xffffff), 500, scene);
    this.shots.setColorAt(0, PLAIN);
    for (const k of ["scrap", "repair", "cell"] as const) {
      const m = inst(pickupModel(k), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }), 80, scene);
      this.pickups.set(k, m);
    }
    this.slabs = inst(slabModel(), lit(), 12, scene);
    this.rings = inst(ringModel(), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }), 8, scene);
    scene.add(this.boss);
    this.warp = new THREE.Mesh(new THREE.TorusGeometry(7, 0.35, 8, 48), glow(0x7ef3ff, 0.9));
    this.warp.visible = false;
    scene.add(this.warp);
    const ringGeo = new THREE.TorusGeometry(1, 0.035, 6, 64);
    for (const [z, o] of LOCK_RINGS) {
      const m = new THREE.Mesh(ringGeo, glow(0x9ff3ff, o));
      m.position.z = z;
      scene.add(m);
      this.lockRings.push(m);
    }
    this.marks = inst(new THREE.TorusGeometry(1, 0.07, 4, 4), glow(0xffa54a, 0.9), 48, scene);
    scene.add(this.sparks.points);
    this.pulses = new Pulses(scene);
    this.beams = new Beams(scene);
    this.arcs = new Arcs(scene);
  }

  resize(w: number, h: number, ratio: number): void {
    resizeStage(this.st, w, h, ratio);
    this.sparks.mat.uniforms.scale!.value = h * 0.9;
  }

  /** Clears pooled effects, for a new sector or a fresh run. */
  reset(): void {
    this.sparks.clear();
    this.pulses.clear();
    this.beams.clear();
    this.arcs.clear();
    this.shake = 0;
  }

  /** Feeds one world event to the effects. */
  fx(f: Fx, w: World): void {
    const S = this.sparks;
    switch (f.k) {
      case "hit":
        S.burst(-f.x, f.y, f.z, cl.setHex(f.crit ? 0xffe35a : 0xffffff), f.crit ? 10 : 4, f.crit ? 9 : 6, f.crit ? 0.5 : 0.3, 0.3);
        break;
      case "kill": {
        const big = f.kind === "brute" || f.elite;
        S.burst(-f.x, f.y, f.z, cl.setHex(0xffb347), big ? 60 : 26, big ? 14 : 10, 0.7, 0.6);
        S.burst(-f.x, f.y, f.z, cl.setHex(0xfff2c0), big ? 20 : 10, 5, 1.1, 0.25);
        S.burst(-f.x, f.y, f.z, cl.setHex(0x6a5a70), big ? 18 : 8, 6, 0.9, 0.9, 6);
        this.pulses.flash(-f.x, f.y, f.z, 0xffd27a, big ? 2.6 : 1.5);
        if (big) this.pulses.ring(-f.x, f.y, f.z, 0xffb347, 4);
        break;
      }
      case "boom":
        S.burst(-f.x, f.y, f.z, cl.setHex(f.c), Math.min(120, 20 + f.r * 14), 4 + f.r * 3, 0.9, 0.7);
        this.pulses.ring(-f.x, f.y, f.z, f.c, f.r * 1.2, 0.5);
        this.pulses.flash(-f.x, f.y, f.z, f.c, f.r * 0.7, 0.22);
        if (f.r >= 4) this.shake = Math.max(this.shake, 0.5);
        break;
      case "part":
        S.burst(-f.x, f.y, f.z, cl.setHex(0xffd27a), 50, 12, 0.8, 0.7);
        this.pulses.ring(-f.x, f.y, f.z, 0xffd27a, 3.5);
        this.shake = Math.max(this.shake, 0.35);
        break;
      case "bossDown":
        this.shake = 1.2;
        if (w.boss) {
          for (let i = 0; i < 4; i++) this.pulses.ring(-w.boss.x, w.boss.y, w.boss.z, 0xffffff, 6 + i * 4, 0.6 + i * 0.2);
          S.burst(-w.boss.x, w.boss.y, w.boss.z, cl.setHex(0xffe2a0), 200, 22, 1.2, 1.4);
        }
        break;
      case "graze":
        S.burst(-f.x, f.y, 0.3, cl.setHex(0x9ff3ff), 3, 4, 0.25, 0.2);
        break;
      case "hurt":
        this.shake = Math.max(this.shake, f.shield ? 0.15 : 0.45);
        S.burst(-w.x, w.y, 0, cl.setHex(f.shield ? 0x7ef3ff : 0xff4f4f), 18, 8, 0.45, 0.4);
        break;
      case "pick":
        S.burst(-w.x, w.y, 0.4, cl.setHex(f.p === "scrap" ? 0xffd45a : f.p === "repair" ? 0x5dff8a : 0x7af7ff), 5, 3, 0.3, 0.25);
        break;
      case "beam": {
        const c = f.evo ? 0xff5fd2 : 0x9ff3ff;
        this.beams.fire(-f.x, f.y, 0.8, BEAM_REACH, f.w * 1.2, c);
        this.pulses.flash(-f.x, f.y, 1.2, c, 0.9, 0.12);
        break;
      }
      case "arc":
        this.arcs.add(f.pts);
        break;
      case "ring":
        this.pulses.ring(-w.x, w.y, 1, 0xffd45a, 2.2, 0.35);
        break;
      case "od":
        this.pulses.ring(-w.x, w.y, 2, 0xff5fd2, 14, 0.7);
        this.pulses.ring(-w.x, w.y, 2, 0xffffff, 9, 0.5);
        this.shake = Math.max(this.shake, 0.4);
        break;
      case "revive":
      case "repair":
        this.pulses.ring(-w.x, w.y, 0.5, 0x5dff8a, 10, 0.8);
        S.burst(-w.x, w.y, 0, cl.setHex(0x5dff8a), 60, 10, 0.6, 0.8);
        break;
      default:
        break;
    }
  }

  /** Changes the ship model when a run starts with another hull. */
  private setShip(id: string): void {
    if (id === this.shipId) return;
    this.shipId = id;
    const def = shipDef(id);
    this.hull.geometry.dispose();
    this.hull.geometry = shipModel(def);
    (this.engine.material as THREE.MeshBasicMaterial).color.setHex(def.trim);
    (this.shield.material as THREE.MeshBasicMaterial).color.setHex(def.trim);
    this.drones.geometry.dispose();
    this.drones.geometry = droneModel(def.trim);
  }

  private setBoss(w: World): void {
    const b = w.boss;
    const id = b ? bossDef(b).id : "";
    if (id === this.bossId) return;
    this.bossId = id;
    for (const m of [this.bossCore, ...this.bossParts]) {
      if (!m) continue;
      this.boss.remove(m);
      m.geometry.dispose();
    }
    this.bossCore = null;
    this.bossParts = [];
    if (!b) return;
    this.bossCore = new THREE.Mesh(bossCore(id), lit());
    this.bossCore.scale.setScalar(b.r);
    this.boss.add(this.bossCore);
    for (const p of b.parts) {
      const m = new THREE.Mesh(bossPart(id), lit());
      m.scale.setScalar(p.r);
      this.bossParts.push(m);
      this.boss.add(m);
    }
  }

  /** Draws one frame. Returns the frame's real seconds, for the HUD. */
  render(w: World): number {
    const now = performance.now();
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    const st = this.st;
    if (w.sector !== this.sector) {
      this.sector = w.sector;
      setBiome(st, biomeOf(w.sector), w.sector);
    }
    this.setShip(w.ship);
    const live = w.phase !== "dead" && w.phase !== "done";
    const gp = gateProgress(w);
    const speed = scrollSpeed(w.sector) * (w.odT > 0 ? 1.5 : 1) * (1 + gp * 3);
    if (live || w.phase === "done") scrollStage(st, dt, speed);

    this.drawShip(w, dt, live);
    this.drawFoes(w);
    this.drawBullets(w);
    this.drawShots(w);
    this.drawPickups(w);
    this.drawObstacles(w);
    this.drawLasers(w);
    this.drawBoss(w);
    this.drawLock(w, live);
    // The sector gate: a ring of light that rushes up and swallows the ship.
    this.warp.visible = gp > 0;
    if (gp > 0) {
      this.warp.position.set(-w.x * 0.3, w.y * 0.3, 90 * (1 - gp) - 2);
      this.warp.rotation.z += dt * 2;
      (this.warp.material as THREE.MeshBasicMaterial).color.setHex(biomeOf(w.sector + 1).accent);
    }

    this.sparks.update(dt, live ? speed * 0.15 : 0);
    this.pulses.update(dt, live ? speed * 0.1 : 0);
    this.beams.update(dt);
    this.arcs.update(dt);

    // Camera: behind and a little above, following the ship partly, with shake.
    const cam = st.camera;
    const f = follow(st);
    this.shake = Math.max(0, this.shake - dt * 2.2);
    const sk = calm.matches ? 0 : this.shake * this.shake * 0.6;
    const cx = -w.x * f + (Math.random() - 0.5) * sk;
    const cy = 1.5 + w.y * 0.55 + (Math.random() - 0.5) * sk;
    cam.position.set(cx, cy, -8.5 - gp * 2);
    cam.lookAt(cx * 0.7, cy - 1.1 + w.y * 0.05, 24);
    cam.rotateZ(-w.vx * 0.004);
    const fovK = w.odT > 0 ? 6 : gp * 18;
    const zoom = 1 / (1 + fovK / 100);
    if (cam.zoom !== zoom) {
      cam.zoom = zoom;
      cam.updateProjectionMatrix();
    }
    st.sky.position.copy(cam.position);
    st.renderer.render(this.scene, cam);
    return dt;
  }

  private drawShip(w: World, dt: number, live: boolean): void {
    const s = this.ship;
    s.visible = w.phase !== "dead";
    s.position.set(-w.x, w.y, 0);
    s.rotation.set(-w.vy * 0.045, w.vx * 0.02, w.vx * 0.075);
    // Blink while invulnerable after a hit.
    this.hull.visible = w.inv <= 0 || Math.floor(w.inv * 14) % 2 === 0;
    const pulse = 1 + Math.sin(performance.now() / 60) * 0.15;
    const od = w.odT > 0;
    this.engine.scale.set(pulse * (od ? 1.4 : 1), pulse * (od ? 1.4 : 1), 2.2 + (od ? 2 : 0));
    this.shield.visible = w.shield > 1;
    (this.shield.material as THREE.MeshBasicMaterial).opacity = 0.08 + 0.12 * (w.shield / Math.max(1, w.st.shieldMax));
    // Engine trail.
    if (live) {
      this.trail += dt * (od ? 90 : 45) * this.sparks.budget;
      const tc = cl.setHex(od ? 0xff5fd2 : shipDef(w.ship).trim);
      while (this.trail >= 1) {
        this.trail--;
        this.sparks.add(-w.x + (Math.random() - 0.5) * 0.15, w.y - 0.05 + (Math.random() - 0.5) * 0.1, -0.9, 0, 0, -8, tc, 0.35, 0.25, 0);
      }
    }
    const n = droneCount(w);
    for (let i = 0; i < n; i++) {
      const p = droneSpot(w, i, n);
      put(this.drones, i, p.x, p.y, 0.3, 0, 0, w.vx * 0.06, 1);
    }
    done(this.drones, live ? n : 0);
    const o = orbCount(w);
    const spin = w.t * (2.6 + 0.2 * (w.weapons.aegis ?? 0));
    const rad = 1.5 * w.st.area;
    for (let i = 0; i < o; i++) {
      const a = spin + (i / o) * Math.PI * 2;
      put(this.orbs, i, w.x + Math.cos(a) * rad, w.y + Math.sin(a) * rad, 0, 0, 0, 0, 1);
    }
    done(this.orbs, live ? o : 0);
  }

  private drawFoes(w: World): void {
    const counts = new Map<EnemyKind, number>();
    for (const e of w.enemies) {
      if (e.hp <= 0) continue;
      const m = this.foes.get(e.kind)!;
      const i = counts.get(e.kind) ?? 0;
      if (i >= m.instanceMatrix.count) continue;
      counts.set(e.kind, i + 1);
      const s = e.r * (e.elite ? 1.2 : 1);
      let rx = 0;
      let ry = 0;
      let rz = 0;
      if (e.kind === "spinner") rz = e.t * 3;
      else if (e.kind === "mine" || e.kind === "rock") {
        rx = e.t * 1.3 + e.seed;
        ry = e.t * 0.9;
      } else if (e.kind === "dart") rz = e.vx * 0.15;
      else if (e.kind === "lancer") rz = e.charge > 0 ? e.t * 12 : 0;
      else rz = Math.sin(e.t * 2 + e.seed) * 0.25;
      put(m, i, e.x, e.y, e.z, rx, ry, rz, s);
      m.setColorAt(i, e.flash > 0 ? WHITE : e.elite ? GOLD : PLAIN);
    }
    for (const k of KINDS) done(this.foes.get(k)!, counts.get(k) ?? 0);
  }

  private drawBullets(w: World): void {
    const n = Math.min(w.bullets.length, 900);
    const t = performance.now() / 90;
    for (let i = 0; i < n; i++) {
      const b = w.bullets[i]!;
      const s = b.r * (b.z < 6 ? 1.15 : 1);
      put(this.core, i, b.x, b.y, b.z, 0, 0, 0, s * 0.55);
      put(this.halo, i, b.x, b.y, b.z, 0, 0, 0, s * (1.15 + 0.12 * Math.sin(t + i)));
    }
    done(this.core, n);
    done(this.halo, n);
  }

  private drawShots(w: World): void {
    const n = Math.min(w.shots.length, 500);
    for (let i = 0; i < n; i++) {
      const s = w.shots[i]!;
      const big = s.k === "missile" || s.k === "flak" ? 2.2 : 1;
      const yaw = Math.atan2(-s.vx, Math.max(1, s.vz));
      const pitch = -Math.atan2(s.vy, Math.max(1, s.vz));
      put(this.shots, i, s.x, s.y, s.z, pitch, yaw, 0, big * (s.r / 0.25), big * (s.r / 0.25), 1);
      this.shots.setColorAt(i, cl.setHex(SHOT_COLOR[s.k]));
    }
    done(this.shots, n);
  }

  private drawPickups(w: World): void {
    const counts: Record<string, number> = { scrap: 0, repair: 0, cell: 0 };
    const t = performance.now() / 400;
    for (const p of w.pickups) {
      const m = this.pickups.get(p.k)!;
      const i = counts[p.k]!;
      if (i >= 80) continue;
      counts[p.k] = i + 1;
      put(m, i, p.x, p.y, p.z, 0, t * 3 + i, 0, p.k === "scrap" ? 1 + Math.min(1, p.v / 10) : 1);
    }
    for (const [k, m] of this.pickups) done(m, counts[k]!);
  }

  private drawObstacles(w: World): void {
    let s = 0;
    let r = 0;
    let g = 0;
    for (const o of w.obstacles) {
      if (o.k === "pillar" && s < 12) put(this.slabs, s++, o.x, 0, o.z, 0, 0, 0, o.r, 1, 1);
      else if (o.k === "beam" && s < 12) put(this.slabs, s++, 0, o.y, o.z, 0, 0, Math.PI / 2, o.r, 1, 1);
      else if (o.k === "ring" && r < 8) put(this.rings, r++, o.x, o.y, o.z, 0, 0, performance.now() / 500, o.r);
      else if (o.k === "gate") {
        let m = this.gates[g];
        if (!m) {
          m = new THREE.Mesh(this.gateGeo, lit());
          this.gates.push(m);
          this.scene.add(m);
        }
        m.visible = true;
        m.position.set(-o.x, o.y, o.z);
        m.scale.set(o.r, o.r, 1);
        g++;
      }
    }
    done(this.slabs, s);
    done(this.rings, r);
    for (let i = g; i < this.gates.length; i++) this.gates[i]!.visible = false;
  }

  private drawLasers(w: World): void {
    const n = w.lasers.length;
    while (this.lasers.length < n) {
      const geo = new THREE.CylinderGeometry(1, 1, 1, 10, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5);
      const l = { warn: new THREE.Mesh(geo, glow(0xff3f4f, 0.6)), beam: new THREE.Mesh(geo, glow(0xff3f6a, 0.7)), core: new THREE.Mesh(geo, glow(0xffffff, 1)) };
      this.scene.add(l.warn, l.beam, l.core);
      this.lasers.push(l);
    }
    const t = performance.now() / 50;
    for (let i = 0; i < this.lasers.length; i++) {
      const l = this.lasers[i]!;
      const z = w.lasers[i];
      if (!z) {
        l.warn.visible = l.beam.visible = l.core.visible = false;
        continue;
      }
      const src = z.src >= 0 ? w.enemies.find((e) => e.id === z.src) : null;
      const far = src ? src.z : w.boss ? w.boss.z : 60;
      const len = far + 6;
      const firing = z.warn <= 0;
      l.warn.visible = !firing;
      l.beam.visible = l.core.visible = firing;
      for (const m of [l.warn, l.beam, l.core]) m.position.set(-z.x, z.y, -6);
      if (!firing) {
        const k = 0.04 + 0.03 * Math.sin(t);
        l.warn.scale.set(k, k, len);
        (l.warn.material as THREE.MeshBasicMaterial).opacity = 0.35 + 0.35 * Math.abs(Math.sin(t * 0.6));
      } else {
        const k = z.r * (0.9 + 0.1 * Math.sin(t * 2));
        l.beam.scale.set(k, k, len);
        l.core.scale.set(k * 0.35, k * 0.35, len);
      }
    }
  }

  private drawBoss(w: World): void {
    this.setBoss(w);
    const b = w.boss;
    this.boss.visible = !!b && b.hp > 0;
    if (!b || b.hp <= 0 || !this.bossCore) return;
    const c = this.bossCore;
    c.position.set(-b.x, b.y, b.z);
    c.rotation.set(Math.sin(b.t * 0.6) * 0.15, Math.sin(b.t * 0.4) * 0.2, b.t * (b.phase + 1) * 0.3);
    (c.material as THREE.MeshLambertMaterial).emissive.setHex(b.flash > 0 ? 0x664444 : b.phase === 2 ? 0x330818 : 0);
    b.parts.forEach((p, i) => {
      const m = this.bossParts[i];
      if (!m) return;
      m.visible = p.hp > 0;
      m.position.set(-p.x, p.y, b.z - 0.4);
      m.rotation.set(0, 0, b.t * 1.5 + i);
      (m.material as THREE.MeshLambertMaterial).emissive.setHex(p.flash > 0 ? 0x664444 : 0);
    });
  }

  private drawLock(w: World, live: boolean): void {
    // Only a loadout with a Lock-on weapon gets the tube and the diamonds.
    const on = live && (w.phase === "fly" || w.phase === "clear") && usesLock(w.weapons);
    for (const m of this.lockRings) m.visible = on;
    if (!on) return done(this.marks, 0);
    // Lock-on is a tube straight ahead of the ship. Rings at a few depths show it in perspective;
    // the diamonds are the exact answer.
    const r = w.st.lock;
    for (const m of this.lockRings) {
      m.position.x = -w.x;
      m.position.y = w.y;
      m.scale.set(r, r, r);
    }
    const spin = performance.now() / 700;
    let n = 0;
    const list = locked(w);
    for (const e of list) {
      if (n >= 48) break;
      put(this.marks, n++, e.x, e.y, e.z, 0, 0, spin, e.r * 1.45);
    }
    const b = w.boss;
    // Missiles and the Rail Lance pick a locked enemy over the boss; only the Arc Coil strikes both.
    const bossFirst = list.length === 0 || (w.weapons.arc ?? 0) > 0;
    const aim = bossFirst && usesLock(w.weapons, true) ? bossLock(w) : null;
    if (b && aim && n < 48) put(this.marks, n++, aim.x, aim.y, b.z - 0.6, 0, 0, spin, aim.r * 1.3);
    done(this.marks, n);
  }

  /** Screen position (CSS px) of a world point, for HUD numbers. Null when behind the camera. */
  project(x: number, y: number, z: number, w: number, h: number): { x: number; y: number } | null {
    pv.set(-x, y, z).project(this.st.camera);
    if (pv.z > 1) return null;
    return { x: (pv.x * 0.5 + 0.5) * w, y: (-pv.y * 0.5 + 0.5) * h };
  }

  dispose(): void {
    this.st.renderer.dispose();
  }
}
