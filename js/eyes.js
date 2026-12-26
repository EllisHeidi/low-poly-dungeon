// The eyes of every creature: black with a small white dot. They burn red once it has found you.
import * as THREE from './three.js';
import { POLY } from './look.js';

const halo = (() => {
  const c = document.createElement('canvas'),
    g = c.getContext('2d');
  c.width = c.height = 64;
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,.95)');
  r.addColorStop(0.25, 'rgba(255,255,255,.35)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
})();
export function makeEye(parent, x, y, z, turn, tilt, size = 1) {
  const eye = new THREE.Group(),
    ball = new THREE.Mesh(new THREE.IcosahedronGeometry(0.047 * size, 1), new THREE.MeshBasicMaterial({ fog: false })),
    dot = new THREE.Mesh(new THREE.IcosahedronGeometry(0.0115 * size, 1), new THREE.MeshBasicMaterial({ fog: false })),
    glow = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: halo, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }),
    );
  ball.scale.set(1, 0.78, 0.5);
  ball.rotation.z = tilt;
  dot.position.z = 0.022 * size;
  if (!POLY) {
    ball.geometry = new THREE.SphereGeometry(0.043 * size, 24, 16);
    dot.geometry = new THREE.SphereGeometry(0.008 * size, 12, 8);
  }
  glow.position.z = 0.05 * size;
  eye.add(ball, dot, glow);
  eye.position.set(x, y, z);
  eye.rotation.y = turn;
  parent.add(eye);
  return { eye, ball, dot, glow, size };
}
const BLACK = new THREE.Color(0x020203),
  RED = new THREE.Color(0xff1206),
  WHITE = new THREE.Color(0xffffff),
  HOT = new THREE.Color(0xffc9b0);
// open: 0 = shut, 1 = wide open.   rage: 0 = black with a white dot, 1 = red
export function setEye({ eye, ball, dot, glow, size }, open, rage) {
  eye.visible = open > 0.02;
  eye.scale.y = open;
  ball.material.color.lerpColors(BLACK, RED, rage);
  dot.material.color.lerpColors(WHITE, HOT, rage);
  glow.material.color.lerpColors(WHITE, RED, rage);
  glow.material.opacity = open * ((!POLY ? 0.14 : 0.4) + rage * 0.6);
  glow.scale.setScalar((!POLY ? 0.13 + rage * 0.07 : 0.15 + rage * 0.21) * size);
}
