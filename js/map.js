import { clamp } from './util.js';

/* ---------- Dungeon map: a grid of 2 metre squares ---------- */
export const S = 2,
  W = 30,
  H = 35,
  LOW = 3,
  HIGH = 5;
export const open = new Uint8Array(W * H),
  solid = new Uint8Array(W * H).fill(1),
  tall = new Uint8Array(W * H).fill(1),
  ceil = new Float32Array(W * H);
export const I = (x, z) => z * W + x,
  inside = (x, z) => x >= 0 && z >= 0 && x < W && z < H;
export const carve = (x0, z0, x1, z1, h = LOW) => {
  for (let z = z0; z <= z1; z++)
    for (let x = x0; x <= x1; x++) {
      const i = I(x, z);
      if (open[i]) continue;
      open[i] = 1;
      solid[i] = tall[i] = 0;
      ceil[i] = h;
    }
};
// The level, from Heidi's map "The Prison Depths". r = first and last square, c = its middle, look = which stones it is built from
export const ROOMS = {
  start: { r: [13, 27, 17, 31], c: [15, 29], name: 'The Entrance' },
  store: { r: [7, 22, 11, 26], c: [9, 24], name: 'Storage' },
  prison: { r: [19, 22, 26, 27], c: [23, 24], look: 'grey', name: 'The Prison Cells' },
  hall: { r: [12, 15, 18, 20], c: [15, 17], h: HIGH, name: 'The Central Junction' },
  flood: { r: [1, 14, 8, 20], c: [4, 17], look: 'wet', name: 'The Flooded Tunnels' },
  crypt: { r: [8, 6, 14, 10], c: [11, 9], look: 'bone', name: 'The Catacombs' },
  ritual: { r: [21, 7, 26, 13], c: [23, 10], look: 'red', name: 'The Ritual Chamber' },
  gate: { r: [15, 3, 21, 6], c: [18, 5], name: 'The Lower Gate' },
  chapel: { r: [1, 1, 4, 4], c: [2, 3], name: 'The Chapel', safe: true },
};
export const HUNTED = Object.keys(ROOMS).filter((n) => !ROOMS[n].safe); // where the monster goes
for (const k in ROOMS) carve(...ROOMS[k].r, ROOMS[k].h);
// corridors, and the squares behind the two gates
[
  [15, 21, 15, 26],
  [9, 27, 9, 29],
  [9, 29, 12, 29],
  [4, 24, 6, 24],
  [4, 21, 4, 24],
  [9, 17, 11, 17],
  [2, 7, 2, 13],
  [2, 7, 6, 7],
  [6, 4, 6, 7],
  [5, 4, 14, 4],
  [13, 11, 13, 14],
  [18, 7, 18, 14],
  [15, 8, 17, 8],
  [19, 10, 20, 10],
  [19, 18, 28, 18],
  [22, 19, 22, 21],
  [24, 14, 24, 17],
  [28, 19, 28, 29],
  [18, 29, 28, 29],
  [16, 24, 18, 24],
  [18, 1, 18, 2],
  [15, 32, 15, 33],
].forEach((c) => carve(...c));
export const roomAt = (x, z) =>
  Object.keys(ROOMS).find((n) => {
    const { r } = ROOMS[n];
    return x >= r[0] && x <= r[2] && z >= r[1] && z <= r[3];
  });
// Deep water. It is loud and slow, and it washes you clean
export const water = new Uint8Array(W * H);
for (const [x0, z0, x1, z1] of [ROOMS.flood.r, [2, 13, 2, 13], [2, 10, 2, 11]])
  for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) water[I(x, z)] = 1;
export const mid = (c) => (c + 0.5) * S,
  cell = (v) => Math.floor(v / S);
// the chapel, where it will not follow you
export const safeAt = (x, z) => roomAt(cell(x), cell(z)) === 'chapel';
export const wading = (x, z) => !!water[I(cell(x), cell(z))];
export const boxes = []; // things you bump into
export const DIRS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];
export const block = (x, z, hx, hz, isTall) => {
  solid[I(x, z)] = 1;
  if (isTall) tall[I(x, z)] = 1;
  const b = { x: mid(x), z: mid(z), hx, hz };
  boxes.push(b);
  return b;
};
for (let z = 0; z < H; z++)
  for (let x = 0; x < W; x++) if (!open[I(x, z)]) boxes.push({ x: mid(x), z: mid(z), hx: S / 2 + 0.05, hz: S / 2 + 0.05 });

export function unblock([x, z], box) {
  solid[I(x, z)] = tall[I(x, z)] = 0;
  boxes.splice(boxes.indexOf(box), 1);
}

/* ---------- Finding a way through the grid ---------- */
export function field(tx, tz) {
  // walking distance from every square to one square
  const d = new Int16Array(W * H).fill(-1);
  if (!inside(tx, tz)) return d;
  const q = [I(tx, tz)];
  d[q[0]] = 0;
  for (let h = 0; h < q.length; h++) {
    const i = q[h],
      x = i % W,
      z = (i / W) | 0;
    for (const [a, b] of DIRS) {
      const j = I(x + a, z + b);
      if (inside(x + a, z + b) && d[j] < 0 && !solid[j]) {
        d[j] = d[i] + 1;
        q.push(j);
      }
    }
  }
  return d;
}
export const clearLine = (ax, az, bx, bz, map, wide = 0) => {
  const L = Math.hypot(bx - ax, bz - az),
    n = Math.ceil(L / 0.2) || 1,
    px = (-(bz - az) / (L || 1)) * wide,
    pz = ((bx - ax) / (L || 1)) * wide;
  for (let k = 0; k <= n; k++) {
    const x = ax + ((bx - ax) * k) / n,
      z = az + ((bz - az) * k) / n;
    for (const s of wide ? [-1, 1] : [0]) if (map[I(cell(x + px * s), cell(z + pz * s))]) return false;
  }
  return true;
};
export function route(ax, az, bx, bz) {
  const d = field(cell(bx), cell(bz));
  let x = cell(ax),
    z = cell(az),
    v = d[I(x, z)];
  if (v < 0) {
    for (const [a, b] of DIRS) {
      const w = d[I(x + a, z + b)];
      if (w >= 0) {
        x += a;
        z += b;
        v = w;
        break;
      }
    }
    if (v < 0) return null;
  }
  const p = [{ x: mid(x), z: mid(z) }];
  while (v > 0) {
    for (const [a, b] of DIRS) {
      if (inside(x + a, z + b) && d[I(x + a, z + b)] === v - 1) {
        x += a;
        z += b;
        v--;
        break;
      }
    }
    p.push({ x: mid(x), z: mid(z) });
  }
  return p;
}
export function freeNear(x, z) {
  let cx = clamp(cell(x), 0, W - 1),
    cz = clamp(cell(z), 0, H - 1);
  if (!solid[I(cx, cz)]) return { x: mid(cx), z: mid(cz) };
  let best = null,
    bd = 99;
  for (let b = -2; b <= 2; b++)
    for (let a = -2; a <= 2; a++)
      if (inside(cx + a, cz + b) && !solid[I(cx + a, cz + b)]) {
        const d = Math.hypot(mid(cx + a) - x, mid(cz + b) - z);
        if (d < bd) {
          bd = d;
          best = { x: mid(cx + a), z: mid(cz + b) };
        }
      }
  return best || { x: mid(15), z: mid(17) };
}
