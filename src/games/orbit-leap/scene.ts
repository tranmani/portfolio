import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  ConeGeometry,
  DirectionalLight,
  DynamicDrawUsage,
  Group,
  HemisphereLight,
  IcosahedronGeometry,
  InstancedMesh,
  Line,
  LineBasicMaterial,
  LineLoop,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  OctahedronGeometry,
  PerspectiveCamera,
  Points,
  PointsMaterial,
  Scene,
  Sprite,
  SpriteMaterial,
  TorusGeometry,
  WebGLRenderer,
  type Material,
} from "three";
import { FIELD, type Planet } from "./world";

/**
 * Everything three.js: the planets, the ship and its trail, the star field and
 * the sparks. The game logic in main.ts only moves numbers around and calls
 * sync() once per frame. Geometry and materials are shared, so a planet costs
 * a few small meshes and nothing is created during play except when a planet
 * first comes into view.
 */
export const PLANET_COLORS = [0xe98a6e, 0x7fc8b0, 0xf2c75c, 0x8fa6e8, 0xd98ac4, 0x9bd26a, 0xf09a4a, 0x6fc3dc];

export const TRAILS = [
  { id: "comet", name: "Comet", a: 0xffffff, b: 0x6fd3ff },
  { id: "ember", name: "Ember", a: 0xffd36b, b: 0xff4b2b },
  { id: "petal", name: "Petal", a: 0xffd1e0, b: 0xe0507e },
  { id: "aurora", name: "Aurora", a: 0x7dffb2, b: 0x8a5cff },
  { id: "gold", name: "Gold", a: 0xfff2b0, b: 0xd49a22 },
  { id: "rainbow", name: "Rainbow", a: 0xff5f5f, b: 0x5f8bff },
] as const;

const TRAIL_N = 44;
const SPARKS = 90;

const unitCircle = (n: number): BufferGeometry => {
  const pts = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    pts[i * 3] = Math.cos(a);
    pts[i * 3 + 1] = Math.sin(a);
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(pts, 3));
  return g;
};

function glowTexture(): CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.3, "rgba(255,255,255,0.5)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return new CanvasTexture(c);
}

interface PlanetView {
  group: Group;
  body: Mesh;
  orbit: LineLoop;
  star: Mesh | null;
}

export class OrbitScene {
  renderer: WebGLRenderer;
  scene = new Scene();
  camera = new PerspectiveCamera(42, 1, 0.1, 100);
  camY = 0;
  private bg = new Color(0x0f2537);
  private bgTarget = new Color(0x0f2537);
  private body = new IcosahedronGeometry(1, 2);
  private ringGeo = new TorusGeometry(1.55, 0.06, 6, 40);
  private circle = unitCircle(72);
  private starGeo = new OctahedronGeometry(0.17, 0);
  private bodyMats = PLANET_COLORS.map((c) => new MeshLambertMaterial({ color: c, flatShading: true }));
  private ringMat = new MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35 });
  private orbitMat = new LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.28 });
  private nextMat = new LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6 });
  private starMat = new MeshBasicMaterial({ color: 0xffd76b });
  private views = new Map<number, PlanetView>();
  private arc: Line;
  private aim: Line;
  private aimPos = new Float32Array(2 * 3);
  private ship: Mesh;
  private glow: Sprite;
  private trail: Line;
  private trailPos = new Float32Array(TRAIL_N * 3);
  private trailCol = new Float32Array(TRAIL_N * 3);
  private trailA = new Color();
  private trailB = new Color();
  private rainbow = false;
  private fields: Points[] = [];
  private sparks: InstancedMesh;
  private sparkState = Array.from({ length: SPARKS }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0 }));
  private sparkHead = 0;
  private m4 = new Matrix4();
  private tmp = new Color();
  shake = 0;
  w = 1;
  h = 1;

  constructor(canvas: HTMLCanvasElement) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.renderer = new WebGLRenderer({ canvas, antialias: dpr < 2, powerPreference: "low-power" });
    this.renderer.setPixelRatio(dpr);
    this.scene.background = this.bg;
    this.scene.add(new HemisphereLight(0xcfe3ff, 0x2a1d3a, 1.6));
    const sun = new DirectionalLight(0xffffff, 2.2);
    sun.position.set(-4, 3, 8);
    this.scene.add(sun);

    this.arc = new Line(unitCircle(72), new LineBasicMaterial({ color: 0xffe28a, transparent: true, opacity: 0.9 }));
    this.arc.position.z = 0.02;
    this.scene.add(this.arc);

    const ag = new BufferGeometry();
    ag.setAttribute("position", new BufferAttribute(this.aimPos, 3).setUsage(DynamicDrawUsage));
    ag.setAttribute("color", new BufferAttribute(new Float32Array([1, 1, 1, 0.06, 0.15, 0.22]), 3));
    this.aim = new Line(ag, new LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.8 }));
    this.aim.frustumCulled = false;
    this.scene.add(this.aim);

    this.ship = new Mesh(new ConeGeometry(0.11, 0.34, 10), new MeshBasicMaterial({ color: 0xffffff }));
    this.scene.add(this.ship);
    this.glow = new Sprite(new SpriteMaterial({ map: glowTexture(), color: 0x9fe3ff, blending: AdditiveBlending, depthWrite: false, transparent: true }));
    this.glow.scale.set(0.9, 0.9, 1);
    this.scene.add(this.glow);

    const tg = new BufferGeometry();
    tg.setAttribute("position", new BufferAttribute(this.trailPos, 3).setUsage(DynamicDrawUsage));
    tg.setAttribute("color", new BufferAttribute(this.trailCol, 3).setUsage(DynamicDrawUsage));
    this.trail = new Line(tg, new LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.95 }));
    this.trail.frustumCulled = false;
    this.scene.add(this.trail);

    for (let k = 0; k < 2; k++) {
      const n = 380;
      const p = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        p[i * 3] = (Math.random() - 0.5) * 30;
        p[i * 3 + 1] = Math.random() * 40;
        p[i * 3 + 2] = -3 - Math.random() * 10;
      }
      const g = new BufferGeometry();
      g.setAttribute("position", new BufferAttribute(p, 3));
      const pts = new Points(g, new PointsMaterial({ color: 0xffffff, size: 0.07, transparent: true, opacity: 0.8, sizeAttenuation: true }));
      pts.position.y = k * 40 - 10;
      this.fields.push(pts);
      this.scene.add(pts);
    }

    this.sparks = new InstancedMesh(new OctahedronGeometry(0.06, 0), new MeshBasicMaterial({ color: 0xffffff }), SPARKS);
    this.sparks.instanceMatrix.setUsage(DynamicDrawUsage);
    this.sparks.frustumCulled = false;
    for (let i = 0; i < SPARKS; i++) this.sparks.setMatrixAt(i, this.m4.makeScale(0, 0, 0));
    this.scene.add(this.sparks);
  }

  resize(w: number, h: number): void {
    this.w = w;
    this.h = h;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // Fit the play field's width on a narrow phone; a wide screen shows more space around it.
    const fitW = (FIELD + 0.6) * 2;
    const t = Math.tan((this.camera.fov * Math.PI) / 360);
    const byW = fitW / (2 * t * this.camera.aspect);
    const byH = 9 / (2 * t);
    this.camera.position.z = Math.max(byW, byH);
    this.camera.updateProjectionMatrix();
  }

  /** Half the height of the view at the play plane, for "is the ship off screen". */
  halfView(): number {
    return Math.tan((this.camera.fov * Math.PI) / 360) * this.camera.position.z;
  }

  setTrail(i: number): void {
    const t = TRAILS[i] ?? TRAILS[0];
    this.trailA.setHex(t.a);
    this.trailB.setHex(t.b);
    this.rainbow = t.id === "rainbow";
    (this.glow.material as SpriteMaterial).color.setHex(t.b);
  }

  setZone(bg: number): void {
    this.bgTarget.setHex(bg);
  }

  resetTrail(x: number, y: number): void {
    for (let i = 0; i < TRAIL_N; i++) {
      this.trailPos[i * 3] = x;
      this.trailPos[i * 3 + 1] = y;
      this.trailPos[i * 3 + 2] = 0;
    }
  }

  pushTrail(x: number, y: number, t: number): void {
    this.trailPos.copyWithin(3, 0, (TRAIL_N - 1) * 3);
    this.trailPos[0] = x;
    this.trailPos[1] = y;
    const c = this.tmp;
    for (let i = 0; i < TRAIL_N; i++) {
      const k = i / (TRAIL_N - 1);
      if (this.rainbow) c.setHSL((t * 0.3 + k * 0.8) % 1, 0.9, 0.62);
      else c.copy(this.trailA).lerp(this.trailB, k);
      c.lerp(this.bg, k * k);
      this.trailCol[i * 3] = c.r;
      this.trailCol[i * 3 + 1] = c.g;
      this.trailCol[i * 3 + 2] = c.b;
    }
    const g = this.trail.geometry;
    g.attributes.position!.needsUpdate = true;
    g.attributes.color!.needsUpdate = true;
  }

  private view(p: Planet): PlanetView {
    let v = this.views.get(p.i);
    if (v) return v;
    const group = new Group();
    const body = new Mesh(this.body, this.bodyMats[p.color % this.bodyMats.length]!);
    body.scale.setScalar(p.r);
    body.rotation.set(Math.random() * 3, Math.random() * 3, 0);
    group.add(body);
    if (p.ringed) {
      const ring = new Mesh(this.ringGeo, this.ringMat);
      ring.rotation.x = 1.15;
      ring.rotation.y = 0.3;
      body.add(ring);
    }
    const orbit = new LineLoop(this.circle, this.orbitMat);
    group.add(orbit);
    let star: Mesh | null = null;
    if (p.star) {
      star = new Mesh(this.starGeo, this.starMat);
      star.position.set(p.star.x, p.star.y, 0);
      this.scene.add(star);
    }
    group.position.y = p.y;
    this.scene.add(group);
    v = { group, body, orbit, star };
    this.views.set(p.i, v);
    return v;
  }

  /** Drops planets that have scrolled away below. Meshes share geometry, so removal is enough. */
  prune(below: number): void {
    for (const [i, v] of this.views) {
      if (i < below) {
        this.scene.remove(v.group);
        if (v.star) this.scene.remove(v.star);
        this.views.delete(i);
      }
    }
  }

  clear(): void {
    this.prune(Number.MAX_SAFE_INTEGER);
    for (const s of this.sparkState) s.life = 0;
    // Hide every spark on the GPU too, or the last frame of a burst stays frozen on screen.
    for (let i = 0; i < SPARKS; i++) this.sparks.setMatrixAt(i, this.m4.makeScale(0, 0, 0));
    this.sparks.instanceMatrix.needsUpdate = true;
  }

  takeStar(i: number): void {
    const v = this.views.get(i);
    if (v?.star) {
      this.scene.remove(v.star);
      v.star = null;
    }
  }

  burst(x: number, y: number, n: number, speed = 3): void {
    for (let k = 0; k < n; k++) {
      const s = this.sparkState[this.sparkHead]!;
      this.sparkHead = (this.sparkHead + 1) % SPARKS;
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.4 + Math.random() * 0.8);
      s.x = x;
      s.y = y;
      s.z = 0;
      s.vx = Math.cos(a) * v;
      s.vy = Math.sin(a) * v;
      s.vz = (Math.random() - 0.3) * v;
      s.life = 0.6 + Math.random() * 0.4;
    }
  }

  /** Moves everything to match the game state and draws one frame. */
  sync(
    o: {
      planets: Planet[];
      xs: (p: Planet) => number;
      orbits: (p: Planet) => number;
      cur: number;
      ship: { x: number; y: number; vx: number; vy: number; alive: boolean; scale: number };
      arc: { x: number; y: number; r: number; frac: number; on: boolean };
      /** Length of the aim line ahead of the ship, 0 to hide it. */
      aim: number;
      t: number;
      focusY: number;
    },
    dt: number,
  ): void {
    this.bg.lerp(this.bgTarget, Math.min(1, dt * 1.5));
    this.camY += (o.focusY - this.camY) * Math.min(1, dt * 4);
    const sx = this.shake > 0 ? (Math.random() - 0.5) * this.shake : 0;
    const sy = this.shake > 0 ? (Math.random() - 0.5) * this.shake : 0;
    this.shake = Math.max(0, this.shake - dt * 1.2);
    this.camera.position.x = sx;
    this.camera.position.y = this.camY - 2.2 + sy;
    this.camera.lookAt(sx * 0.5, this.camY, 0);

    for (const f of this.fields) if (f.position.y + 40 < this.camY - 14) f.position.y += 80;

    for (const p of o.planets) {
      const v = this.view(p);
      v.group.position.x = o.xs(p);
      v.body.rotation.y += dt * 0.4;
      v.body.rotation.x += dt * 0.15;
      const r = o.orbits(p);
      v.orbit.scale.setScalar(r);
      v.orbit.material = p.i === o.cur + 1 ? this.nextMat : this.orbitMat;
      v.orbit.visible = p.i > o.cur;
      if (v.star) {
        v.star.rotation.y = o.t * 2;
        v.star.rotation.z = o.t;
        v.star.scale.setScalar(1 + 0.12 * Math.sin(o.t * 5));
      }
    }

    this.arc.visible = o.arc.on;
    if (o.arc.on) {
      this.arc.position.set(o.arc.x, o.arc.y, 0.02);
      this.arc.scale.setScalar(o.arc.r);
      this.arc.geometry.setDrawRange(0, Math.max(2, Math.round(72 * o.arc.frac)));
    }

    const s = o.ship;
    this.aim.visible = o.aim > 0 && s.alive;
    if (this.aim.visible) {
      const l = Math.hypot(s.vx, s.vy) || 1;
      this.aimPos.set([s.x, s.y, 0, s.x + (s.vx / l) * o.aim, s.y + (s.vy / l) * o.aim, 0]);
      this.aim.geometry.attributes.position!.needsUpdate = true;
    }
    this.ship.visible = s.alive;
    this.glow.visible = s.alive;
    this.ship.position.set(s.x, s.y, 0);
    this.ship.rotation.z = Math.atan2(s.vy, s.vx) - Math.PI / 2;
    this.ship.scale.setScalar(s.scale);
    this.glow.position.set(s.x, s.y, -0.01);
    this.glow.scale.setScalar(0.9 * s.scale + 0.06 * Math.sin(o.t * 9));

    let any = false;
    for (let i = 0; i < SPARKS; i++) {
      const p = this.sparkState[i]!;
      if (p.life <= 0) continue;
      any = true;
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vx *= 0.96;
      p.vy *= 0.96;
      const k = Math.max(0, p.life);
      this.m4.makeScale(k * 1.6, k * 1.6, k * 1.6).setPosition(p.x, p.y, p.z);
      this.sparks.setMatrixAt(i, this.m4);
      if (p.life <= 0) this.sparks.setMatrixAt(i, this.m4.makeScale(0, 0, 0));
    }
    if (any) this.sparks.instanceMatrix.needsUpdate = true;

    this.renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    this.renderer.dispose();
    for (const m of [...this.bodyMats, this.ringMat, this.orbitMat, this.nextMat, this.starMat] as Material[]) m.dispose();
  }
}
