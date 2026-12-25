// Things you can use: chests, cabinets, the gate and the notes. newLayout() shuffles them for each game.
import * as THREE from './three.js';
import { rnd, pickOne, shuffle } from './util.js';
import './dungeon.js';
import { S, mid, I, solid, boxes, block, unblock } from './map.js';
import { scene, Builder, glowMat, WOOD, IRON } from './world.js';

const FACE = { S: 0, N: Math.PI, E: Math.PI / 2, W: -Math.PI / 2 };

function makeChest() {
  const o = new THREE.Group();
  scene.add(o);
  const b = new Builder(),
    plank = 0x8a5a2e,
    brass = 0xd6a040;
  b.box(0.98, 0.46, 0.62, 0, 0.25, 0, 0x2a1c10, { shade: 0 }).box(0.84, 0.02, 0.5, 0, 0.485, 0, 0x0b0808, { shade: 0 });
  for (let k = 0; k < 4; k++) b.box(1, 0.112, 0.65, 0, 0.065 + k * 0.12, 0, plank, { wob: 0.004 });
  for (const s of [-0.45, 0.45]) {
    b.box(0.12, 0.5, 0.7, s, 0.25, 0, IRON);
    for (const y of [0.09, 0.4]) b.add(new THREE.OctahedronGeometry(0.022), s, y, 0.352, 0x9a5a34);
  }
  b.box(0.1, 0.5, 0.69, 0, 0.25, 0, IRON).box(1.03, 0.035, 0.71, 0, 0.48, 0, 0x453f36);
  b.build(o);
  const lid = new THREE.Group();
  lid.position.set(0, 0.5, -0.32);
  o.add(lid);
  const l = new Builder(),
    half = (r, w, x, col) =>
      l.add(new THREE.CylinderGeometry(r, r, w, 7, 1, false, 0, Math.PI), x, 0, 0.32, col, { rz: Math.PI / 2 });
  half(0.325, 1, 0, plank);
  half(0.348, 0.12, -0.45, IRON);
  half(0.348, 0.12, 0.45, IRON);
  half(0.342, 0.1, 0, IRON);
  l.box(0.16, 0.2, 0.04, 0, 0.0, 0.665, brass);
  l.build(lid);
  // the padlock hangs on the front and falls away when the chest opens
  const padlock = new THREE.Group(),
    p = new Builder();
  p.add(new THREE.TorusGeometry(0.048, 0.013, 5, 8, Math.PI), 0, 0.055, 0, IRON).stone(0.16, 0.14, 0.06, 0, -0.02, 0, brass);
  p.cyl(0.017, 0.017, 0.01, 6, 0, -0.005, 0.032, 0x0a0605, { rx: Math.PI / 2 }).box(
    0.014,
    0.045,
    0.01,
    0,
    -0.03,
    0.032,
    0x0a0605,
  );
  p.build(padlock);
  padlock.position.set(0, 0.36, 0.39);
  o.add(padlock);
  const shine = new THREE.Mesh(new THREE.OctahedronGeometry(0.1), glowMat(0xffcf70));
  shine.position.y = 0.56;
  shine.visible = false;
  o.add(shine);
  return { type: 'chest', o, lid, shine, padlock };
}
function makeCabinet() {
  const o = new THREE.Group();
  scene.add(o);
  const b = new Builder();
  b.box(1, 2.1, 0.06, 0, 1.05, -0.32, 0x261a0e)
    .box(0.06, 2.1, 0.66, -0.5, 1.05, 0, 0x4a3520)
    .box(0.06, 2.1, 0.66, 0.5, 1.05, 0, 0x4a3520)
    .box(1.12, 0.1, 0.76, 0, 2.12, 0, 0x58402a)
    .box(1.06, 0.12, 0.7, 0, 0.06, 0, 0x58402a);
  // two doors of upright planks with gaps to look through
  for (let k = 0; k < 6; k++) b.box(0.145, 1.92, 0.035, -0.4 + k * 0.16, 1.07, 0.32, 0x5f452a, { wob: 0.006 });
  for (const y of [0.4, 1.75]) b.box(0.94, 0.07, 0.03, 0, y, 0.345, IRON);
  b.box(0.03, 0.14, 0.05, -0.05, 1.05, 0.37, IRON).box(0.03, 0.14, 0.05, 0.05, 1.05, 0.37, IRON);
  b.build(o);
  return { type: 'hide', o };
}
export const chests = [0, 1, 2, 3, 4].map(makeChest),
  cabinets = [0, 1, 2, 3, 4].map(makeCabinet);

/* The gate */
export const gateObj = new THREE.Group();
gateObj.position.set(mid(24) - 0.7, 0, mid(17));
scene.add(gateObj);
{
  const b = new Builder();
  for (let k = 0; k < 7; k++) {
    b.box(0.08, 2.9, 0.08, 0, 1.5, -0.87 + k * 0.29, 0x5b5b67);
    b.add(new THREE.ConeGeometry(0.06, 0.16, 4), 0, 0.05, -0.87 + k * 0.29, 0x5b5b67, { rx: Math.PI });
  }
  for (const y of [0.6, 1.35, 2.1, 2.8]) b.box(0.06, 0.09, 1.9, 0, y, 0, 0x4c4c57);
  b.box(0.16, 0.34, 0.3, -0.05, 1.25, 0, 0xb08a3e).box(0.02, 0.12, 0.05, -0.14, 1.22, 0, 0x0a0808);
  b.build(gateObj);
}
export const gateBox = { x: mid(24) - 0.7, z: mid(17), hx: 0.15, hz: 1 };
boxes.push(gateBox);
solid[I(24, 17)] = 1;
export const gate = { type: 'gate', x: mid(24) - 0.8, z: mid(17) };

/* Notes scratched by earlier prisoners: [square, which way it faces, text] */
const NOTES = [
  [
    [2, 15],
    'S',
    'They took my tools but missed one pick. Every lock down here is my own work. I know how they sound when they give.',
  ],
  [
    [9, 10],
    'E',
    'Night nine. The guards will not come down any more. The warden sends the Listener instead. It rang the chapel bell once, before he kept it in the dark so long that it went blind.',
  ],
  [
    [1, 4],
    'E',
    'We thought a blind thing would be easy to hide from. It feels a flame on its skin. Put your light out when it is near.',
  ],
  [[23, 5], 'W', 'Throw something. Anything. It goes to the loudest place first. Tomas lived two more days that way.'],
  [
    [22, 15],
    'S',
    'It smells the cabinets now. When it stops outside, hold your breath. And the gate screams when it opens, so be ready.',
  ],
];
export const notes = NOTES.map(([[x, z], f, text], i) => {
  const a = FACE[f],
    o = new THREE.Group(),
    b = new Builder();
  b.box(0.42, 0.56, 0.02, 0, 0, 0, 0xcdb888, { wob: 0.015, shade: 0.04 });
  for (let k = 0; k < 6; k++) b.box(rnd(0.16, 0.3), 0.018, 0.01, rnd(-0.03, 0.03), 0.19 - k * 0.075, 0.018, 0x4a3420);
  b.build(o);
  o.position.set(mid(x) - Math.sin(a) * (S / 2 - 0.19), 1.5, mid(z) - Math.cos(a) * (S / 2 - 0.19));
  o.rotation.set(0, a, rnd(-0.06, 0.06));
  o.children.forEach((m) => {
    m.material = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x3a2c18 });
  });
  scene.add(o);
  return { type: 'note', o, x: o.position.x, z: o.position.z, text, i, read: false };
});

/* Places a chest or cabinet may stand: [x, z, which way it faces]. The first of each is always in the starting cell. */
export const CHEST_SPOTS = {
  start: [[4, 15, 'S']],
  crypt: [
    [3, 1, 'S'],
    [6, 3, 'W'],
  ],
  store: [
    [23, 3, 'W'],
    [18, 3, 'E'],
    [21, 1, 'S'],
  ],
  hall: [
    [15, 14, 'N'],
    [9, 13, 'E'],
    [16, 10, 'W'],
  ],
  gate: [
    [20, 19, 'N'],
    [18, 18, 'E'],
  ],
};
export const HIDE_SPOTS = {
  start: [[5, 19, 'N']],
  crypt: [
    [6, 1, 'S'],
    [6, 6, 'N'],
  ],
  store: [
    [18, 1, 'S'],
    [20, 6, 'N'],
  ],
  hall: [
    [9, 8, 'S'],
    [16, 14, 'N'],
  ],
  gate: [
    [23, 19, 'N'],
    [21, 19, 'N'],
  ],
};
const STEP = { S: [0, 1], N: [0, -1], E: [1, 0], W: [-1, 0] };
function stand(t, [x, z, f], back, hx, hz, isTall) {
  const a = FACE[f],
    side = f === 'E' || f === 'W';
  t.o.position.set(mid(x) - Math.sin(a) * back, 0, mid(z) - Math.cos(a) * back);
  t.o.rotation.y = a;
  t.x = t.o.position.x;
  t.z = t.o.position.z;
  t.face = a;
  t.front = { x: mid(x + STEP[f][0]), z: mid(z + STEP[f][1]) };
  if (t.box) unblock(t.cell, t.box);
  t.cell = [x, z];
  t.box = block(x, z, side ? hz : hx, side ? hx : hz, isTall);
  t.box.x = t.x;
  t.box.z = t.z;
}
export function newLayout(choose = pickOne) {
  for (const t of [...chests, ...cabinets])
    if (t.box) {
      unblock(t.cell, t.box);
      t.box = null;
    }
  const rooms = Object.keys(CHEST_SPOTS);
  rooms.forEach((r, i) => {
    stand(chests[i], choose(CHEST_SPOTS[r]), 0.45, 0.52, 0.36, false);
    stand(cabinets[i], choose(HIDE_SPOTS[r]), 0.55, 0.52, 0.36, true);
  });
  // the first chest is an easy lesson; the key is never in it, nor in the gate room
  const loot = shuffle([
    { key: 1, stones: 1 },
    { oil: 1, bandages: 1 },
    { oil: 1, stones: 2 },
  ]);
  chests.forEach((c, i) => {
    Object.assign(c, {
      loot: i === 0 ? { oil: 1, stones: 2 } : i === 4 ? { oil: 1, bandages: 1 } : loot[i - 1],
      easy: i === 0,
      state: 'locked',
      pins: 0,
      t: 0,
      sweet: [0, 1, 2].map(() => rnd(18, 72) * (Math.random() < 0.5 ? -1 : 1)),
    });
    c.lid.rotation.x = 0;
    c.shine.visible = false;
    c.padlock.visible = true;
  });
  notes.forEach((n) => (n.read = false));
  gate.state = 'locked';
  gate.t = 0;
  gateObj.position.y = 0;
  gateBox.off = false;
  solid[I(24, 17)] = 1;
}
