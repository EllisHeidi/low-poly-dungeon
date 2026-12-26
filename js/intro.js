// The story you watch before the first game: the warden calls you in, you learn what he keeps here,
// you find your lock opened from the inside, and he shuts you in. It is filmed inside the real dungeon.
// You see a shadow, a claw and something behind a gate, but never a whole creature.
// Lines and cues are in seconds. The last shot ends exactly where the game begins.
import * as THREE from './three.js';
import { rnd, clamp, calm } from './util.js';
import { G } from './state.js';
import { mid } from './map.js';
import { scene, Builder } from './world.js';
import { beast, joint, mat, part } from './beast.js';
import { gateObj, entryObj } from './objects.js';
import { guard, placeGuard, guardLight } from './guard.js';
import { smooth, turn, mix, fade, zoom, look, lamp } from './filmkit.js';
import { sfx } from './sound.js';
import { hangPadlock } from './props.js';

const TOMBS = 10,
  GATE = 19.5,
  CORNER = 30,
  RUN = 39.5,
  TITLE = 50,
  MATCH = 52.6;
const HERE = { x: mid(15), z: mid(30) }; // where the game begins
const EDGE = { x: 25.95, z: 17.95 }; // the corner of a tomb, where the claw comes round
const props = new THREE.Group();
props.visible = false;
scene.add(props);
export const clearIntro = () => {
  props.visible = false;
  gateObj.rotation.z = entryObj.position.y = 0;
  guard.visible = false;
};

/* ---------- Things that are only in the film ---------- */
const rust = 0x4a4240;
function chain(x, y, z, links, lean = 0) {
  const o = joint(props, x, y, z),
    b = new Builder();
  for (let k = 0; k < links; k++) b.box(0.07, 0.17, 0.028, 0, -0.07 - k * 0.14, 0, rust, { ry: k % 2 ? Math.PI / 2 : 0 });
  b.build(o);
  o.rotation.z = lean;
  return { o, lean, at: rnd(6) };
}
const hanging = [
  chain(mid(12) + 0.5, 3.2, mid(7) - 0.55, 9),
  chain(mid(10) + 0.4, 3.2, mid(7) + 0.5, 12),
  chain(mid(17) - 0.2, 3.3, mid(4) + 0.4, 11),
  chain(mid(19) + 0.3, 3.3, mid(5), 8),
];
// two chains crossed over the big gate
const locked = [chain(mid(18) - 0.85, 2.75, mid(2) + 0.86, 17, 0.72), chain(mid(18) + 0.85, 2.75, mid(2) + 0.9, 17, -0.72)];

const mist = (() => {
  const c = document.createElement('canvas'),
    g = c.getContext('2d');
  c.width = c.height = 64;
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)');
  r.addColorStop(0.5, 'rgba(255,255,255,.35)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  const map = new THREE.CanvasTexture(c);
  return [
    [11, 7, 7],
    [18, 5, 6],
    [13, 9, 3],
  ].flatMap(([x, z, n]) =>
    Array.from({ length: n }, () => {
      const s = new THREE.Sprite(
        new THREE.SpriteMaterial({ map, color: 0x6d7c92, transparent: true, opacity: 0.1, depthWrite: false }),
      );
      s.scale.set(rnd(2.4, 3.6), rnd(0.8, 1.3), 1);
      s.userData = { x: mid(x) + rnd(-3, 3), z: mid(z) + rnd(-1.2, 1.2), at: rnd(6) };
      s.position.set(s.userData.x, rnd(0.2, 0.6), s.userData.z);
      props.add(s);
      return s;
    }),
  );
})();

// The shadow of the small one: a flat shape with six legs that work as it runs
const black = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.82, side: 2, depthWrite: false });
const shadow = joint(props, 0, 0.07, 0),
  legs = [];
{
  const spot = new THREE.Mesh(new THREE.CircleGeometry(0.2, 9), black);
  spot.rotation.x = -Math.PI / 2;
  spot.scale.set(1, 2.6, 1);
  shadow.add(spot);
  for (const s of [-1, 1])
    for (const z of [-0.32, 0, 0.32]) {
      const l = joint(shadow, s * 0.12, 0, z),
        m = new THREE.Mesh(
          new THREE.BufferGeometry().setFromPoints(
            [
              [0, -0.05],
              [0, 0.05],
              [0.42, -0.14],
              [0.42, -0.22],
              [0.85, 0.12],
            ].map(([a, b]) => new THREE.Vector3(a * s, 0, b)),
          ),
          black,
        );
      m.geometry.setIndex([0, 1, 2, 0, 2, 3, 3, 2, 4]);
      l.add(m);
      legs.push(l);
    }
}

// Whatever is behind the gate: a heavy back that blocks the light. No face and no arms
const bulk = joint(props, mid(18), 0, mid(1) + 0.9);
part(
  bulk,
  [
    [-1.6, 0.8, 0.5],
    [-0.6, 0.98, 0.6, 0.05],
    [0.2, 0.86, 0.62, -0.08],
    [0.62, 0.52, 0.5, 0.1],
    [0.86, 0.12, 0.2, 0.16],
  ],
  new THREE.MeshBasicMaterial({ color: 0x010102 }),
  7,
);

// A hand of the big one. Each finger is three pieces that bend round the corner
const skin = mat(0x6e6166, { emissive: 0x050508 }),
  nail = mat(0x3a2d30, { roughness: 0.45 });
const claw = joint(props, EDGE.x, 1.45, EDGE.z),
  fingers = [0.24, 0.09, -0.06, -0.22].map((y, k) => {
    const long = [0.9, 1.08, 1, 0.8][k],
      bone = (par, x, length, wide, material, tip = 0.8) => {
        const j = joint(par, x, 0, 0),
          m = part(
            j,
            [
              [-0.02, wide * 1.15, wide * 1.15],
              [length * 0.5, wide * 0.8, wide * 0.8],
              [length, wide * tip, wide * tip],
            ],
            material,
            5,
          );
        m.rotation.z = -Math.PI / 2;
        return j;
      };
    const a = bone(claw, -0.24, 0.36 * long, 0.05, skin),
      b = bone(a, 0.35 * long, 0.27 * long, 0.043, skin),
      c = bone(b, 0.26 * long, 0.34 * long, 0.036, nail, 0.05);
    a.position.y = y;
    a.position.z = 0.12;
    return [a, b, c, k];
  });

// Your own padlock, open, on the floor between the tombs
const padlock = joint(props, EDGE.x + 0.95, 0.1, EDGE.z - 0.65);
padlock.rotation.y = 0.5;
const lying = joint(padlock, 0, -0.045, 0);
lying.rotation.x = -Math.PI / 2;
hangPadlock(lying, 1.4, 0.75, () => {
  const b = new Builder();
  b.box(0.3, 0.12, 0.26, 0, 0, 0, 0xb08a3e, { wob: 0.004 })
    .cyl(0.034, 0.034, 0.02, 7, 0, 0.065, 0.02, 0x0a0605)
    .box(0.026, 0.02, 0.08, 0, 0.065, 0.06, 0x0a0605);
  b.build(padlock);
  const shackle = new THREE.Mesh(
    new THREE.TorusGeometry(0.1, 0.024, 5, 9, Math.PI),
    new THREE.MeshLambertMaterial({ color: 0x8d8d98 }),
  );
  shackle.rotation.x = -Math.PI / 2;
  shackle.position.set(0.12, 0, -0.17);
  shackle.rotation.z = -0.55; // sprung open
  padlock.add(shackle);
});

/* ---------- The scenes ---------- */
const at = (x, y, z) => ({ x, y, z }),
  behindGate = at(mid(18), 1.2, mid(1)),
  crypt = at(mid(10), 0.6, mid(8)),
  way = at(mid(15), 1, mid(32)); // the way you came in
const every = (from, n, gap, act) => Array.from({ length: n }, (_, k) => [from + k * gap, () => act(k)]);
const shake = (v) => () => (G.shake = v);

export const intro = {
  length: 58,
  lines: [
    [1.4, 3.2, 'You built every lock in this prison.'],
    [5.2, 4.2, 'Tonight Warden Harrow sent for you. One lock was open.'],
    [11, 3.2, 'The first prisoner lives among the tombs.'],
    [14.8, 3.8, 'It is blind. It hunts by sound.'],
    [20.6, 3.4, 'When it screams, the second one comes.'],
    [25, 4.2, 'The warden made that one himself. You never asked from what.'],
    [31, 2.8, 'Nobody had broken your lock.'],
    [34.4, 3.8, 'It was opened from the inside.'],
    [39.9, 1.9, 'You ran.'],
    [42.9, 3.4, 'But the warden had shut the gate, to keep them in.'],
    [46.8, 2.4, 'And you with them.'],
    [TITLE + 0.2, 2.6, 'Something is listening', 'title'],
    [53.6, 4.2, 'There is one other way out, the Lower Gate. Its key is in one of the chests.'],
  ],
  cues: [
    // 1. he leads you in
    ...every(0.6, 10, 0.62, () => sfx.boot(guard.position)),
    ...every(0.9, 9, 0.66, () => sfx.step(0.35)),
    [2.4, () => sfx.drip(at(mid(14), 2, mid(28)))],
    [7.6, () => sfx.chains(at(mid(15), 2, mid(26)))],
    // 2. the small one
    [10.4, () => sfx.clicks(crypt)],
    [13.4, () => sfx.clicks(at(mid(11), 0.6, mid(8)))],
    [16, () => sfx.scuttle(at(mid(11), 0.2, mid(7)))],
    [17.2, () => sfx.scuttle(at(mid(11), 0.2, mid(6)))],
    [18.8, () => sfx.shriek(at(mid(13), 1, mid(7)))],
    // 3. it screams, and something much bigger answers
    [22.4, () => sfx.shove(behindGate)],
    [23.8, () => (sfx.slam(behindGate), sfx.rattle(at(mid(18), 1.4, mid(2))), shake(0.06)())],
    [24.3, () => sfx.chains(at(mid(18), 2, mid(2)))],
    [26.4, () => sfx.stomp(behindGate)],
    [28, () => sfx.growl(behindGate)],
    // 4. quiet, until the claw
    [30.6, () => sfx.drip(at(mid(9), 2, mid(9)))],
    [32.2, () => sfx.pin()],
    [34.8, () => sfx.claw(at(EDGE.x, 1.4, EDGE.z), 0.8)],
    [38.2, () => sfx.breathe(at(EDGE.x - 1, 1.4, EDGE.z + 0.4))],
    // 5. you run, and he is faster
    ...every(39.6, 9, 0.29, () => sfx.dash(at(mid(15), 0, mid(28)))),
    [40.6, () => sfx.roar(at(mid(15), 1.2, mid(23)), 0.9)],
    [41.7, () => (sfx.slam(way), sfx.gateShut(way), shake(0.13)())],
    [44.6, () => sfx.pin()],
    ...every(46.6, 5, 0.6, () => sfx.boot(guard.position)),
    [49.4, () => sfx.douse()],
    [TITLE + 1.1, () => sfx.breathe(at(HERE.x - 0.3, 1, HERE.z + 0.7))],
    [MATCH, () => sfx.light()],
    [MATCH + 0.8, () => sfx.whoomp()],
  ],
  start() {
    props.visible = true;
  },
  view(t) {
    beast.visible = guard.visible = G.hand = false;
    G.dark = 0;
    zoom(0.9);
    for (const m of mist) {
      m.position.x = m.userData.x + (calm ? 0 : Math.sin(t * 0.22 + m.userData.at) * 1.3);
      m.material.opacity = 0.085 + Math.sin(t * 0.5 + m.userData.at) * 0.03;
    }
    for (const c of hanging) c.o.rotation.z = calm ? 0 : Math.sin(t * 1.3 + c.at) * 0.07;
    shadow.visible = t > TOMBS && t < GATE;
    claw.visible = false;
    padlock.visible = t > CORNER && t < RUN;
    entryObj.position.y = t < TOMBS ? 2.7 : 0;
    if (t < TOMBS) arrive(t);
    else if (t < GATE) tombs(t - TOMBS, t);
    else if (t < CORNER) bigGate(t - GATE, t);
    else if (t < RUN) corner(t - CORNER, t);
    else if (t < TITLE) run(t - RUN, t);
    else begin(t);
  },
};
// Down the last steps, behind the warden and his torch. He stops and turns to you
function arrive(t) {
  const x = mid(15),
    k = smooth(-1.5, 7.4, t),
    z = mix(66.9, 62.7, k),
    stair = 0.8 * clamp((z - 64.9) / 2, 0, 1),
    bob = calm ? 0 : Math.sin(t * 9.5) * 0.025 * (1 - smooth(6, 7.4, t)),
    his = mix(64, 59.3, smooth(-1.2, 6.8, t)),
    walking = 1 - smooth(6, 6.8, t),
    round = turn(6.8, 8, t);
  placeGuard(x + 0.12, 0, his, Math.PI * (1 - round) + 0.12 * round, his * 3.4 * walking, t);
  look(x - 0.12, 1.62 + stair + bob, z, x, mix(1.25, 1.5, k), his - 1);
  lamp(guardLight(), 15);
  fade(Math.max(1 - smooth(0.2, 1.8, t), smooth(9.4, 9.95, t)));
}
function tombs(s, t) {
  const x = mix(mid(14), mid(12) + 0.3, smooth(-3, 12, s)),
    bob = calm ? 0 : Math.sin(t * 3.2) * 0.012;
  look(x, 1.45 + bob, mid(7) + 0.25, x - 4, 0.72, mid(7) - 0.05, bob);
  lamp([x - 2.3, 2.2, mid(7) + 0.1], 21 * (0.85 + Math.sin(t * 19) * 0.08));
  // it comes out between two tombs, stops to listen, and is gone
  const run = smooth(6.1, 6.7, s) * 0.45 + smooth(7.3, 7.7, s) * 0.55;
  shadow.position.set(mid(11) - 0.5 - run * 0.5, 0.07, mix(mid(8) + 0.6, mid(6) - 0.9, run));
  shadow.rotation.y = 0.12;
  const running = (s > 6.1 && s < 6.7) || (s > 7.3 && s < 7.7);
  legs.forEach((l, k) => (l.rotation.y = running ? Math.sin(t * 40 + k * 2.1) * 0.4 : (k % 3) * 0.2 - 0.2));
  fade(Math.max(1 - smooth(0, 1.6, s), smooth(9, 9.45, s)));
}
function bigGate(s, t) {
  const z = mix(mid(6) + 0.3, mid(4) - 0.5, smooth(-2, 11, s)),
    hit = Math.max(0, 1 - Math.abs(s - 4.5) / 0.9);
  look(mid(18) - 0.25, 0.85, z, mid(18), 1.75, mid(2));
  lamp([mid(18) - 1.1, 1.5, z - 1.2], 12 * (0.85 + Math.sin(t * 17) * 0.1));
  // the light behind the gate goes out as it stands up
  bulk.position.set(mid(18) + mix(-0.7, 0.35, smooth(3.2, 9, s)), mix(-0.9, 1.75, smooth(3.2, 6.4, s)), mid(1) + 0.9);
  bulk.rotation.z = calm ? 0 : Math.sin(t * 1.7) * 0.06;
  locked.forEach((c, k) => (c.o.rotation.z = c.lean + (calm ? 0 : Math.sin(t * 31 + k * 2) * 0.09 * hit)));
  gateObj.rotation.z = calm ? 0 : Math.sin(t * 43) * 0.012 * hit;
  fade(Math.max(1 - smooth(0, 1.2, s), smooth(9.9, 10.45, s)));
}
function corner(s, t) {
  // your torch finds the lock first, and then the corner behind it
  gateObj.rotation.z = 0;
  const lift = smooth(3, 4.6, s),
    bob = calm ? 0 : Math.sin(t * 2) * 0.012;
  look(
    EDGE.x + 1.5,
    mix(1.15, 1.55, lift) + bob,
    EDGE.z + mix(-1.75, -1.85, lift),
    EDGE.x + mix(0.95, 0.1, lift),
    mix(0.1, 1.45, lift),
    EDGE.z + mix(-0.65, -0.1, lift),
  );
  const shy = (s > 4.3 && s < 5.2) || s > 8.7 ? 0.3 + Math.random() * 0.6 : 0.9 + Math.sin(t * 15) * 0.06;
  lamp([EDGE.x + 1.75, 1.8, EDGE.z - 0.9], 17 * shy);
  // the fingers come out one by one, bend round the stone, hold it, and let go
  const out = smooth(4.5, 6, s) * (1 - smooth(8.3, 9, s));
  claw.visible = out > 0;
  claw.scale.setScalar(1.35);
  claw.position.z = EDGE.z + 0.02 + 0.5 * (1 - smooth(0, 0.5, out));
  claw.position.x = EDGE.x - 1.3 * (1 - out);
  for (const [a, b, c, k] of fingers) {
    const bend = smooth(5 + k * 0.22, 6.4 + k * 0.22, s) * (1 - smooth(8, 8.6, s));
    a.rotation.y = 0.05 + bend * 0.32;
    b.rotation.y = 0.12 + bend * 0.95;
    c.rotation.y = 0.2 + bend * 0.42;
    a.rotation.z = (1.4 - k) * 0.07;
  }
  fade(Math.max(1 - smooth(0, 0.7, s), smooth(9.1, 9.45, s)));
}
// Back to the way out. The gate falls, and he looks at you through the bars before he goes
function run(s, t) {
  const x = mid(15),
    z = mix(57.2, 62.3, smooth(-0.6, 2.9, s)),
    going = 1 - smooth(2, 2.9, s),
    bob = calm ? 0 : Math.sin(t * 21) * 0.05 * going,
    leave = Math.max(0, s - 6.9) * 0.75,
    his = 65.7 + leave,
    step = clamp(Math.ceil((his - 65.5) / 0.5), 0, 4) * 0.22;
  entryObj.position.y = 2.7 * (1 - clamp((s - 1.8) / 0.4, 0, 1) ** 2);
  placeGuard(x + 0.1, step, his, s > 6.6 ? 0 : Math.PI, leave * 5, t);
  if (his > 67.4) guard.visible = false;
  look(x - 0.15, 1.6 + bob, z, x + 0.05, 1.55 + bob * 0.4, z + 4, calm ? 0 : Math.sin(t * 10.5) * 0.02 * going);
  const gone = smooth(7.6, 10, s);
  const l = guardLight();
  lamp([l[0], l[1], l[2] + (s > 6.6 ? 0 : 0.1)], 15 * (1 - gone));
  G.dark = mix(0.5, 1, gone); // a dark night outside
  fade(Math.max(1 - smooth(0, 0.35, s), smooth(9.4, 10.3, s)));
}
// Dark. Then a match, and your own torch. This ends exactly where the game begins
function begin(t) {
  const up = smooth(MATCH + 0.6, 57, t);
  look(HERE.x, mix(0.7, 1.62, up), HERE.z, HERE.x, mix(0.9, 1.62, up), HERE.z - 4);
  zoom(mix(0.9, 1, up));
  G.hand = t > MATCH;
  G.dark = 1 - smooth(MATCH + 0.8, 57.4, t);
  lamp([HERE.x + 0.2, mix(0.82, 1.74, up), HERE.z - 0.15], 27 * smooth(MATCH, MATCH + 1.1, t));
  fade(1 - clamp((t - MATCH) / 0.9, 0, 1));
}
