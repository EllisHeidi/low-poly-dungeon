// The water in the flooded tunnels. It moves on its own, and rings spread from whatever walks through it.
import * as THREE from './three.js';
import { S, W, H, I, water, wading } from './map.js';
import { scene } from './world.js';

const LEVEL = 0.2,
  N = 3; // triangles per square
const points = [],
  seen = new Map(),
  index = [];
const point = (x, z) => {
  const k = x + ',' + z;
  if (!seen.has(k)) {
    seen.set(k, points.length / 3);
    points.push((x * S) / N, LEVEL, (z * S) / N);
  }
  return seen.get(k);
};
for (let z = 0; z < H; z++)
  for (let x = 0; x < W; x++)
    if (water[I(x, z)])
      for (let b = 0; b < N; b++)
        for (let a = 0; a < N; a++) {
          const [p, q, r, s] = [
            [0, 0],
            [1, 0],
            [1, 1],
            [0, 1],
          ].map(([i, j]) => point(x * N + a + i, z * N + b + j));
          (a + b) % 2 ? index.push(p, s, q, q, s, r) : index.push(p, s, r, p, r, q);
        }
const shape = new THREE.BufferGeometry();
shape.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
shape.setIndex(index);
shape.computeVertexNormals();
shape.computeBoundingSphere();
const surface = new THREE.Mesh(
  shape,
  new THREE.MeshPhongMaterial({
    color: 0x0f3a44,
    emissive: 0x01080b,
    specular: 0x9fd8dc,
    shininess: 60,
    transparent: true,
    opacity: 0.82,
    flatShading: true,
  }),
);
surface.receiveShadow = true;
scene.add(surface);
const pos = shape.attributes.position;
export function waterTick(t, calm, near, ...walkers) {
  surface.visible = near.x < 32 && near.z < 50 && near.z > 4;
  if (!surface.visible) return;
  const wet = walkers.filter((w) => w.speed > 0.2 && wading(w.x, w.z)),
    slow = calm ? 0.3 : 1;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      z = pos.getZ(i);
    let y = LEVEL + (Math.sin(x * 1.7 + t * 0.9 * slow) + Math.sin(z * 2.1 - t * 0.7 * slow + x)) * 0.012;
    for (const w of wet) {
      const d = Math.hypot(x - w.x, z - w.z);
      if (d < 4) y += Math.sin(d * 5 - t * 9) * 0.035 * Math.min(1, w.speed / 2) * (1 - d / 4);
    }
    pos.setY(i, y);
  }
  pos.needsUpdate = true;
}
