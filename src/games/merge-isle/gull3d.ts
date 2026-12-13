import * as THREE from "three";
import { gullModel } from "./models";
import type { Juice } from "./juice";

/**
 * The golden gull. It swoops in from out at sea, circles the island with
 * flapping wings, a soft golden glow, a shadow on the ground and a trail of
 * sparkles, then flies off if nobody catches it. A catch bursts it into coins.
 * It casts no real shadow, so the shadow map does not have to redraw every
 * frame while it flies.
 */
export class Gull {
  readonly group = new THREE.Group();
  private wingL: THREE.Mesh;
  private wingR: THREE.Mesh;
  private halo: THREE.Sprite;
  private shadow: THREE.Mesh;
  private a = 0;
  private t = 0;
  /** Seconds since it started to fly off, or -1 while it stays. */
  private out = -1;
  private trail = 0;

  constructor(scene: THREE.Scene, mat: THREE.Material) {
    const m = gullModel();
    this.group.add(new THREE.Mesh(m.body, mat));
    this.wingL = new THREE.Mesh(m.wingL, mat);
    this.wingR = new THREE.Mesh(m.wingR, mat);
    this.group.add(this.wingL, this.wingR);
    this.halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow(), color: 0xffd84a, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.halo.scale.setScalar(1.1);
    this.group.add(this.halo);
    this.group.visible = false;
    scene.add(this.group);
    const disc = new THREE.CircleGeometry(0.28, 20);
    disc.rotateX(-Math.PI / 2);
    this.shadow = new THREE.Mesh(disc, new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.2, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    this.shadow.visible = false;
    scene.add(this.shadow);
  }

  get visible(): boolean {
    return this.group.visible;
  }

  /** True while it can still be caught: shown and not flying off. */
  get catchable(): boolean {
    return this.group.visible && this.out < 0;
  }

  get position(): THREE.Vector3 {
    return this.group.position;
  }

  /** Caught: a burst of gold and coins where it was. */
  caught(juice: Juice, quiet: boolean): void {
    const at = this.group.position.clone();
    if (!quiet) {
      juice.burst(at, 10, quiet);
      juice.coins(at, 12);
      juice.puff(at, 0xffd84a, 16, 2.2, 1.4);
    }
    this.hide();
  }

  hide(): void {
    this.group.visible = false;
    this.shadow.visible = false;
  }

  /** One frame. `left` is the rules' seconds left on the gull (0 for none); `span` is the island's half size. */
  step(step: number, time: number, left: number, span: [number, number], quiet: boolean, juice: Juice): void {
    const show = left > 0;
    if (show && !this.group.visible) {
      this.group.visible = true;
      this.shadow.visible = true;
      this.a = Math.random() * Math.PI * 2;
      // A gull from a resumed save with little time left skips the swoop, so it is tappable at once.
      this.t = left < 4 ? 1.3 : 0;
      this.out = -1;
    }
    if (!this.group.visible) return;
    if (!show && this.out < 0) this.out = 0;
    this.t += step;
    if (this.out >= 0) this.out += step;
    this.a += step * (quiet ? 0.25 : 0.55);

    // Swoop in from far out and high up, ease into the circle; fly off outward and up.
    const inK = quiet ? 1 : Math.min(1, this.t / 1.3);
    const e = 1 - (1 - inK) ** 3;
    const away = this.out < 0 ? 0 : quiet ? 1 : Math.min(1, this.out / 1.1);
    const far = (1 - e) * 2.4 + away * away * 3;
    const bob = quiet ? 0 : Math.sin(time * 3) * 0.12;
    const x = Math.cos(this.a) * span[0] * 0.42 * (1 + far);
    const z = Math.sin(this.a) * span[1] * 0.42 * (1 + far);
    const y = 1.9 + (1 - e) * 2.2 + away * away * 3 + bob;
    this.group.position.set(x, y, z);
    this.group.rotation.set(0, -this.a - Math.PI, bob + (1 - e) * 0.35 - away * 0.3);
    this.group.scale.setScalar(1.4);

    // Wings beat hard on the way in and out, then glide now and then.
    const amp = quiet ? 0.15 : e < 1 || away > 0 ? 0.75 : 0.3 + 0.45 * Math.max(0, Math.sin(time * 1.7));
    const flap = Math.sin(time * 13) * amp + 0.12;
    this.wingL.rotation.x = -flap;
    this.wingR.rotation.x = flap;
    (this.halo.material as THREE.SpriteMaterial).opacity = (0.5 + (quiet ? 0 : Math.sin(time * 5) * 0.15)) * (1 - away);

    // Just above the plot tops (0.05), so the disc never fights them for depth.
    this.shadow.position.set(x, 0.07, z);
    this.shadow.scale.setScalar(Math.max(0.3, 1.2 - (y - 1.9) * 0.3));
    (this.shadow.material as THREE.MeshBasicMaterial).opacity = 0.2 * e * (1 - away);

    if (!quiet && this.out < 0) {
      this.trail -= step;
      if (this.trail <= 0) {
        this.trail = 0.08;
        juice.puff(this.group.position, 0xffe27a, 1, 0.25, 0.2);
      }
    }
    if (away >= 1) this.hide();
  }
}

/** A soft round glow, drawn once. */
function glow(): THREE.Texture {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const x = c.getContext("2d")!;
  const r = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, "rgba(255,255,255,1)");
  r.addColorStop(0.35, "rgba(255,255,255,0.45)");
  r.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = r;
  x.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
