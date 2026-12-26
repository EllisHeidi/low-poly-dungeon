// The others that Harrow locked up. They cannot get out. They look at you, and they grab at you when you come close.
import * as THREE from './three.js';
import { clamp, dist, calm, angDiff } from './util.js';
import { G, P } from './state.js';
import { mid, block, LOW } from './map.js';
import { scene, Builder, IRON } from './world.js';
import { REAL, POLY } from './look.js';
import { model } from './puppet.js';
import { Stitched } from './stitched.js';
import { Cyclops } from './cyclops.js';
import { stain } from './blood.js';
import { sfx, caption } from './sound.js';

// [x, z, which way it looks, which creature, stands in an iron cage]
const PLACES = [
  { x: mid(22) + 1.35, z: mid(27) - 0.52, yaw: Math.PI, who: 'stitched' },
  { x: mid(25) - 0.1, z: mid(27) - 0.3, yaw: Math.PI, who: 'cyclops', size: 0.034 },
  { x: mid(14), z: mid(16) + 0.1, yaw: Math.PI / 5, who: 'cyclops', size: 0.0245, cage: true },
  { x: mid(26) + 0.25, z: mid(9), yaw: -Math.PI / 2, who: 'stitched', cage: true },
];
const FLOOR = 0.12, // of the cage
  SHADOWS = REAL ? 6 : 0,
  E = new THREE.Euler(0, 0, 0, 'YXZ'),
  bend = (x, y = 0, z = 0) => new THREE.Quaternion().setFromEuler(E.set(x, y, z));
const captives = [];

// The cage has no door at all. Thin bars fill its wide gaps
function closeUp({ x, z, yaw }) {
  const o = new THREE.Group(),
    b = new Builder(),
    r = 0.44;
  for (let side = 0; side < 4; side++) {
    const c = Math.cos((side * Math.PI) / 2),
      n = Math.sin((side * Math.PI) / 2),
      at = (u, out) => [c * u + n * out, c * out - n * u];
    for (let k = 0; k < 7; k++) {
      const [X, Z] = at(-0.39 + k * 0.13, r);
      b.cyl(0.011, 0.011, 2.1, 6, X, 1.33, Z, IRON);
    }
  }
  b.build(o);
  o.children.forEach((m) => (m.castShadow = false)); // so that you still see who is inside
  o.position.set(x, 0, z);
  o.rotation.y = yaw;
  scene.add(o);
}
if (!POLY) {
  for (const p of PLACES) if (p.cage) block(Math.floor(p.x / 2), Math.floor(p.z / 2), 0.55, 0.55);
  model('cage')
    .then((file) => {
      for (const p of PLACES.filter((p) => p.cage)) {
        const cage = file.scene.clone();
        cage.traverse((o) => {
          if (o.isMesh) o.material = Object.assign(o.material, { metalness: 0.35, roughness: 0.62 });
        });
        cage.scale.setScalar(0.44);
        cage.position.set(p.x, 0, p.z);
        cage.rotation.y = p.yaw;
        scene.add(cage);
        closeUp(p);
      }
    })
    .catch(() => {});
  PLACES.forEach((p, i) => {
    stain('pool', p.x + Math.sin(p.yaw) * 0.35, p.z + Math.cos(p.yaw) * 0.35, 1.5, 1.3);
    stain('drops', p.x + Math.sin(p.yaw) * 0.9, p.z + Math.cos(p.yaw) * 0.9, 1.4, 1.4);
    model(p.who)
      .then((file) => {
        const c = { ...p, id: i, near: 0, grab: 0, done: false, turn: 0 };
        if (p.who === 'stitched') {
          c.puppet = new Stitched(file);
          c.puppet.eyes.forEach((e) => (e.eye.visible = false));
        } else {
          c.puppet = new Cyclops(file, p.size);
          c.puppet.eye.eye.visible = false;
          c.mixer = new THREE.AnimationMixer(c.puppet.body);
          c.mixer.clipAction(file.animations[0]).play();
          // its bones move, but it stays in the middle of its cell
          c.puppet.body.position.set(0, 0, p.cage ? -0.22 : -0.1);
        }
        // none of them is quite the same
        for (const m of c.puppet.meshes) m.material.color.setHex([0xb8b0a4, 0x9a8f86, 0xc4b6a8, 0x8f8880][i]);
        c.puppet.root.position.set(p.x, p.cage ? FLOOR : 0, p.z);
        c.puppet.root.rotation.y = p.yaw;
        // small enough that no head sticks out between the bars
        if (p.cage) c.puppet.root.scale.setScalar(p.who === 'stitched' ? 0.9 : 0.8);
        c.puppet.root.visible = false;
        scene.add(c.puppet.root);
        captives.push(c);
      })
      .catch(() => {});
  });
}
export const resetCaptives = () => captives.forEach((c) => (c.done = false));

let last = 0;
export function drawCaptives(t, playing) {
  const dt = clamp(t - last, 0, 0.1);
  last = t;
  for (const c of captives) {
    const d = dist(c, P),
      show = playing && d < 11;
    c.puppet.root.visible = show;
    if (!show) continue;
    for (const m of c.puppet.meshes) m.castShadow = d < SHADOWS;
    const side = angDiff(Math.atan2(P.x - c.x, P.z - c.z), c.yaw), // where you are, seen from it
      front = Math.abs(side) < 1.5,
      notice = front && d < 4.5 && !P.hidden;
    c.near += ((notice ? 1 : 0) - c.near) * Math.min(1, dt * 1.4);
    c.turn += ((notice ? clamp(side, -1.1, 1.1) : 0) - c.turn) * Math.min(1, dt * 3);
    if (notice && d < 2.1 && !c.done && !G.scare) {
      // once in every game each of them throws itself at the bars. The monsters do not care, they know that sound
      c.done = true;
      c.grab = 1;
      sfx.chains({ x: c.x, y: 1.2, z: c.z });
      caption('Something throws itself at the bars', c, true);
      if (!calm) G.shake = Math.max(G.shake, 0.05);
    }
    c.grab = Math.max(0, c.grab - dt * 0.45);
    const rush = Math.sin(Math.min(1, (1 - c.grab) * 5) * Math.PI * 0.5) * (c.grab > 0 ? Math.min(1, c.grab * 3) : 0);
    c.who === 'stitched' ? stand(c, t + c.id * 9, rush) : crouch(c, dt, t + c.id * 9, rush);
  }
}
// He leans against the bars with his arms through them
function stand(c, t, rush) {
  const k = c.near,
    jerk = Math.sin(t * 0.7) > 0.96 ? Math.sin(t * 41) * 0.1 : 0,
    step = c.cage ? 0.05 : 0.12 * rush,
    arms = 0.25 + k * 0.75 + rush * 0.45;
  c.puppet.root.position.x = c.x + Math.sin(c.yaw) * step;
  c.puppet.root.position.z = c.z + Math.cos(c.yaw) * step;
  c.puppet.pose({
    lean: 0.34 - k * 0.12 + Math.sin(t * 1.3) * 0.02 + rush * 0.15,
    sway: Math.sin(t * 0.5) * 0.05,
    twist: c.turn * 0.25,
    head: bend(0.45 - k * 0.42, c.turn, Math.sin(t * 0.8) * 0.12 + jerk + k * 0.22),
    limb(name) {
      const s = name.endsWith('L') ? -1 : 1,
        shake = Math.sin(t * 27 + s) * 0.07 * rush;
      if (name.startsWith('arm')) return bend(-arms * 0.85 + shake, 0, s * 0.2);
      if (name.startsWith('fore')) return bend(-arms * 1.45 + shake, 0, -s * 0.05);
      return bend(name.startsWith('leg') ? -0.12 : 0.16, 0, s * 0.06);
    },
    claw: 0.2 + rush * 0.8,
  });
  if (c.cage) c.puppet.body.position.y = Math.min(c.puppet.body.position.y, LOW);
}
// It rocks on its heels, and its one eye follows you
function crouch(c, dt, t, rush) {
  c.mixer.update(dt * (1 + rush * 5));
  const p = c.puppet,
    look = -c.turn,
    k = Math.max(c.near, 0.35);
  p.watch(look, Math.sin(t * 0.6) * 0.3 * k + rush * Math.sin(t * 23) * 0.15);
  p.root.position.x = c.x + Math.sin(c.yaw) * rush * 0.18;
  p.root.position.z = c.z + Math.cos(c.yaw) * rush * 0.18;
}
