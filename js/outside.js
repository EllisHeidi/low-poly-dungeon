// The hillside you walk out to at the end. It has its own painted sunlight, so it costs nothing while you play.
import * as THREE from './three.js';
import { rnd, pickOne } from './util.js';
import { scene, V, Builder, STONE } from './world.js';

export const OUT = { x: 300, z: 0 }; // far away from the dungeon
export const outside = new THREE.Group();
outside.position.set(OUT.x, 0, OUT.z);
outside.visible = false;
scene.add(outside);
export const HAZE = 0xe3b48c;

const B = new Builder({ plain: true }),
  GRASS = [0x5f6f3c, 0x566838, 0x6b7842, 0x4e6136];
// ground: flat near the path, rolling further away
const rise = (x, z) => {
  const far = Math.max(0, Math.hypot(x, z - 4) - 9);
  return (Math.sin(x * 0.13 + 1) + Math.cos(z * 0.11 + x * 0.05)) * Math.min(1, far / 16) * 1.5 + far * 0.02;
};
const C = 3.5;
for (let i = -20; i < 20; i++)
  for (let j = -6; j < 26; j++) {
    const p = (a, b) => V(a * C, rise(a * C, b * C), b * C);
    const [a, b, c, d] = [p(i, j), p(i, j + 1), p(i + 1, j + 1), p(i + 1, j)];
    for (const t of [
      [a, b, c],
      [a, c, d],
    ]) {
      const g = new THREE.BufferGeometry().setFromPoints(t);
      g.computeVertexNormals();
      B.add(g, 0, 0, 0, pickOne(GRASS), { shade: 0.05 });
    }
  }
// worn path
for (let k = 0; k < 13; k++)
  B.cyl(
    rnd(0.5, 0.75),
    rnd(0.6, 0.8),
    0.05,
    7,
    Math.sin(k * 0.55) * 0.35 + k * k * 0.018,
    0.02 + rise(0, k * 1.25),
    0.8 + k * 1.25,
    0x7b6a4b,
    {
      ry: rnd(3),
    },
  );
// the way out: a stone face in the hill with a black opening
const wall = (x, y, w, h) => B.stone(w - 0.03, h - 0.03, 0.4, x, y, 0, pickOne(STONE), { wob: 0.02 });
for (let r = 0; r < 7; r++)
  for (const s of [-1, 1]) {
    const y = 0.28 + r * 0.56;
    for (let k = 0; k < 3; k++) wall(s * (1.5 + k * 0.95 + (r % 2) * 0.22), y, 0.95, 0.56);
  }
for (const x of [-0.75, 0, 0.75]) for (const y of [3.02, 3.5]) wall(x, y, 0.75, 0.5);
for (const s of [-1, 1])
  for (let k = 0; k < 5; k++) B.stone(0.32, 0.34, 0.62, s * 1, 0.17 + k * 0.35, 0.05, pickOne(STONE), { wob: 0.02, trim: 0.045 });
for (let k = 0; k < 9; k++) {
  const a = (k / 8) * Math.PI;
  B.stone(0.32, 0.4, 0.64, Math.cos(a) * 1, 1.75 + Math.sin(a) * 1, 0.05, pickOne(STONE), {
    rz: a - Math.PI / 2,
    wob: 0.02,
    trim: 0.045,
  });
}
B.box(7, 0.3, 0.8, 0, 3.95, 0, 0x5b5242, { wob: 0.03 });
// the hill around it
const lump = (x, y, z, r, sy = 0.8) => {
  const g = new THREE.IcosahedronGeometry(r, 2);
  g.scale(1, sy, 1);
  B.add(g, x, y, z, 0x586a39, { wob: r * 0.05, shade: 0.1 });
};
lump(-8, 0, -5.2, 5.6);
lump(8, 0, -5.2, 5.6);
lump(0, 1, -10, 6.2);
lump(-3.4, 3.4, -4, 2.3, 0.6);
lump(3.4, 3.4, -4, 2.3, 0.6);
lump(0, 3.9, -3.2, 2.6, 0.45);
// pines
const pine = (x, z, h) => {
  const y = rise(x, z);
  B.cyl(0.12, 0.18, h * 0.3, 5, x, y + h * 0.14, z, 0x4a3322);
  for (let k = 0; k < 4; k++)
    B.cyl(0, h * (0.24 - k * 0.045), h * 0.32, 6, x, y + h * (0.36 + k * 0.18), z, pickOne([0x2f4a35, 0x365239, 0x294130]), {
      ry: rnd(3),
      wob: 0.06,
    });
};
for (let k = 0; k < 74; k++) {
  const a = rnd(Math.PI * 2),
    r = rnd(15, 52),
    x = Math.cos(a) * r,
    z = 12 + Math.sin(a) * r;
  if (Math.abs(x - z * 0.12) < 5 || z < -6 || (x < -5 && x > -24 && z > 4 && z < 34)) continue; // keep the views to the sun and the chapel open
  pine(x, z, rnd(3.5, 7.5));
}
for (let k = 0; k < 16; k++) {
  const x = rnd(3, 11) * pickOne([-1, 1]),
    z = rnd(3, 18);
  B.add(new THREE.IcosahedronGeometry(rnd(0.15, 0.5), 0), x, rise(x, z) + 0.05, z, 0x85806f, { ry: rnd(3), wob: 0.03 });
}
// the chapel with its bell
export const CHAPEL = { x: -15, z: 27 };
{
  const y = rise(CHAPEL.x, CHAPEL.z) - 0.2,
    { x, z } = CHAPEL;
  B.box(4, 3, 6, x, y + 1.5, z + 3, 0x8b8069, { wob: 0.05 });
  for (const s of [-1, 1]) B.box(2.9, 0.18, 6.4, x + s * 1.05, y + 3.75, z + 3, 0x4c3a33, { rz: -s * 0.75 });
  B.box(2, 6, 2, x, y + 3, z - 0.6, 0x93876e, { wob: 0.04 });
  for (const a of [-1, 1]) for (const b of [-1, 1]) B.box(0.28, 1.4, 0.28, x + a * 0.82, y + 6.7, z - 0.6 + b * 0.82, 0x93876e);
  B.cyl(0.16, 0.42, 0.6, 8, x, y + 6.7, z - 0.6, 0x8a6a30);
  B.add(new THREE.ConeGeometry(1.65, 2.2, 4), x, y + 8.5, z - 0.6, 0x4c3a33, { ry: Math.PI / 4 });
  B.box(0.7, 1.4, 0.1, x, y + 0.7, z - 1.62, 0x1d1511);
}
B.build(outside, new THREE.MeshBasicMaterial({ vertexColors: true }));
// paint the low morning sun onto every face
export const SUN = V(0.32, 0.27, 1).normalize();
const paint = new THREE.Color(),
  shadow = new THREE.Color(0x6a7596),
  sunny = new THREE.Color(0xffc488);
outside.children.forEach((m) => {
  m.castShadow = m.receiveShadow = false;
  const { normal: n, color: c } = m.geometry.attributes;
  for (let i = 0; i < c.count; i++) {
    const lit = Math.max(0, n.getX(i) * SUN.x + n.getY(i) * SUN.y + n.getZ(i) * SUN.z),
      sky = 0.55 + 0.25 * n.getY(i);
    paint.setRGB(
      shadow.r * sky + sunny.r * lit * 1.5,
      shadow.g * sky + sunny.g * lit * 1.5,
      shadow.b * sky + sunny.b * lit * 1.5,
    );
    c.setXYZ(i, c.getX(i) * paint.r * 1.5, c.getY(i) * paint.g * 1.5, c.getZ(i) * paint.b * 1.5);
  }
});
// the black way back down
const hole = new THREE.Mesh(
  new THREE.BoxGeometry(2, 2.9, 3.4),
  new THREE.MeshBasicMaterial({ color: 0x030304, side: THREE.BackSide, fog: false }),
);
hole.position.set(0, 1.5, -1.72);
outside.add(hole);
// sky, sun and far mountains
{
  const g = new THREE.SphereGeometry(180, 24, 14).toNonIndexed(),
    p = g.attributes.position,
    col = new Float32Array(p.count * 3),
    low = new THREE.Color(0xf6b27a),
    mids = new THREE.Color(0xb49ab0),
    top = new THREE.Color(0x38547f);
  for (let i = 0; i < p.count; i++) {
    const h = Math.max(0, p.getY(i) / 180);
    paint.copy(low).lerp(mids, Math.min(1, h * 3.2));
    if (h > 0.31) paint.lerp(top, Math.min(1, (h - 0.31) * 2));
    paint.toArray(col, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  outside.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false })));
}
const flat = (color) => new THREE.MeshBasicMaterial({ color, fog: false });
for (const [r, base, color] of [
  [150, 26, 0xc79aa0],
  [120, 16, 0xa98386],
]) {
  const pts = [];
  for (let k = 0; k < 40; k++) {
    const a = (k / 40) * Math.PI * 2,
      b = ((k + 1) / 40) * Math.PI * 2,
      m = (a + b) / 2,
      h = base * (0.45 + 0.55 * Math.abs(Math.sin(k * 2.3 + r)));
    pts.push(
      V(Math.cos(a - 0.09) * r, -6, Math.sin(a - 0.09) * r),
      V(Math.cos(m) * r, h, Math.sin(m) * r),
      V(Math.cos(b + 0.09) * r, -6, Math.sin(b + 0.09) * r),
    );
  }
  const mat = flat(color);
  mat.side = THREE.DoubleSide;
  outside.add(new THREE.Mesh(new THREE.BufferGeometry().setFromPoints(pts), mat));
}
const sun = new THREE.Mesh(new THREE.CircleGeometry(7, 12), flat(0xfff0cc));
sun.position.copy(SUN).multiplyScalar(110);
sun.lookAt(0, 0, 0);
outside.add(sun);
{
  const c = document.createElement('canvas'),
    g = c.getContext('2d');
  c.width = c.height = 128;
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,226,170,.75)');
  r.addColorStop(0.3, 'rgba(255,190,120,.3)');
  r.addColorStop(1, 'rgba(255,170,100,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
  const glow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: new THREE.CanvasTexture(c),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    }),
  );
  glow.position.copy(SUN).multiplyScalar(105);
  glow.scale.setScalar(85);
  outside.add(glow);
}
