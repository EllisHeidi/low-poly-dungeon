// Moves the camera, the lights and the monster's body each frame.
import { rnd, clamp, angDiff, calm, dist } from './util.js';
import { TUNE } from './config.js';
import { POLY, clock } from './look.js';
import { G, P, M } from './state.js';
import { corridors, lamps, flames, dawn, entryLight, shaft, grate, glows, beams, dust } from './dungeon.js';
import { drawLock } from './lockview.js';
import { cam, torchLight, hand, flame, warmLights, coldLights, skyLight, gateLight, moon, V } from './world.js';
import { beast, faceAt, poseBeast, openEyes } from './beast.js';
import { waterTick } from './water.js';
import { C, drawCrawler } from './crawler.js';
import { drawCaptives } from './captives.js';
import { drawFriend } from './friend.js';
import { drawHaunt } from './haunt.js';
import { drawScare } from './scares.js';

// Move the shared lights to the nearest lamps. They fade with distance, so you never see one jump.
function shareLights(lights, places, at, power, plain) {
  const near = places.map((p) => [dist(p, at), p]).sort((a, b) => a[0] - b[0]);
  lights.forEach((l, i) => {
    const [d, p] = near[i],
      edge = near[lights.length][0];
    l.position.set(p.x, p.y, p.z);
    if (p.color) l.color.setHex(p.color);
    else l.color.setHex(plain);
    l.intensity = (p.power ?? 1) * power * clamp((edge - d) / 2.5, 0, 1);
  });
}
export function dieTick(dt) {
  // it pulls you round to face it
  const pull = clamp(G.dieTime / 0.35, 0, 1) * 0.3,
    d = dist(M, P) || 1,
    to = d + (1.42 - d) * pull;
  M.x = P.x - ((P.x - M.x) / d) * to;
  M.z = P.z - ((P.z - M.z) / d) * to;
  M.yaw = Math.atan2(P.x - M.x, P.z - M.z);
  P.yaw += angDiff(M.yaw, P.yaw) * Math.min(1, dt * 12);
  P.y += (1.6 - P.y) * Math.min(1, dt * 8);
  P.torch = true;
  P.fuel = Math.max(P.fuel, 0.2);
  if (!calm) G.shake = 0.03;
  const face = faceAt();
  P.pitch +=
    (Math.atan2(face.y - 0.08 - P.y, Math.max(0.3, Math.hypot(face.x - P.x, face.z - P.z))) - P.pitch) * Math.min(1, dt * 12);
}
let rage = 0;
export function viewTick(dt, t) {
  clock.value = t;
  const film = G.mode === 'film',
    near = film || M.state === 'asleep' ? 0 : clamp(1 - dist(M, P) / 8, 0, 1); // the flame shivers when it is close
  const steady = 0.86 + Math.sin(t * 13) * 0.05 + Math.sin(t * 23.7) * 0.05 + Math.random() * (0.05 + near * 0.35) - near * 0.2,
    dim = G.gutter > 0 ? 0.12 + Math.random() * 0.25 : 1;
  const want = film ? G.glow * steady : P.torch ? 27 * steady * dim * clamp(0.45 + P.fuel * 4, 0.45, 1) : 0;
  // the story is filmed with more light. In the game your torch only reaches a few steps
  torchLight.distance += ((film ? 18 : 10) - torchLight.distance) * (film ? 1 : Math.min(1, dt * 0.8));
  torchLight.intensity += (want - torchLight.intensity) * Math.min(1, dt * (dim < 1 ? 25 : 10));
  hand.visible = film ? G.hand : G.mode !== 'dying' && !P.hidden && !P.down && !G.lock;
  flame.visible = P.torch || film;
  // lighting and dousing: the torch comes down in front of you, shakes, and goes back up
  const act = P.torchAct,
    dip = act ? Math.sin(clamp(act.t / (act.lighting ? TUNE.torchLight : TUNE.torchOut), 0, 1) * Math.PI) : 0,
    spark = act?.lighting && act.t > 0.25 && (act.t < 0.6 || act.t > 0.95);
  if (spark && !film) torchLight.intensity = 2.5 + Math.random() * 2;
  hand.rotation.set(-0.05 - dip * 0.55, dip * 0.25, 0.16 + dip * (act?.lighting ? 0.35 + Math.sin(t * 34) * 0.05 : 0.7));
  const held = spark ? 0.5 : flame.visible ? 1 : 0.06 + 0.2 * (1 - G.dark); // with the torch out you hardly see your own hand
  hand.children.forEach((m) => m.isMesh && m.material.color.setScalar(POLY ? held : held * 1.7));
  flame.scale.set(1, (0.85 + steady * 0.25 + Math.sin(t * 17) * 0.09) * (dim < 1 ? 0.45 : 1), 1);
  flame.rotation.z = Math.sin(t * 7) * (0.09 + near * 0.2);
  const light = 1 - G.dark;
  skyLight.intensity = (film ? 0.2 : 0.07) * Math.max(light, G.hunted && !G.scare ? 0.75 : 0.03);
  gateLight.intensity = 9 * (G.hunted && !G.scare ? 1 : light);
  moon.intensity = 38 * light;
  dawn.material.color.setHex(0x9cc4ea).multiplyScalar(Math.max(light, G.hunted && !G.scare ? 1 : 0));
  entryLight.material.color.setHex(0x9cc4ea).multiplyScalar(film ? light : 0.05);
  waterTick(t, calm, film ? cam.position : P, { x: P.x, z: P.z, speed: film ? 0 : P.moving }, M, C);
  grate.visible = shaft.visible = light > 0.3;
  beams.visible = dust.visible = light > 0.2;
  if (!calm) dust.position.set(Math.sin(t * 0.11) * 0.25, Math.sin(t * 0.17) * 0.18, Math.cos(t * 0.13) * 0.25);
  const burning = (o) => lit && !(o.userData.lamp?.out > G.time && !film);
  const lit = G.candlesOut <= 0 && light > 0.25;
  flames.forEach((f, i) => {
    f.visible = burning(f);
    f.scale.y = f.scale.x * (1 + Math.sin(t * 9 + i * 2) * 0.16);
  });
  glows.forEach((g, i) => {
    g.visible = burning(g);
    g.material.opacity = g.userData.power * (0.85 + Math.sin(t * 9 + i * 2) * 0.09 + Math.sin(t * 21 + i) * 0.06);
  });
  shareLights(
    warmLights,
    film ? lamps : lamps.filter((l) => !(l.out > G.time)),
    film ? cam.position : P,
    lit ? (1 + Math.sin(t * 8) * 0.12) * light * 0.38 : 0,
    0xff9440,
  );
  shareLights(coldLights, corridors, film ? cam.position : P, (film ? 4.5 : 1.5) * light, 0x3f9dff);
  drawFriend(dt, t, G.mode === 'play' || G.mode === 'dying');
  drawCrawler(t, G.mode === 'play' || G.mode === 'dying');
  drawLock(t, dt);
  drawCaptives(t, G.mode === 'play' || G.mode === 'dying');
  if (film) {
    drawHaunt(t, false);
    hand.position.set(cam.aspect < 1 ? 0.13 : 0.27, -0.13, -0.42);
    return; // cinema.js moves the camera
  }
  // black eyes with a white dot, until it has found you
  const found = G.mode === 'dying' || (M.state === 'chase' && M.stun <= 0);
  rage += ((found ? 1 : 0) - rage) * Math.min(1, dt * (found ? 14 : 1.5));
  openEyes(1, rage);
  const bob = calm ? 0 : Math.sin(P.bob * Math.PI * 2) * 0.018 * (P.moving / 2.5),
    s = G.shake;
  G.shake *= Math.exp(-dt * 5);
  cam.position.set(P.x + rnd(-s, s), P.y + bob + rnd(-s, s), P.z + rnd(-s, s));
  cam.rotation.set(P.pitch, P.yaw, P.down && G.mode === 'play' ? 0.45 : 0);
  cam.position.x += 0.0013; // never exactly level with a wall edge, which draws as a black patch
  cam.position.z += 0.0017;
  if (P.hidden) {
    cam.position.x += Math.sin(P.hidden.face) * 0.42;
    cam.position.z += Math.cos(P.hidden.face) * 0.42;
  }
  hand.position.set(
    (cam.aspect < 1 ? 0.13 : 0.27) + Math.sin(P.bob * Math.PI) * 0.012 - dip * 0.06,
    -0.13 + bob * 0.6 - dip * 0.1,
    -0.42,
  );
  const c = Math.cos(P.yaw),
    n = Math.sin(P.yaw);
  torchLight.position.set(P.x + c * 0.2 - n * 0.15, P.y + 0.12, P.z - n * 0.2 - c * 0.15);
  beast.visible = M.state !== 'asleep';
  beast.position.set(M.x, 0, M.z);
  beast.rotation.y = M.yaw;
  poseBeast(M.speed, M.stun > 0 ? 'chase' : M.speed < 0.2 && M.state !== 'chase' ? 'listen' : M.state, t, M.gait);
  drawHaunt(t, G.mode === 'play' && !G.scare);
  drawScare(t);
}
