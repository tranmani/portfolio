import * as THREE from "three";
import { XL, type Biome } from "./content";
import { rockModel } from "./models";

const calm = matchMedia("(prefers-reduced-motion: reduce)");

/**
 * The world around the fight: renderer, camera, sky, fog, lights, and the
 * terrain that rushes past. The ground is a ring of tiles that scroll toward
 * the camera and jump to the back when they pass it. Every biome rebuilds the
 * tiles with its own shape and colours: a canyon, a crystal cave with a
 * ceiling, a storm shelf, and the open void with floating rocks.
 *
 * World axes: x right, y up, z ahead. three.js looks down -z, so world x maps
 * to -x in the scene and the camera sits behind the ship looking toward +z.
 */

export const TILE = 40;
const TILES = 5;
const FLOOR = -7;

export interface Stage {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  /** Layer that moves with the scroll (props) and the fixed layer (sky). */
  sky: THREE.Mesh;
  hemi: THREE.HemisphereLight;
  sun: THREE.DirectionalLight;
  tiles: THREE.Mesh[];
  props: THREE.InstancedMesh;
  streaks: THREE.InstancedMesh;
  stars: THREE.Points;
  biome: Biome | null;
  /** Lightning in the storm biome: seconds of flash left. */
  flash: number;
  /** Seconds until the next strike may start. */
  flashGap: number;
  scroll: number;
  aspect: number;
  ratio: number;
}

const skyVert = `varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`;
const skyFrag = `uniform vec3 top; uniform vec3 mid; uniform float glow; varying vec3 vP;
void main(){ float h = vP.y; vec3 c = mix(mid, top, smoothstep(-0.02, 0.85, h)); c += mid * glow * pow(max(0.0, 1.0 - abs(h) * 3.0), 3.0) * 0.35; gl_FragColor = vec4(c, 1.0);
#include <colorspace_fragment>
}`;

export function makeStage(canvas: HTMLCanvasElement): Stage | null {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance", stencil: false });
  } catch {
    return null;
  }
  renderer.setClearColor(0x000000);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, 1, 0.3, 220);
  camera.position.set(0, 1.4, -8);
  camera.lookAt(0, 0, 30);

  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(200, 24, 12),
    new THREE.ShaderMaterial({
      vertexShader: skyVert,
      fragmentShader: skyFrag,
      uniforms: { top: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, glow: { value: 1 } },
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    }),
  );
  sky.renderOrder = -1;
  scene.add(sky);

  const hemi = new THREE.HemisphereLight(0xffffff, 0x333333, 1.6);
  const sun = new THREE.DirectionalLight(0xffffff, 2.2);
  sun.position.set(-0.4, 1, -0.6);
  scene.add(hemi, sun);
  scene.fog = new THREE.Fog(0x000000, 40, 150);

  const ground = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const tiles: THREE.Mesh[] = [];
  for (let i = 0; i < TILES; i++) {
    const m = new THREE.Mesh(new THREE.BufferGeometry(), ground);
    m.position.z = -20 + i * TILE;
    m.matrixAutoUpdate = true;
    tiles.push(m);
    scene.add(m);
  }

  // Rock spires and crystals along the sides, recoloured per biome.
  const props = new THREE.InstancedMesh(rockModel(0xffffff, 7), new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }), 36);
  props.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(props);

  // Speed streaks: thin bright lines that whip past, the main sense of speed.
  const streaks = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.035, 0.035, 5),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }),
    28,
  );
  streaks.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  streaks.frustumCulled = false;
  scene.add(streaks);

  const sp = new Float32Array(500 * 3);
  for (let i = 0; i < 500; i++) {
    const a = Math.random() * Math.PI * 2;
    const h = Math.random() * 1.2 - 0.2;
    sp.set([Math.cos(a) * 180, h * 120, Math.abs(Math.sin(a)) * 180 + 10], i * 3);
  }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute("position", new THREE.BufferAttribute(sp, 3));
  const stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 1.3, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.8 }));
  scene.add(stars);

  const st: Stage = { renderer, scene, camera, sky, hemi, sun, tiles, props, streaks, stars, biome: null, flash: 0, flashGap: 6, scroll: 0, aspect: 1, ratio: 1 };
  for (let i = 0; i < streaks.count; i++) placeStreak(st, i, Math.random() * 120);
  return st;
}

const m4 = new THREE.Matrix4();
const q = new THREE.Quaternion();
const v = new THREE.Vector3();
const s3 = new THREE.Vector3();
const eu = new THREE.Euler();

function placeStreak(st: Stage, i: number, z: number): void {
  const a = Math.random() * Math.PI * 2;
  const r = 7 + Math.random() * 9;
  v.set(Math.cos(a) * r, Math.sin(a) * r * 0.7, z);
  m4.compose(v, q.identity(), s3.set(1, 1, 1));
  st.streaks.setMatrixAt(i, m4);
}

/** Height of the ground at a point, by biome. Periodic in z over one tile, so tiles join without seams. */
function height(b: Biome, x: number, z: number, seed: number): number {
  const ax = Math.abs(x);
  const t = (z / TILE) * Math.PI * 2;
  const n = Math.sin(t + seed) * Math.sin(x * 0.31 + seed * 2) + 0.6 * Math.sin(2 * t + x * 0.53 + seed * 3) + 0.35 * Math.sin(3 * t - x * 0.9 + seed);
  switch (b.id) {
    case "canyon":
      return Math.pow(Math.max(0, ax - 9) / 5, 1.6) * 7 + n * (ax > 9 ? 2.4 : 0.7);
    case "caves":
      return Math.pow(Math.max(0, ax - 10) / 4, 1.5) * 5 + n * 1.4;
    case "storm":
      return n * 1.8 + Math.max(0, ax - 14) * 0.8;
    case "void":
      return n * 3 - 6;
  }
}

/**
 * One terrain tile. The terrain repeats every TILE in depth, so tiles that share
 * `base` meet without a seam; `seed` only varies the interior, fading to zero at
 * both edges.
 */
function tileGeometry(b: Biome, base: number, seed: number, flip: boolean): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(64, TILE, 24, 14);
  g.rotateX(-Math.PI / 2);
  g.translate(0, 0, TILE / 2);
  const p = g.attributes.position!;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const z = p.getZ(i);
    const h0 = height(b, x, z, base);
    p.setY(i, h0 + Math.sin((Math.PI * z) / TILE) * (height(b, x, z, seed) - h0));
  }
  const ng = g.toNonIndexed();
  g.dispose();
  const pp = ng.attributes.position!;
  const lo = new THREE.Color(b.low);
  const hi = new THREE.Color(b.high);
  const c = new THREE.Color();
  const cols = new Float32Array(pp.count * 3);
  for (let i = 0; i < pp.count; i += 3) {
    // One colour per face, from its mean height, so the flat shading reads as rock strata.
    const y = (pp.getY(i) + pp.getY(i + 1) + pp.getY(i + 2)) / 3;
    const k = Math.min(1, Math.max(0, (y + 2) / 12)) + (((i * 7919) % 13) / 13 - 0.5) * 0.12;
    c.copy(lo).lerp(hi, Math.min(1, Math.max(0, k)));
    for (let j = 0; j < 3; j++) cols.set([c.r, c.g, c.b], (i + j) * 3);
  }
  ng.setAttribute("color", new THREE.BufferAttribute(cols, 3));
  if (flip) {
    ng.scale(1, -1, 1);
    // Mirroring turns every face inside out; swapping two corners turns them back.
    for (let i = 0; i < pp.count; i += 3) {
      for (const a of [pp, ng.attributes.color!]) {
        const x = [a.getX(i + 1), a.getY(i + 1), a.getZ(i + 1)];
        a.setXYZ(i + 1, a.getX(i + 2), a.getY(i + 2), a.getZ(i + 2));
        a.setXYZ(i + 2, x[0]!, x[1]!, x[2]!);
      }
    }
  }
  ng.computeVertexNormals();
  return ng;
}

/** Rebuilds the ground, sky, fog and lights for a biome. Called at each sector start. */
export function setBiome(st: Stage, b: Biome, sector: number): void {
  const same = st.biome?.id === b.id;
  st.biome = b;
  st.flash = 0;
  const sky = st.sky.material as THREE.ShaderMaterial;
  sky.uniforms.top!.value.setHex(b.sky);
  sky.uniforms.mid!.value.setHex(b.fog);
  const fog = st.scene.fog as THREE.Fog;
  fog.color.setHex(b.fog);
  fog.near = b.id === "caves" ? 25 : 45;
  fog.far = b.id === "caves" ? 120 : 160;
  st.hemi.color.setHex(b.accent);
  st.hemi.groundColor.setHex(b.low);
  st.hemi.intensity = b.id === "void" ? 1.1 : 1.6;
  st.sun.color.setHex(b.id === "canyon" ? 0xffd6a8 : b.accent);
  st.stars.visible = b.id === "void" || b.id === "storm";
  if (same) return;
  st.tiles.forEach((t, i) => {
    t.geometry.dispose();
    const caves = b.id === "caves";
    const floor = tileGeometry(b, sector, i * 1.7 + sector + 0.5, false);
    if (caves) {
      const roof = tileGeometry(b, sector + 9, i * 2.3 + sector + 9.5, true);
      roof.translate(0, 16, 0);
      const merged = new THREE.BufferGeometry();
      const join = (k: string) => {
        const a = floor.attributes[k]!.array as Float32Array;
        const r = roof.attributes[k]!.array as Float32Array;
        const out = new Float32Array(a.length + r.length);
        out.set(a);
        out.set(r, a.length);
        merged.setAttribute(k, new THREE.BufferAttribute(out, 3));
      };
      join("position");
      join("normal");
      join("color");
      floor.dispose();
      roof.dispose();
      t.geometry = merged;
    } else t.geometry = floor;
    t.position.y = b.id === "void" ? FLOOR - 10 : FLOOR;
  });
  // Props: spires in the canyon, crystals in the caves, cloud towers in the storm, islands in the void.
  const pc = new THREE.Color(b.id === "caves" ? b.accent : b.high);
  for (let i = 0; i < st.props.count; i++) {
    st.props.setColorAt(i, pc.clone().multiplyScalar(0.75 + ((i * 37) % 10) / 25));
    placeProp(st, i, Math.random() * TILE * TILES);
  }
  if (st.props.instanceColor) st.props.instanceColor.needsUpdate = true;
}

function placeProp(st: Stage, i: number, z: number): void {
  const b = st.biome;
  if (!b) return;
  const side = i % 2 ? 1 : -1;
  const r = Math.random();
  let x = side * (12 + r * 14);
  let y = FLOOR;
  let sx = 1.5 + r * 2;
  let sy = 4 + Math.random() * 8;
  if (b.id === "caves") {
    sy = 2 + r * 4;
    sx = 0.6 + r;
    x = side * (7 + r * 9);
    y = i % 3 === 0 ? FLOOR + 16 : FLOOR;
  } else if (b.id === "void") {
    x = side * (9 + r * 20);
    y = -12 + Math.random() * 26;
    sy = sx = 1 + r * 3;
  } else if (b.id === "storm") {
    sy = 2 + r * 3;
    sx = 3 + r * 4;
  }
  const up = y > 0 ? -1 : 1;
  v.set(-x, y + (up * sy) / 2, z);
  q.setFromEuler(eu.set(up < 0 ? Math.PI : 0, i * 1.3, 0));
  m4.compose(v, q, s3.set(sx, sy, sx));
  st.props.setMatrixAt(i, m4);
}

/** Moves the ground and props toward the camera. */
export function scrollStage(st: Stage, dt: number, speed: number): void {
  const d = speed * dt;
  st.scroll += d;
  for (const t of st.tiles) {
    t.position.z -= d;
    if (t.position.z < -TILE - 10) t.position.z += TILE * TILES;
  }
  for (let i = 0; i < st.props.count; i++) {
    st.props.getMatrixAt(i, m4);
    m4.elements[14]! -= d;
    if (m4.elements[14]! < -15) placeProp(st, i, TILE * TILES - 20 + Math.random() * 20);
    else st.props.setMatrixAt(i, m4);
  }
  st.props.instanceMatrix.needsUpdate = true;
  for (let i = 0; i < st.streaks.count; i++) {
    st.streaks.getMatrixAt(i, m4);
    m4.elements[14]! -= d * 2.2;
    if (m4.elements[14]! < -12) placeStreak(st, i, 80 + Math.random() * 40);
    else st.streaks.setMatrixAt(i, m4);
  }
  st.streaks.instanceMatrix.needsUpdate = true;
  if (st.biome?.id === "storm") {
    st.flash = Math.max(0, st.flash - dt);
    st.flashGap -= dt;
    // One soft pulse per strike, at least five seconds apart, and none with reduced motion.
    if (st.flash <= 0 && st.flashGap <= 0 && !calm.matches && Math.random() < dt * 0.25) {
      st.flash = 0.6;
      st.flashGap = 5;
    }
  }
  const f = st.flash > 0 ? Math.sin((Math.PI * st.flash) / 0.6) * 0.6 : 0;
  st.hemi.intensity = (st.biome?.id === "void" ? 1.1 : 1.6) + f * 2.5;
  (st.sky.material as THREE.ShaderMaterial).uniforms.glow!.value = 1 + f * 4;
}

/**
 * Sizes the renderer and picks a field of view that keeps the flight field in
 * view: portrait phones see a narrower slice, so the camera follows the ship
 * further to each side.
 */
export function resizeStage(st: Stage, w: number, h: number, ratio: number): void {
  st.ratio = ratio;
  st.aspect = w / Math.max(1, h);
  st.renderer.setPixelRatio(ratio);
  st.renderer.setSize(w, h, false);
  // Visible half width at the ship plane, 8 units from the camera.
  const half = st.aspect < 1 ? XL * 0.82 : XL * 1.35;
  const hf = 2 * Math.atan(half / 8.5);
  const vf = 2 * Math.atan(Math.tan(hf / 2) / st.aspect);
  st.camera.fov = Math.min(92, Math.max(52, (vf * 180) / Math.PI));
  st.camera.aspect = st.aspect;
  st.camera.updateProjectionMatrix();
}

/** How far the camera follows the ship off centre; more on a narrow screen. */
export function follow(st: Stage): number {
  return st.aspect < 1 ? 0.62 : 0.35;
}
