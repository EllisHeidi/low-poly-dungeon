// Small helpers used everywhere.
export const $ = (id) => document.getElementById(id);
export const rnd = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const pickOne = (a) => a[(Math.random() * a.length) | 0];
export const shuffle = (a) =>
  a
    .map((v) => [Math.random(), v])
    .sort((x, y) => x[0] - y[0])
    .map((p) => p[1]);
// Smallest difference between two angles, so turning always goes the short way round.
export const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
export const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const calm = matchMedia('(prefers-reduced-motion:reduce)').matches; // the player asked for less movement
export const touchy = matchMedia('(pointer:coarse)').matches; // a phone or tablet
