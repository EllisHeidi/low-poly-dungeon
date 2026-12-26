// The Crawler. It lives in the catacombs, is blind, hears every step near it, and cannot smell or feel heat.
// It never kills. It bites, and its scream brings the Listener.
import * as THREE from './three.js';
import { rnd, clamp, pickOne, angDiff, calm, dist } from './util.js';
import { TUNE } from './config.js';
import { G, P, M } from './state.js';
import { share, players, standing, forBoth, captionForBoth } from './team.js';
import { S, I, ROOMS, mid, cell, solid, field, route, clearLine, freeNear, wading } from './map.js';
import { scene } from './world.js';
import { POLY } from './look.js';
import { part, joint, mat } from './beast.js';
import { makeEye, setEye } from './eyes.js';
import { model } from './puppet.js';
import { Cyclops } from './cyclops.js';
import { sfx as mySfx, caption as myCaption } from './sound.js';
import { toast } from './hud.js';
import { makeNoise } from './monster.js';

export const C = { x: 0, z: 0, yaw: 0, state: 'still', speed: 0, gait: 0 }; // everything it knows
const HOME = [
  [9, 7],
  [9, 9],
  [11, 8],
  [11, 7],
  [13, 9],
];

/* ---------- Its body: pale, thin, blind, six limbs that bend the wrong way ---------- */
const body = new THREE.Group(),
  limbs = [];
scene.add(body);
const skin = mat(0x8a8276, { emissive: 0x060605 }),
  dark = mat(0x4b433c),
  gum = mat(0x5a1414, { roughness: 0.3, emissive: 0x140202 }),
  tooth = mat(0xb5a78e);
const trunk = joint(body, 0, 0.44, 0);
trunk.rotation.x = Math.PI / 2; // built standing up, then laid down
part(
  trunk,
  [
    [-0.55, 0.07, 0.06],
    [-0.4, 0.14, 0.1],
    [-0.12, 0.1, 0.08],
    [0.12, 0.17, 0.13],
    [0.34, 0.2, 0.13],
    [0.46, 0.09, 0.08],
  ],
  skin,
  7,
);
for (let k = 0; k < 7; k++)
  part(
    joint(trunk, 0, -0.42 + k * 0.13, -0.1),
    [
      [-0.05, 0.02, 0.01],
      [0, 0.035, 0.05],
      [0.05, 0.02, 0.01],
    ],
    dark,
    4,
  );
const neck = joint(trunk, 0, 0.44, 0),
  skull = joint(neck, 0, 0.16, 0);
part(
  neck,
  [
    [-0.04, 0.07, 0.06],
    [0.16, 0.05, 0.05],
  ],
  skin,
  6,
);
part(
  skull,
  [
    [-0.08, 0.07, 0.07],
    [0.02, 0.13, 0.11],
    [0.14, 0.12, 0.12],
    [0.24, 0.05, 0.07],
  ],
  skin,
  8,
);
// on top of its head, looking forwards and up at you
const eyes = [-1, 1].map((s) => {
  const e = makeEye(skull, s * (POLY ? 0.07 : 0.082), POLY ? 0.17 : 0.185, POLY ? -0.08 : -0.1, s * 0.5, s * 0.3, 0.8);
  e.eye.rotation.x = -2.2;
  return e;
});
let rage = 0;
// the mouth opens sideways
const jaws = [-1, 1].map((s) => {
  const j = joint(skull, s * 0.03, 0.12, 0.05);
  part(
    j,
    [
      [0, 0.035, 0.07],
      [0.12, 0.03, 0.05],
      [0.24, 0.004, 0.01],
    ],
    gum,
    4,
  );
  for (let k = 0; k < 4; k++) {
    const t = part(
      j,
      [
        [0, 0.012, 0.012],
        [0.07, 0.001, 0.001],
      ],
      tooth,
      3,
    );
    t.position.set(-s * 0.012, 0.03 + k * 0.05, 0.03 - k * 0.012);
    t.rotation.z = s * 1.2;
  }
  return j;
});
for (const [y, long] of [
  [0.34, 1],
  [0.02, 1.1],
  [-0.38, 1.05],
])
  for (const s of [-1, 1]) {
    const turn = joint(body, s * 0.13, 0.44, y),
      hip = joint(turn, 0, 0, 0);
    part(
      hip,
      [
        [0.03, 0.04, 0.045],
        [-0.1, 0.05, 0.055],
        [-0.44 * long, 0.032, 0.035],
      ],
      skin,
      5,
    );
    const knee = joint(hip, 0, -0.43 * long, 0);
    part(
      knee,
      [
        [0.04, 0.04, 0.045],
        [-0.2, 0.034, 0.038],
        [-0.52 * long, 0.022, 0.025],
        [-0.74 * long, 0.003, 0.004],
      ],
      s > 0 && y > 0 ? dark : skin,
      5,
    );
    limbs.push({ turn, hip, knee, s, y, phase: limbs.length * 2.1 });
  }
// With the better graphics it is the one-eyed creature that pulls itself along on its hands
let one = null;
if (!POLY)
  model('cyclops')
    .then((file) => {
      for (const o of [...body.children]) o.visible = false;
      one = new Cyclops(file);
      for (const m of one.meshes) m.material.color.setHex(0x9a958c);
      body.add(one.root);
    })
    .catch(() => {});
const now = { go: 0, leap: 0, up: 0, tilt: 0, look: 0 };
function crawl(t) {
  const hunt = C.state === 'hunt',
    d = Math.min(...players().map((p) => (p.down || p.hidden ? 99 : dist(C, p)))),
    listen = C.state === 'listen',
    ease = (k, to, by) => (now[k] += (to - now[k]) * by);
  body.position.set(C.x, 0, C.z);
  body.rotation.y = C.yaw;
  ease('go', clamp(C.speed / 2.2, 0, 1), 0.2);
  ease('leap', hunt ? clamp((2.7 - d) / 1.2, 0, 1) : 0, 0.3); // the last steps it jumps at you
  ease('up', listen ? 0.8 : C.state === 'still' ? 0.15 : 0, 0.08);
  ease('tilt', listen ? Math.sin(t * 2.4) * 0.6 : Math.sin(t * 0.7) * 0.15, 0.1);
  ease('look', listen ? Math.sin(t * 1.7) * 0.9 : Math.sin(C.gait) * 0.12 * now.go, 0.15);
  const twitch = C.state === 'still' && Math.sin(t * 0.9) > 0.97 ? Math.sin(t * 50) * 0.12 : 0;
  one.crawl({ gait: C.gait, t, ...now, tilt: now.tilt + twitch });
  rage += ((hunt ? 1 : 0) - rage) * 0.2;
  setEye(one.eye, 1, rage);
}
function pose(t) {
  if (one) return crawl(t);
  const amp = clamp(C.speed / 3, 0, 1),
    twitch = C.state === 'still' && Math.sin(t * 0.9) > 0.97 ? Math.sin(t * 50) * 0.08 : 0;
  body.position.set(C.x, 0, C.z);
  body.rotation.y = C.yaw;
  trunk.position.y = 0.44 + Math.sin(C.gait * 2) * 0.03 * amp + Math.sin(t * 2.2) * 0.012;
  trunk.rotation.z = Math.sin(C.gait) * 0.12 * amp;
  // its head tilts to listen
  neck.rotation.x = -0.35 + (C.state === 'listen' ? Math.sin(t * 2.4) * 0.35 : 0) + twitch;
  skull.rotation.y = C.state === 'listen' ? Math.sin(t * 5) * 0.6 : twitch * 3;
  const gape = C.state === 'hunt' ? 0.5 + Math.sin(t * 30) * 0.12 : 0.07;
  rage += ((C.state === 'hunt' ? 1 : 0) - rage) * 0.2;
  eyes.forEach((e) => setEye(e, 1, rage));
  jaws[0].rotation.z = gape;
  jaws[1].rotation.z = -gape;
  for (const l of limbs) {
    const a = Math.sin(C.gait + l.phase) * amp,
      lift = Math.max(0, Math.cos(C.gait + l.phase)) * amp;
    l.turn.rotation.y = a * 0.55 - l.s * l.y * 1.3 + twitch * l.s;
    l.hip.rotation.z = l.s * (2.08 + lift * 0.35);
    l.knee.rotation.z = l.s * (-1.93 - lift * 0.1);
  }
}
/* ---------- What it does ---------- */
let T = P; // the player closest to it
const sfx = forBoth(mySfx, () => T),
  caption = captionForBoth(myCaption, () => T);
const reach = (x, z) => {
  const a = freeNear(x, z),
    b = freeNear(C.x, C.z);
  return field(cell(a.x), cell(a.z))[I(cell(b.x), cell(b.z))] * S;
};
const homes = () => HOME.filter(([x, z]) => !solid[I(x, z)]).map(([x, z]) => ({ x: mid(x), z: mid(z) }));
export function resetCrawler() {
  Object.assign(C, pickOne(homes()), {
    yaw: rnd(6),
    state: 'still',
    speed: 0,
    wait: 0,
    path: null,
    goal: null,
    click: 3,
    rest: 0,
  });
}
// monster.js tells it about every noise
export function crawlerHears(x, z, radius) {
  if (C.rest > 0 || C.state === 'flee' || G.scare) return;
  const far = reach(x, z);
  if (far < 0 || far > radius * TUNE.crawlerEars || far > 26) return;
  if (C.state !== 'hunt') {
    sfx.chitter({ x: C.x, y: 0.5, z: C.z });
    caption('Something clicks and scuttles', C, true);
  }
  Object.assign(C, { state: 'hunt', goal: freeNear(x, z), path: null });
  // close to you it needs no map
  const who = standing().find((p) => !p.hidden && dist({ x, z }, p) < 0.6);
  if (who) C.goal = { x: who.x, z: who.z };
}
// What the bite does to you, in your own game
export function bitten() {
  G.hurt = 1;
  G.shake = calm ? 0 : 0.08;
  mySfx.hit();
  if (P.hp > 1) P.hp--;
  toast(P.hp > 1 ? 'It bit you, and its scream calls the other one!' : 'You will not survive another wound. Hide!', 3);
}
function bite() {
  T === P ? bitten() : share('bitten');
  sfx.shriek({ x: C.x, y: 0.6, z: C.z });
  caption('The Crawler shrieks', C, true);
  Object.assign(C, {
    state: 'flee',
    goal: homes().sort((a, b) => dist(b, T) - dist(a, T))[0],
    path: null,
    rest: TUNE.crawlerRest,
  });
  makeNoise(T.x, T.z, 40, T);
}
export function crawlerTick(dt, t) {
  C.rest -= dt;
  const near = players().sort((a, b) => dist(C, a) - dist(C, b));
  T = near.find((p) => !p.down && !p.hidden) ?? near[0];
  const d = dist(C, T);
  if ((C.click -= dt) <= 0) {
    C.click = rnd(5, 12);
    if (C.state === 'still' && d < 13) {
      sfx.clicks({ x: C.x, y: 0.5, z: C.z });
      caption('Clicking', C);
    }
  }
  let want = 0;
  if (C.state === 'hunt') want = TUNE.crawlerSpeed;
  else if (C.state === 'flee') want = TUNE.crawlerSpeed * 1.1;
  else if (C.state === 'home') want = 1.3;
  else if (C.state === 'listen' && (C.wait -= dt) <= 0) Object.assign(C, { state: 'home', goal: pickOne(homes()), path: null });
  if (C.state === 'hunt' && !T.hidden && !T.down && d < 1.15 && clearLine(C.x, C.z, T.x, T.z, solid)) return bite();
  if (want && C.goal) {
    C.path ??= route(C.x, C.z, C.goal.x, C.goal.z);
    let next = null;
    if (C.path) {
      while (C.path.length > 1 && clearLine(C.x, C.z, C.path[1].x, C.path[1].z, solid, 0.4)) C.path.shift();
      next = C.path[0];
      if (C.path.length < 3 && clearLine(C.x, C.z, C.goal.x, C.goal.z, solid, 0.3)) next = C.goal;
    }
    if (!next || dist(next, C) < 0.25) {
      if (C.path?.length > 1) C.path.shift();
      else {
        const was = C.state;
        Object.assign(C, { goal: null, path: null, state: was === 'hunt' ? 'listen' : 'still', wait: rnd(2.5, 5) });
      }
      next = null;
    }
    if (next) {
      const a = Math.atan2(next.x - C.x, next.z - C.z);
      C.yaw += clamp(angDiff(a, C.yaw), -dt * 11, dt * 11);
      C.speed += (want - C.speed) * Math.min(1, dt * 9);
      const go = Math.min(C.speed * dt, dist(next, C));
      C.x += Math.sin(a) * go;
      C.z += Math.cos(a) * go;
    }
  } else C.speed *= Math.max(0, 1 - dt * 12);
  const before = C.gait;
  C.gait += C.speed * dt * 4.2;
  const stepped = (length) => C.speed > 0.4 && Math.floor(before / length) !== Math.floor(C.gait / length);
  if (stepped(1.4)) sfx.scuttle({ x: C.x, y: 0.1, z: C.z });
  // small quick splashes, not the heavy ones of the Listener
  if (stepped(2.8) && wading(C.x, C.z)) sfx.wade(0.95, { x: C.x, y: 0.1, z: C.z }, 1.35);
}
export function drawCrawler(t, on) {
  body.visible = on && dist(C, P) < 30;
  if (body.visible) pose(t);
}
