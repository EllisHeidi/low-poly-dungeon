// The dungeon turning on you: doors that close, lights that die, things that fall, figures that are not there,
// marks that were not there before. dread.js decides when. Nothing here moves while you look at it.
import * as THREE from './three.js';
import { rnd, pickOne, clamp, dist, angDiff, calm } from './util.js';
import { G, P, M } from './state.js';
import { S, W, H, I, HUNTED, mid, cell, solid, tall, roomAt, clearLine } from './map.js';
import { scene, Builder, BONE, V } from './world.js';
import { lamps } from './dungeon.js';
import { doors, openDoor, shutDoor } from './doors.js';
import { beast, poseBeast, openEyes } from './beast.js';
import { sfx, caption } from './sound.js';
import { makeNoise } from './monster.js';
import { forBoth } from './team.js';
import { layBones } from './props.js';

const real = forBoth(sfx); // doors really move, so your friend hears those too

const facing = (p) => Math.abs(angDiff(Math.atan2(P.x - p.x, P.z - p.z), P.yaw)); // 0 = you look straight at it
const seen = (p) => facing(p) < 1.05 && clearLine(P.x, P.z, p.x, p.z, tall);
const H0 = { ghost: null, shadow: null, frights: 0, rooms: {}, here: null, marks: 0, lastDoor: null };
export const haunt = H0; // for testing

/* ---------- A person who is not there ---------- */
const figure = new THREE.Group();
{
  const b = new Builder({ kind: 'cloth' }),
    c = 0x0b0a0c;
  b.cyl(0.15, 0.3, 1.15, 6, 0, 0.62, 0, c, { wob: 0.03 }).cyl(0.2, 0.17, 0.5, 6, 0, 1.38, 0, c, { wob: 0.02 });
  b.add(new THREE.IcosahedronGeometry(0.13, 0), 0.03, 1.74, 0.04, c, { rz: 0.4 }); // its head hangs to one side
  for (const s of [-1, 1]) b.cyl(0.045, 0.035, 0.8, 5, s * 0.24, 1.16, 0.02, c, { rz: s * 0.09 });
  b.build(figure);
  figure.visible = false;
  scene.add(figure);
}
// A square far away that you can see, straight ahead
function ahead(near, far, angle = 0.5) {
  const list = [];
  for (let z = 0; z < H; z++)
    for (let x = 0; x < W; x++) {
      const p = { x: mid(x), z: mid(z) },
        d = dist(p, P);
      if (solid[I(x, z)] || d < near || d > far || facing(p) > angle || !clearLine(P.x, P.z, p.x, p.z, tall)) continue;
      list.push(p);
    }
  return pickOne(list);
}

/* ---------- Marks on the walls that appear while you are away ---------- */
const WORDS = [
  'LOCKSMITH',
  'YOU TURNED THE KEY',
  'IT KNOWS YOUR NAME',
  'STILL HERE?',
  'HE IS LISTENING',
  'DO NOT RUN',
  'WE CAN HEAR YOU',
  'BEHIND YOU',
  'TOMAS WAS HERE',
  'STAY',
];
function mark(words) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const g = c.getContext('2d'),
    parts = words.split(' '),
    half = Math.ceil(parts.length / 2),
    lines = words.length > 9 ? [parts.slice(0, half).join(' '), parts.slice(half).join(' ')] : [words];
  g.strokeStyle = g.fillStyle = 'rgba(214,196,164,.85)';
  g.textAlign = 'center';
  // scratched by hand: each letter is a little off, with a thinner scratch over it
  lines.forEach((line, r) => {
    const size = Math.min(104, 780 / line.length),
      w = size * 0.56;
    g.font = `700 ${size}px Grenze, Georgia, serif`;
    [...line].forEach((letter, k) => {
      g.save();
      g.translate(256 + (k - (line.length - 1) / 2) * w, (lines.length > 1 ? 105 : 160) + r * 100 + rnd(-7, 7));
      g.rotate(rnd(-0.12, 0.12));
      g.fillText(letter, 0, 0);
      g.globalAlpha = 0.4;
      g.strokeText(letter, 2, 2);
      g.restore();
    });
  });
  g.globalAlpha = 0.2;
  for (let k = 0; k < 7; k++) {
    g.beginPath();
    g.moveTo(rnd(40, 470), rnd(20, 90));
    g.lineTo(rnd(40, 470), rnd(150, 240));
    g.stroke();
  }
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(1.8, 0.9),
    new THREE.MeshLambertMaterial({
      map: new THREE.CanvasTexture(c),
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
    }),
  );
  m.visible = false;
  scene.add(m);
  return m;
}
// [square, the wall it is on]
const WALLS = [
  [16, 30, 1, 0],
  [15, 22, -1, 0],
  [8, 22, 0, -1],
  [12, 18, -1, 0],
  [18, 11, 1, 0],
  [21, 23, 1, 0],
  [25, 13, 0, 1],
  [10, 10, 0, 1],
  [8, 4, 0, -1],
  [17, 3, 0, -1],
];
let marks = null;
const placeMark = (m, [x, z, dx, dz]) => {
  m.position.set(mid(x) + dx * (S / 2 - 0.17), 1.75, mid(z) + dz * (S / 2 - 0.17));
  m.rotation.set(0, Math.atan2(-dx, -dz), rnd(-0.05, 0.05));
};
/* Skulls that are always facing you when you look back */
const watchers = [
  [16, 28],
  [14, 20],
  [19, 6],
  [25, 24],
  [9, 25],
  [25, 9],
].map(([x, z]) => {
  const o = new THREE.Group(),
    b = new Builder();
  b.add(new THREE.IcosahedronGeometry(0.15, 1), 0, 0.17, 0, BONE).box(0.15, 0.1, 0.12, 0, 0.06, 0.1, BONE);
  for (const s of [-1, 1]) b.add(new THREE.OctahedronGeometry(0.042), s * 0.058, 0.145, 0.125, 0x0c0806);
  layBones(o, [[0, 0, 0, 0]], () => b.build(o));
  o.position.set(mid(x) + 0.6, 0, mid(z) + 0.6);
  scene.add(o);
  return o;
});

export function resetHaunt() {
  marks ??= WORDS.map(mark);
  marks.forEach((m) => (m.visible = false));
  marks.sort(() => Math.random() - 0.5);
  H0.free = WALLS.slice().sort(() => Math.random() - 0.5);
  Object.assign(H0, { ghost: null, shadow: null, frights: 0, rooms: {}, here: null, marks: 0 });
  watchers.forEach((w) => (w.rotation.y = rnd(6)));
  lamps.forEach((l) => (l.out = 0));
}

/* ---------- Small and big things for dread.js. Each returns false if it does not fit this moment. ---------- */
const doorNear = (open, a, b) =>
  pickOne(doors.filter((d) => !d.lock && d.open === open && dist(d, P) > a && dist(d, P) < b && !seen(d)));
export const HAUNT_SMALL = {
  doorShuts() {
    const d = doorNear(true, 2.5, 14);
    if (!d || !shutDoor(d, 9, P, M)) return false;
    real.slam({ x: d.x, y: 1.2, z: d.z });
    caption('A door slams', d, true);
  },
  doorOpens() {
    const d = doorNear(false, 4, 14);
    if (!d) return false;
    openDoor(d, { x: d.x + rnd(-1, 1), z: d.z + rnd(-1, 1) }, 0.7);
    real.doorOpen({ x: d.x, y: 1.2, z: d.z }, false);
    caption('A door creaks open', d, true);
  },
  lampDies() {
    const near = lamps.filter((l) => !(l.out > G.time) && dist(l, P) < 9).sort((a, b) => dist(a, P) - dist(b, P))[0];
    if (!near) return false;
    near.out = G.time + rnd(25, 60);
    sfx.snuff({ x: near.x, y: near.y, z: near.z });
    caption('A flame goes out', near, true);
  },
  falling() {
    // a stone drops from the ceiling. The noise is real, and it is not only you who hears it
    const p = ahead(3.5, 9, 2.6);
    if (!p) return false;
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.075, 0), new THREE.MeshLambertMaterial({ color: 0x8f8576 }));
    m.position.set(p.x + rnd(-0.6, 0.6), 2.85, p.z + rnd(-0.6, 0.6));
    scene.add(m);
    G.stones.push({ m, v: V(rnd(-0.5, 0.5), 0, rnd(-0.5, 0.5)), age: 0, hits: 0, soft: true });
  },
};
export const HAUNT_BIG = {
  figure() {
    if (P.hidden || H0.ghost) return false;
    const p = ahead(8.5, 18, 0.55);
    if (!p) return false;
    // now and then it is the shape of the Listener, when the real one is far away
    const wrong = Math.random() < 0.4 && dist(M, P) > 16 && !seen(M);
    H0.ghost = { ...p, wrong, t: 0, looked: 0 };
    G.silence = 5;
  },
  shadow() {
    // a shadow crosses the wall in front of you, and nothing makes it
    if (!P.torch || P.hidden || H0.shadow || dist(M, P) < 12) return false;
    H0.shadow = { t: 0, side: pickOne([-1, 1]), yaw: P.yaw };
    G.silence = 4;
  },
};
/* A real fright, at most twice in a game, and only when the fear has been building for a while */
export function behindTheDoor(d, tension) {
  if (H0.frights > 1 || G.time < 100 || tension < 0.3 || M.state === 'asleep' || dist(M, P) < 15 || Math.random() > 0.22)
    return false;
  H0.frights++;
  const x = d.axis === 'x' ? Math.sign(d.x - P.x) : 0,
    z = d.axis === 'x' ? 0 : Math.sign(d.z - P.z);
  H0.ghost = { x: d.x + x * 1.5, z: d.z + z * 1.5, wrong: true, fright: true, t: 0, looked: 0 };
  sfx.roar({ x: d.x + x, y: 1.6, z: d.z + z }, 2.4);
  sfx.sting();
  caption('It roars', d, true);
  if (!calm) G.shake = 0.07;
  G.silence = 7;
  return true;
}
function gone(g) {
  H0.ghost = null;
  if (g.fright || Math.random() < 0.6) {
    G.gutter = 1.4;
    sfx.snuff();
  }
}
export function hauntTick(dt) {
  const g = H0.ghost;
  if (g) {
    g.t += dt;
    if (facing(g) < 0.4) g.looked += dt;
    const near = dist(g, P);
    if (g.fright ? g.t > 0.75 : g.t > 9 || g.looked > 1.5 || near < 6.5 || !clearLine(P.x, P.z, g.x, g.z, tall)) gone(g);
  }
  if (H0.shadow && (H0.shadow.t += dt) > 1.7) H0.shadow = null;
  // rooms change while you are away
  const here = roomAt(cell(P.x), cell(P.z));
  if (here !== H0.here) {
    if (H0.here) H0.rooms[H0.here] = G.time;
    H0.here = here;
    if (here && H0.rooms[here] && G.time - H0.rooms[here] > 25 && here !== 'chapel') {
      for (const l of lamps) if (roomAt(cell(l.x), cell(l.z)) === here && Math.random() < 0.4) l.out = G.time + rnd(40, 90);
    }
  }
  if (G.time > 60 && H0.marks < marks.length && Math.floor(G.time / 24) > H0.marks) {
    const k = H0.free.findIndex(([x, z]) => dist({ x: mid(x), z: mid(z) }, P) > 5 && !clearLine(P.x, P.z, mid(x), mid(z), tall));
    if (k >= 0) {
      const m = marks[H0.marks++];
      placeMark(m, H0.free.splice(k, 1)[0]);
      m.visible = true;
    }
  }
  for (const w of watchers) {
    const p = w.position;
    if (dist(p, P) < 14 && !seen(p)) w.rotation.y = Math.atan2(P.x - p.x, P.z - p.z);
  }
}
/* ---------- view.js calls this after it has placed the real monster ---------- */
let hollow = false;
function onlyShadow(on) {
  if (on === hollow) return;
  hollow = on;
  beast.traverse((o) => {
    if (o.isMesh && !o.material.isMeshBasicMaterial) o.material.colorWrite = o.material.depthWrite = !on;
  });
}
export function drawHaunt(t, playing) {
  const g = playing && H0.ghost,
    s = playing && !g && H0.shadow;
  figure.visible = !!g && !g.wrong;
  onlyShadow(!!s);
  if (figure.visible) {
    figure.position.set(g.x, 0, g.z);
    figure.rotation.y = Math.atan2(P.x - g.x, P.z - g.z);
  } else if (g) {
    beast.visible = true;
    beast.position.set(g.x, 0, g.z);
    beast.rotation.y = Math.atan2(P.x - g.x, P.z - g.z);
    poseBeast(0, g.fright ? 'chase' : 'idle', t, 0);
    openEyes(g.fright ? 1 : clamp(g.looked * 2 - 1.4, 0, 1), g.fright ? 1 : 0);
  } else if (s) {
    const k = s.t / 1.7,
      f = 1.7,
      u = (k * 2 - 1) * 2.6 * s.side,
      c = Math.cos(s.yaw),
      n = Math.sin(s.yaw);
    beast.visible = true;
    beast.position.set(P.x - n * f + c * u, 0, P.z - c * f - n * u);
    beast.rotation.y = s.yaw + (Math.PI / 2) * s.side;
    poseBeast(2, 'roam', t, t * 6);
    openEyes(0);
  }
}
