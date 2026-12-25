import * as THREE from './three.js';
import { clamp } from './util.js';
import { scene } from './world.js';

/* ---------- The monster: a black shape with blind white eyes, two legs and very long arms ---------- */
const skin = new THREE.MeshStandardMaterial({
    color: 0x2a2120,
    roughness: 0.75,
    flatShading: true,
    emissive: 0x04060a,
    emissiveIntensity: 1,
  }),
  dark = new THREE.MeshStandardMaterial({ color: 0x1c1616, roughness: 0.7, flatShading: true }),
  maw = new THREE.MeshStandardMaterial({ color: 0x3a090a, roughness: 0.35, flatShading: true, emissive: 0x2a0203 }),
  tooth = new THREE.MeshStandardMaterial({ color: 0x9a8f78, roughness: 0.6, flatShading: true });
const joint = (par, x, y, z) => {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  par.add(g);
  return g;
};
const meshOn = (par, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s) => {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  if (s) m.scale.set(...s);
  m.castShadow = true;
  m.receiveShadow = true;
  par.add(m);
  return m;
};
const limb = (par, r1, r2, L, mat = skin) => meshOn(par, new THREE.CylinderGeometry(r1, r2, L, 5), mat, 0, -L / 2, 0);
export const beast = new THREE.Group();
scene.add(beast);
export const J = {};
J.hips = joint(beast, 0, 1.12, 0);
meshOn(J.hips, new THREE.IcosahedronGeometry(0.2, 0), dark, 0, 0, 0, 0, 0, 0, [1.1, 0.8, 0.9]);
J.spine = joint(J.hips, 0, 0.05, 0);
J.spine.rotation.x = 0.55;
meshOn(J.spine, new THREE.CylinderGeometry(0.23, 0.12, 0.5, 6), skin, 0, 0.27, 0);
meshOn(J.spine, new THREE.CylinderGeometry(0.3, 0.24, 0.4, 7), skin, 0, 0.66, 0, 0, 0, 0, [1.25, 1, 0.8]);
for (let k = 0; k < 4; k++)
  for (const s of [-1, 1])
    meshOn(J.spine, new THREE.BoxGeometry(0.24, 0.035, 0.05), dark, s * 0.13, 0.5 + k * 0.1, 0.2, 0, s * 0.5, s * -0.25);
for (let k = 0; k < 6; k++) meshOn(J.spine, new THREE.ConeGeometry(0.045, 0.2, 4), dark, 0, 0.18 + k * 0.14, -0.2, -1.9, 0, 0);
J.neck = joint(J.spine, 0, 0.84, 0.05);
J.neck.rotation.x = 0.35;
meshOn(J.neck, new THREE.CylinderGeometry(0.075, 0.11, 0.34, 5), skin, 0, 0.15, 0);
J.head = joint(J.neck, 0, 0.32, 0.02);
J.head.rotation.x = -0.75;
meshOn(J.head, new THREE.IcosahedronGeometry(0.19, 1), skin, 0, 0.07, 0.04, 0, 0, 0, [0.86, 0.95, 1.1]);
meshOn(J.head, new THREE.CylinderGeometry(0.09, 0.13, 0.26, 5), skin, 0, -0.01, 0.15, Math.PI / 2, 0, 0, [1, 1, 0.65]);
meshOn(J.head, new THREE.BoxGeometry(0.15, 0.05, 0.2), maw, 0, -0.085, 0.12);
// eyes that glow in the dark, each with a soft halo
const halo = (() => {
  const c = document.createElement('canvas'),
    g = c.getContext('2d');
  c.width = c.height = 64;
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(235,243,255,.9)');
  r.addColorStop(0.25, 'rgba(200,220,255,.35)');
  r.addColorStop(1, 'rgba(160,190,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
})();
const eyes = [];
for (const s of [-1, 1]) {
  const eye = new THREE.Mesh(new THREE.OctahedronGeometry(0.03), new THREE.MeshBasicMaterial({ color: 0xf4f8ff, fog: false }));
  eye.position.set(s * 0.075, 0.085, 0.235);
  J.head.add(eye);
  const glow = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: halo, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }),
  );
  glow.scale.setScalar(0.24);
  glow.position.set(s * 0.078, 0.085, 0.27);
  J.head.add(glow);
  eyes.push([eye, glow]);
}
for (let k = 0; k < 7; k++)
  meshOn(
    J.head,
    new THREE.ConeGeometry(0.016, 0.1, 4),
    tooth,
    -0.09 + k * 0.03,
    -0.1,
    0.25 - Math.abs(k - 3) * 0.018,
    Math.PI,
    0,
    0,
  );
J.jaw = joint(J.head, 0, -0.08, 0.0);
meshOn(J.jaw, new THREE.BoxGeometry(0.2, 0.05, 0.27), skin, 0, -0.04, 0.12);
for (let k = 0; k < 6; k++)
  meshOn(J.jaw, new THREE.ConeGeometry(0.014, 0.08, 4), tooth, -0.075 + k * 0.03, 0.02, 0.23 - Math.abs(k - 2.5) * 0.015);
for (const s of [-1, 1]) {
  const k = s < 0 ? 'L' : 'R';
  const a = (J['arm' + k] = joint(J.spine, s * 0.34, 0.76, 0.02));
  meshOn(a, new THREE.IcosahedronGeometry(0.1, 0), dark);
  limb(a, 0.07, 0.05, 0.66);
  const f = (J['fore' + k] = joint(a, 0, -0.66, 0));
  limb(f, 0.055, 0.035, 0.7);
  const h = (J['hand' + k] = joint(f, 0, -0.7, 0));
  meshOn(h, new THREE.BoxGeometry(0.11, 0.12, 0.05), dark, 0, -0.04, 0);
  for (let c = 0; c < 4; c++)
    meshOn(h, new THREE.ConeGeometry(0.018, 0.3, 4), dark, -0.05 + c * 0.034, -0.22, 0.02, Math.PI - 0.2, 0, (c - 1.5) * 0.12);
  const t = (J['leg' + k] = joint(J.hips, s * 0.15, -0.03, 0));
  limb(t, 0.1, 0.06, 0.56);
  const sh = (J['shin' + k] = joint(t, 0, -0.55, 0));
  limb(sh, 0.055, 0.035, 0.58, dark);
  const ft = (J['foot' + k] = joint(sh, 0, -0.56, 0));
  meshOn(ft, new THREE.BoxGeometry(0.13, 0.06, 0.32), dark, 0, 0, 0.1);
}

// 0 = shut, 1 = wide open
export function openEyes(k) {
  for (const [eye, glow] of eyes) {
    eye.visible = glow.visible = k > 0.02;
    eye.scale.y = k;
    glow.scale.set(0.24, 0.24 * (0.25 + 0.75 * k), 1);
    glow.material.opacity = k;
  }
}
export function poseBeast(speed, mode, t, gait) {
  const amp = clamp(speed / 3, 0, 1) * 0.6 + (speed > 0.1 ? 0.18 : 0),
    run = mode === 'chase' ? 1 : 0;
  for (const [k, o] of [
    ['L', 0],
    ['R', Math.PI],
  ]) {
    const s = Math.sin(gait + o),
      c = Math.cos(gait + o);
    J['leg' + k].rotation.x = -0.35 - s * amp;
    J['shin' + k].rotation.x = 0.7 + Math.max(0, c) * amp * 1.1;
    J['foot' + k].rotation.x = -0.35 + s * amp * 0.3;
    const reach = run ? -1.25 + Math.sin(gait * 0.5 + o) * 0.25 : -0.55 + s * amp * 0.7;
    J['arm' + k].rotation.x += (reach - J['arm' + k].rotation.x) * 0.2;
    J['arm' + k].rotation.z = (k === 'L' ? -1 : 1) * (run ? 0.3 : 0.12);
    J['fore' + k].rotation.x = run ? -0.45 : -0.25 - Math.abs(s) * amp * 0.3;
  }
  J.hips.position.y = 1.1 + Math.abs(Math.cos(gait)) * 0.05 * amp;
  J.spine.rotation.x = 0.55 + run * 0.2 + Math.sin(t * 1.6) * 0.025;
  J.spine.rotation.z = Math.sin(gait) * 0.06 * amp;
  const listen = mode === 'listen';
  J.head.rotation.z = listen ? Math.sin(t * 1.1) * 0.5 + (Math.sin(t * 7) > 0.93 ? 0.25 : 0) : Math.sin(t * 2.3) * 0.08;
  J.head.rotation.y = listen ? Math.sin(t * 0.8) * 0.8 : 0;
  J.jaw.rotation.x = run ? 0.55 + Math.sin(t * 22) * 0.08 : 0.08 + Math.sin(t * 1.6) * 0.06;
}
