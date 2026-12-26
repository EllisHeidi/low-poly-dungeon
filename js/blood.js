// Blood on the floor: wet pools, smears where somebody was dragged, and drops round them. The shapes are drawn here, so no pictures are loaded.
import * as THREE from './three.js';
import { rnd, clamp } from './util.js';
import { REAL } from './look.js';
import { scene } from './world.js';

const SIZE = REAL ? 512 : 256;
const step = (a, b, v) => {
  const k = clamp((v - a) / (b - a), 0, 1);
  return k * k * (3 - 2 * k);
};
// soft random hills, that repeat after n steps
function hills(n) {
  const g = Array.from({ length: n * n }, () => Math.random()),
    at = (x, y) => g[(((y % n) + n) % n) * n + (((x % n) + n) % n)];
  return (u, v) => {
    const x = Math.floor(u),
      y = Math.floor(v),
      a = step(0, 1, u - x),
      b = step(0, 1, v - y);
    return (at(x, y) * (1 - a) + at(x + 1, y) * a) * (1 - b) + (at(x, y + 1) * (1 - a) + at(x + 1, y + 1) * a) * b;
  };
}
// `deep(u, v)`: how much blood lies there, from 0 to 1. Gives a material with the colour, the wet shine and the raised edge
function paint(deep, dry) {
  const h = new Float32Array(SIZE * SIZE),
    color = new Uint8ClampedArray(SIZE * SIZE * 4),
    slope = new Uint8ClampedArray(SIZE * SIZE * 4),
    rough = new Uint8ClampedArray(SIZE * SIZE * 4);
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) h[y * SIZE + x] = deep(x / SIZE, y / SIZE);
  const at = (x, y) => step(0.02, 0.4, h[clamp(y, 0, SIZE - 1) * SIZE + clamp(x, 0, SIZE - 1)]);
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      const i = y * SIZE + x,
        d = h[i],
        thick = step(0.05, 0.6, d),
        k = SIZE / 90;
      // thin blood is brown and half see-through, deep blood is almost black
      color.set([98 - thick * 56, 10 - thick * 8, 7 - thick * 5, 255 * step(0.01, 0.16, d) * (0.72 + thick * 0.27)], i * 4);
      slope.set(
        [128 - (at(x + 1, y) - at(x - 1, y)) * 127 * k * 0.5, 128 + (at(x, y + 1) - at(x, y - 1)) * 127 * k * 0.5, 235, 255],
        i * 4,
      );
      const r = 255 * (dry + (1 - thick) * 0.35);
      rough.set([r, r, 0, 255], i * 4);
    }
  const picture = (data, srgb) => {
    const c = document.createElement('canvas');
    c.width = c.height = SIZE;
    c.getContext('2d').putImageData(new ImageData(data, SIZE), 0, 0);
    const t = new THREE.CanvasTexture(c);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = REAL ? 8 : 2;
    return t;
  };
  return new THREE.MeshStandardMaterial({
    map: picture(color, true),
    normalMap: picture(slope),
    roughnessMap: picture(rough),
    roughness: 1,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -8,
  });
}
let looks = null;
function make() {
  const a = hills(8),
    b = hills(23),
    c = hills(61);
  const drops = (n, small, big, far) =>
    Array.from({ length: n }, () => {
      const w = rnd(6.28),
        d = Math.sqrt(Math.random()) * far;
      return [0.5 + Math.cos(w) * d, 0.5 + Math.sin(w) * d, small + Math.random() ** 3 * (big - small)];
    });
  // each drop only touches the few points under it
  const dots = (list) => {
    const field = new Float32Array(SIZE * SIZE);
    for (const [x, y, r] of list)
      for (let j = Math.max(0, Math.floor((y - r) * SIZE)); j < Math.min(SIZE, (y + r) * SIZE); j++)
        for (let i = Math.max(0, Math.floor((x - r) * SIZE)); i < Math.min(SIZE, (x + r) * SIZE); i++) {
          const d = Math.hypot(i / SIZE - x, j / SIZE - y) / r;
          if (d < 1) field[j * SIZE + i] = Math.max(field[j * SIZE + i], 1 - d * d);
        }
    return (u, v) => field[Math.round(v * SIZE) * SIZE + Math.round(u * SIZE)];
  };
  const near = dots(drops(70, 0.004, 0.022, 0.47)),
    spray = dots(drops(150, 0.003, 0.02, 0.48));
  return {
    pool: paint((u, v) => {
      const d = Math.hypot(u - 0.5, v - 0.5) * 2,
        edge = 0.62 + (a(u * 5, v * 5) - 0.5) * 0.55 + (b(u * 11, v * 11) - 0.5) * 0.12;
      return Math.max(clamp((edge - d) * 3.2, 0, 1), near(u, v) * 0.7);
    }, 0.06),
    // v runs along the way the body was dragged. The streaks follow it
    smear: paint((u, v) => {
      const bend = (a(1.3, v * 4) - 0.5) * 0.2,
        side = Math.abs(u - 0.5 + bend) * 2,
        streak = b(u * 15 + bend * 9, v * 2) * 0.55 + c(u * 44, v * 7) * 0.3 + b(u * 6 + 9, v * 9) * 0.45, // some of it broken off
        patch = a(u * 2 + 4, v * 5),
        end = step(0, 0.14, v) * step(1, 0.82, v);
      return clamp((streak * 1.1 - 0.5 - side * 0.6 + (patch - 0.4) * 0.9) * end, 0, 0.7);
    }, 0.2),
    drops: paint(spray, 0.08),
  };
}
let layer = 0;
export function stain(kind, x, z, w, long, turn = rnd(6.28)) {
  looks ??= make();
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, long), looks[kind]);
  m.rotation.set(-Math.PI / 2, 0, turn);
  m.position.set(x, 0.031 + (layer++ % 7) * 0.0006, z);
  m.receiveShadow = true;
  m.renderOrder = 1;
  scene.add(m);
}
// somebody lay at the first place, and was dragged to the second
export function trail(x0, z0, x1, z1) {
  const long = Math.hypot(x1 - x0, z1 - z0),
    way = Math.atan2(x1 - x0, z1 - z0),
    n = Math.max(1, Math.round(long / 2.6));
  stain('pool', x0, z0, rnd(1.1, 1.35), rnd(1, 1.25));
  for (let k = 0; k < n; k++) {
    const t = (k + 0.5) / n;
    stain('smear', x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, rnd(0.62, 0.8), (long / n) * 1.25, way + (k % 2 ? Math.PI : 0));
  }
  stain('pool', x1, z1, rnd(0.6, 0.8), rnd(0.55, 0.75));
  for (const t of [0, 0.35, 0.8]) stain('drops', x0 + (x1 - x0) * t + rnd(-0.3, 0.3), z0 + (z1 - z0) * t, 1.5, 1.5);
}
