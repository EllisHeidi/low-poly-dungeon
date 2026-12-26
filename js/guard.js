// Warden Harrow, who leads you in and locks you in. He carries a torch.
import * as THREE from './three.js';
import { scene, Builder, makeFlame } from './world.js';

export const guard = new THREE.Group();
const hip = 0.86,
  legs = [];
const CLOTH = 0x2c2226,
  STEEL = 0x6d6f78,
  LEATHER = 0x4a2f1c,
  BRASS = 0xb08a3e;
for (const s of [-1, 1]) {
  const leg = new THREE.Group();
  leg.position.set(s * 0.12, hip, 0);
  new Builder({ kind: 'cloth' })
    .box(0.17, 0.5, 0.19, 0, -0.24, 0, CLOTH, { wob: 0.01 })
    .box(0.15, 0.36, 0.17, 0, -0.62, 0, LEATHER, { wob: 0.01 })
    .box(0.16, 0.1, 0.3, 0, -0.81, 0.06, 0x20140d)
    .build(leg);
  guard.add(leg);
  legs.push(leg);
}
new Builder({ kind: 'cloth' })
  .cyl(0.24, 0.42, 0.95, 7, 0, 0.86, 0, CLOTH, { wob: 0.02 }) // a long coat
  .cyl(0.29, 0.24, 0.42, 7, 0, 1.36, 0, CLOTH, { wob: 0.012 })
  .cyl(0.255, 0.25, 0.07, 7, 0, 1.14, 0, LEATHER)
  .box(0.09, 0.09, 0.03, 0, 1.14, 0.25, BRASS)
  .add(new THREE.TorusGeometry(0.075, 0.012, 4, 8), -0.2, 1, 0.31, BRASS) // the ring with his keys
  .box(0.022, 0.13, 0.012, -0.24, 0.88, 0.33, BRASS, { rz: -0.15 })
  .box(0.022, 0.15, 0.012, -0.18, 0.87, 0.33, STEEL, { rz: 0.1 })
  .cyl(0.2, 0.25, 0.13, 7, 0, 1.59, -0.02, LEATHER) // a high collar
  .box(0.16, 0.12, 0.24, -0.29, 1.5, 0, CLOTH, { rz: 0.4 })
  .box(0.16, 0.12, 0.24, 0.29, 1.5, 0, CLOTH, { rz: -0.4 })
  .cyl(0.105, 0.095, 0.23, 7, 0, 1.72, 0.01, 0x86624a) // face
  .box(0.035, 0.07, 0.05, 0, 1.72, 0.115, 0x86624a, { rx: -0.2 })
  .box(0.05, 0.018, 0.02, -0.045, 1.76, 0.1, 0x120c0a)
  .box(0.05, 0.018, 0.02, 0.045, 1.76, 0.1, 0x120c0a)
  .cyl(0.1, 0.03, 0.17, 6, 0, 1.6, 0.05, 0x5d5751) // beard
  .cyl(0.27, 0.27, 0.022, 9, 0, 1.815, 0, 0x1a1516, { rx: 0.06 }) // a wide hat
  .cyl(0.1, 0.13, 0.17, 7, 0, 1.9, -0.01, 0x1a1516)
  .cyl(0.055, 0.075, 0.52, 5, 0.38, 1.36, 0.17, CLOTH, { rx: -0.75 }) // the arm that holds the torch up
  .cyl(0.045, 0.055, 0.34, 5, 0.38, 1.34, 0.42, LEATHER, { rx: 0.6 })
  .cyl(0.024, 0.02, 0.5, 6, 0.38, 1.5, 0.5, 0x5a2a12)
  .cyl(0.055, 0.04, 0.09, 7, 0.38, 1.74, 0.5, 0x2b211c)
  .cyl(0.055, 0.07, 0.42, 5, -0.36, 1.32, 0, CLOTH, { rz: -0.12 })
  .cyl(0.045, 0.055, 0.36, 5, -0.4, 1, 0.03, CLOTH, { rx: -0.12 })
  .box(0.07, 0.12, 0.08, -0.4, 0.78, 0.06, LEATHER)
  .build(guard);
const fire = makeFlame(1);
fire.position.set(0.38, 1.79, 0.5);
guard.add(fire);
guard.visible = false;
scene.add(guard);

// Put him somewhere. `walk` counts steps, so his legs swing with the distance he covers.
export function placeGuard(x, y, z, yaw, walk, t) {
  guard.visible = true;
  guard.position.set(x, y + Math.abs(Math.sin(walk)) * 0.03, z);
  guard.rotation.y = yaw;
  legs.forEach((l, k) => (l.rotation.x = Math.sin(walk + k * Math.PI) * 0.5));
  fire.scale.set(1, 1 + Math.sin(t * 17) * 0.12, 1);
}
export const guardLight = () => {
  const c = Math.cos(guard.rotation.y),
    n = Math.sin(guard.rotation.y);
  return [guard.position.x + c * 0.38 + n * 0.62, guard.position.y + 2, guard.position.z - n * 0.38 + c * 0.62];
};
