// The Listener. It roams until a noise reaches it, goes to look, listens, sniffs at cabinets and chases what it finds.
import { rnd, clamp, pickOne, angDiff, calm, dist } from './util.js';
import { TUNE } from './config.js';
import { G, P, M } from './state.js';
import { S, W, H, I, ROOMS, mid, cell, solid, tall, field, route, clearLine, freeNear } from './map.js';
import { sfx, caption } from './sound.js';
import { toast } from './hud.js';
import { leaveHide, closeLock } from './actions.js';

const nothing = new Uint8Array(W * H),
  head = () => ({ x: M.x, y: 1.8, z: M.z });
const room = (n) => ({ x: mid(ROOMS[n].c[0]), z: mid(ROOMS[n].c[1]) });

export function resetMonster() {
  const start = room(pickOne(['store', 'crypt', 'hall', 'gate']));
  Object.assign(M, {
    ...start,
    yaw: rnd(6),
    state: 'asleep',
    path: null,
    goal: null,
    wait: 2,
    aware: 0,
    lost: 0,
    stun: 0,
    repath: 0,
    speed: 0,
    gait: 0,
    knowsHide: false,
    growl: 0,
    visits: 0,
    exposed: 0,
    sniffT: 0,
    rest: 0,
  });
  Object.assign(G, { hunted: false, scare: null, dark: 0 });
}
export function wake() {
  if (M.state !== 'asleep') return;
  M.state = 'roam';
  M.wait = 1;
  sfx.dread();
  sfx.roar(head(), 2.2);
  caption('A roar far away', M, true);
  toast('Something is awake down here', 3.5);
}

/* A noise spreads along the corridors. If it reaches the monster, it comes to look. */
export function makeNoise(x, z, radius) {
  G.noise = Math.max(G.noise, clamp(radius / 24, 0, 1));
  if (G.scare || M.state === 'asleep' || M.state === 'chase' || M.state === 'sniff' || M.stun > 0) return;
  const n = freeNear(x, z),
    m = freeNear(M.x, M.z),
    far = field(cell(n.x), cell(n.z))[I(cell(m.x), cell(m.z))] * S;
  if (far < 0 || far > radius) return;
  const blur = far * 0.12;
  go('check', freeNear(x + rnd(-blur, blur), z + rnd(-blur, blur)));
  M.knowsHide = false; // far noises are harder to place
  if (M.growl <= 0) {
    sfx.growl(head());
    caption('It heard something', M, true);
    M.growl = 5;
  }
}
function go(state, goal) {
  M.state = state;
  M.goal = goal;
  M.path = null;
}

function found() {
  M.knowsHide = true;
  toast('It found you!', 2);
  strike();
}
// You took the key. From now on it knows, and it comes to where you stood.
export function hunt() {
  G.hunted = true;
  if (M.state === 'asleep' || steps(M.x, M.z) < 9) {
    // start it far enough away that you have time to move
    const far = Object.keys(ROOMS)
      .map(room)
      .sort((a, b) => steps(b.x, b.z) - steps(a.x, a.z));
    Object.assign(M, far[0]);
  }
  M.aware = M.rest = M.stun = 0;
  M.knowsHide = false;
  go('check', freeNear(P.x, P.z));
}
const steps = (x, z) => {
  const me = freeNear(P.x, P.z),
    it = freeNear(x, z);
  return field(cell(me.x), cell(me.z))[I(cell(it.x), cell(it.z))];
};
export function gasped() {
  sfx.gasp();
  caption('You gasp for air', null, true);
  if (M.state === 'sniff') found();
  else makeNoise(P.x, P.z, TUNE.noiseGasp);
}

function strike() {
  if (P.hidden) leaveHide(true);
  if (G.lock) closeLock();
  P.hp--;
  G.hurt = 1;
  G.shake = calm ? 0 : 0.09;
  sfx.hit();
  sfx.roar(head(), 1.8);
  if (P.hp <= 0) {
    G.mode = 'dying';
    G.dieTime = 0;
    sfx.sting();
    return;
  }
  M.stun = 2.6;
  M.aware = 1;
  M.knowsHide = false;
  toast(P.bandages ? 'It got you. Run! H uses a bandage' : 'It got you. Run!', 2.5);
}

function look(dt, d) {
  // it is nearly blind, but a flame up close gives you away
  const range = (P.torch ? TUNE.seeTorch : TUNE.seeDark) * (P.sneak ? 0.8 : 1),
    front = Math.abs(angDiff(Math.atan2(P.x - M.x, P.z - M.z), M.yaw)) < 1.1;
  const sees = !P.hidden && d < range && (front || d < 1.7) && clearLine(M.x, M.z, P.x, P.z, tall);
  if (M.state !== 'chase') {
    M.aware = clamp(M.aware + (sees ? dt * (d < 3 ? 3.2 : 1.5) : -dt * 0.5), 0, 1);
    if (M.aware >= 1) {
      go('chase', { x: P.x, z: P.z });
      M.lost = 0;
      sfx.roar(head(), 2);
      sfx.sting();
      caption('A roar! It has found you', M, true);
    }
  }
  return sees;
}

function think(dt, d, sees) {
  // returns how fast it wants to move
  switch (M.state) {
    case 'chase': {
      M.lost = sees ? 0 : M.lost + dt;
      if (sees || M.lost < 1.1) M.goal = P.hidden ? P.hidden.front : { x: P.x, z: P.z };
      if (P.hidden && !M.knowsHide && M.lost > 1.1) {
        M.state = 'check';
        M.aware = 0.3;
      } else if (!P.hidden && M.lost > 4) {
        M.state = 'check';
        M.aware = 0.3;
      }
      if (d < (P.hidden ? 2.1 : 1.3) && (!P.hidden || M.knowsHide) && clearLine(M.x, M.z, P.x, P.z, P.hidden ? nothing : tall))
        strike();
      return TUNE.monsterChase;
    }
    case 'check':
      return G.hunted ? TUNE.huntedCheck : TUNE.monsterCheck;
    case 'approach':
      if (!P.hidden) go('listen', null);
      return TUNE.monsterRoam;
    case 'sniff':
      sniff(dt);
      return 0;
    case 'listen':
      if ((M.wait -= dt) <= 0 && !smellCabinet()) go('roam', null);
      return 0;
    case 'roam':
      if (!M.goal && (M.wait -= dt) <= 0) {
        M.visits++;
        const names = Object.keys(ROOMS),
          near = names.slice().sort((a, b) => dist(room(a), P) - dist(room(b), P))[0];
        M.goal = room(
          M.visits < 3 ? pickOne(['store', 'hall', 'crypt']) : Math.random() < (G.hunted ? 0.6 : 0.35) ? near : pickOne(names),
        );
        M.path = null;
      }
      return G.hunted ? TUNE.huntedRoam : TUNE.monsterRoam;
  }
  return 0;
}
function smellCabinet() {
  // sometimes it comes to the cabinet you are in
  if (!P.hidden || M.rest > 0 || dist(M, P) > 10 || Math.random() > TUNE.sniffChance) return false;
  go('approach', P.hidden.front);
  return true;
}
function sniff(dt) {
  if (!P.hidden) {
    go('listen', null);
    M.wait = 1;
    return;
  }
  M.yaw += angDiff(Math.atan2(P.hidden.x - M.x, P.hidden.z - M.z), M.yaw) * Math.min(1, dt * 5);
  if ((M.sniffT -= dt) <= 0) {
    M.sniffT = rnd(0.75, 1.15);
    sfx.sniff(head());
    caption('Sniffing, right outside', null, true);
  }
  if (!P.holding && (M.exposed += dt) > 0.9) return found();
  if ((M.wait -= dt) <= 0) {
    M.rest = 20;
    go('roam', room(pickOne(Object.keys(ROOMS).filter((r) => dist(room(r), P) > 14))));
    sfx.growl(head());
    toast('It is moving away', 2);
  }
}
function arrive() {
  M.path = null;
  M.goal = null;
  if (M.state === 'approach') {
    M.state = 'sniff';
    M.wait = rnd(...TUNE.sniffSeconds);
    M.exposed = 0;
    M.sniffT = 0.1;
  } else if (M.state === 'check') {
    M.state = 'listen';
    M.wait = rnd(2.5, 4.5);
    caption('It is listening', M);
  } else if (M.state === 'roam') {
    M.wait = rnd(1.5, 4);
    smellCabinet();
  }
}

export function monsterTick(dt) {
  if (M.state === 'asleep' || G.scare) return;
  M.growl -= dt;
  M.rest -= dt;
  const d = dist(M, P);
  if (M.stun > 0) {
    M.stun -= dt;
    M.speed = 0;
    if (M.stun <= 0) {
      go(P.hidden ? 'listen' : 'chase', P.hidden ? null : { x: P.x, z: P.z });
      M.wait = 2;
      M.lost = 0;
    }
    return;
  }
  const sees = look(dt, d);
  let want = think(dt, d, sees),
    target = null;
  if (G.mode !== 'play' || M.stun > 0) return;
  if (M.goal && M.state !== 'listen' && M.state !== 'sniff') {
    M.repath -= dt;
    if (!M.path || (M.state === 'chase' && M.repath <= 0)) {
      M.path = route(M.x, M.z, M.goal.x, M.goal.z);
      M.repath = 0.25;
    }
    if (M.path) {
      while (M.path.length > 1 && clearLine(M.x, M.z, M.path[1].x, M.path[1].z, solid, 0.42)) M.path.shift();
      target = M.path[0];
      if (M.state === 'chase' && M.path.length < 3 && clearLine(M.x, M.z, M.goal.x, M.goal.z, solid, 0.3)) target = M.goal;
    }
    if (!target || (M.path.length <= 1 && dist(target, M) < 0.3)) {
      target = null;
      arrive();
    }
  }
  if (target) {
    const a = Math.atan2(target.x - M.x, target.z - M.z),
      turn = angDiff(a, M.yaw);
    M.yaw += clamp(turn, -dt * 7, dt * 7);
    want *= clamp(1.25 - Math.abs(turn), 0.12, 1);
    M.speed += (want - M.speed) * Math.min(1, dt * 6);
    const step = Math.min(M.speed * dt, dist(target, M));
    M.x += Math.sin(a) * step;
    M.z += Math.cos(a) * step;
  } else M.speed *= Math.max(0, 1 - dt * 8);
  const before = M.gait;
  M.gait += M.speed * dt * 2.3;
  if (Math.floor(before / Math.PI) !== Math.floor(M.gait / Math.PI) && M.speed > 0.3) {
    sfx.stomp({ x: M.x, y: 0.1, z: M.z });
    if (d < 20) caption(M.state === 'chase' ? 'Pounding steps' : d < 8 ? 'Heavy steps, close,' : 'Heavy steps, far off,', M);
    if (d < 5 && !calm) G.shake = Math.max(G.shake, 0.012);
  }
}
