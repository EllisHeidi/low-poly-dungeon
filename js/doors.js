// Wooden doors. Some are locked and can be picked, some are barred from one side, and the monster can open them too.
import * as THREE from './three.js';
import { POLY } from './look.js';
import { rnd, clamp, dist } from './util.js';
import { F, share } from './team.js';
import { S, I, mid, cell, solid, tall, boxes } from './map.js';
import { scene, Builder, WOOD, IRON } from './world.js';
import './dungeon.js';
import { dressDoor, dressPadlock } from './props.js';

const PLANKS = [0x5f3d1f, 0x6b4624, 0x553519, 0x74502a];
// [x, z, the way you walk through it, kind, for barred doors: the side the bar is on]
const PLACES = [
  [17, 24, 'x', 'locked'], // the prison, the short way
  [2, 12, 'z', 'locked'], // out of the flooded tunnels
  [20, 10, 'x', 'locked'], // the ritual chamber
  [24, 15, 'z', 'locked'],
  [16, 8, 'x', 'barred', 1], // shortcut: catacombs to the gate
  [19, 29, 'x', 'barred', 1], // shortcut: back to the entrance
  [9, 27, 'z', 'shut'],
  [22, 20, 'z', 'shut'],
  [13, 13, 'z', 'shut'],
  [18, 8, 'z', 'shut'],
  [10, 17, 'x', 'shut'],
  [5, 4, 'x', 'shut'],
];
function makeDoor([x, z, axis, kind, barSide]) {
  const o = new THREE.Group();
  o.position.set(mid(x), 0, mid(z));
  o.rotation.y = axis === 'x' ? Math.PI / 2 : 0; // built to walk through along z, then turned
  scene.add(o);
  const f = new Builder();
  for (const s of [-1, 1]) {
    f.box(0.34, 3, 0.3, s * 0.84, 1.5, 0, WOOD, { wob: 0.015 });
    f.box(0.12, 2.3, 0.4, s * 0.69, 1.15, 0, 0x3f2c1a, { wob: 0.01 });
  }
  f.box(2, 0.72, 0.3, 0, 2.66, 0, WOOD, { wob: 0.015 }).box(1.5, 0.14, 0.42, 0, 2.32, 0, 0x3f2c1a, { wob: 0.01 });
  f.build(o);
  const leaf = new THREE.Group();
  leaf.position.set(-0.63, 0, 0);
  o.add(leaf);
  const b = new Builder();
  for (let k = 0; k < 5; k++) b.box(0.245, 2.2, 0.09, 0.126 + k * 0.252, 1.13, 0, PLANKS[(k * 3) % 4], { wob: 0.008 });
  for (const s of [-1, 1]) {
    for (const y of [0.4, 1.85]) b.box(1.16, 0.11, 0.03, 0.6, y, s * 0.055, IRON);
    b.add(new THREE.TorusGeometry(0.075, 0.016, 5, 8), 1.1, 1.08, s * 0.075, IRON);
    for (const y of [0.4, 1.85])
      for (const u of [0.2, 0.6, 1]) b.add(new THREE.OctahedronGeometry(0.03), u, y, s * 0.075, 0x6a625c);
  }
  b.build(leaf);
  const d = { type: 'door', kind, axis, cell: [x, z], x: mid(x), z: mid(z), o, leaf, barSide, name: `${x},${z}` };
  d.i = I(x, z);
  d.box = { x: d.x, z: d.z, hx: axis === 'x' ? 0.12 : S / 2, hz: axis === 'x' ? S / 2 : 0.12, off: false };
  boxes.push(d.box);
  // the frame stays when the door is open
  for (const s of [-1, 1])
    boxes.push({
      x: d.x + (axis === 'x' ? 0 : s * 0.86),
      z: d.z + (axis === 'x' ? s * 0.86 : 0),
      hx: axis === 'x' ? 0.16 : 0.2,
      hz: axis === 'x' ? 0.2 : 0.16,
    });
  if (kind === 'locked') {
    d.padlock = new THREE.Group();
    for (const s of [-1, 1])
      new Builder()
        .add(new THREE.TorusGeometry(0.05, 0.014, 5, 8, Math.PI), 0, 0.06, 0, IRON)
        .stone(0.17, 0.16, 0.06, 0, -0.02, 0, 0xd6a040)
        .box(0.016, 0.05, 0.01, 0, -0.03, 0.032, 0x0a0605)
        .build(d.padlock.add(new THREE.Group()).children.at(-1)).position.z = s * 0.1;
    d.padlock.children[0].rotation.y = Math.PI;
    d.padlock.position.set(1.02, POLY ? 0.86 : 1.08, 0);
    leaf.add(d.padlock);
    dressPadlock(d.padlock);
  }
  dressDoor(leaf, d.padlock ? [d.padlock] : []);
  if (kind === 'barred') {
    d.bar = new THREE.Group();
    const side = axis === 'x' ? barSide : barSide;
    new Builder().box(1.75, 0.16, 0.1, 0, 0, 0, 0x7a5a34, { wob: 0.015 }).build(d.bar);
    d.bar.position.set(0, 1.35, side * 0.2);
    o.add(d.bar);
  }
  return d;
}
export const doors = PLACES.map(makeDoor);
const at = new Map(doors.map((d) => [d.i, d]));
export const doorAt = (x, z) => at.get(I(cell(x), cell(z)));

const settle = (d) => {
  solid[d.i] = d.lock ? 1 : 0;
  tall[d.i] = d.open ? 0 : 1;
  d.box.off = d.open;
};
export function resetDoors() {
  for (const d of doors) {
    Object.assign(d, {
      lock: d.kind === 'shut' ? null : d.kind,
      open: false,
      angle: 0,
      want: 0,
      pace: 1,
      pins: 0,
      state: 'locked',
      jammed: 0,
    });
    d.sweet = [0, 1, 2].map(() => rnd(18, 72) * (Math.random() < 0.5 ? -1 : 1));
    if (d.padlock) d.padlock.visible = true;
    if (d.bar) d.bar.visible = true;
    settle(d);
  }
}
// It always swings away from whoever opens it
export function openDoor(d, who, pace) {
  if (d.open) return;
  const side = d.axis === 'x' ? who.x - d.x : who.z - d.z;
  Object.assign(d, { open: true, want: side > 0 ? 1.75 : -1.75, pace });
  settle(d);
  share('door', doors.indexOf(d), true, d.want, pace);
}
export function shutDoor(d, pace, ...bodies) {
  if (!d.open || bodies.some((b) => dist(b, d) < 0.95) || (F.on && dist(F, d) < 0.95)) return false;
  Object.assign(d, { open: false, want: 0, pace });
  settle(d);
  share('door', doors.indexOf(d), false, 0, pace);
  return true;
}
// Your friend moved a door
export function doorMoved(i, open, want, pace) {
  const d = doors[i];
  if (d.lock) return;
  Object.assign(d, { open, want, pace });
  settle(d);
}
export function unlock(d, theirs) {
  if (!theirs) share('unlock', doors.indexOf(d));
  d.lock = null;
  if (d.padlock) d.padlock.visible = false;
  if (d.bar) d.bar.visible = false;
  settle(d);
}
// true if you stand on the side with the bar
export const barHere = (d, p) => (d.axis === 'x' ? p.x - d.x : p.z - d.z) * d.barSide > 0;
export function doorsTick(dt, t) {
  for (const d of doors) {
    d.jammed = Math.max(0, d.jammed - dt);
    d.angle += clamp(d.want - d.angle, -d.pace * dt, d.pace * dt);
    d.leaf.rotation.y = d.angle + (d.jammed > 0 ? Math.sin(t * 60) * 0.02 : 0);
  }
}
