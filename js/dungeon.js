// Builds the dungeon itself: walls, floors, arches and everything that never moves.
import * as THREE from './three.js';
import { rnd, pickOne, clamp } from './util.js';
import { POLY, looks } from './look.js';
import { trail } from './blood.js';
import { rayLook, nightSky, pool } from './rays.js';
import { place, hangTorch, layBones, strew } from './props.js';
import { S, W, H, LOW, HIGH, I, ROOMS, open, ceil, inside, mid, block, DIRS, roomAt, water } from './map.js';
import {
  scene,
  V,
  Builder,
  glowMat,
  makeFlame,
  makeGlow,
  STONE,
  COLD,
  LOOKS,
  FLOOR,
  COLDFLOOR,
  WOOD,
  IRON,
  BONE,
} from './world.js';

const B = new Builder();
// Middle of each corridor, where cold blue light shines
export const corridors = [
  [15, 23],
  [15, 25],
  [9, 28],
  [11, 29],
  [5, 24],
  [4, 22],
  [10, 17],
  [2, 11],
  [2, 9],
  [4, 7],
  [6, 5],
  [9, 4],
  [12, 4],
  [13, 12],
  [18, 9],
  [18, 12],
  [16, 8],
  [20, 18],
  [23, 18],
  [26, 18],
  [22, 20],
  [24, 16],
  [28, 21],
  [28, 25],
  [26, 29],
  [21, 29],
  [17, 24],
  [3, 16],
  [6, 18],
].map(([x, z]) => ({ x: mid(x), y: 2.3, z: mid(z), color: water[I(x, z)] ? 0x35c6c0 : 0x3f9dff }));
const styleAt = (x, z) => {
  const n = roomAt(x, z);
  return water[I(x, z)] ? 'wet' : n ? (ROOMS[n].look ?? 'room') : 'cold';
};

function wallFace(x, z, dx, dz, y0, y1) {
  const px = mid(x) + (dx * S) / 2,
    pz = mid(z) + (dz * S) / 2,
    ry = Math.atan2(-dx, -dz),
    tx = dz,
    tz = -dx;
  const style = styleAt(x, z),
    stones = style === 'cold' ? COLD : (LOOKS[style] ?? STONE);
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
const inRoom = (x, z) => !!roomAt(x, z);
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
    const style = styleAt(x, z),
      flags = style === 'cold' ? COLDFLOOR : (LOOKS[style] ?? FLOOR),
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
    if (!(h === HIGH && x > 13 && x < 17 && z === 17))
      B.box(S, 0.2, S, mid(x), h + 0.1, mid(z), inRoom(x, z) ? 0x2c241b : 0x33415a);
  }
// Stone arches where corridors meet rooms: [x, z, direction towards the room]
[
  [15, 26, 0, 1],
  [12, 29, 1, 0],
  [18, 29, -1, 0],
  [15, 21, 0, -1],
  [9, 27, 0, -1],
  [6, 24, 1, 0],
  [4, 21, 0, -1],
  [2, 13, 0, 1],
  [9, 17, -1, 0],
  [11, 17, 1, 0],
  [13, 14, 0, 1],
  [18, 14, 0, 1],
  [19, 18, -1, 0],
  [13, 11, 0, -1],
  [15, 8, -1, 0],
  [14, 4, 1, 0],
  [18, 7, 0, -1],
  [20, 10, 1, 0],
  [24, 14, 0, -1],
  [22, 21, 0, 1],
  [18, 24, 1, 0],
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
  [15, 24, 'z'],
  [18, 10, 'z'],
  [10, 4, 'x'],
  [21, 18, 'x'],
  [26, 18, 'x'],
  [28, 23, 'z'],
  [23, 29, 'x'],
].forEach(([x, z, d]) => {
  const ry = d === 'x' ? Math.PI / 2 : 0,
    o = d === 'x' ? [0, 0.87] : [0.87, 0];
  for (const s of [-1, 1]) B.box(0.2, LOW, 0.24, mid(x) + o[0] * s, LOW / 2, mid(z) + o[1] * s, WOOD, { ry, wob: 0.02 });
  B.box(2, 0.26, 0.28, mid(x), LOW - 0.13, mid(z), WOOD, { ry, wob: 0.02 });
});
// heavy ceiling beams in the low rooms
for (const n of ['start', 'crypt', 'store', 'gate', 'prison', 'ritual', 'flood', 'chapel']) {
  const [x0, z0, x1, z1] = ROOMS[n].r;
  for (let z = z0 + 1; z <= z1; z += 2)
    B.box((x1 - x0 + 1) * S, 0.24, 0.3, ((x0 + x1 + 1) / 2) * S, LOW - 0.12, z * S, 0x43331f, { wob: 0.02 });
}
// props
const PLANK = [0x86582e, 0x744a26, 0x906236, 0x684222];
const barrels = [];
const barrel = (x, z, lit) => {
  const X = mid(x),
    Z = mid(z);
  block(x, z, 0.42, 0.42);
  if (!POLY) {
    barrels.push([X, Z]);
    if (lit) lantern(X, Z, 0.93);
    return;
  }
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
const skulls = []; // [x, height, z, turn]
const skull = (X, Z, y = 0.1, ry = rnd(6)) => skulls.push([X, y - 0.1, Z, ry]);
const plainSkull = (B, [X, low, Z, ry]) => {
  const y = low + 0.1;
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
const bonesLeft = []; // [x, z, length, turn, height]
const bone = (X, Z, len, ry, y = 0.035) => bonesLeft.push([X, Z, len, ry, y]);
const plainBone = (B, [X, Z, len, ry, y]) => {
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
  if (!POLY) return trail(x0, z0, x1, z1);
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
// everything that glows round a flame, so view.js can make it flicker
export const glows = [];
export const flames = [],
  lamps = []; // lamps: where warm light can shine from
// one light with its flames, so they can go out together
function lampGroup(lamp, fires, glow) {
  lamps.push(lamp);
  for (const o of [...fires, glow]) o.userData.lamp = lamp;
  flames.push(...fires);
  glows.push(glow);
}
// `lit` false: an old torch that burned out long ago
const wallTorch = (x, z, dx, dz, lit = true) => {
  const X = mid(x) + dx * (POLY ? 0.78 : 0.7),
    Z = mid(z) + dz * (POLY ? 0.78 : 0.7);
  hangTorch(scene, mid(x) + dx * 0.85, 1.52, mid(z) + dz * 0.85, Math.atan2(-dx, -dz), () =>
    new Builder()
      .box(0.1, 0.22, 0.1, X + dx * 0.1, 1.55, Z + dz * 0.1, IRON)
      .cyl(0.03, 0.022, 0.4, 6, X, 1.6, Z, WOOD, { rx: dz * -0.25, rz: dx * 0.25 })
      .cyl(0.06, 0.04, 0.1, 6, X - dx * 0.04, 1.8, Z - dz * 0.04, IRON)
      .build(scene),
  );
  if (!lit) return;
  const f = makeFlame(1.15);
  f.position.set(X - dx * 0.05, 1.85, Z - dz * 0.05);
  f.scale.multiplyScalar(1.35);
  scene.add(f);
  lampGroup(
    { x: X - dx * 0.35, y: 1.95, z: Z - dz * 0.35, power: 4 },
    [f],
    makeGlow(X - dx * 0.05, 1.98, Z - dz * 0.05, 2.1, 0.8),
  );
};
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
  lampGroup({ x: X, y: y + 0.75, z: Z, power: 2.8 }, [f], makeGlow(X, y + 0.18, Z, 1.3, 0.75));
}
// A torn red banner with a sword on it. (dx, dz) points at the wall it hangs on
const flags = [];
const banner = (x, z, dx, dz, top = 2.62, k = 1) => {
  const X = mid(x) + dx * 0.74,
    Z = mid(z) + dz * 0.74,
    ry = Math.atan2(-dx, -dz),
    c = Math.cos(ry),
    n = Math.sin(ry);
  const at = (u, y, out) => [X + c * u * k + n * out, top - y * k, Z - n * u * k + c * out];
  B.cyl(0.03, 0.03, 1.08 * k, 6, ...at(0, -0.02, 0.01), 0x4a2c16, { ry, rz: Math.PI / 2 });
  for (const u of [-0.53, 0.53]) B.box(0.09 * k, 0.12 * k, 0.1 * k, ...at(u, -0.02, 0.01), 0xb06a2a, { ry });
  if (!POLY) {
    // its picture looks along -x, and it hangs around x = -0.07, z = 12.8, from y = 5.64 down
    flags.push((o) => {
      const s = 0.41 * k,
        turn = ry + Math.PI / 2;
      o.rotation.y = turn;
      o.scale.set(s * 0.6, s, s);
      o.position.set(...at(0, 0, 0.05));
      o.position.x -= Math.sin(turn) * 12.795 * s;
      o.position.z -= Math.cos(turn) * 12.795 * s;
      o.position.y -= 5.62 * s;
    });
    return;
  }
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
const wax = []; // [x, y, z, height, turn]
const candle = (X, Z, y, h) => {
  if (POLY) B.cyl(0.045, 0.055, h, 6, X, y + h / 2, Z, 0xd9cba8);
  else wax.push([X, y, Z, h, rnd(6)]);
  const f = POLY ? new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.11, 5), glowMat(0xffc46b)) : makeFlame(0.42);
  f.position.set(X, y + h + (POLY ? 0.06 : -0.01), Z);
  scene.add(f);
  return f;
};
const candles = (X, Z, y = 0) =>
  lampGroup(
    { x: X, y: y + 0.75, z: Z, power: 2.6 },
    [0, 1, 2, 3, 4].map((k) => candle(X + Math.cos(k * 1.3) * 0.2, Z + Math.sin(k * 1.3) * 0.2, y, rnd(0.1, 0.32))),
    makeGlow(X, y + 0.32, Z, 1.2, 0.6),
  );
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

/* ---------- The Central Junction ---------- */
[
  [13, 16],
  [17, 16],
  [13, 19],
  [17, 19],
].forEach((p) => pillar(...p));
crate(18, 17, false, true);
for (const [x, z, n] of [
  [14, 18, 14],
  [16, 16, 18],
  [18, 19, 12],
]) {
  const e = chain(mid(x) + 0.4, mid(z) + 0.3, HIGH, n);
  B.add(new THREE.TorusGeometry(0.12, 0.03, 4, 7), mid(x) + 0.4, e - 0.1, mid(z) + 0.3, 0x3a3533);
}
{
  // a hanging cage
  const X = mid(16) + 0.1,
    Z = mid(19) - 0.4,
    e = chain(X, Z, HIGH, 9);
  B.cyl(0.1, 0.5, 0.25, 8, X, e - 0.12, Z, IRON).cyl(0.5, 0.5, 0.08, 8, X, e - 1.5, Z, IRON);
  for (let k = 0; k < 8; k++)
    B.cyl(0.014, 0.014, 1.3, 4, X + Math.cos(k * 0.785) * 0.46, e - 0.85, Z + Math.sin(k * 0.785) * 0.46, IRON);
  skull(X, Z, e - 1.35, 0.5);
}
swag(mid(13), mid(16), mid(17), mid(16), 4.7, 0.9);
swag(mid(13), mid(19), mid(17), mid(19), 4.7, 1.1);
wallTorch(12, 16, -1, 0, false);
wallTorch(18, 16, 1, 0);
wallTorch(14, 20, 0, 1, false);
wallTorch(16, 15, 0, -1, false);
for (const x of [15, 17]) banner(x, 15, 0, -1, 4.3, 1.45);
banner(16, 20, 0, 1, 4.3, 1.45);
candles(mid(12) - 0.5, mid(19));
blood(mid(14), mid(18), mid(13), mid(15));
bones(mid(16), mid(20) + 0.2);

/* ---------- The Entrance ---------- */
barrel(16, 31, true);
crate(17, 31);
{
  // a straw bed
  const X = mid(13),
    Z = mid(30);
  block(13, 30, 0.55, 0.9);
  B.box(1, 0.25, 1.8, X - 0.2, 0.13, Z, WOOD).box(0.9, 0.14, 1.7, X - 0.2, 0.32, Z, 0xa08a4a, { wob: 0.05 });
}
wallTorch(16, 27, 0, -1);
wallTorch(16, 31, 0, 1, false);
banner(14, 31, 0, 1);
banner(14, 27, 0, -1, 2.62, 0.9);
candles(mid(13) - 0.4, mid(28) + 0.2);
bones(mid(16) + 0.7, mid(30) - 0.2, 1);
blood(mid(15) + 0.1, mid(29), mid(15) - 0.1, mid(24));
swag(26.3, 56.5, 35.7, 56.3, 2.95, 0.55);

/* ---------- Storage ---------- */
barrel(7, 25, true);
barrel(11, 22);
crate(10, 22, true);
crate(9, 22, true);
crate(11, 26);
{
  // a rack of spears
  const x = mid(8),
    z = mid(22) - 0.8;
  B.box(1.6, 0.1, 0.12, x, 1.5, z, WOOD).box(1.6, 0.1, 0.12, x, 0.6, z, WOOD);
  const each = [0, 1, 2, 3].map((k) => x - 0.6 + k * 0.4);
  strew(
    scene,
    'spear',
    ['spear_iron', 'spear_2', 'spear_wood'],
    each.map((a, k) => (o) => {
      o.scale.setScalar(0.058);
      o.position.set(a, 1.82, z + 0.13);
      o.rotation.set(Math.PI / 2 - 0.04, 0, (k - 1.5) * 0.03);
    }),
    0x9a8a7a,
    () => {
      const C = new Builder();
      for (const a of each) {
        C.box(0.05, 1.5, 0.05, a, 0.95, z + 0.1, 0x7a5533, { rz: 0.06 });
        C.add(new THREE.ConeGeometry(0.09, 0.32, 4), a - 0.05, 1.85, z + 0.1, 0x8d8d99);
      }
      C.build(scene);
    },
  );
  // a hammer leans against the wall
  strew(
    scene,
    'hammer',
    ['hammer'],
    [
      (o) => {
        o.scale.setScalar(0.58);
        o.position.set(mid(8), 0.6, mid(26) + 0.64);
        o.rotation.set(0.16, 1.2, -0.97);
      },
    ],
  );
}
wallTorch(11, 24, 1, 0);
swag(14.4, 45.6, 22, 45.4, 2.95, 0.5);

/* ---------- The Prison Cells: small cells behind bars ---------- */
// They throw no shadow, or you would hardly see what is behind them
const cage = new Builder();
// Iron bars w metres wide. `turned`: they run along z
const bars = (x, z, w, turned) => {
  const n = Math.round(w * 5),
    at = (u) => (turned ? [x, z + u] : [x + u, z]);
  for (let k = 0; k <= n; k++) {
    const [X, Z] = at(-w / 2 + (k * w) / n);
    cage.cyl(0.026, 0.026, LOW, 5, X, LOW / 2, Z, IRON);
  }
  for (const y of [0.3, 1.5, 2.6]) cage.box(turned ? 0.05 : w, 0.07, turned ? w : 0.05, x, y, z, 0x3c3734);
};
// A shut door in a row of bars: a heavy frame and hinges, and nothing that looks as if you could open it
const cellDoor = (x, z, out) => {
  for (const s of [-0.48, 0.48]) cage.box(0.07, 2.2, 0.08, x + s, 1.1, z + out * 0.02, 0x3c3734);
  for (const y of [0.06, 1.1, 2.2]) cage.box(1.03, 0.08, 0.08, x, y, z + out * 0.02, 0x3c3734);
  for (const y of [0.45, 1.8]) cage.cyl(0.04, 0.04, 0.2, 8, x - 0.52, y, z + out * 0.05, 0x453f36);
};
const cellWall = (x, z) => {
  block(x, z, 1, 1, true);
  for (let k = 0; k < 4; k++)
    for (const f of [-1, 1]) {
      B.stone(1.94, 0.72, 0.3, mid(x), 0.37 + k * 0.75, mid(z) + f * 0.84, pickOne(LOOKS.grey), { ry: f < 0 ? Math.PI : 0 });
      B.stone(1.94, 0.72, 0.3, mid(x) + f * 0.84, 0.37 + k * 0.75, mid(z), pickOne(LOOKS.grey), { ry: (f * Math.PI) / 2 });
    }
};
const bunk = (x, z) =>
  B.box(1, 0.2, 1.7, mid(x) - 0.3, 0.12, mid(z), WOOD).box(0.9, 0.1, 1.6, mid(x) - 0.3, 0.27, mid(z), 0x8a7746, { wob: 0.05 });
// single cells: shut in front, and shut towards the open cell beside them. Nobody gets in, and nothing gets out
for (const [wall, shut, ajar, z, front] of [
  [21, 19, 20, 27, -1],
  [24, 25, 26, 22, 1],
]) {
  const edge = mid(z) + front * 0.95;
  cellWall(wall, z);
  block(shut, z, 1, 1);
  bars(mid(shut), edge, 2);
  bars(mid(shut) + 0.97, mid(z), 1.9, true);
  cellDoor(mid(shut), edge, front);
  // the door of the empty cell hangs open
  const X = mid(ajar) + 0.95;
  for (let k = 0; k <= 5; k++) B.cyl(0.024, 0.024, 2.5, 5, X, 1.3, edge + front * (0.1 + k * 0.24), IRON);
  for (const y of [0.12, 1.3, 2.5]) B.box(0.05, 0.07, 1.3, X, y, edge + front * 0.72, 0x3c3734);
  bunk(shut, z);
}
// the big cell, two squares wide, behind one wall of iron
cellWall(24, 27);
block(22, 27, 1, 1);
block(23, 27, 1, 1);
bunk(22, 27);
{
  const X = mid(22) + 1,
    Z = mid(27) - 0.95,
    whole = () => {
      bars(X, Z, 4);
      cellDoor(X, Z, -1);
    };
  if (POLY) whole();
  else {
    // the bars and their door are one model, 2.4 metres wide and 2 high. Here it fills the whole opening
    place(
      'bars',
      (file) => {
        const o = file.scene.clone();
        o.traverse((m) => {
          m.castShadow = false;
          if (m.isMesh) Object.assign(m.material, { metalness: 0.3, roughness: 0.7, metalnessMap: null });
        });
        o.scale.set(1.6, LOW / 2, 4 / 2.395);
        o.rotation.y = Math.PI / 2;
        o.position.set(X + 0.83, 0, Z);
        scene.add(o);
      },
      () => {
        const C = new Builder();
        for (let k = 0; k <= 24; k++) C.cyl(0.026, 0.026, LOW, 5, X - 2 + k / 6, LOW / 2, Z, IRON);
        C.build(scene);
      },
    );
  }
}
block(25, 27, 1, 1);
bars(mid(25), mid(27) - 0.95, 2);
bars(mid(25) + 0.97, mid(27), 1.9, true);
cellDoor(mid(25), mid(27) - 0.95, -1);
bones(mid(25) + 0.2, mid(27), 4);
bones(mid(22) + 0.4, mid(27) - 0.3, 2);
skull(mid(19) - 0.2, mid(27) - 0.3, 0.42, Math.PI);
chain(mid(25) + 0.5, mid(22), LOW, 12);
chain(mid(20) + 0.4, mid(24), LOW, 9);
wallTorch(19, 25, -1, 0, false);
wallTorch(26, 24, 1, 0);
wallTorch(20, 22, 0, -1, false);
candles(mid(26) + 0.5, mid(26) - 0.2);
blood(mid(23), mid(25), mid(23), mid(27));

/* ---------- The Catacombs: tight rows between the dead ---------- */
const tomb = (x, z) => {
  const X = mid(x),
    Z = mid(z);
  block(x, z, 0.95, 0.95, true);
  for (let k = 0; k < 4; k++)
    B.stone(1.9, 0.7, 1.9, X, 0.36 + k * 0.72, Z, pickOne(LOOKS.bone)).stone(
      1.9,
      0.7,
      1.9,
      X,
      0.36 + k * 0.72,
      Z,
      pickOne(LOOKS.bone),
      { ry: Math.PI },
    );
  for (const f of [-1, 1])
    for (const y of [0.75, 1.75]) {
      B.box(1.3, 0.62, 0.05, X, y, Z + f * 0.955, 0x0d0b0a);
      skull(X + rnd(-0.4, 0.4), Z + f * 0.92, y - 0.18, f > 0 ? 0 : Math.PI);
      bone(X + rnd(-0.3, 0.3), Z + f * 0.95, 0.5, rnd(-0.2, 0.2), y - 0.26);
    }
};
tomb(10, 8);
tomb(12, 8);
coffin(8, 7, true);
coffin(8, 9);
coffin(14, 9, true);
// a coffin that stands against the wall, open and empty
B.box(0.9, 2.1, 0.5, mid(12), 1.05, mid(6) - 0.62, 0x3a2a1c, { wob: 0.02 }).box(
  0.7,
  1.86,
  0.1,
  mid(12),
  1.05,
  mid(6) - 0.36,
  0x0c0908,
);
B.box(0.86, 2.05, 0.09, mid(12) + 0.86, 1.02, mid(6) - 0.5, 0x4a3524, { rz: -0.13, ry: -0.3 });
bones(mid(9), mid(8), 4);
bones(mid(11), mid(10) + 0.3, 3);
bones(mid(13) + 0.3, mid(7), 2);
skull(mid(8) - 0.2, mid(9) - 0.3, 0.86, 0.8);
candles(mid(8), mid(9) + 0.5, 0.75);
candles(mid(14) + 0.4, mid(6) + 1);

/* ---------- The Ritual Chamber ---------- */
{
  const X = mid(23) + 1,
    Z = mid(10),
    line = glowMat(0xd8341c),
    marks = new Builder(),
    r = 1.7;
  // two rings and a star, scratched into the floor
  for (const q of [r, r + 0.22])
    for (let k = 0; k < 28; k++) {
      const a = (k / 28) * Math.PI * 2;
      marks.box((q * Math.PI * 2) / 28, 0.012, 0.045, X + Math.sin(a) * q, 0.035, Z + Math.cos(a) * q, 0xffffff, {
        ry: a,
        shade: 0,
      });
    }
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * Math.PI * 2,
      b = ((k + 3) / 7) * Math.PI * 2,
      p = [Math.sin(a) * r, Math.cos(a) * r],
      q = [Math.sin(b) * r, Math.cos(b) * r];
    marks.box(Math.hypot(p[0] - q[0], p[1] - q[1]), 0.012, 0.04, X + (p[0] + q[0]) / 2, 0.034, Z + (p[1] + q[1]) / 2, 0xffffff, {
      ry: Math.atan2(-(q[1] - p[1]), q[0] - p[0]),
      shade: 0,
    });
    flames.push(candle(X + p[0] * 1.24, Z + p[1] * 1.24, 0, rnd(0.08, 0.3)));
  }
  marks.build(scene, line);
  lamps.push({ x: X, y: 0.7, z: Z, power: 3.4, color: 0xff3a1e }, { x: mid(22), y: 2, z: mid(12), power: 2.4, color: 0xff4a22 });
  glows.push(makeGlow(X, 0.2, Z, 3.4, 0.35));
  skull(X, Z, 0.1, -Math.PI / 2); // it looks at whoever comes in
  for (const [x, z, dx, dz] of [
    [22, 7, 0, -1],
    [25, 7, 0, -1],
    [26, 9, 1, 0],
    [26, 11, 1, 0],
  ])
    banner(x, z, dx, dz, 2.75, 1.1);
  candles(mid(21) - 0.4, mid(8));
  candles(mid(26) + 0.4, mid(13) - 0.9);
  // a book on a stand, turned to the circle
  B.cyl(0.07, 0.2, 1, 6, X, 0.5, Z - 3.6, WOOD).box(0.7, 0.05, 0.5, X, 1.05, Z - 3.55, WOOD, { rx: 0.4 });
  strew(
    scene,
    'book',
    ['book'],
    [
      (o) => {
        o.scale.setScalar(0.37);
        o.position.set(X, 1.12, Z - 3.53);
        o.rotation.x = 0.4 - Math.PI / 2;
      },
    ],
    0xb5a68c,
    () => {
      const C = new Builder();
      C.box(0.28, 0.04, 0.4, X - 0.15, 1.1, Z - 3.53, 0xcdb888, { rx: 0.4, rz: 0.1 }).box(
        0.28,
        0.04,
        0.4,
        X + 0.15,
        1.1,
        Z - 3.53,
        0xcdb888,
        { rx: 0.4, rz: -0.1 },
      );
      C.build(scene);
    },
  );
  swag(mid(21), mid(8), mid(26), mid(8), 2.95, 0.4);
}

/* ---------- The Flooded Tunnels: rocks, moss, roots and mushrooms ---------- */
const MOSS = [0x6a9c44, 0x55873a, 0x82b04c, 0x477338];
const green = POLY ? B : new Builder({ kind: 'moss' }),
  boulders = POLY ? B : new Builder({ kind: 'rock' });
const moss = (x, y, z, r, flat = 0.35) => {
  const g = new THREE.IcosahedronGeometry(r, 1);
  g.scale(1, flat, 1);
  green.add(g, x, y, z, pickOne(MOSS), { ry: rnd(6), wob: r * 0.16, shade: 0.2 });
};
const caps = [];
const mushrooms = (x, z, y = 0.2) => {
  if (POLY) {
    for (let k = 0; k < 5; k++) {
      const X = x + rnd(-0.22, 0.22),
        Z = z + rnd(-0.22, 0.22),
        h = rnd(0.08, 0.24);
      B.cyl(0.012, 0.02, h, 5, X, y + h / 2, Z, 0xa8b8a0);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(rnd(0.05, 0.09), 0.06, 6), glowMat(0x3f9c8a));
      cap.position.set(X, y + h + 0.02, Z);
      scene.add(cap);
    }
  } else
    for (let k = 0; k < 3; k++) {
      const size = rnd(0.35, 0.75),
        spot = [x + rnd(-0.24, 0.24), y - 0.03 + 0.4 * size, z + rnd(-0.24, 0.24)],
        turn = rnd(6);
      caps.push((o) => {
        o.scale.setScalar(size);
        o.position.set(...spot);
        o.rotation.y = turn;
      });
    }
  corridors.push({ x, y: y + 0.6, z, color: 0x2fd0a0, power: 0.35, dim: true });
};
const rock = (x, z, r) => {
  block(x, z, r * 0.8, r * 0.8);
  boulders.add(new THREE.IcosahedronGeometry(r, 0), mid(x), r * 0.35, mid(z), pickOne(LOOKS.wet), {
    ry: rnd(6),
    rx: rnd(1),
    wob: r * 0.2,
  });
  for (let k = 0; k < 4; k++)
    moss(mid(x) + rnd(-0.4, 0.4) * r, r * rnd(0.9, 1.15), mid(z) + rnd(-0.4, 0.4) * r, r * rnd(0.3, 0.5));
};
rock(5, 15, 0.95);
rock(3, 17, 0.8);
rock(6, 19, 1);
rock(1, 20, 0.9);
rock(7, 16, 0.7);
mushrooms(mid(5) + 0.4, mid(15) + 0.2, 1);
mushrooms(mid(3), mid(17) - 0.2, 0.85);
mushrooms(mid(6) - 0.3, mid(19), 1.05);
mushrooms(mid(2) - 0.8, mid(10) + 0.6, 0.1);
for (let z = 0; z < H; z++)
  for (let x = 0; x < W; x++) {
    if (!water[I(x, z)]) continue;
    for (const [dx, dz] of DIRS) {
      if (open[I(x + dx, z + dz)]) continue;
      // moss where the wall meets the water, slime that runs down, and cushions higher up
      const X = mid(x) + dx * 0.84,
        Z = mid(z) + dz * 0.84;
      for (let k = 0; k < 4; k++) moss(X + dz * rnd(-0.9, 0.9), rnd(0.12, 0.34), Z + dx * rnd(-0.9, 0.9), rnd(0.12, 0.3), 0.6);
      for (let k = 0; k < 2; k++) moss(X + dz * rnd(-0.9, 0.9), rnd(0.5, 2.2), Z + dx * rnd(-0.9, 0.9), rnd(0.08, 0.2), 0.8);
      const L = rnd(0.5, 1.6);
      B.box(
        rnd(0.08, 0.2),
        L,
        0.02,
        X + dz * rnd(-0.8, 0.8) + dx * 0.02,
        LOW - L / 2,
        Z + dx * rnd(-0.8, 0.8) + dz * 0.02,
        pickOne(MOSS),
        {
          ry: Math.atan2(-dx, -dz),
          wob: 0.02,
        },
      );
    }
    // roots through the ceiling
    for (let k = 0; k < 2; k++)
      if (Math.random() < 0.55) {
        const L = rnd(0.3, 1.1),
          X = mid(x) + rnd(-0.9, 0.9),
          Z = mid(z) + rnd(-0.9, 0.9);
        B.cyl(0.03, 0.006, L, 5, X, LOW - L / 2, Z, 0x3d3423, { rx: rnd(-0.12, 0.12), rz: rnd(-0.12, 0.12) });
        if (L > 0.7) moss(X, LOW - L * 0.55, Z, 0.07, 1.6);
      }
  }
// a little moss has crept into the tunnels next to the water
for (const [x, z] of [
  [9, 17],
  [10, 17],
  [2, 9],
  [2, 8],
  [3, 7],
  [4, 22],
  [4, 24],
])
  for (let k = 0; k < 5; k++) moss(mid(x) + rnd(-0.85, 0.85), 0.03, mid(z) + rnd(-0.85, 0.85), rnd(0.08, 0.24), 0.3);

/* ---------- The Lower Gate ---------- */
barrel(21, 6);
barrel(17, 6, true);
crate(21, 4, true);
wallTorch(17, 3, 0, -1, false);
wallTorch(19, 3, 0, -1);
wallTorch(21, 5, 1, 0, false);
banner(16, 3, 0, -1, 2.75, 1.1);
banner(20, 3, 0, -1, 2.75, 1.1);
swag(31, 7, 36, 6.4, 2.95, 0.5);
swag(38, 6.4, 43.4, 7, 2.95, 0.5);
bones(mid(20), mid(6) + 0.1);
skull(mid(17) - 0.3, mid(3) - 0.5, 0.1, 0.4);

/* ---------- The Chapel ---------- */
{
  const X = mid(1),
    Z = mid(2) + 1;
  block(1, 2, 0.5, 0.9);
  block(1, 3, 0.5, 0.9);
  B.box(0.9, 0.85, 2.4, X - 0.35, 0.43, Z, 0x8a7a66, { wob: 0.01 }).box(1.1, 0.1, 2.7, X - 0.35, 0.9, Z, 0xa8957c);
  B.box(0.4, 0.02, 2.72, X - 0.35, 0.96, Z, 0x7d2a1e);
  for (const z of [-0.9, 0, 0.9]) candles(X - 0.35, Z + z, 0.95);
  // a cross of iron, and the frame the bell once hung in
  B.box(0.08, 1.1, 0.08, X - 0.72, 1.75, Z, 0xb08a3e).box(0.08, 0.08, 0.7, X - 0.72, 1.95, Z, 0xb08a3e);
  for (const z of [1, 4])
    for (const x of [3])
      B.box(0.5, 0.08, 1.5, mid(x), 0.45, mid(z), WOOD)
        .box(0.4, 0.42, 0.1, mid(x), 0.21, mid(z) - 0.6, WOOD)
        .box(0.4, 0.42, 0.1, mid(x), 0.21, mid(z) + 0.6, WOOD);
  candles(mid(4) + 0.4, mid(1) - 0.4);
  candles(mid(1) - 0.4, mid(4) + 0.5);
  banner(2, 1, 0, -1, 2.6, 0.9);
  wallTorch(3, 4, 0, 1);
}

/* ---------- Corridors ---------- */
bones(mid(28), mid(24) - 0.5, 2);
bones(mid(18), mid(11), 2);
bones(mid(26), mid(18) + 0.4, 2);
skull(mid(9), mid(29) + 0.6, 0.1, 2.8);
skull(mid(23), mid(29) + 0.7, 0.1, 3.6);
skull(mid(23) + 0.25, mid(29) + 0.75, 0.1, 2.9);
for (let k = 0; k < 14; k++) {
  const c = pickOne([
    [15, 25],
    [10, 29],
    [20, 18],
    [22, 24],
    [8, 4],
    [28, 21],
    [10, 23],
  ]);
  B.box(rnd(0.6, 1.2), 0.05, 0.14, mid(c[0]) + rnd(-0.6, 0.6), 0.05, mid(c[1]) + rnd(-0.6, 0.6), 0x4a3a26, { ry: rnd(6) });
}
[
  [8, 6, -1, -1],
  [26, 7, 1, -1],
  [7, 22, -1, -1],
  [19, 27, -1, 1],
  [17, 27, 1, -1],
  [21, 13, -1, 1],
].forEach(([x, z, a, b]) =>
  web(mid(x) + a * 0.86, mid(z) + b * 0.86, LOW - 0.02, a < 0 ? (b < 0 ? -Math.PI / 2 : 0) : b < 0 ? Math.PI : Math.PI / 2),
);
// broken stones along the foot of the walls
for (const n in ROOMS) {
  if (n === 'chapel') continue; // somebody keeps it clean
  const [x0, z0, x1, z1] = ROOMS[n].r;
  for (let k = 0; k < 16; k++) {
    const along = Math.random() < 0.5,
      x = along ? rnd(x0 * S + 0.4, (x1 + 1) * S - 0.4) : pickOne([x0 * S + rnd(0.25, 0.5), (x1 + 1) * S - rnd(0.25, 0.5)]),
      z = along ? pickOne([z0 * S + rnd(0.25, 0.5), (z1 + 1) * S - rnd(0.25, 0.5)]) : rnd(z0 * S + 0.4, (z1 + 1) * S - 0.4),
      r = rnd(0.06, 0.24);
    B.add(new THREE.IcosahedronGeometry(r, 0), x, r * 0.45, z, pickOne(LOOKS[ROOMS[n].look] ?? STONE), {
      ry: rnd(6),
      rx: rnd(1),
      wob: r * 0.2,
    });
  }
}
// puddles that catch the light. Standing in one cools you down
export const puddles = [];
const wet = new THREE.MeshPhongMaterial({ color: 0x0b1420, specular: 0xb9c8e8, shininess: 45, transparent: true, opacity: 0.72 });
for (const [x, z, r] of [
  [15, 24, 0.7],
  [15, 22, 0.5],
  [9, 28, 0.8],
  [5, 24, 0.7],
  [10, 17, 0.7],
  [15, 17, 1.1],
  [13, 18, 0.7],
  [13, 13, 0.6],
  [18, 12, 0.7],
  [18, 9, 0.6],
  [8, 4, 0.7],
  [22, 18, 0.8],
  [24, 17, 0.6],
  [28, 26, 0.8],
  [24, 29, 0.7],
  [21, 24, 0.7],
  [19, 5, 0.7],
  [14, 30, 0.55],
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
  puddles.push({ x: m.position.x, z: m.position.z, r: r * 0.95 });
}
// steps up behind the two gates: the one you were dragged in through, and the way out
for (const [x, z, d] of [
  [15, 32, 1],
  [18, 2, -1],
])
  for (let k = 0; k < 4; k++)
    B.box(1.9, 0.22 * (k + 1), 0.5, mid(x), 0.11 * (k + 1), mid(z) + d * (0.9 + k * 0.5), 0x71819a, { wob: 0.01 });
if (!POLY) {
  green.build(scene);
  boulders.build(scene);
  // barrels: one picture of staves and hoops, wrapped round
  const side = new THREE.LatheGeometry(
      [
        [0.35, 0],
        [0.385, 0.15],
        [0.425, 0.35],
        [0.435, 0.47],
        [0.425, 0.58],
        [0.385, 0.78],
        [0.35, 0.93],
        [0.32, 0.93],
        [0.32, 0.88],
      ].map(([x, y]) => new THREE.Vector2(x, y)),
      28,
    ),
    { uv, position } = side.attributes;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2, position.getY(i) / 0.93);
  const all = new THREE.InstancedMesh(side, looks.barrel, barrels.length),
    at = new THREE.Object3D();
  barrels.forEach(([x, z], i) => {
    at.position.set(x, 0, z);
    at.rotation.y = rnd(6);
    at.updateMatrix();
    all.setMatrixAt(i, at.matrix);
    B.cyl(0.33, 0.33, 0.03, 14, x, 0.885, z, 0x5c3318);
  });
  all.castShadow = all.receiveShadow = true;
  scene.add(all);
}
{
  // three kinds of candle: the model's body and wick, where it stands, and how tall it is with its wick
  const KINDS = [
    ['Object_0', 'Object_1', 0.0563, 0.0006, 0.178],
    ['Object_2', 'Object_3', -0.037, -0.0456, 0.105],
    ['Object_4', 'Object_5', -0.056, 0.068, 0.075],
  ];
  const plainWax = () => {
    const C = new Builder();
    for (const [x, y, z, h] of wax) C.cyl(0.045, 0.055, h, 6, x, y + h / 2, z, 0xd9cba8);
    C.build(scene);
  };
  KINDS.forEach(([body, wick, cx, cz, tall], kind) =>
    strew(
      scene,
      'candles',
      [body, wick],
      wax
        .filter((c) => (c[3] > 0.22 ? 0 : c[3] > 0.15 ? 1 : 2) === kind)
        .map(([x, y, z, h, turn]) => (o) => {
          const s = h / tall,
            wide = Math.min(s, 1.55);
          o.scale.set(wide, s, wide);
          o.rotation.y = turn;
          o.position.set(-cx * wide, 0, -cz * wide).applyEuler(o.rotation);
          o.position.x += x;
          o.position.y = y;
          o.position.z += z;
        }),
      0xe6d8c0,
      kind || POLY ? undefined : plainWax,
    ),
  );
}
strew(scene, 'flag', ['flag'], flags, 0xe8dccb);
strew(scene, 'mushroom', ['Champignon_bleu_LP', 'Champignon_bleu_LP001', 'Champignon_bleu_LP002'], caps, 0x4f7f66);
{
  // five kinds of bone, each with its own middle, length and share of the heap
  const KINDS = [
    ['polySurface2', -18.5, 30.6, 0, 62],
    ['polySurface5', 7.8, 26.6, -3.3, 50],
    ['polySurface3', -33.8, 25.6, 0, 50],
    ['polySurface4', 20.7, 30, 0, 60],
    ['polySurface1', -4, 26.9, 0.4, 50],
  ];
  const plainBones = () => {
    const C = new Builder();
    for (const b of bonesLeft) plainBone(C, b);
    C.build(scene);
  };
  if (POLY) plainBones();
  else
    KINDS.forEach(([name, x, y, z, long], kind) =>
      strew(
        scene,
        'bones',
        [name],
        bonesLeft
          .filter((b, i) => i % 5 === kind)
          .map(([X, Z, len, ry, h]) => (o) => {
            const s = (len * 1.15) / long,
              c = new THREE.Vector3(x, y, z).multiplyScalar(s);
            o.scale.setScalar(s);
            o.rotation.set(0, ry, Math.PI / 2);
            o.position.set(X, h, Z).sub(c.applyEuler(o.rotation));
          }),
        0xd8ccb4,
        kind ? undefined : plainBones,
      ),
    );
}
layBones(scene, skulls, () => {
  const plain = new Builder();
  for (const s of skulls) plainSkull(plain, s);
  plain.build(scene);
});
for (const m of cage.build(new THREE.Group()).children.slice()) {
  m.castShadow = false;
  scene.add(m);
}
B.build(scene);
const daylight = (x, z, turn) => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1.95, 2.2), glowMat(0x9cc4ea));
  m.material.fog = false;
  if (!POLY) {
    // night air: bright in the middle, dark towards the walls
    const c = document.createElement('canvas'),
      g = c.getContext('2d');
    c.width = c.height = 128;
    const glow = g.createRadialGradient(64, 46, 4, 64, 60, 74);
    glow.addColorStop(0, '#d5e2ee');
    glow.addColorStop(0.35, '#7f97ad');
    glow.addColorStop(1, '#0c1420');
    g.fillStyle = glow;
    g.fillRect(0, 0, 128, 128);
    m.material.map = new THREE.CanvasTexture(c);
    m.material.map.colorSpace = THREE.SRGBColorSpace;
  }
  m.position.set(x, 1.95, z);
  m.rotation.y = turn;
  scene.add(m);
  return m;
};
export const dawn = daylight(mid(18), mid(1) - 0.82, 0),
  entryLight = daylight(mid(15), mid(33) + 0.82, Math.PI);
// moonlight shaft in the hall
export const shaft = new THREE.Mesh(
  new THREE.CylinderGeometry(1.1, 2, 5.2, POLY ? 10 : 40, POLY ? 1 : 8, true),
  !POLY
    ? rayLook({ tall: 5.2, bars: 1, power: 0.3 })
    : new THREE.MeshBasicMaterial({
        color: 0x7fa8d8,
        transparent: true,
        opacity: 0.05,
        side: 2,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      }),
);
shaft.position.set(mid(15), 2.6, mid(17));
scene.add(shaft);
export const grate = new THREE.Mesh(new THREE.PlaneGeometry(6, 2), POLY ? glowMat(0x5c7ea8) : nightSky());
grate.position.set(mid(15), HIGH + 0.6, mid(17));
grate.rotation.x = Math.PI / 2;
scene.add(grate);
{
  const g = new Builder();
  for (let k = 0; k < 11; k++) g.box(0.07, 0.07, 2, mid(15) - 2.85 + k * 0.57, HIGH + 0.05, mid(17), 0x15151a);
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
    if (!POLY) {
      const g = new THREE.CylinderGeometry(r * 0.4, r, y, 28, 6, true),
        p = g.attributes.position;
      for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) + (0.5 - p.getY(i) / y) * lean);
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, rayLook({ tall: y, power: strength * 3 }));
      m.position.set(x, y / 2, z);
      m.renderOrder = 4;
      beams.add(m, pool(x + lean / 2, z, r * 1.5, strength * 3));
      return;
    }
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
    if (c.dim) return;
    beam(c.x - 0.2, c.z - 0.1, LOW, 0.62, 0.45, 0.025);
    beam(c.x + 0.25, c.z + 0.2, LOW, 0.34, 0.45, i % 2 ? 0.04 : 0.03);
  });
  for (const [x, r, k] of [
    [mid(15) - 1, 0.95, 0.045],
    [mid(15) + 0.4, 0.7, 0.06],
    [mid(15) + 1.3, 0.5, 0.05],
  ])
    beam(x, mid(17), HIGH, r, 0.9, k);
}
export const dust = (() => {
  const at = [];
  for (const c of [...corridors.filter((c) => !c.dim), { x: mid(15), z: mid(17) }, { x: mid(14), z: mid(18) }])
    for (let k = 0; k < 26; k++) at.push(c.x + rnd(-0.9, 0.9), rnd(0.2, 2.8), c.z + rnd(-0.9, 0.9));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  const m = new THREE.Points(
    g,
    new THREE.PointsMaterial({
      color: 0x9cc8ff,
      size: 0.013,
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  scene.add(m);
  return m;
})();
