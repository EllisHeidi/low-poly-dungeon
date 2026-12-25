// Moves the camera, the lights and the monster's body each frame.
import { rnd, clamp, angDiff, calm, dist } from './util.js';
import { G, P, M } from './state.js';
import { corridors, lamps, flames } from './dungeon.js';
import { cam, torchLight, hand, flame, warmLights, coldLights, V } from './world.js';
import { beast, J, poseBeast } from './beast.js';

// Camera shots behind the title and the story: from, looking at, light, monster position and direction
const SHOTS = [
  { from: [7.3, 1.5, 36.4], at: [4.7, 1.4, 29], light: [8.6, 1.9, 35], beast: [7.05, 27.3, 0] },
  { from: [4.4, 1.5, 32.2], at: [10.4, 0.9, 38], light: [6.2, 2.2, 34] },
  { from: [43.4, 1.6, 33.4], at: [48.6, 1.4, 35.2], light: [43, 2, 34.4] },
  { from: [21.5, 1.35, 22.6], at: [25.6, 1.75, 21.8], light: [20.4, 1.4, 24.6], beast: [25.2, 21.9, -1.75] },
  { from: [6.9, 1.15, 33.5], at: [8.7, 0.75, 30.4], light: [6.4, 1.8, 33.2] },
];
// Move the shared lights to the nearest lamps. They fade with distance, so you never see one jump.
function shareLights(lights, places, at, power) {
  const near = places.map((p) => [dist(p, at), p]).sort((a, b) => a[0] - b[0]);
  lights.forEach((l, i) => {
    const [d, p] = near[i],
      edge = near[lights.length][0];
    l.position.set(p.x, p.y, p.z);
    l.intensity = (p.power ?? 1) * power * clamp((edge - d) / 2.5, 0, 1);
  });
}
function shot(t) {
  const s = SHOTS[G.mode === 'title' ? 0 : G.shot + 1],
    sway = calm ? 0 : Math.sin(t * 0.16) * 0.35;
  cam.position.set(...s.from);
  cam.lookAt(s.at[0], s.at[1], s.at[2] + sway);
  torchLight.position.set(...s.light);
  beast.visible = !!s.beast;
  if (s.beast) {
    beast.position.set(s.beast[0], 0, s.beast[1]);
    beast.rotation.y = s.beast[2];
    poseBeast(0, 'listen', t, 0);
  }
}
export function dieTick(dt) {
  // it pulls you round to face it
  const pull = clamp(G.dieTime / 0.35, 0, 1) * 0.3,
    d = dist(M, P) || 1,
    to = d + (1.25 - d) * pull;
  M.x = P.x - ((P.x - M.x) / d) * to;
  M.z = P.z - ((P.z - M.z) / d) * to;
  M.yaw = Math.atan2(P.x - M.x, P.z - M.z);
  P.yaw += angDiff(M.yaw, P.yaw) * Math.min(1, dt * 12);
  P.y += (1.6 - P.y) * Math.min(1, dt * 8);
  P.torch = true;
  P.fuel = Math.max(P.fuel, 0.2);
  if (!calm) G.shake = 0.03;
  const face = J.head.getWorldPosition(V());
  P.pitch +=
    (Math.atan2(face.y - 0.08 - P.y, Math.max(0.3, Math.hypot(face.x - P.x, face.z - P.z))) - P.pitch) * Math.min(1, dt * 12);
}
export function viewTick(dt, t) {
  const story = G.mode === 'title' || G.mode === 'intro',
    near = story || M.state === 'asleep' ? 0 : clamp(1 - dist(M, P) / 8, 0, 1); // the flame shivers when it is close
  const steady = 0.86 + Math.sin(t * 13) * 0.05 + Math.sin(t * 23.7) * 0.05 + Math.random() * (0.05 + near * 0.35) - near * 0.2,
    dim = G.gutter > 0 ? 0.12 + Math.random() * 0.25 : 1;
  const want = story ? 30 * steady : P.torch ? 27 * steady * dim * clamp(0.45 + P.fuel * 4, 0.45, 1) : 0;
  torchLight.intensity += (want - torchLight.intensity) * Math.min(1, dt * (dim < 1 ? 25 : 10));
  hand.visible = !story && G.mode !== 'dying' && !P.hidden && !G.lock;
  flame.visible = P.torch;
  flame.scale.set(1, (0.85 + steady * 0.25 + Math.sin(t * 17) * 0.09) * (dim < 1 ? 0.45 : 1), 1);
  flame.rotation.z = Math.sin(t * 7) * (0.09 + near * 0.2);
  const lit = G.candlesOut <= 0;
  flames.forEach((f, i) => {
    f.visible = lit;
    f.scale.y = f.scale.x * (1 + Math.sin(t * 9 + i * 2) * 0.16);
  });
  shareLights(warmLights, lamps, story ? cam.position : P, lit ? 1 + Math.sin(t * 8) * 0.12 : 0);
  shareLights(coldLights, corridors, story ? cam.position : P, 17);
  if (story) return shot(t);
  const bob = calm ? 0 : Math.sin(P.bob * Math.PI * 2) * 0.018 * (P.moving / 2.5),
    s = G.shake;
  G.shake *= Math.exp(-dt * 5);
  cam.position.set(P.x + rnd(-s, s), P.y + bob + rnd(-s, s), P.z + rnd(-s, s));
  cam.rotation.set(P.pitch, P.yaw, 0);
  cam.position.x += 0.0013; // never exactly level with a wall edge, which draws as a black patch
  cam.position.z += 0.0017;
  if (P.hidden) {
    cam.position.x += Math.sin(P.hidden.face) * 0.42;
    cam.position.z += Math.cos(P.hidden.face) * 0.42;
  }
  hand.position.set((cam.aspect < 1 ? 0.13 : 0.27) + Math.sin(P.bob * Math.PI) * 0.012, -0.13 + bob * 0.6, -0.42);
  const c = Math.cos(P.yaw),
    n = Math.sin(P.yaw);
  torchLight.position.set(P.x + c * 0.2 - n * 0.15, P.y + 0.12, P.z - n * 0.2 - c * 0.15);
  beast.visible = M.state !== 'asleep';
  beast.position.set(M.x, 0, M.z);
  beast.rotation.y = M.yaw;
  poseBeast(M.speed, M.stun > 0 ? 'chase' : M.speed < 0.2 && M.state !== 'chase' ? 'listen' : M.state, t, M.gait);
}
