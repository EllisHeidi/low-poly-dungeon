// Builds the dungeon itself: walls, floors, arches and everything that never moves.
import * as THREE from './three.js';
import { rnd, pickOne, clamp } from './util.js';
import { S, W, H, LOW, HIGH, I, ROOMS, open, ceil, inside, mid, block, DIRS } from './map.js';
import { scene, V, Builder, glowMat, makeFlame, makeGlow, STONE, COLD, FLOOR, COLDFLOOR, WOOD, IRON, BONE } from './world.js';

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
  // big rough blocks in uneven rows. Every wall uses the same rows, so they line up round corners
  const rows =
    y0 === 0
      ? y1 === LOW
        ? [0.86, 0.66, 0.8, 0.68]
        : [0.98, 0.74, 0.92, 0.7, 0.88, 0.78]
      : [y1 - y0 > 1.4 ? 1.1 : y1 - y0, y1 - y0 > 1.4 ? y1 - y0 - 1.1 : 0];
  let y = y0;
  rows.forEach((rh, r) => {
    if (rh <= 0) return;
    const split = [0, rnd(-0.25, 0.25), rnd(-0.55, -0.2), rnd(0.2, 0.55)][(Math.random() * 4) | 0],
      ends = r % 3 === 1 ? [-1, rnd(-0.42, -0.25), rnd(0.25, 0.42), 1] : [-1, split, 1];
    for (let k = 0; k + 1 < ends.length; k++) {
      const w = ends[k + 1] - ends[k],
        u = (ends[k] + ends[k + 1]) / 2,
        out = rnd(-0.02, 0.08);
      B.stone(
        w - 0.035,
        rh - 0.035,
        0.3,
        px + tx * u - dx * (out - 0.12),
        y + rh / 2,
        pz + tz * u - dz * (out - 0.12),
        pickOne(stones),
        {
          ry,
          wob: 0.012,
          shade: 0.2,
        },
      );
    }
    y += rh;
  });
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
    // big flagstones, some a little higher than others
    const flags = inRoom(x, z) ? FLOOR : COLDFLOOR,
      cut = rnd(-0.3, 0.3);
    for (const [w0, w1] of [
      [-1, cut],
      [cut, 1],
    ]) {
      const split = rnd(-0.5, 0.5);
      for (const [from, to] of Math.random() < 0.75
        ? [
            [-1, split],
            [split, 1],
          ]
        : [[-1, 1]])
        B.stone(
          to - from - 0.045,
          w1 - w0 - 0.045,
          0.14,
          mid(x) + (from + to) / 2,
          -0.07 + rnd(-0.02, 0.018),
          mid(z) + (w0 + w1) / 2,
          pickOne(flags),
          { rx: -Math.PI / 2, wob: 0.012, shade: 0.2 },
        );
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
  const put = (u, y, w, h, d, rz = 0) =>
    B.stone(w, h, d, X + c * u, y, Z - s * u, pickOne(STONE), { ry, rz, wob: 0.012, trim: 0.045 });
  for (const side of [-1, 1])
    for (let k = 0; k < 5; k++) put(side * (0.95 + (k % 2) * 0.05), 0.17 + k * 0.345, 0.38 + (k % 2) * 0.08, 0.335, 0.62);
  for (let k = 0; k < 9; k++) {
    const a = (k / 8) * Math.PI;
    put(Math.cos(a) * 1, 1.72 + Math.sin(a) * 1, 0.335, 0.44, 0.62 + (k % 2) * 0.06, a - Math.PI / 2);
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
const PLANK = [0x86582e, 0x744a26, 0x906236, 0x684222];
const barrel = (x, z, lit) => {
  const X = mid(x),
    Z = mid(z);
  block(x, z, 0.42, 0.42);
  for (let k = 0; k < 10; k++) {
    // staves that bulge in the middle
    const a = (k / 10) * Math.PI * 2,
      c = pickOne(PLANK);
    for (const [y, r, tilt] of [
      [0.2, 0.37, 0.17],
      [0.5, 0.405, 0],
      [0.8, 0.37, -0.17],
    ])
      B.box(0.25, 0.32, 0.05, X + Math.sin(a) * r, y, Z + Math.cos(a) * r, c, { ry: a, rx: tilt, shade: 0.05 });
  }
  B.cyl(0.35, 0.35, 0.04, 10, X, 0.9, Z, 0x5c3318);
  for (const [y, r] of [
    [0.13, 0.385],
    [0.36, 0.435],
    [0.64, 0.435],
    [0.87, 0.385],
  ])
    B.cyl(r, r, 0.065, 10, X, y, Z, IRON, { ry: Math.PI / 10 });
  if (lit) lantern(X, Z, 0.93);
};
const crate = (x, z, two, lit) => {
  const X = mid(x),
    Z = mid(z);
  block(x, z, 0.48, 0.48, two);
  for (let k = 0; k < (two ? 2 : 1); k++) {
    const s = k ? 0.7 : 0.9,
      y = k ? 1.25 : 0.45,
      ry = rnd(-0.3, 0.3),
      c = Math.cos(ry),
      n = Math.sin(ry);
    B.box(s - 0.08, s - 0.02, s - 0.08, X, y, Z, 0x5a3417, { ry });
    for (const e of [-1, 1]) {
      B.box(s + 0.02, 0.1, s + 0.02, X, y + e * (s / 2 - 0.05), Z, 0x8a5426, { ry, wob: 0.006 });
      for (const f of [-1, 1])
        B.box(0.1, s, 0.1, X + (c * e + n * f) * (s / 2 - 0.04), y, Z + (c * f - n * e) * (s / 2 - 0.04), 0x7a4820, {
          ry,
          wob: 0.006,
        });
      // a slanted board on each side
      const L = (s - 0.2) * 1.36;
      B.box(L, 0.1, 0.03, X + n * e * (s / 2 - 0.03), y, Z + c * e * (s / 2 - 0.03), 0x8f5a2b, { ry, rz: 0.78 });
      B.box(L, 0.1, 0.03, X + c * e * (s / 2 - 0.03), y, Z - n * e * (s / 2 - 0.03), 0x8f5a2b, {
        ry: ry + Math.PI / 2,
        rz: 0.78,
      });
    }
  }
  if (lit) lantern(X, Z, 0.9);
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
  f.scale.multiplyScalar(1.35);
  scene.add(f);
  flames.push(f);
  glows.push(makeGlow(X - dx * 0.05, 1.98, Z - dz * 0.05, 2.1, 0.8));
  lamps.push({ x: X - dx * 0.35, y: 1.95, z: Z - dz * 0.35, power: 4 });
};
// everything that glows round a flame, so view.js can make it flicker
export const glows = [];
function lantern(X, Z, y) {
  B.cyl(0.13, 0.15, 0.05, 6, X, y + 0.025, Z, 0x8a5a22).cyl(0.12, 0.12, 0.03, 6, X, y + 0.33, Z, 0x8a5a22);
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    B.box(0.018, 0.3, 0.018, X + Math.sin(a) * 0.115, y + 0.18, Z + Math.cos(a) * 0.115, 0x6d4519, { ry: a });
  }
  B.add(new THREE.ConeGeometry(0.17, 0.12, 6), X, y + 0.4, Z, 0x9a6828);
  B.add(new THREE.TorusGeometry(0.045, 0.01, 4, 8), X, y + 0.49, Z, 0x6d4519);
  const f = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.2, 5), glowMat(0xffd27a));
  f.position.set(X, y + 0.15, Z);
  scene.add(f);
  flames.push(f);
  glows.push(makeGlow(X, y + 0.18, Z, 1.3, 0.75));
  lamps.push({ x: X, y: y + 0.75, z: Z, power: 2.8 });
}
// A torn red banner with a sword on it. (dx, dz) points at the wall it hangs on
const banner = (x, z, dx, dz, top = 2.62, k = 1) => {
  const X = mid(x) + dx * 0.74,
    Z = mid(z) + dz * 0.74,
    ry = Math.atan2(-dx, -dz),
    c = Math.cos(ry),
    n = Math.sin(ry);
  const at = (u, y, out) => [X + c * u * k + n * out, top - y * k, Z - n * u * k + c * out];
  const cloth = (pts, color, out) => {
    const g = new THREE.ShapeGeometry(new THREE.Shape(pts.map(([u, y]) => new THREE.Vector2(u * k, -y * k))));
    g.rotateX(-0.03);
    B.add(g, X + n * out, top, Z + c * out, color, { ry, shade: 0 });
  };
  const hem = [
    [-0.42, 0],
    [0.42, 0],
    [0.42, 1.12],
    [0.27, 0.98],
    [0.2, 1.22],
    [0.02, 1.5],
    [-0.12, 1.2],
    [-0.27, 1.02],
    [-0.42, 1.2],
  ].reverse();
  cloth(hem, 0xa8602a, 0);
  cloth(
    hem.map(([u, y]) => [u * 0.82, y < 0.1 ? 0.06 : y - 0.13]),
    0x7d2a1e,
    0.012,
  );
  const part = (w, h, u, y, color, rz = 0) =>
    B.box(w * k, h * k, 0.015, ...at(u, y, 0.024 + y * 0.03 * k), color, { ry, rz, shade: 0.04 });
  const bone = 0xe0b98a;
  part(0.075, 0.52, 0, 0.66, bone);
  part(0.053, 0.053, 0, 0.92, bone, 0.785);
  part(0.3, 0.05, 0, 0.4, bone);
  part(0.04, 0.16, 0, 0.3, 0xb98a5c);
  part(0.07, 0.07, 0, 0.21, bone, 0.785);
  B.cyl(0.03, 0.03, 1.08 * k, 6, ...at(0, -0.02, 0.01), 0x4a2c16, { ry, rz: Math.PI / 2 });
  for (const u of [-0.53, 0.53]) B.box(0.09 * k, 0.12 * k, 0.1 * k, ...at(u, -0.02, 0.01), 0xb06a2a, { ry });
};
// A chain hanging in a curve between two points
const swag = (x0, z0, x1, z1, y, drop) => {
  const L = Math.hypot(x1 - x0, z1 - z0),
    n = Math.ceil((L + drop) / 0.13),
    ry = Math.atan2(-(z1 - z0), x1 - x0);
  for (let k = 0; k <= n; k++) {
    const t = k / n,
      sag = 4 * drop * t * (1 - t),
      slope = Math.atan2(-4 * drop * (1 - 2 * t), L);
    B.box(0.17, k % 2 ? 0.075 : 0.025, k % 2 ? 0.025 : 0.075, x0 + (x1 - x0) * t, y - sag, z0 + (z1 - z0) * t, 0x3b332f, {
      ry,
      rz: slope,
    });
  }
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
  glows.push(makeGlow(X, y + 0.32, Z, 1.2, 0.6));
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
].forEach((p, i) => barrel(...p, i === 0 || i === 2));
crate(22, 1, true);
crate(18, 6, false, true);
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
wallTorch(16, 12, 1, 0);
wallTorch(10, 14, 0, 1);
wallTorch(5, 1, 0, -1);
wallTorch(18, 16, -1, 0);
banner(4, 15, 0, -1);
banner(1, 17, -1, 0);
banner(4, 1, 0, -1);
banner(20, 1, 0, -1);
banner(23, 16, 1, 0);
banner(23, 18, 1, 0);
for (const x of [11, 13]) banner(x, 8, 0, -1, 4.3, 1.45);
banner(9, 11 - 1, -1, 0, 4.3, 1.45);
banner(14, 14, 0, 1, 4.3, 1.45);
swag(2.2, 30.4, 7, 30.6, 2.95, 0.55);
swag(7, 30.6, 11.8, 30.4, 2.95, 0.5);
swag(18.4, 17.6, 25, 17.2, 4.7, 0.9);
swag(25, 17.2, 33.6, 17.8, 4.7, 1.1);
swag(36.4, 31, 42, 30.5, 2.95, 0.5);
swag(2.4, 7, 8, 2.4, 2.95, 0.5);
// broken stones along the foot of the walls
for (const n in ROOMS) {
  const [x0, z0, x1, z1] = ROOMS[n].r;
  for (let k = 0; k < 16; k++) {
    const along = Math.random() < 0.5,
      x = along ? rnd(x0 * S + 0.4, (x1 + 1) * S - 0.4) : pickOne([x0 * S + rnd(0.25, 0.5), (x1 + 1) * S - rnd(0.25, 0.5)]),
      z = along ? pickOne([z0 * S + rnd(0.25, 0.5), (z1 + 1) * S - rnd(0.25, 0.5)]) : rnd(z0 * S + 0.4, (z1 + 1) * S - 0.4),
      r = rnd(0.06, 0.24);
    B.add(new THREE.IcosahedronGeometry(r, 0), x, r * 0.45, z, pickOne(STONE), { ry: rnd(6), rx: rnd(1), wob: r * 0.2 });
  }
}
// puddles that catch the light
const wet = new THREE.MeshPhongMaterial({ color: 0x0b1420, specular: 0xb9c8e8, shininess: 45, transparent: true, opacity: 0.72 });
for (const [x, z, r] of [
  [3, 13, 0.7],
  [3, 10, 0.5],
  [9, 17, 0.8],
  [14, 17, 0.6],
  [12, 11, 1.1],
  [14, 12, 0.7],
  [12, 6, 0.6],
  [9, 4, 0.7],
  [21, 9, 0.6],
  [21, 13, 0.8],
  [20, 17, 0.8],
  [5, 5, 0.6],
  [4, 18, 0.55],
  [20, 4, 0.6],
]) {
  const shape = new THREE.Shape();
  for (let k = 0; k < 11; k++) {
    const a = (k / 11) * Math.PI * 2,
      d = r * rnd(0.65, 1.1);
    shape[k ? 'lineTo' : 'moveTo'](Math.cos(a) * d, Math.sin(a) * d * 0.7);
  }
  const m = new THREE.Mesh(new THREE.ShapeGeometry(shape), wet);
  m.rotation.set(-Math.PI / 2, 0, rnd(6));
  m.position.set(mid(x) + rnd(-0.2, 0.2), 0.034, mid(z) + rnd(-0.2, 0.2));
  m.receiveShadow = true;
  scene.add(m);
}
// way out behind the gate
for (let k = 0; k < 4; k++)
  B.box(0.5, 0.22 * (k + 1), 1.9, mid(24) + 0.9 + k * 0.5, 0.11 * (k + 1), mid(17), 0x71819a, { wob: 0.01 });
B.build(scene);
export const dawn = new THREE.Mesh(new THREE.PlaneGeometry(1.95, 2.2), glowMat(0x9cc4ea));
dawn.material.fog = false;
dawn.position.set(mid(25) + 0.82, 1.95, mid(17));
dawn.rotation.y = -Math.PI / 2;
scene.add(dawn);
// moonlight shaft in the hall
export const shaft = new THREE.Mesh(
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
export const grate = new THREE.Mesh(new THREE.PlaneGeometry(4, 2), glowMat(0x5c7ea8));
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
// blue beams that fall through cracks in the corridor ceilings, and dust that drifts in them
export const beams = new THREE.Group();
scene.add(beams);
{
  const look = new THREE.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  });
  const beam = (x, z, y, r, lean, strength) => {
    const g = new THREE.CylinderGeometry(r * 0.45, r, y, 7, 5, true).toNonIndexed(),
      p = g.attributes.position,
      c = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const h = clamp(p.getY(i) / y + 0.5, 0, 1),
        k = Math.pow(h, 1.3) * (h > 0.95 ? 0.35 : 1) * strength; // brightest near the top, gone at the floor
      c.set([k * 0.16, k * 0.5, k], i * 3);
      p.setX(i, p.getX(i) + (0.5 - p.getY(i) / y) * lean);
    }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    const m = new THREE.Mesh(g, look);
    m.position.set(x, y / 2, z);
    beams.add(m);
  };
  corridors.forEach((c, i) => {
    beam(c.x - 0.2, c.z - 0.1, LOW, 0.62, 0.45, 0.085);
    beam(c.x + 0.25, c.z + 0.2, LOW, 0.34, 0.45, i % 2 ? 0.13 : 0.1);
  });
  for (const [x, r, k] of [
    [25, 0.95, 0.075],
    [26.4, 0.7, 0.1],
    [27.3, 0.5, 0.085],
  ])
    beam(x, mid(11), HIGH, r, 0.9, k);
}
export const dust = (() => {
  const at = [];
  for (const c of [...corridors, { x: 26, z: mid(11) }, { x: 24, z: mid(12) }])
    for (let k = 0; k < 26; k++) at.push(c.x + rnd(-0.9, 0.9), rnd(0.2, 2.8), c.z + rnd(-0.9, 0.9));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  const m = new THREE.Points(
    g,
    new THREE.PointsMaterial({
      color: 0x9cc8ff,
      size: 0.013,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  scene.add(m);
  return m;
})();
