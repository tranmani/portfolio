import * as THREE from "three";

/**
 * The 3D effects that make a merge feel good: sparks and dust in one
 * instanced mesh, gold coins that hop off a roof, a ring of light on the
 * ground, and a ghost of the building that slides into its partner. Nothing
 * here allocates per frame; particles live in fixed pools.
 */

interface Bit {
  p: THREE.Vector3;
  v: THREE.Vector3;
  life: number;
  t: number;
  size: number;
  spin: number;
  color?: THREE.Color;
}

interface Ring {
  mesh: THREE.Mesh;
  t: number;
  max: number;
}

interface Slide {
  mesh: THREE.Mesh;
  from: THREE.Vector3;
  to: THREE.Vector3;
  t: number;
  dur: number;
}

const MAX_BITS = 220;
const MAX_COINS = 60;
const tmp = new THREE.Object3D();
const c0 = new THREE.Color();

export class Juice {
  private bits: Bit[] = [];
  private bitMesh: THREE.InstancedMesh;
  private coinsArr: Bit[] = [];
  private coinMesh: THREE.InstancedMesh;
  private rings: Ring[] = [];
  private ringGeo: THREE.RingGeometry;
  private slides: Slide[] = [];

  constructor(private root: THREE.Object3D, coinGeo: THREE.BufferGeometry) {
    this.bitMesh = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.06, 0), new THREE.MeshBasicMaterial({ color: 0xffffff }), MAX_BITS);
    this.bitMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.bitMesh.setColorAt(0, c0.set(0xffffff));
    this.bitMesh.count = 0;
    this.bitMesh.frustumCulled = false;
    root.add(this.bitMesh);
    this.coinMesh = new THREE.InstancedMesh(coinGeo, new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x6a4a00 }), MAX_COINS);
    this.coinMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.coinMesh.count = 0;
    this.coinMesh.frustumCulled = false;
    root.add(this.coinMesh);
    this.ringGeo = new THREE.RingGeometry(0.8, 1, 40);
    this.ringGeo.rotateX(-Math.PI / 2);
  }

  get busy(): boolean {
    return this.bits.length > 0 || this.coinsArr.length > 0 || this.rings.length > 0 || this.slides.length > 0;
  }

  /** A soft burst of little bits, for dust, leaves and sparks. */
  puff(at: THREE.Vector3, color: number, n: number, speed = 1.4, up = 1.6): void {
    for (let k = 0; k < n && this.bits.length < MAX_BITS; k++) {
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.5 + Math.random() * 0.6);
      this.bits.push({
        color: new THREE.Color(color).offsetHSL(0, 0, (Math.random() - 0.5) * 0.12),
        p: at.clone().setY(at.y + 0.1),
        v: new THREE.Vector3(Math.cos(a) * s, up * (0.6 + Math.random() * 0.7), Math.sin(a) * s),
        life: 0.55 + Math.random() * 0.35,
        t: 0,
        size: 0.7 + Math.random() * 0.8,
        spin: Math.random() * 6,
      });
    }
  }

  /** Coins that hop off a roof and spin away. */
  coins(at: THREE.Vector3, n: number): void {
    for (let k = 0; k < n && this.coinsArr.length < MAX_COINS; k++) {
      const a = Math.random() * Math.PI * 2;
      this.coinsArr.push({
        p: at.clone(),
        v: new THREE.Vector3(Math.cos(a) * 0.5, 2.2 + Math.random() * 0.8, Math.sin(a) * 0.5),
        life: 0.7,
        t: -k * 0.04,
        size: 1,
        spin: Math.random() * 6,
      });
    }
  }

  /** The merge burst: a ring of light, sparks and stars. Bigger buildings make a bigger burst. */
  burst(at: THREE.Vector3, lv: number, quiet: boolean): void {
    const big = Math.min(1, lv / 12);
    const ground = at.clone().setY(0.06);
    if (this.rings.length < 6) {
      const hue = (0.12 + lv * 0.07) % 1;
      const mat = new THREE.MeshBasicMaterial({ color: c0.setHSL(hue, 0.9, 0.7), transparent: true, opacity: 0.9, depthWrite: false });
      const mesh = new THREE.Mesh(this.ringGeo, mat);
      mesh.position.copy(ground);
      mesh.scale.setScalar(0.2);
      this.root.add(mesh);
      this.rings.push({ mesh, t: 0, max: 0.9 + big * 1.1 });
    }
    if (quiet) return;
    this.puff(at, 0xfff3b0, 10 + Math.round(big * 14), 1.8 + big, 2.2);
    this.puff(at, 0xffffff, 6, 1.2, 2.6);
    this.puff(ground, 0xe6d6b0, 6, 1.4, 0.6);
  }

  /** A copy of a building that slides from one plot to another, then vanishes. */
  slide(mesh: THREE.Mesh, from: THREE.Vector3, to: THREE.Vector3, dur: number): void {
    mesh.position.copy(from);
    this.root.add(mesh);
    this.slides.push({ mesh, from: from.clone(), to: to.clone(), t: 0, dur });
  }

  clear(): void {
    this.bits = [];
    this.coinsArr = [];
    this.bitMesh.count = 0;
    this.coinMesh.count = 0;
    for (const r of this.rings) {
      this.root.remove(r.mesh);
      (r.mesh.material as THREE.Material).dispose();
    }
    this.rings = [];
    for (const s of this.slides) this.root.remove(s.mesh);
    this.slides = [];
  }

  step(dt: number): void {
    // Sparks: fall a little, shrink out.
    // Live bits are packed to the front in place, so a frame allocates nothing.
    let n = 0;
    for (const b of this.bits) {
      b.t += dt;
      if (b.t >= b.life) continue;
      b.v.y -= 5 * dt;
      b.p.addScaledVector(b.v, dt);
      if (b.p.y < 0.04) {
        b.p.y = 0.04;
        b.v.multiplyScalar(0.5);
      }
      const k = 1 - b.t / b.life;
      tmp.position.copy(b.p);
      tmp.rotation.set(b.spin + b.t * 6, b.spin, 0);
      tmp.scale.setScalar(b.size * k);
      tmp.updateMatrix();
      this.bitMesh.setMatrixAt(n, tmp.matrix);
      this.bitMesh.setColorAt(n, b.color!);
      this.bits[n++] = b;
    }
    if (this.bitMesh.instanceColor) this.bitMesh.instanceColor.needsUpdate = true;
    this.bits.length = n;
    this.bitMesh.count = n;
    this.bitMesh.instanceMatrix.needsUpdate = true;

    let m = 0;
    let live = 0;
    for (const c of this.coinsArr) {
      c.t += dt;
      if (c.t >= c.life) continue;
      this.coinsArr[live++] = c;
      if (c.t < 0) continue;
      c.v.y -= 7 * dt;
      c.p.addScaledVector(c.v, dt);
      const k = c.t / c.life;
      tmp.position.copy(c.p);
      tmp.rotation.set(0, c.spin + c.t * 14, 0);
      tmp.scale.setScalar(1.6 * (k < 0.7 ? 1 : (1 - k) / 0.3));
      tmp.updateMatrix();
      this.coinMesh.setMatrixAt(m++, tmp.matrix);
    }
    this.coinsArr.length = live;
    this.coinMesh.count = m;
    this.coinMesh.instanceMatrix.needsUpdate = true;

    for (let k = this.rings.length - 1; k >= 0; k--) {
      const r = this.rings[k]!;
      r.t += dt;
      const q = Math.min(1, r.t / 0.5);
      r.mesh.scale.setScalar(0.2 + q * r.max);
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - q);
      if (q >= 1) {
        this.root.remove(r.mesh);
        (r.mesh.material as THREE.Material).dispose();
        this.rings.splice(k, 1);
      }
    }

    for (let k = this.slides.length - 1; k >= 0; k--) {
      const s = this.slides[k]!;
      s.t += dt;
      const q = Math.min(1, s.t / s.dur);
      const e = q * q * (3 - 2 * q);
      s.mesh.position.lerpVectors(s.from, s.to, e);
      s.mesh.position.y = Math.sin(q * Math.PI) * 0.35;
      if (q >= 1) {
        this.root.remove(s.mesh);
        this.slides.splice(k, 1);
      }
    }
  }
}
