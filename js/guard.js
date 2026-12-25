// The people in the story scenes: a guard with a torch, and your own legs while he drags you.
import * as THREE from './three.js';
import { scene, Builder, makeFlame } from './world.js';

export const guard = new THREE.Group();
const hip = 0.86,
  legs = [];
const CLOTH = 0x3b2a22,
  STEEL = 0x6d6f78,
  LEATHER = 0x4a2f1c;
for (const s of [-1, 1]) {
  const leg = new THREE.Group();
  leg.position.set(s * 0.12, hip, 0);
  new Builder()
    .box(0.17, 0.5, 0.19, 0, -0.24, 0, CLOTH, { wob: 0.01 })
    .box(0.15, 0.36, 0.17, 0, -0.62, 0, LEATHER, { wob: 0.01 })
    .box(0.16, 0.1, 0.3, 0, -0.81, 0.06, 0x20140d)
    .build(leg);
  guard.add(leg);
  legs.push(leg);
}
new Builder()
  .cyl(0.23, 0.36, 0.62, 7, 0, 0.98, 0, CLOTH, { wob: 0.02 }) // coat
  .cyl(0.27, 0.22, 0.42, 7, 0, 1.36, 0, STEEL, { wob: 0.012 }) // breastplate
  .cyl(0.25, 0.25, 0.07, 7, 0, 1.14, 0, 0x20140d)
  .box(0.2, 0.13, 0.26, -0.31, 1.52, 0, STEEL, { rz: 0.35 })
  .box(0.2, 0.13, 0.26, 0.31, 1.52, 0, STEEL, { rz: -0.35 })
  .cyl(0.11, 0.12, 0.2, 6, 0, 1.68, 0.01, 0x9a6b48) // face
  .cyl(0.09, 0.165, 0.2, 7, 0, 1.83, 0, STEEL) // helmet
  .cyl(0.2, 0.2, 0.025, 8, 0, 1.74, 0, 0x54565e)
  .cyl(0.055, 0.065, 0.52, 5, 0.38, 1.36, 0.17, CLOTH, { rx: -0.75 }) // the arm that holds the torch up
  .cyl(0.045, 0.055, 0.34, 5, 0.38, 1.34, 0.42, LEATHER, { rx: 0.6 })
  .cyl(0.024, 0.02, 0.5, 6, 0.38, 1.5, 0.5, 0x5a2a12)
  .cyl(0.055, 0.04, 0.09, 7, 0.38, 1.74, 0.5, 0x2b211c)
  .cyl(0.055, 0.065, 0.42, 5, -0.36, 1.32, -0.12, CLOTH, { rx: 0.5 }) // the arm that pulls you
  .cyl(0.045, 0.055, 0.42, 5, -0.33, 1.05, -0.36, LEATHER, { rx: 0.8 })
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

// Your boots, held by the guard while he pulls you along the floor
export const boots = new THREE.Group();
for (const s of [-1, 1])
  new Builder()
    .cyl(0.07, 0.085, 0.75, 6, s * 0.13, 0.3, 0.55, 0x4b4238, { rx: 1.15, wob: 0.008 })
    .box(0.13, 0.27, 0.12, s * 0.12, 0.58, 0.95, 0x2c1b10, { rx: 0.35, wob: 0.008 })
    .box(0.12, 0.1, 0.14, s * 0.12, 0.47, 0.88, 0x3a2415)
    .build(boots, new THREE.MeshBasicMaterial({ vertexColors: true, color: 0xa08468 }));
boots.visible = false;
scene.add(boots);
