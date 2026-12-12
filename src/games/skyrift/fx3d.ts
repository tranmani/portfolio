import * as THREE from "three";

/**
 * Short-lived effects in the 3D scene: a particle pool for sparks, smoke,
 * debris and engine trails; shock rings; flashes; the rail beam; and the arc
 * lightning. Everything is pooled and drawn additively, so a screen full of
 * explosions costs a handful of draw calls.
 */

const MAXP = 1400;

const pVert = `attribute float size; attribute vec3 tint; varying vec3 vC; uniform float scale;
void main(){ vC = tint; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = size * scale / max(0.5, -mv.z); gl_Position = projectionMatrix * mv; }`;
const pFrag = `varying vec3 vC; void main(){ vec2 d = gl_PointCoord - 0.5; float a = 1.0 - smoothstep(0.05, 0.5, length(d)); gl_FragColor = vec4(vC * a, a); }`;

export class Particles {
  readonly points: THREE.Points;
  private pos = new Float32Array(MAXP * 3);
  private vel = new Float32Array(MAXP * 3);
  private col = new Float32Array(MAXP * 3);
  private base = new Float32Array(MAXP * 3);
  private size = new Float32Array(MAXP);
  private size0 = new Float32Array(MAXP);
  private life = new Float32Array(MAXP);
  private max = new Float32Array(MAXP);
  private drag = new Float32Array(MAXP);
  private grav = new Float32Array(MAXP);
  private next = 0;
  private top = 0;
  /** Fewer particles on a phone that is struggling. */
  budget = 1;
  readonly mat: THREE.ShaderMaterial;

  constructor() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("tint", new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("size", new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.ShaderMaterial({
      vertexShader: pVert,
      fragmentShader: pFrag,
      uniforms: { scale: { value: 400 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
  }

  /** One particle at a scene position (already mirrored). */
  add(x: number, y: number, z: number, vx: number, vy: number, vz: number, c: THREE.Color, size: number, life: number, drag = 2, grav = 0): void {
    const i = this.next;
    this.next = (this.next + 1) % MAXP;
    if (i >= this.top) this.top = i + 1;
    this.pos.set([x, y, z], i * 3);
    this.vel.set([vx, vy, vz], i * 3);
    this.base.set([c.r, c.g, c.b], i * 3);
    this.size0[i] = size;
    this.life[i] = life;
    this.max[i] = life;
    this.drag[i] = drag;
    this.grav[i] = grav;
  }

  /** A ball of sparks flying out from a point. */
  burst(x: number, y: number, z: number, c: THREE.Color, n: number, speed: number, size: number, life: number, grav = 0): void {
    const k = Math.max(1, Math.round(n * this.budget));
    for (let i = 0; i < k; i++) {
      const u = Math.random() * 2 - 1;
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(1 - u * u);
      const s = speed * (0.35 + Math.random() * 0.65);
      this.add(x, y, z, r * Math.cos(a) * s, u * s, r * Math.sin(a) * s, c, size * (0.6 + Math.random() * 0.6), life * (0.6 + Math.random() * 0.5), 2.5, grav);
    }
  }

  update(dt: number, scroll: number): void {
    for (let i = 0; i < this.top; i++) {
      if (this.life[i]! <= 0) {
        this.size[i] = 0;
        continue;
      }
      const l = (this.life[i]! -= dt);
      if (l <= 0) {
        this.size[i] = 0;
        continue;
      }
      const j = i * 3;
      const d = Math.max(0, 1 - this.drag[i]! * dt);
      this.vel[j]! *= d;
      this.vel[j + 1]! = this.vel[j + 1]! * d - this.grav[i]! * dt;
      this.vel[j + 2]! *= d;
      this.pos[j]! += this.vel[j]! * dt;
      this.pos[j + 1]! += this.vel[j + 1]! * dt;
      this.pos[j + 2]! += this.vel[j + 2]! * dt - scroll * dt;
      const f = l / this.max[i]!;
      this.size[i] = this.size0[i]! * (0.4 + 0.6 * f);
      this.col[j] = this.base[j]! * f;
      this.col[j + 1] = this.base[j + 1]! * f;
      this.col[j + 2] = this.base[j + 2]! * f;
    }
    const g = this.points.geometry;
    g.setDrawRange(0, this.top);
    for (const k of ["position", "tint", "size"]) {
      const a = g.attributes[k] as THREE.BufferAttribute;
      a.clearUpdateRanges();
      a.addUpdateRange(0, this.top * a.itemSize);
      a.needsUpdate = true;
    }
  }

  clear(): void {
    this.life.fill(0);
    this.size.fill(0);
    this.top = 0;
    this.next = 0;
  }
}

interface Pulse {
  mesh: THREE.Mesh;
  t: number;
  life: number;
  grow: number;
  base: number;
}

/** Expanding rings and flashes, pooled. */
export class Pulses {
  private list: Pulse[] = [];
  private ringGeo = new THREE.TorusGeometry(1, 0.08, 4, 32);
  private ballGeo = new THREE.IcosahedronGeometry(1, 1);

  constructor(private scene: THREE.Scene) {}

  private get(geo: THREE.BufferGeometry): Pulse {
    let p = this.list.find((q) => q.t >= q.life && q.mesh.geometry === geo);
    if (!p) {
      const mat = new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
      p = { mesh: new THREE.Mesh(geo, mat), t: 0, life: 0, grow: 0, base: 0 };
      this.scene.add(p.mesh);
      this.list.push(p);
    }
    return p;
  }

  ring(x: number, y: number, z: number, c: number, r: number, life = 0.45, facing = true): void {
    const p = this.get(this.ringGeo);
    p.mesh.position.set(x, y, z);
    p.mesh.rotation.set(facing ? 0 : Math.PI / 2, 0, 0);
    (p.mesh.material as THREE.MeshBasicMaterial).color.setHex(c);
    p.t = 0;
    p.life = life;
    p.grow = r;
    p.base = r * 0.2;
    p.mesh.visible = true;
  }

  flash(x: number, y: number, z: number, c: number, r: number, life = 0.18): void {
    const p = this.get(this.ballGeo);
    p.mesh.position.set(x, y, z);
    (p.mesh.material as THREE.MeshBasicMaterial).color.setHex(c);
    p.t = 0;
    p.life = life;
    p.grow = r;
    p.base = r * 0.4;
    p.mesh.visible = true;
  }

  update(dt: number, scroll: number): void {
    for (const p of this.list) {
      if (p.t >= p.life) continue;
      p.t += dt;
      const f = Math.min(1, p.t / p.life);
      if (f >= 1) {
        p.mesh.visible = false;
        continue;
      }
      const s = p.base + (p.grow - p.base) * (1 - (1 - f) * (1 - f));
      p.mesh.scale.setScalar(s);
      p.mesh.position.z -= scroll * dt * 0.5;
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = 1 - f;
    }
  }

  clear(): void {
    for (const p of this.list) {
      p.t = p.life;
      p.mesh.visible = false;
    }
  }
}

interface Beam {
  core: THREE.Mesh;
  glow: THREE.Mesh;
  t: number;
  life: number;
  w: number;
}

/** The rail lance: a bright line from the ship to the horizon that thins out. */
export class Beams {
  private list: Beam[] = [];
  private geo = new THREE.CylinderGeometry(1, 1, 1, 8, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5);

  constructor(private scene: THREE.Scene) {}

  fire(x: number, y: number, z0: number, len: number, w: number, c: number): void {
    let b = this.list.find((q) => q.t >= q.life);
    if (!b) {
      const m = () => new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
      b = { core: new THREE.Mesh(this.geo, m()), glow: new THREE.Mesh(this.geo, m()), t: 0, life: 0, w: 0 };
      (b.core.material as THREE.MeshBasicMaterial).color.setHex(0xffffff);
      this.scene.add(b.core, b.glow);
      this.list.push(b);
    }
    (b.glow.material as THREE.MeshBasicMaterial).color.setHex(c);
    for (const m of [b.core, b.glow]) {
      m.position.set(x, y, z0);
      m.visible = true;
    }
    b.core.scale.set(w * 0.25, w * 0.25, len);
    b.glow.scale.set(w * 0.7, w * 0.7, len);
    b.t = 0;
    b.life = 0.22;
    b.w = w;
  }

  update(dt: number): void {
    for (const b of this.list) {
      if (b.t >= b.life) continue;
      b.t += dt;
      const f = 1 - Math.min(1, b.t / b.life);
      if (f <= 0) {
        b.core.visible = b.glow.visible = false;
        continue;
      }
      b.core.scale.x = b.core.scale.y = b.w * 0.25 * f;
      b.glow.scale.x = b.glow.scale.y = b.w * 0.7 * (0.5 + 0.5 * f);
      (b.glow.material as THREE.MeshBasicMaterial).opacity = 0.55 * f;
    }
  }

  clear(): void {
    for (const b of this.list) {
      b.t = b.life;
      b.core.visible = b.glow.visible = false;
    }
  }
}

/** Arc lightning: jagged lines through each enemy the chain hit, redrawn every frame so they crackle. */
export class Arcs {
  private lines: { line: THREE.LineSegments; pts: number[]; t: number }[] = [];
  private mat = new THREE.LineBasicMaterial({ color: 0xbfe8ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });

  constructor(private scene: THREE.Scene) {}

  add(pts: number[]): void {
    let a = this.lines.find((q) => q.t <= 0);
    if (!a) {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(64 * 6 * 3), 3).setUsage(THREE.DynamicDrawUsage));
      a = { line: new THREE.LineSegments(g, this.mat), pts: [], t: 0 };
      a.line.frustumCulled = false;
      this.scene.add(a.line);
      this.lines.push(a);
    }
    a.pts = pts;
    a.t = 0.16;
    a.line.visible = true;
  }

  update(dt: number): void {
    for (const a of this.lines) {
      if (a.t <= 0) continue;
      a.t -= dt;
      if (a.t <= 0) {
        a.line.visible = false;
        continue;
      }
      const buf = a.line.geometry.attributes.position as THREE.BufferAttribute;
      const arr = buf.array as Float32Array;
      let n = 0;
      for (let i = 3; i + 2 < a.pts.length && n < 60 * 6; i += 3) {
        const x0 = -a.pts[i - 3]!;
        const y0 = a.pts[i - 2]!;
        const z0 = a.pts[i - 1]!;
        const x1 = -a.pts[i]!;
        const y1 = a.pts[i + 1]!;
        const z1 = a.pts[i + 2]!;
        let px = x0;
        let py = y0;
        let pz = z0;
        // Four jagged steps between two links.
        for (let s = 1; s <= 4; s++) {
          const f = s / 4;
          const j = s < 4 ? 0.45 : 0;
          const qx = x0 + (x1 - x0) * f + (Math.random() - 0.5) * j;
          const qy = y0 + (y1 - y0) * f + (Math.random() - 0.5) * j;
          const qz = z0 + (z1 - z0) * f;
          arr.set([px, py, pz, qx, qy, qz], n);
          n += 6;
          px = qx;
          py = qy;
          pz = qz;
        }
      }
      a.line.geometry.setDrawRange(0, n / 3);
      buf.needsUpdate = true;
    }
  }

  clear(): void {
    for (const a of this.lines) {
      a.t = 0;
      a.line.visible = false;
    }
  }
}
