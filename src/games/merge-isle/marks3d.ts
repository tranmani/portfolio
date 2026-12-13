/**
 * The island mechanics drawn on the ground: blocks of ice with a building
 * frozen inside, dig spots marked with an X, and the sunlit plots with their
 * shaft of light. Rebuilt only when the marks change or the grid turns.
 */
import * as THREE from "three";
import type { Model } from "./models";
import type { Game } from "./state";

export interface MarksHost {
  /** Plot spacing in world units. */
  size: number;
  centre: (p: number, out?: THREE.Vector3) => THREE.Vector3;
  model: (lv: number) => Model;
  scaleFor: (lv: number) => number;
}

export class IsleMarks {
  readonly group = new THREE.Group();
  private key = "";
  /** The ice blocks, so a tap or a drop on one finds its plot. */
  readonly ice: THREE.Mesh[] = [];
  private iceMat = new THREE.MeshLambertMaterial({ color: 0xaee0ff, emissive: 0x2a6a90, transparent: true, opacity: 0.55, depthWrite: false });
  private crackMat = new THREE.MeshLambertMaterial({ color: 0xd6f0ff, emissive: 0x2a6a90, transparent: true, opacity: 0.35, depthWrite: false });
  private frozenMat = new THREE.MeshLambertMaterial({ color: 0x5f9fd6, flatShading: true });
  private xMat = new THREE.MeshLambertMaterial({ color: 0x5a3418 });
  private sunMat = new THREE.MeshBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0.55, depthWrite: false });
  private beamMat = new THREE.MeshBasicMaterial({ color: 0xfff2a8, transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  private xGeo: THREE.BoxGeometry;
  private sunGeo: THREE.PlaneGeometry;
  private beamGeo: THREE.CylinderGeometry;
  private boxGeo = new THREE.BoxGeometry(1, 1, 1);

  constructor(private host: MarksHost) {
    const s = host.size;
    this.xGeo = new THREE.BoxGeometry(s * 0.62, 0.03, 0.09);
    this.sunGeo = new THREE.PlaneGeometry(s * 0.9, s * 0.9);
    this.sunGeo.rotateX(-Math.PI / 2);
    this.beamGeo = new THREE.CylinderGeometry(s * 0.18, s * 0.44, 3.2, 20, 1, true);
  }

  /** Redraws the marks if they changed. `turned` forces it after the grid turned. Returns true when anything was redrawn. */
  update(g: Game, turned = false): boolean {
    const i = g.isle;
    // A dig spot under a building moves to the plot's front corner, so the key notes which spots are covered.
    const key = JSON.stringify([i.ice ?? [], (i.digs ?? []).map((p) => (i.plots[p] ? -p - 1 : p)), i.sun ?? []]);
    if (key === this.key && !turned) return false;
    this.key = key;
    this.clear();
    const at = new THREE.Vector3();
    for (const c of i.ice ?? []) {
      this.host.centre(c.p, at);
      const m = this.host.model(c.lv);
      const k = this.host.scaleFor(c.lv);
      const inside = new THREE.Mesh(m.body, this.frozenMat);
      inside.scale.setScalar(k * 0.86);
      inside.position.copy(at);
      inside.castShadow = true;
      this.group.add(inside);
      const h = m.top * k * 0.86 + 0.14;
      const box = new THREE.Mesh(this.boxGeo, c.hp > 1 ? this.iceMat : this.crackMat);
      box.scale.set(this.host.size * 0.84, h, this.host.size * 0.84);
      box.position.set(at.x, h / 2, at.z);
      // Each block leans a little, so the ice reads as chunks and not as glass cases.
      box.rotation.y = ((c.p * 37) % 11) * 0.02 - 0.1;
      box.userData.plot = c.p;
      this.ice.push(box);
      this.group.add(box);
    }
    for (const p of i.digs ?? []) {
      this.host.centre(p, at);
      const covered = i.plots[p] ? 1 : 0;
      const d = this.host.size * 0.3 * covered;
      for (const r of [Math.PI / 4, -Math.PI / 4]) {
        const bar = new THREE.Mesh(this.xGeo, this.xMat);
        bar.position.set(at.x + d, 0.065, at.z + d);
        bar.scale.setScalar(covered ? 0.42 : 1);
        bar.rotation.y = r;
        this.group.add(bar);
      }
    }
    for (const p of i.sun ?? []) {
      this.host.centre(p, at);
      const glow = new THREE.Mesh(this.sunGeo, this.sunMat);
      glow.position.set(at.x, 0.058, at.z);
      this.group.add(glow);
      const beam = new THREE.Mesh(this.beamGeo, this.beamMat);
      beam.position.set(at.x, 1.6, at.z);
      this.group.add(beam);
    }
    return true;
  }

  /** Forgets the drawn marks, for a new island. */
  reset(): void {
    this.key = "";
    this.clear();
  }

  private clear(): void {
    for (const o of [...this.group.children]) this.group.remove(o);
    this.ice.length = 0;
  }
}
