// Builds the dungeon itself: walls, floors, arches and everything that never moves.
import * as THREE from './three.js';
import { rnd, pickOne } from './util.js';
import { S, W, H, LOW, HIGH, I, ROOMS, open, ceil, inside, mid, block, DIRS } from './map.js';
import { scene, V, Builder, glowMat, makeFlame, STONE, COLD, FLOOR, COLDFLOOR, WOOD, IRON, BONE } from './world.js';

const B = new Builder();
// Middle of each corridor, where cold blue light shines
export const corridors = [
  [3, 9],
  [3, 12],
  [6, 11],
  [9, 17],
  [14, 17],
  [10, 4],
  [14, 4],
  [12, 6],
  [21, 9],
  [21, 12],
  [18.5, 11],
].map(([x, z]) => ({ x: mid(x), y: 2.3, z: mid(z) }));

function wallFace(x, z, dx, dz, y0, y1) {
  const px = mid(x) + (dx * S) / 2,
    pz = mid(z) + (dz * S) / 2,
    ry = Math.atan2(-dx, -dz),
    tx = dz,
    tz = -dx;
  const stones = ceil[I(x, z)] === LOW && !inRoom(x, z) ? COLD : STONE;
  B.box(S, y1 - y0, 0.1, px + dx * 0.07, (y0 + y1) / 2, pz + dz * 0.07, 0x1c1814, { ry });
  const rows = Math.round((y1 - y0) / 0.6),
    rh = (y1 - y0) / rows;
  for (let r = 0; r < rows; r++) {
    const cuts =
      r % 2
        ? [
            [-0.5, 1],
            [0.5, 1],
          ]
        : [
            [-0.75, 0.5],
            [0, 1],
            [0.75, 0.5],
          ];
    for (const [u, w] of cuts) {
      const out = rnd(-0.02, 0.06);
      B.stone(
        w - 0.02,
        rh - 0.02,
        0.24,
        px + tx * u - dx * (out - 0.1),
        y0 + rh * (r + 0.5),
        pz + tz * u - dz * (out - 0.1),
        pickOne(stones),
        { ry, wob: 0.014 },
      );
    }
  }
}
const inRoom = (x, z) => Object.values(ROOMS).some(({ r }) => x >= r[0] && x <= r[2] && z >= r[1] && z <= r[3]);
for (let z = 0; z < H; z++)
  for (let x = 0; x < W; x++) {
    const i = I(x, z);
    if (!open[i]) continue;
    const h = ceil[i];
    for (const [dx, dz] of DIRS) {
      const j = I(x + dx, z + dz);
      if (!inside(x + dx, z + dz)) continue;
      if (!open[j]) wallFace(x, z, dx, dz, 0, h);
      else if (ceil[j] < h) wallFace(x, z, dx, dz, ceil[j], h);
    }
    B.box(S, 0.05, S, mid(x), -0.09, mid(z), 0x14110e);
    // flagstones in two staggered rows
    const flags = inRoom(x, z) ? FLOOR : COLDFLOOR;
    for (const row of [-0.5, 0.5]) {
      const split = rnd(-0.45, 0.45);
      for (const [from, to] of [
        [-1, split],
        [split, 1],
      ])
        B.stone(to - from - 0.03, 0.97, 0.1, mid(x) + (from + to) / 2, -0.05 + rnd(-0.015, 0.012), mid(z) + row, pickOne(flags), {
          rx: -Math.PI / 2,
          wob: 0.01,
        });
    }
    if (!(h === HIGH && (x === 12 || x === 13) && z === 11))
      B.box(S, 0.2, S, mid(x), h + 0.1, mid(z), inRoom(x, z) ? 0x2c241b : 0x33415a);
  }
// Stone arches where corridors meet rooms: [x, z, direction towards the room]
[
  [3, 7, 0, -1],
  [3, 14, 0, 1],
  [4, 11, -1, 0],
  [8, 11, 1, 0],
  [6, 17, -1, 0],
  [17, 17, 1, 0],
  [7, 4, -1, 0],
  [17, 4, 1, 0],
  [12, 5, 0, -1],
  [12, 7, 0, 1],
  [21, 7, 0, -1],
  [21, 14, 0, 1],
  [17, 11, -1, 0],
  [20, 11, 1, 0],
].forEach(([x, z, dx, dz]) => {
  const X = mid(x) + dx * 0.86,
    Z = mid(z) + dz * 0.86,
    ry = Math.atan2(dx, dz),
    c = Math.cos(ry),
    s = Math.sin(ry);
  const put = (u, y, w, h, d, rz = 0) => B.stone(w, h, d, X + c * u, y, Z - s * u, pickOne(STONE), { ry, rz, wob: 0.012 });
  for (const side of [-1, 1]) for (let k = 0; k < 5; k++) put(side * (0.91 + (k % 2) * 0.02), 0.17 + k * 0.345, 0.3, 0.33, 0.5);
  for (let k = 0; k < 9; k++) {
    const a = (k / 8) * Math.PI;
    put(Math.cos(a) * 0.95, 1.72 + Math.sin(a) * 0.95, 0.3, 0.36, 0.52, a - Math.PI / 2);
  }
  // the wall behind the ring of stones: one outline that runs up, across, down and back under the curve
  const outline = [
    [1, 1.7],
    [1, LOW],
    [-1, LOW],
    [-1, 1.7],
  ];
  for (let k = 0; k <= 8; k++) outline.push([-0.86 * Math.cos((k / 8) * Math.PI), 1.7 + 0.86 * Math.sin((k / 8) * Math.PI)]);
  const shape = new THREE.Shape(outline.map(([u, y]) => new THREE.Vector2(u, y)));
  const g = new THREE.ExtrudeGeometry(shape, { depth: 0.36, bevelEnabled: false });
  g.translate(0, 0, -0.18);
  B.add(g, X, 0, Z, 0x4d4537, { ry });
});
// timber beams in the longer corridors
[
  [3, 10, 'z'],
  [11, 17, 'x'],
  [21, 10, 'z'],
  [12, 4, 'x'],
].forEach(([x, z, d]) => {
  const ry = d === 'x' ? Math.PI / 2 : 0,
    o = d === 'x' ? [0, 0.87] : [0.87, 0];
  for (const s of [-1, 1]) B.box(0.2, LOW, 0.24, mid(x) + o[0] * s, LOW / 2, mid(z) + o[1] * s, WOOD, { ry, wob: 0.02 });
  B.box(2, 0.26, 0.28, mid(x), LOW - 0.13, mid(z), WOOD, { ry, wob: 0.02 });
});
// heavy ceiling beams in the low rooms
for (const n of ['start', 'crypt', 'store', 'gate']) {
  const [x0, z0, x1, z1] = ROOMS[n].r;
  for (let z = z0 + 1; z <= z1; z += 2)
    B.box((x1 - x0 + 1) * S, 0.24, 0.3, ((x0 + x1 + 1) / 2) * S, LOW - 0.12, z * S, 0x43331f, { wob: 0.02 });
}
// props
const barrel = (x, z) => {
  const X = mid(x),
    Z = mid(z);
  block(x, z, 0.42, 0.42);
  B.cyl(0.4, 0.34, 0.45, 8, X, 0.72, Z, WOOD)
    .cyl(0.34, 0.4, 0.45, 8, X, 0.27, Z, WOOD)
    .cyl(0.415, 0.415, 0.07, 8, X, 0.5, Z, IRON)
    .cyl(0.375, 0.375, 0.05, 8, X, 0.9, Z, IRON);
};
const crate = (x, z, two) => {
  const X = mid(x),
    Z = mid(z);
  block(x, z, 0.48, 0.48, two);
  for (let k = 0; k < (two ? 2 : 1); k++) {
    const s = k ? 0.7 : 0.9,
      y = k ? 1.25 : 0.45,
      ry = rnd(-0.3, 0.3);
    B.box(s, s, s, X, y, Z, 0x4d3c27, { ry });
    for (const e of [-1, 1]) {
      B.box(s + 0.06, 0.1, s + 0.06, X, y + e * (s / 2 - 0.06), Z, 0x6b5334, { ry });
    }
  }
};
const pillar = (x, z) => {
  const X = mid(x),
    Z = mid(z);
  block(x, z, 0.5, 0.5, true);
  B.box(1.05, 0.35, 1.05, X, 0.17, Z, 0x5b5242);
  for (let k = 0; k < 6; k++) B.cyl(0.4, 0.43, 0.66, 8, X, 0.68 + k * 0.67, Z, pickOne(STONE), { wob: 0.02, ry: rnd(1) });
  B.box(1.1, 0.4, 1.1, X, 4.75, Z, 0x5b5242);
};
const coffin = (x, z, ajar) => {
  const X = mid(x),
    Z = mid(z);
  block(x, z, 0.55, 1);
  B.box(1, 0.6, 1.9, X, 0.3, Z, 0x5d5546, { wob: 0.02 })
    .box(1.12, 0.14, 2, X + (ajar ? 0.28 : 0), 0.68, Z, 0x786d58, { ry: ajar ? 0.2 : 0, wob: 0.02 })
    .box(0.16, 0.05, 1.1, X + (ajar ? 0.28 : 0), 0.77, Z, 0x4a4236, { ry: ajar ? 0.2 : 0 })
    .box(0.6, 0.05, 0.16, X + (ajar ? 0.28 : 0), 0.77, Z - 0.25, 0x4a4236, { ry: ajar ? 0.2 : 0 });
};
const skull = (X, Z, y = 0.1, ry = rnd(6)) => {
  const s = Math.sin(ry),
    c = Math.cos(ry),
    at = (u, v) => [X + s * v + c * u, Z + c * v - s * u];
  B.add(new THREE.IcosahedronGeometry(0.15, 1), X, y + 0.07, Z, BONE, { ry });
  const jaw = at(0, 0.1);
  B.box(0.15, 0.1, 0.12, jaw[0], y - 0.04, jaw[1], BONE, { ry });
  for (const u of [-0.058, 0.058]) {
    const e = at(u, 0.125);
    B.add(new THREE.OctahedronGeometry(0.042), e[0], y + 0.045, e[1], 0x0c0806, { ry });
  }
  const n = at(0, 0.155);
  B.box(0.022, 0.04, 0.02, n[0], y, n[1], 0x0c0806, { ry });
  for (let k = -2; k < 3; k++) {
    const t = at(k * 0.028, 0.158);
    B.box(0.022, 0.035, 0.015, t[0], y - 0.08, t[1], BONE, { ry });
  }
};
const bone = (X, Z, len, ry, y = 0.035) => {
  B.cyl(0.018, 0.018, len, 5, X, y, Z, BONE, { rz: Math.PI / 2, ry });
  for (const e of [-1, 1])
    for (const w of [-0.02, 0.02])
      B.add(
        new THREE.OctahedronGeometry(0.032),
        X + (Math.cos(ry) * e * len) / 2 + Math.sin(ry) * w,
        y,
        Z - (Math.sin(ry) * e * len) / 2 + Math.cos(ry) * w,
        BONE,
      );
};
const bones = (X, Z, n = 3) => {
  skull(X, Z, 0.1, rnd(-0.6, 0.6));
  bone(X + 0.42, Z + 0.05, 0.42, -0.25);
  bone(X + 0.45, Z + 0.02, 0.36, 0.7, 0.07);
  for (let k = 0; k < n; k++) bone(X + rnd(-0.6, -0.2), Z + rnd(-0.3, 0.4), rnd(0.25, 0.4), rnd(6));
};
const blood = (x0, z0, x1, z1) => {
  for (let k = 0; k <= 34; k++) {
    const t = k / 34,
      r = rnd(0.1, 0.22) * (k < 3 ? 1.4 : 1);
    B.cyl(r, r, 0.004, 7, x0 + (x1 - x0) * t + rnd(-0.09, 0.09), 0.018 + k * 0.0003, z0 + (z1 - z0) * t, 0x2c0705, {
      ry: rnd(3),
      wob: 0.0,
      shade: 0.05,
    });
  }
};
export const flames = [],
  lamps = []; // lamps: where warm light can shine from
const wallTorch = (x, z, dx, dz) => {
  const X = mid(x) + dx * 0.78,
    Z = mid(z) + dz * 0.78;
  B.box(0.1, 0.22, 0.1, X + dx * 0.1, 1.55, Z + dz * 0.1, IRON)
    .cyl(0.03, 0.022, 0.4, 6, X, 1.6, Z, WOOD, { rx: dz * -0.25, rz: dx * 0.25 })
    .cyl(0.06, 0.04, 0.1, 6, X - dx * 0.04, 1.8, Z - dz * 0.04, IRON);
  const f = makeFlame(1.15);
  f.position.set(X - dx * 0.05, 1.85, Z - dz * 0.05);
  scene.add(f);
  flames.push(f);
  lamps.push({ x: X - dx * 0.35, y: 1.95, z: Z - dz * 0.35, power: 4 });
};
const candle = (X, Z, y, h) => {
  B.cyl(0.045, 0.055, h, 6, X, y + h / 2, Z, 0xd9cba8);
  const f = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.11, 5), glowMat(0xffc46b));
  f.position.set(X, y + h + 0.06, Z);
  scene.add(f);
  flames.push(f);
};
const candles = (X, Z, y = 0) => {
  lamps.push({ x: X, y: y + 0.75, z: Z, power: 2.6 });
  for (let k = 0; k < 5; k++) candle(X + Math.cos(k * 1.3) * 0.2, Z + Math.sin(k * 1.3) * 0.2, y, rnd(0.1, 0.32));
};
const chain = (X, Z, top, n) => {
  for (let k = 0; k < n; k++) B.box(0.05, 0.14, 0.02, X, top - 0.07 - k * 0.12, Z, 0x3a3533, { ry: k % 2 ? Math.PI / 2 : 0 });
  return top - n * 0.12;
};
const web = (X, Z, y, ry) => {
  const g = new THREE.BufferGeometry().setFromPoints([
    V(0, 0, 0),
    V(0.8, 0, 0),
    V(0.35, -0.35, 0),
    V(0, 0, 0),
    V(0.35, -0.35, 0),
    V(0, -0.8, 0),
  ]);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: 0x9a9aa8, transparent: true, opacity: 0.22, side: 2 }));
  m.position.set(X, y, Z);
  m.rotation.y = ry;
  scene.add(m);
};

[
  [11, 9],
  [14, 9],
  [11, 13],
  [14, 13],
].forEach((p) => pillar(...p));
[
  [1, 19],
  [18, 15],
  [19, 15],
  [23, 1],
  [19, 6],
].forEach((p) => barrel(...p));
crate(22, 1, true);
crate(18, 6);
crate(23, 6);
crate(23, 15, true);
coffin(1, 3, true);
coffin(1, 5);
coffin(5, 6, true);
bones(mid(4), mid(2));
bones(mid(16), mid(8));
bones(mid(3) - 0.2, mid(9) - 0.5, 2);
bones(mid(21), mid(9), 2);
bones(mid(3) + 0.9, mid(16) + 0.2, 1);
blood(mid(3) + 0.1, mid(15) + 0.9, mid(3) - 0.1, mid(12));
blood(mid(13), mid(10), mid(12), mid(6));
skull(mid(1) - 0.2, mid(5) - 0.3, 0.86, 0.8);
skull(mid(9), mid(17) + 0.7);
skull(mid(9) + 0.25, mid(17) + 0.75);
candles(mid(1), mid(5) + 0.4, 0.75);
candles(mid(1) - 0.4, mid(17) - 0.3);
candles(mid(16) + 0.4, mid(9) + 0.6);
candles(mid(23) + 0.4, mid(4) + 0.7);
for (const [x, z, n] of [
  [10, 12, 14],
  [13, 8, 18],
  [15, 11, 12],
  [12, 13, 20],
]) {
  const e = chain(mid(x) + 0.4, mid(z) + 0.3, HIGH, n);
  B.add(new THREE.TorusGeometry(0.12, 0.03, 4, 7), mid(x) + 0.4, e - 0.1, mid(z) + 0.3, 0x3a3533);
}
{
  // hanging cage in the hall
  const X = mid(15) + 0.1,
    Z = mid(10) - 0.4,
    e = chain(X, Z, HIGH, 9);
  B.cyl(0.1, 0.5, 0.25, 8, X, e - 0.12, Z, IRON).cyl(0.5, 0.5, 0.08, 8, X, e - 1.5, Z, IRON);
  for (let k = 0; k < 8; k++)
    B.cyl(0.014, 0.014, 1.3, 4, X + Math.cos(k * 0.785) * 0.46, e - 0.85, Z + Math.sin(k * 0.785) * 0.46, IRON);
  skull(X, Z, e - 1.35, 0.5);
}
{
  // straw bed, weapon rack, scattered planks
  const X = mid(1),
    Z = mid(16);
  block(1, 16, 0.55, 0.9);
  B.box(1, 0.25, 1.8, X - 0.2, 0.13, Z, WOOD).box(0.9, 0.14, 1.7, X - 0.2, 0.32, Z, 0xa08a4a, { wob: 0.05 });
  const x = mid(20),
    z = mid(1) - 0.8;
  B.box(1.6, 0.1, 0.12, x, 1.5, z, WOOD).box(1.6, 0.1, 0.12, x, 0.6, z, WOOD);
  for (let k = 0; k < 4; k++) {
    const a = x - 0.6 + k * 0.4;
    B.box(0.05, 1.5, 0.05, a, 0.95, z + 0.1, 0x7a5533, { rz: 0.06 });
    B.add(new THREE.ConeGeometry(0.09, 0.32, 4), a - 0.05, 1.85, z + 0.1, 0x8d8d99);
  }
  for (let k = 0; k < 7; k++) {
    const c = pickOne([
      [14, 17],
      [8, 4],
      [21, 12],
      [15, 12],
      [20, 18],
    ]);
    B.box(rnd(0.6, 1.2), 0.05, 0.14, mid(c[0]) + rnd(-0.6, 0.6), 0.05, mid(c[1]) + rnd(-0.6, 0.6), 0x4a3a26, { ry: rnd(6) });
  }
}
[
  [1, 1, Math.PI / -2],
  [23, 1, Math.PI],
  [18, 19, 0],
  [9, 14, 0],
].forEach(([x, z, r]) =>
  web(mid(x) + (x < 4 || x === 18 || x === 9 ? -0.88 : 0.88), mid(z) + (z < 4 ? -0.85 : 0.85), LOW - 0.02, r),
);
wallTorch(5, 15, 0, -1);
wallTorch(14, 8, 0, -1);
wallTorch(18, 5, -1, 0);
wallTorch(22, 19, 0, 1);
// way out behind the gate
for (let k = 0; k < 4; k++)
  B.box(0.5, 0.22 * (k + 1), 1.9, mid(24) + 0.9 + k * 0.5, 0.11 * (k + 1), mid(17), 0x71819a, { wob: 0.01 });
B.build(scene);
const dawn = new THREE.Mesh(new THREE.PlaneGeometry(1.95, 2.2), glowMat(0x9cc4ea));
dawn.material.fog = false;
dawn.position.set(mid(25) + 0.82, 1.95, mid(17));
dawn.rotation.y = -Math.PI / 2;
scene.add(dawn);
// moonlight shaft in the hall
const shaft = new THREE.Mesh(
  new THREE.CylinderGeometry(1.1, 2, 5.2, 10, 1, true),
  new THREE.MeshBasicMaterial({
    color: 0x7fa8d8,
    transparent: true,
    opacity: 0.05,
    side: 2,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  }),
);
shaft.position.set(26, 2.6, mid(11));
scene.add(shaft);
const grate = new THREE.Mesh(new THREE.PlaneGeometry(4, 2), glowMat(0x5c7ea8));
grate.position.set(26, HIGH + 0.6, mid(11));
grate.rotation.x = Math.PI / 2;
scene.add(grate);
{
  const g = new Builder();
  for (let k = 0; k < 7; k++) g.box(0.07, 0.07, 2, 24.3 + k * 0.57, HIGH + 0.05, mid(11), 0x15151a);
  const o = new THREE.Group();
  g.build(o);
  scene.add(o);
}
