// Your friend, the way you see them: another prisoner in a hood, with a torch of their own.
import * as THREE from './three.js';
import { clamp, calm } from './util.js';
import { G } from './state.js';
import { F } from './team.js';
import { scene, Builder, makeFlame, point } from './world.js';

const CLOAK = 0x28332d,
  SHIRT = 0x4d4032,
  SKIN = 0x74543f,
  LEATHER = 0x3a2616;
let body = null,
  light = null;
const HIP = 0.82;
// Built the first time somebody joins, so the game stays as fast as it was when you play alone
function build() {
  const all = new THREE.Group(),
    top = new THREE.Group(),
    legs = [];
  all.add(top);
  for (const s of [-1, 1]) {
    const leg = new THREE.Group();
    leg.position.set(s * 0.1, HIP, 0);
    new Builder({ kind: 'cloth' })
      .box(0.15, 0.46, 0.17, 0, -0.22, 0, 0x2b2420, { wob: 0.01 })
      .box(0.13, 0.34, 0.15, 0, -0.58, 0, LEATHER, { wob: 0.01 })
      .box(0.14, 0.09, 0.27, 0, -0.77, 0.05, 0x1c120b)
      .build(leg);
    all.add(leg);
    legs.push(leg);
  }
  new Builder({ kind: 'cloth' })
    .cyl(0.2, 0.3, 0.6, 7, 0, 0.98, 0, CLOAK, { wob: 0.02 })
    .cyl(0.25, 0.21, 0.38, 7, 0, 1.33, 0, CLOAK, { wob: 0.015 })
    .box(0.2, 0.34, 0.05, 0, 1.25, 0.2, SHIRT, { wob: 0.01 })
    .cyl(0.215, 0.215, 0.06, 7, 0, 1.1, 0.01, LEATHER)
    .box(0.1, 0.11, 0.06, 0.13, 1.04, 0.22, LEATHER) // the lockpicks
    .cyl(0.1, 0.09, 0.2, 7, 0, 1.6, 0.03, SKIN)
    .box(0.035, 0.05, 0.04, 0, 1.59, 0.13, SKIN)
    .box(0.045, 0.016, 0.02, -0.042, 1.63, 0.115, 0x120c0a)
    .box(0.045, 0.016, 0.02, 0.042, 1.63, 0.115, 0x120c0a)
    .cyl(0.09, 0.16, 0.24, 7, 0, 1.68, -0.035, CLOAK, { rx: -0.25, wob: 0.012 }) // hood
    .cyl(0.17, 0.21, 0.13, 7, 0, 1.52, -0.03, CLOAK)
    .cyl(0.05, 0.06, 0.38, 5, -0.29, 1.27, 0, CLOAK, { rz: -0.14 })
    .cyl(0.04, 0.05, 0.34, 5, -0.32, 0.96, 0.03, SHIRT, { rx: -0.14 })
    .box(0.06, 0.1, 0.07, -0.33, 0.77, 0.06, SKIN)
    .build(top);
  const arm = new THREE.Group(),
    stick = new THREE.Group();
  arm.position.set(0.27, 1.42, 0);
  new Builder({ kind: 'cloth' })
    .cyl(0.05, 0.06, 0.36, 5, 0.02, -0.13, 0.1, CLOAK, { rx: -0.75 })
    .cyl(0.04, 0.05, 0.3, 5, 0.03, -0.16, 0.33, SHIRT, { rx: 0.9 + Math.PI })
    .box(0.07, 0.08, 0.08, 0.03, -0.07, 0.46, SKIN)
    .build(arm);
  new Builder({ kind: 'cloth' })
    .cyl(0.022, 0.018, 0.46, 6, 0, 0.06, 0, 0x5a2a12)
    .cyl(0.05, 0.036, 0.09, 7, 0, 0.29, 0, 0x2b211c)
    .build(stick);
  stick.position.set(0.03, -0.05, 0.47);
  const fire = makeFlame(1);
  fire.position.y = 0.34;
  stick.add(fire);
  arm.add(stick);
  top.add(arm);
  scene.add(all);
  light = point(0xffa65a, 0, 0, 1.8, 0, 9);
  return { all, top, legs, arm, fire };
}
let lying = 0,
  low = 0;
export function drawFriend(dt, t, on) {
  if (!body && !F.on) return;
  body ??= build();
  const b = body,
    show = on && F.on && !F.hidden;
  b.all.visible = show;
  const k = Math.min(1, dt * 7);
  lying += ((F.down ? 1 : 0) - lying) * k;
  low += ((F.sneak && !F.down ? 1 : 0) - low) * k;
  const lit = show && F.torch && !F.down;
  light.intensity +=
    ((lit && !G.scare ? 15 * (0.88 + Math.sin(t * 13 + 2) * 0.06 + Math.sin(t * 22) * 0.05) : 0) - light.intensity) * k;
  if (!show) return;
  const swing = Math.sin(F.bob * Math.PI) * clamp(F.moving / 2.5, 0, 1.3) * 0.55 * (1 - lying);
  b.all.position.set(F.x, lying * 0.2, F.z);
  b.all.rotation.set(0, F.yaw + Math.PI, 0);
  b.all.rotateX(-lying * 1.45);
  b.legs.forEach((l, i) => {
    l.rotation.x = (i ? -swing : swing) - low * (i ? 0.75 : -0.35);
    l.position.y = HIP - low * 0.2;
  });
  b.top.position.y = -low * 0.24 + (calm ? 0 : Math.abs(Math.sin(F.bob * Math.PI)) * 0.025 * clamp(F.moving, 0, 1));
  b.top.rotation.x = low * 0.28 + (lying > 0.5 ? Math.sin(t * 2.2) * 0.02 : 0);
  b.arm.rotation.x = -clamp(F.pitch, -0.6, 0.6) * 0.5 + swing * 0.12;
  b.fire.visible = F.torch && !F.down;
  b.fire.scale.set(1, 1 + Math.sin(t * 17) * 0.12, 1);
  const c = Math.cos(F.yaw),
    n = Math.sin(F.yaw);
  light.position.set(F.x + c * 0.3 - n * 0.6, 1.75 - low * 0.3, F.z - n * 0.3 - c * 0.6);
}
