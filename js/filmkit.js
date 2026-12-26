// The tools every story scene uses: moving the camera, fading, and lighting the shot.
import { $, clamp, calm } from './util.js';
import { G, P, M } from './state.js';
import { cam, torchLight } from './world.js';
import { beast, poseBeast } from './beast.js';

export const smooth = (a, b, v) => {
  const k = clamp((v - a) / (b - a), 0, 1);
  return k * k * (3 - 2 * k);
};
export const turn = (a, b, v) => (calm ? (v > (a + b) / 2 ? 1 : 0) : smooth(a, b, v)); // cut instead of swinging round
export const mix = (a, b, k) => a + (b - a) * k;
export const fade = (k, color = '#030306') => {
  $('fade').style.background = color;
  $('fade').style.opacity = k;
};
const wide = () => (cam.aspect < 1 ? 84 : 72);
export const zoom = (k) => {
  cam.fov = wide() * k;
  cam.updateProjectionMatrix();
};
// Your ears go where the camera goes
export function look(x, y, z, ax, ay, az, roll = 0) {
  const s = calm ? 0 : G.shake;
  cam.position.set(x + (Math.random() - 0.5) * s, y + (Math.random() - 0.5) * s, z + (Math.random() - 0.5) * s);
  cam.lookAt(ax, ay, az);
  if (!calm) cam.rotateZ(roll);
  Object.assign(P, { x, z, yaw: Math.atan2(x - ax, z - az) });
}
export const lamp = (pos, power) => {
  torchLight.position.set(...pos);
  G.glow = power;
};
export const showBeast = (x, z, yaw, speed, mode, t, gait = 0) => {
  beast.visible = true;
  beast.position.set(x, 0, z);
  beast.rotation.y = yaw;
  Object.assign(M, { x, z });
  poseBeast(speed, mode, t, gait);
};
