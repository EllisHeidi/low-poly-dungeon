// Things you can use: chests, cabinets, the gate and the notes. newLayout() shuffles them for each game.
import * as THREE from './three.js';
import { rnd, pickOne, shuffle } from './util.js';
import './dungeon.js';
import { resetDoors } from './doors.js';
import { S, mid, I, solid, boxes, block, unblock } from './map.js';
import { scene, Builder, glowMat, WOOD, IRON } from './world.js';
import { dressChest, dressGold, hangPadlock } from './props.js';

const FACE = { S: 0, N: Math.PI, E: Math.PI / 2, W: -Math.PI / 2 };

function makeChest(room) {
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
  shine.name = 'shine';
  shine.visible = false;
  o.add(shine);
  const chest = { type: 'chest', o, lid, shine, padlock };
  room === 'ritual' ? dressGold(chest) : dressChest(chest);
  return chest;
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
/* Places a chest or cabinet may stand: [x, z, which way it faces]. The first chest is always at the entrance. */
export const CHEST_SPOTS = {
  start: [[17, 27, 'S']],
  store: [
    [11, 25, 'W'],
    [7, 23, 'E'],
  ],
  prison: [
    [23, 22, 'S'],
    [26, 24, 'W'],
    [19, 26, 'E'],
  ],
  flood: [
    [1, 16, 'E'],
    [8, 20, 'W'],
    [7, 14, 'S'],
  ],
  crypt: [
    [9, 6, 'S'],
    [8, 10, 'E'],
    [12, 10, 'N'],
  ],
  ritual: [
    [26, 12, 'W'],
    [21, 9, 'E'],
    [22, 13, 'N'],
  ],
  gate: [
    [15, 6, 'N'],
    [20, 6, 'N'],
  ],
};
// Cabinets to hide in. One stands at a random place from each list
export const HIDE_SPOTS = [
  [[17, 30, 'W']],
  [
    [7, 26, 'E'],
    [11, 23, 'W'],
  ],
  [
    [26, 27, 'N'],
    [19, 23, 'E'],
  ],
  [[8, 14, 'S']],
  [
    [12, 20, 'N'],
    [18, 20, 'N'],
  ],
  [
    [14, 7, 'W'],
    [14, 10, 'W'],
  ],
  [
    [21, 13, 'N'],
    [26, 7, 'S'],
  ],
  [
    [15, 3, 'S'],
    [21, 5, 'W'],
  ],
];
export const chests = Object.keys(CHEST_SPOTS).map((room) => makeChest(room)),
  cabinets = HIDE_SPOTS.map(makeCabinet);

/* The two gates: the one you were dragged in through, and the way out */
function makeGate(x, z, front) {
  const o = new THREE.Group(),
    b = new Builder();
  o.position.set(x, 0, z);
  o.rotation.y = front > 0 ? 0 : Math.PI;
  scene.add(o);
  for (let k = 0; k < 7; k++) {
    b.box(0.08, 2.9, 0.08, -0.87 + k * 0.29, 1.5, 0, 0x5b5b67);
    b.add(new THREE.ConeGeometry(0.06, 0.16, 4), -0.87 + k * 0.29, 0.05, 0, 0x5b5b67, { rx: Math.PI });
  }
  for (const y of [0.6, 1.35, 2.1, 2.8]) b.box(1.9, 0.09, 0.06, 0, y, 0, 0x4c4c57);
  b.build(o);
  // the lock drops off when the gate opens
  o.lock = new THREE.Group();
  o.lock.position.set(0, 1.25, 0.1);
  o.add(o.lock);
  hangPadlock(o.lock, 1.75, 0, () => {
    const p = new Builder();
    p.box(0.3, 0.34, 0.16, 0, 0, -0.05, 0xb08a3e).box(0.05, 0.12, 0.02, 0, -0.03, 0.04, 0x0a0808);
    p.build(o.lock);
  });
  return o;
}
export const gateObj = makeGate(mid(18), mid(2) + 0.7, 1),
  entryObj = makeGate(mid(15), mid(32) - 0.7, -1);
export const gateBox = { x: mid(18), z: mid(2) + 0.7, hx: 1, hz: 0.15 };
boxes.push(gateBox, { x: mid(15), z: mid(32) - 0.7, hx: 1, hz: 0.15 });
solid[I(18, 2)] = solid[I(15, 32)] = 1;
export const gate = { type: 'gate', x: mid(18), z: mid(2) + 0.8 },
  entry = { type: 'entry', x: mid(15), z: mid(32) - 0.8 };

/* Handwritten pages: [square, which way it faces, text, heading]. A part between ~ is scratched out.
   Together they tell what the two creatures are to each other, and what you did. */
const NOTES = [
  [
    [13, 27],
    'S',
    'Six and twenty locks, all my own work. I know how each one sounds when it gives. If I ever forget the rest, I hope I remember that.',
    'Written in your own hand',
  ],
  [
    [12, 15],
    'E',
    'The guards will not go down any more, so the warden sends the Listener. It rang the chapel bell once, before he kept it in the dark so long that it went blind.',
    'Keeper’s journal, night nine',
  ],
  [
    [21, 22],
    'S',
    'A blind thing should be easy to hide from. It feels a flame on its skin. Put your light out when it is near. And if you sweat, it knows.',
    'Scratched under a bunk',
  ],
  [
    [8, 16],
    'W',
    'Throw something. Anything. It goes to the loudest place first. Tomas lived two more days that way. Stay out of the water. It carries every step.',
    'A wet page',
  ],
  [
    [10, 6],
    'S',
    'They told us the clicking came from the pipes. We knew it didn’t. Last night, one of the guards ran through the Catacombs. We heard him screaming. Then something much larger answered. ~It was not hunting him. It was called.~',
    'Old prison record 17',
  ],
  [
    [11, 10],
    'N',
    'The small one was here before the prison, asleep with the dead. It cannot smell and it cannot feel a flame. So do not run. Do not even walk. Creep. We woke it with our digging, and then we locked it in.',
    'Old prison record 4',
  ],
  [
    [26, 25],
    'W',
    'It never hunted the same way twice. Some nights it stands by the cabinets and waits. Some nights it only follows. Once it searched every room. Once it walked away, and we laughed, and it came back.',
    'Keeper’s journal, night thirty',
  ],
  [
    [24, 7],
    'S',
    'Harrow did not find it down here. He made it. He wanted something that would hear every whisper in his prison and guard the small one for ever. This is where the bell ringer was given to it.',
    'Behind the altar',
  ],
  [
    [21, 3],
    'S',
    'It smells the cabinets now. When it stops outside, hold your breath. And the gate screams when it opens, so be ready. ~Do not trust the locksmith.~',
    'The last guard',
  ],
  [
    [3, 1],
    'S',
    'He held on to the bars and said my name. He begged me not to turn the key. The warden was watching, so I turned it. He was my friend, and he rang this bell. It has had years to learn the sound of my locks. ~I am sorry.~',
    'Written in your own hand',
  ],
];
export const notes = NOTES.map(([[x, z], f, text, head], i) => {
  const a = FACE[f],
    o = new THREE.Group(),
    b = new Builder();
  b.box(0.42, 0.56, 0.02, 0, 0, 0, 0xcdb888, { wob: 0.015, shade: 0.04 });
  for (let k = 0; k < 6; k++) b.box(rnd(0.16, 0.3), 0.018, 0.01, rnd(-0.03, 0.03), 0.19 - k * 0.075, 0.018, 0x4a3420);
  b.build(o);
  o.position.set(mid(x) - Math.sin(a) * (S / 2 - 0.13), 1.5, mid(z) - Math.cos(a) * (S / 2 - 0.13));
  o.rotation.set(0, a, rnd(-0.06, 0.06));
  o.children.forEach((m) => {
    m.material = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x17110a }); // just enough to find it in the dark
  });
  scene.add(o);
  return { type: 'note', o, x: o.position.x, z: o.position.z, text, head, i, read: false };
});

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
// `plan` is another game's layout, so that two players get the same dungeon. It gives back its own
export function newLayout(choose = pickOne, plan) {
  const places = [],
    choice = (spots) => {
      const spot = plan ? spots[plan.places[places.length]] : choose(spots);
      places.push(spots.indexOf(spot));
      return spot;
    };
  for (const t of [...chests, ...cabinets])
    if (t.box) {
      unblock(t.cell, t.box);
      t.box = null;
    }
  Object.values(CHEST_SPOTS).forEach((spots, i) => stand(chests[i], choice(spots), 0.45, 0.52, 0.36, false));
  HIDE_SPOTS.forEach((spots, i) => stand(cabinets[i], choice(spots), 0.55, 0.52, 0.36, true));
  resetDoors();
  // the first chest is an easy lesson; the key is never close to the entrance, nor beside the gate
  const loot = plan?.loot ?? [
    { oil: 1, stones: 2 },
    { oil: 1, stones: 2 },
    ...shuffle([
      { key: 1, stones: 1 },
      { oil: 1, bandages: 1 },
      { oil: 1, stones: 2 },
      { bandages: 1, stones: 2 },
    ]),
    { oil: 1, bandages: 1 },
  ];
  chests.forEach((c, i) => {
    Object.assign(c, {
      loot: loot[i],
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
  gateObj.lock.visible = true;
  gateBox.off = false;
  solid[I(18, 2)] = 1;
  return { places, loot };
}
