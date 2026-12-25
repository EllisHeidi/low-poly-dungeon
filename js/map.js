import { clamp } from './util.js';

/* ---------- Dungeon map: a grid of 2 metre squares ---------- */
export const S = 2,
  W = 27,
  H = 21,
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
export const ROOMS = {
  start: { r: [1, 15, 5, 19], c: [3, 17] },
  hall: { r: [9, 8, 16, 14], c: [12, 11], h: HIGH },
  crypt: { r: [1, 1, 6, 6], c: [3, 4] },
  store: { r: [18, 1, 23, 6], c: [21, 4] },
  gate: { r: [18, 15, 23, 19], c: [21, 17] },
};
for (const k in ROOMS) carve(...ROOMS[k].r, ROOMS[k].h);
[
  [3, 7, 3, 14],
  [4, 11, 8, 11],
  [6, 17, 17, 17],
  [7, 4, 17, 4],
  [12, 5, 12, 7],
  [21, 7, 21, 14],
  [17, 11, 20, 11],
  [24, 17, 25, 17],
].forEach((c) => carve(...c));
export const mid = (c) => (c + 0.5) * S,
  cell = (v) => Math.floor(v / S);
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
  return best || { x: mid(12), z: mid(11) };
}
