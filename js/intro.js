// The story you watch before the first game, in five scenes. It is filmed inside the real dungeon.
// You see a shadow, a claw and something behind a gate, but never a whole creature.
// Lines and cues are in seconds. The last shot ends exactly where the game begins.
import * as THREE from './three.js';
import { rnd, clamp, calm } from './util.js';
import { G } from './state.js';
import { mid } from './map.js';
import { scene, Builder } from './world.js';
import { beast, joint, mat, part } from './beast.js';
import { gateObj } from './objects.js';
import { smooth, turn, mix, fade, zoom, look, lamp } from './filmkit.js';
import { sfx } from './sound.js';

const TOMBS = 8,
  GATE = 18,
  CORNER = 28,
  FLOOR = 39,
  TITLE = 49.6,
  MATCH = 51.8;
const HERE = { x: mid(15), z: mid(30) }; // where the game begins
const EDGE = { x: 26, z: 48 }; // the stone corner outside the storage room
const props = new THREE.Group();
props.visible = false;
scene.add(props);
export const clearIntro = () => {
  props.visible = false;
  gateObj.rotation.z = 0;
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
    [13, 25, 3],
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

// The key on the floor, and one thin leg that comes for it
const key = joint(props, HERE.x, 0.05, HERE.z - 1.25);
{
  const gold = new THREE.MeshLambertMaterial({ color: 0xe0a83c, emissive: 0x4a2c08 }),
    ring = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.016, 5, 9), gold),
    b = new Builder();
  ring.rotation.x = Math.PI / 2;
  b.box(0.2, 0.022, 0.026, 0.15, 0, 0, 0xffffff, { shade: 0 })
    .box(0.024, 0.022, 0.07, 0.235, 0, 0.035, 0xffffff, { shade: 0 })
    .box(0.024, 0.022, 0.055, 0.195, 0, 0.03, 0xffffff, { shade: 0 });
  b.build(key, gold);
  key.add(ring);
}
const pale = mat(0x8a8276, { emissive: 0x060605 });
const limb = joint(props, 0, 0, 0);
{
  const upper = joint(limb, 0, 0.03, 0),
    lower = [
      [0, 0.004, 0.005],
      [0.16, 0.017, 0.02],
      [0.62, 0.028, 0.032],
      [0.78, 0.04, 0.042],
    ];
  part(upper, lower, pale, 5);
  upper.rotation.z = -1.02;
  const far = joint(upper, 0, 0.77, 0);
  part(
    far,
    [
      [0, 0.042, 0.045],
      [0.2, 0.036, 0.04],
      [1.1, 0.055, 0.06],
    ],
    pale,
    5,
  );
  far.rotation.z = -0.75;
}

/* ---------- The scenes ---------- */
const at = (x, y, z) => ({ x, y, z }),
  behindGate = at(mid(18), 1.2, mid(1)),
  crypt = at(mid(10), 0.6, mid(8));
const steps = (from, n, gap, pos) => Array.from({ length: n }, (_, k) => [from + k * gap, () => sfx.follow(pos(k))]);
const shake = (v) => () => (G.shake = v);

export const intro = {
  length: 55,
  lines: [
    [1.6, 3, 'Beneath the kingdom, there was a prison.'],
    [5.2, 2.4, 'Not for men.'],
    [9.2, 3, 'Something lived beneath the tombs.'],
    [13.2, 4.2, 'It couldn’t see us. But it could hear everything.'],
    [19.2, 3, 'So we built another prison.'],
    [23.6, 3.2, 'And something to guard it.'],
    [29, 2.8, 'The locks held for years.'],
    [32.6, 4, 'Until something learned how to open them.'],
    [41, 2.4, 'You built the locks.'],
    [44, 2.8, 'You knew what was behind them.'],
    [47.2, 2.3, 'Now they’re open.'],
    [TITLE + 0.3, 2.9, 'Something is listening', 'title'],
  ],
  cues: [
    // 1. nothing to see, only the place itself
    ...[0.4, 2.3, 3.5, 5, 6.6].map((t, k) => [t, () => sfx.drip(at(mid(11) + (k % 2 ? 3 : -3), 2, mid(8)))]),
    [1.2, () => sfx.chains(at(mid(14), 2, mid(5)))],
    [4.2, () => sfx.clank(at(mid(18), 1, mid(8)))],
    [7.2, () => sfx.groan(at(mid(8), 1, mid(8)))],
    // 2. the small one
    [8.8, () => sfx.clicks(crypt)],
    [11.6, () => sfx.clicks(at(mid(11), 0.6, mid(8)))],
    [14.4, () => sfx.scuttle(at(mid(11), 0.2, mid(7)))],
    [15.4, () => sfx.clicks(at(mid(9), 0.6, mid(6)))],
    [17, () => sfx.shriek(at(mid(5), 1, mid(4)))],
    // 3. it screams, and something much bigger answers
    [20.4, () => sfx.chains(at(mid(18), 2, mid(2)))],
    [21.6, () => sfx.shove(behindGate)],
    [22.4, () => (sfx.slam(behindGate), sfx.rattle(at(mid(18), 1.4, mid(2))), shake(0.05)())],
    [23, () => sfx.chains(at(mid(18), 2, mid(2)))],
    [25, () => sfx.stomp(behindGate)],
    [26.2, () => sfx.growl(behindGate)],
    // 4. the gate gives way, then nothing at all until the claw
    [28.1, () => (sfx.gateShut(at(mid(13), 1, mid(20))), sfx.slam(at(mid(13), 1, mid(20))), shake(0.07)())],
    [31.9, () => sfx.claw(at(EDGE.x, 1.4, EDGE.z), 0.7)],
    ...steps(35.2, 5, 0.62, (k) => at(27, 0.1, 40 + k * 0.9)),
    [38.4, () => (sfx.hit(), shake(0.16)())],
    [38.9, () => sfx.fall()],
    // 5. you wake up
    [40.2, () => sfx.drip(at(HERE.x + 2, 2, HERE.z))],
    [42.8, () => sfx.clicks(at(HERE.x + 2.5, 0.4, HERE.z - 2))],
    [45.2, () => sfx.scuttle(at(HERE.x + 1.4, 0.2, HERE.z - 1.4))],
    [46.3, () => sfx.pin()],
    [46.8, () => sfx.scuttle(at(HERE.x + 3, 0.2, HERE.z - 2))],
    [48.2, () => sfx.breathe(at(HERE.x - 0.5, 1.4, HERE.z + 1.2))],
    [TITLE - 0.4, () => sfx.douse()],
    [TITLE + 1, () => sfx.breathe(at(HERE.x - 0.3, 1, HERE.z + 0.7))],
    [MATCH, () => sfx.light()],
    [MATCH + 0.8, () => sfx.whoomp()],
  ],
  start() {
    props.visible = true;
  },
  view(t) {
    beast.visible = G.hand = false;
    G.dark = 0;
    zoom(0.9);
    for (const m of mist) {
      m.position.x = m.userData.x + (calm ? 0 : Math.sin(t * 0.22 + m.userData.at) * 1.3);
      m.material.opacity = 0.085 + Math.sin(t * 0.5 + m.userData.at) * 0.03;
    }
    for (const c of hanging) c.o.rotation.z = calm ? 0 : Math.sin(t * 1.3 + c.at) * 0.07;
    shadow.visible = t > TOMBS && t < GATE;
    claw.visible = false;
    key.visible = limb.visible = t > FLOOR && t < TITLE;
    if (t < TOMBS) {
      look(mid(13) + 0.6, 1.5, mid(7), mid(9), 1, mid(7));
      lamp([mid(12), 1.6, mid(7)], 0);
      G.dark = 1;
      fade(1);
    } else if (t < GATE) tombs(t - TOMBS, t);
    else if (t < CORNER) bigGate(t - GATE, t);
    else if (t < FLOOR) corner(t - CORNER, t);
    else wakeUp(t);
  },
};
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
  fade(Math.max(1 - smooth(0, 1.6, s), smooth(9.2, 9.9, s)));
}
function bigGate(s, t) {
  const z = mix(mid(6) + 0.3, mid(4) - 0.5, smooth(-2, 11, s)),
    hit = Math.max(0, 1 - Math.abs(s - 4.7) / 0.9);
  look(mid(18) - 0.25, 0.85, z, mid(18), 1.75, mid(2));
  lamp([mid(18) - 1.1, 1.5, z - 1.2], 12 * (0.85 + Math.sin(t * 17) * 0.1));
  // the light behind the gate goes out as it stands up
  bulk.position.set(mid(18) + mix(-0.7, 0.35, smooth(3.2, 9, s)), mix(-0.9, 1.75, smooth(3.2, 6.4, s)), mid(1) + 0.9);
  bulk.rotation.z = calm ? 0 : Math.sin(t * 1.7) * 0.06;
  locked.forEach((c, k) => (c.o.rotation.z = c.lean + (calm ? 0 : Math.sin(t * 31 + k * 2) * 0.09 * hit)));
  gateObj.rotation.z = calm ? 0 : Math.sin(t * 43) * 0.012 * hit;
  fade(Math.max(1 - smooth(0, 1.2, s), smooth(9.3, 9.9, s)));
}
function corner(s, t) {
  // you, with a torch, in the corridor outside the storage room
  gateObj.rotation.z = 0;
  const fall = smooth(10.4, 11, s),
    bob = calm ? 0 : Math.sin(t * 2) * 0.012,
    near = smooth(-1, 9, s) * 0.35;
  look(27.45, mix(1.6, 0.3, fall) + bob, 45.9 + near, EDGE.x + 0.1, mix(1.45, 0.4, fall), EDGE.z - 0.1, calm ? 0 : fall * 0.9);
  const shy = s < 1.4 || (s > 3.2 && s < 4) || s > 9.6 ? 0.25 + Math.random() * 0.6 : 0.9 + Math.sin(t * 15) * 0.06;
  lamp([27.7, 1.9, 46.7 + near], 24 * shy);
  // the fingers come out one by one, bend round the stone, hold it, and let go
  const out = smooth(3.4, 5.2, s) * (1 - smooth(7.4, 8.2, s));
  claw.visible = out > 0;
  claw.scale.setScalar(1.35);
  claw.position.z = EDGE.z + 0.02 + 0.5 * (1 - smooth(0, 0.5, out));
  claw.position.x = EDGE.x - 1.3 * (1 - out);
  for (const [a, b, c, k] of fingers) {
    const bend = smooth(4 + k * 0.22, 5.4 + k * 0.22, s) * (1 - smooth(7, 7.7, s));
    a.rotation.y = 0.05 + bend * 0.32;
    b.rotation.y = 0.12 + bend * 0.95;
    c.rotation.y = 0.2 + bend * 0.42;
    a.rotation.z = (1.4 - k) * 0.07;
  }
  fade(Math.max(1 - smooth(0, 0.5, s), smooth(10.5, 10.95, s)));
}
function wakeUp(t) {
  const up = smooth(MATCH + 0.7, 54.6, t),
    lying = 1 - up,
    side = calm ? 0 : 0.38 * lying;
  look(HERE.x, mix(0.26, 1.62, up), HERE.z, HERE.x + 0.1 * lying, mix(0.12, 1.62, up), HERE.z - 4 + 2.6 * lying, side);
  zoom(mix(0.9, 1, up));
  if (t < TITLE) {
    // your torch lies beside you, and burns low
    lamp([HERE.x - 0.7, 0.5, HERE.z - 0.7], 5 * (0.8 + Math.random() * 0.2) * (1 - smooth(TITLE - 0.5, TITLE - 0.1, t)));
    const pull = smooth(46.4, 47.2, t),
      reach = turn(44.9, 46, t);
    key.position.x = HERE.x - 0.05 + pull * 2.4;
    key.rotation.y = 0.5 - pull * 0.6;
    limb.position.set(
      mix(HERE.x + 2.2, HERE.x + 0.02, reach) + pull * 2.4,
      0.02 + Math.sin(reach * Math.PI) * 0.16,
      HERE.z - 1.25,
    );
    // your eyes open, close, and open again
    const open = smooth(39.8, 40.4, t) * (1 - smooth(40.7, 41, t)) + smooth(41.4, 42.2, t);
    G.dark = 0.55 + 0.45 * smooth(TITLE - 0.5, TITLE - 0.1, t);
    fade(Math.max(1 - open, smooth(TITLE - 0.3, TITLE, t)));
  } else {
    G.hand = t > MATCH;
    G.dark = 1 - smooth(MATCH + 0.8, 54.8, t);
    lamp([HERE.x + 0.2, mix(0.6, 1.74, up), HERE.z - 0.15], 27 * smooth(MATCH, MATCH + 1.1, t));
    fade(1 - clamp((t - MATCH) / 0.9, 0, 1));
  }
}
