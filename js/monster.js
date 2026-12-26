// The Listener. It roams until a noise reaches it, goes to look, listens, sniffs at cabinets and chases what it finds.
import { rnd, clamp, pickOne, angDiff, calm, dist } from './util.js';
import { TUNE } from './config.js';
import { G, P, M } from './state.js';
import { S, W, H, I, ROOMS, HUNTED, wading, safeAt, mid, cell, solid, tall, field, route, clearLine, freeNear } from './map.js';
import { crawlerHears } from './crawler.js';
import { sfx, caption } from './sound.js';
import { toast } from './hud.js';
import { leaveHide, closeLock } from './actions.js';
import { cabinets } from './objects.js';
import { doorAt, openDoor } from './doors.js';

const nothing = new Uint8Array(W * H),
  head = () => ({ x: M.x, y: 1.8, z: M.z });
const room = (n) => ({ x: mid(ROOMS[n].c[0]), z: mid(ROOMS[n].c[1]) });

const mind = () => TUNE.minds[M.mind];
// In these moods it does not want you to know where it is
const SNEAKY = new Set(['stalk', 'vanish', 'gone', 'return', 'lurk']);
const quiet = () => SNEAKY.has(M.state);
export function resetMonster() {
  const start = room(pickOne(['store', 'crypt', 'prison', 'gate']));
  M.mind = pickOne(Object.keys(TUNE.minds));
  Object.assign(M, {
    ...start,
    hold: 0,
    watched: 0,
    stalkRest: 0,
    tricks: 0,
    todo: [],
    nose: 0,
    pounce: 0,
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
    door: 0,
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
  if (safeAt(x, z) && !G.hunted) return; // the chapel keeps your secrets, until you have the key
  crawlerHears(x, z, radius);
  if (G.scare || M.state === 'asleep' || M.state === 'chase' || M.state === 'sniff' || M.stun > 0) return;
  if ((quiet() || M.state === 'fake') && radius < 20) return; // it already has a plan
  const n = freeNear(x, z),
    m = freeNear(M.x, M.z),
    far = field(cell(n.x), cell(n.z))[I(cell(m.x), cell(m.z))] * S;
  if (far < 0 || far > radius) return;
  const blur = far * 0.12;
  go('check', freeNear(x + rnd(-blur, blur), z + rnd(-blur, blur)));
  M.heard = true;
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
  M.fakeWait = false;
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
    const far = HUNTED.map(room).sort((a, b) => steps(b.x, b.z) - steps(a.x, a.z));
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

// It rang the bell here once. It will not come in, until you take the key
const sanctuary = () => !G.hunted && safeAt(P.x, P.z);
function turnedAway() {
  if (!['chase', 'stalk', 'check', 'return', 'search', 'approach', 'lurk'].includes(M.state)) return;
  sfx.growl(head());
  caption('It growls, and turns away', M, true);
  M.aware = 0;
  M.stalkRest = 40;
  go('roam', room(pickOne(['prison', 'store', 'hall'])));
}

function look(dt, d) {
  // it is nearly blind, but a flame up close gives you away
  const range = (P.torch ? TUNE.seeTorch : TUNE.seeDark) * (P.sneak ? 0.8 : 1),
    front = Math.abs(angDiff(Math.atan2(P.x - M.x, P.z - M.z), M.yaw)) < 1.1;
  const sees = !P.hidden && !sanctuary() && d < range && (front || d < 1.7) && clearLine(M.x, M.z, P.x, P.z, tall);
  if (M.state !== 'chase') {
    M.aware = clamp(M.aware + (sees ? dt * (d < 3 ? 3.2 : 1.5) : -dt * 0.5), 0, 1);
    if (M.aware >= 1 && !quiet()) {
      // sometimes it would rather follow you for a while
      if (d > 4.5 && M.stalkRest <= 0 && Math.random() < mind().stalk) {
        go('stalk', null);
        M.hold = rnd(...TUNE.stalkFor);
        M.stalkRest = 60;
        M.watched = 0;
      } else attack();
    }
  }
  return sees;
}

export function attack() {
  go('chase', { x: P.x, z: P.z });
  M.lost = 0;
  M.aware = 1;
  sfx.roar(head(), 2);
  sfx.sting();
  caption('A roar! It has found you', M, true);
}
/* Following you, unseen */
const inSight = (d) =>
  !P.hidden && d < 15 && Math.abs(angDiff(Math.atan2(P.x - M.x, P.z - M.z), P.yaw)) < 0.6 && clearLine(M.x, M.z, P.x, P.z, tall);
function stalk(dt, d) {
  M.hold -= dt;
  if (P.hidden) {
    go('return', P.hidden.front);
    return 0;
  }
  if (d < 2.8 || (P.moving > 3.5 && d < 11) || M.hold <= 0) {
    attack();
    return 0;
  }
  if (inSight(d)) {
    // you looked straight at it. It stands still, and then it is gone
    if ((M.watched += dt) > 0.9) vanish();
    M.goal = M.path = null;
    return 0;
  }
  M.watched = Math.max(0, M.watched - dt);
  const far = steps(M.x, M.z) * S;
  if (far > 6.5) M.goal = { x: P.x, z: P.z };
  else M.goal = M.path = null;
  M.repath -= dt;
  if (M.repath <= 0) M.path = null;
  return far > 14 ? 3 : 1.9;
}
// Out of sight, by the shortest way
function vanish() {
  let best = null,
    score = 99;
  const from = freeNear(M.x, M.z),
    way = field(cell(from.x), cell(from.z));
  for (let z = 0; z < H; z++)
    for (let x = 0; x < W; x++) {
      const n = way[I(x, z)],
        p = { x: mid(x), z: mid(z) };
      if (n < 1 || n >= score || safeAt(p.x, p.z) || dist(p, P) < 6 || clearLine(p.x, p.z, P.x, P.z, tall)) continue;
      score = n;
      best = p;
    }
  best ? go('vanish', best) : attack();
}
function gone(dt) {
  if ((M.wait -= dt) > 0) return 0;
  // it knows ways through the walls. It may come out somewhere else
  const other = HUNTED.map(room).filter((p) => dist(p, P) > 11 && steps2(p) >= 0 && !clearLine(p.x, p.z, P.x, P.z, tall));
  if (other.length && dist(M, P) > 7 && !clearLine(M.x, M.z, P.x, P.z, tall) && Math.random() < 0.55)
    Object.assign(M, pickOne(other));
  go(M.hold > 0 && Math.random() < 0.65 ? 'stalk' : 'roam', null);
  return 0;
}
/* Tricks around your hiding place */
function afterSniffing() {
  const roll = Math.random(),
    { fake, lurk } = mind();
  M.tricks++;
  if (M.tricks < 3 && roll < fake) {
    // heavy steps that go away, and stop
    const p = route(M.x, M.z, ...Object.values(pickOne(HUNTED.map(room).filter((r) => dist(r, P) > 10 && steps2(r) >= 0))));
    go('fake', p?.[Math.min(p.length - 1, 3 + ((Math.random() * 3) | 0))] ?? { x: M.x, z: M.z });
    sfx.growl(head());
  } else if (M.tricks < 3 && roll < fake + lurk) waitNear();
  else {
    M.rest = 14;
    M.tricks = 0;
    go('roam', room(pickOne(HUNTED.filter((r) => dist(room(r), P) > 14 && steps2(room(r)) >= 0))));
    sfx.growl(head());
  }
}
function waitNear() {
  const f = P.hidden.front,
    spots = [];
  for (let z = -3; z <= 3; z++)
    for (let x = -3; x <= 3; x++) {
      const p = { x: f.x + x * S, z: f.z + z * S },
        c = [cell(p.x), cell(p.z)];
      if (c[0] < 0 || c[1] < 0 || c[0] >= W || c[1] >= H || solid[I(...c)] || dist(p, P) < 3 || dist(p, P) > 6.5) continue;
      if (clearLine(p.x, p.z, f.x, f.z, tall)) spots.push(p);
    }
  go('lurk', pickOne(spots) ?? f);
  M.wait = rnd(...mind().lurkFor);
  M.pounce = 0;
}
function lurk(dt, d) {
  if (M.goal) return TUNE.sneakUp; // still getting there
  M.speed = 0;
  M.yaw += angDiff(Math.atan2(P.x - M.x, P.z - M.z), M.yaw) * Math.min(1, dt * 2);
  if (!P.hidden) {
    // you came out
    if (!M.pounce) sfx.breathe(head());
    if ((M.pounce += dt) > 1) d < 9 ? attack() : go('stalk', null);
    return 0;
  }
  if ((M.wait -= dt) <= 0) {
    M.rest = 12;
    M.tricks = 0;
    M.hold = 0;
    vanish();
  }
  return 0;
}
/* Going through a room */
function searchRoom() {
  const near = cabinets
    .filter((c) => steps2(c.front) < 6)
    .sort((a, b) => steps2(a.front) - steps2(b.front))
    .slice(0, 2);
  M.todo = [...near.map((c) => ({ ...c.front, cabinet: c })), freeNear(M.x + rnd(-6, 6), M.z + rnd(-6, 6))];
  nextPlace();
}
const steps2 = (p) => {
  const it = freeNear(M.x, M.z);
  return field(cell(it.x), cell(it.z))[I(cell(p.x), cell(p.z))];
};
function nextPlace() {
  const t = M.todo.shift();
  if (!t) return go('roam', null);
  go('search', { x: t.x, z: t.z });
  M.cabinet = t.cabinet;
}
function inspect(dt) {
  const c = M.cabinet;
  M.yaw += angDiff(Math.atan2(c.x - M.x, c.z - M.z), M.yaw) * Math.min(1, dt * 5);
  if (P.hidden === c) {
    M.state = 'sniff';
    M.wait = rnd(...TUNE.sniffSeconds);
    M.exposed = 0;
  } else if ((M.sniffT -= dt) <= 0) {
    M.sniffT = rnd(1.2, 1.8);
    if (Math.random() < 0.3) {
      sfx.claw(head(), 0.9); // it feels along the door
      caption('Claws drag over wood', M);
    } else {
      sfx.sniff(head());
      caption('Sniffing', M);
    }
  }
  if (M.state === 'inspect' && (M.wait -= dt) <= 0) nextPlace();
}
// Sweat. The hotter you are, the further it carries
function smell(dt) {
  if ((M.nose -= dt) > 0 || P.sweat < 0.3 || !['roam', 'listen', 'search'].includes(M.state)) return;
  M.nose = 2;
  const far = steps(M.x, M.z) * S;
  if (far < 0 || far > P.sweat * TUNE.smellFar) return;
  M.nose = 10;
  sfx.sniff(head());
  caption('It smells you', M, true);
  go('check', P.hidden ? P.hidden.front : freeNear(P.x + rnd(-2, 2), P.z + rnd(-2, 2)));
  M.heard = true;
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
    case 'stalk':
      return stalk(dt, d);
    case 'vanish':
      return 4.6;
    case 'gone':
      return gone(dt);
    case 'fake':
      return TUNE.monsterRoam;
    case 'return':
      return TUNE.sneakUp;
    case 'lurk':
      return lurk(dt, d);
    case 'search':
      return 2.1;
    case 'inspect':
      inspect(dt);
      return 0;
    case 'approach':
      if (!P.hidden) go('listen', null);
      return TUNE.monsterRoam;
    case 'sniff':
      sniff(dt);
      return 0;
    case 'listen':
      if (M.fakeWait) {
        // it only pretended to go
        if ((M.wait -= dt) <= 0) {
          M.fakeWait = false;
          P.hidden ? go('return', P.hidden.front) : go('stalk', null);
        }
        return 0;
      }
      if ((M.wait -= dt) <= 0 && !smellCabinet()) {
        if (M.heard && Math.random() < mind().search) searchRoom();
        else go('roam', null);
        M.heard = false;
      }
      return 0;
    case 'roam':
      if (!M.goal && (M.wait -= dt) <= 0) {
        M.visits++;
        const names = HUNTED,
          near = names.slice().sort((a, b) => dist(room(a), P) - dist(room(b), P))[0];
        M.goal = room(
          M.visits < 3 ? pickOne(['store', 'hall', 'prison']) : Math.random() < (G.hunted ? 0.6 : 0.35) ? near : pickOne(names),
        );
        M.path = null;
      }
      return Math.max(mind().roam, G.hunted ? TUNE.huntedRoam : 0);
  }
  return 0;
}
function smellCabinet() {
  // sometimes it comes to the cabinet you are in
  if (!P.hidden || M.rest > 0 || dist(M, P) > 7 + P.sweat * 7 || Math.random() > TUNE.sniffChance * (0.75 + P.sweat * 0.5))
    return false;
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
  if ((M.wait -= dt) <= 0) afterSniffing();
}
function arrive() {
  M.path = null;
  M.goal = null;
  if (M.state === 'vanish') {
    M.state = 'gone';
    M.wait = rnd(3, 9);
  } else if (M.state === 'fake') {
    M.state = 'listen';
    M.fakeWait = true;
    M.wait = rnd(2.5, 6);
  } else if (M.state === 'return') {
    if (P.hidden && dist(P.hidden.front, M) < 1.5) Math.random() < 0.5 ? waitNear() : ((M.state = 'approach'), arrive());
    else go('stalk', null);
    M.hold = Math.max(M.hold, 10);
  } else if (M.state === 'search') {
    M.state = M.cabinet ? 'inspect' : 'listen';
    M.wait = rnd(1.6, 3.2);
    M.sniffT = 0.2;
    if (!M.cabinet) M.heard = false;
  } else if (M.state === 'approach') {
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
  M.stalkRest -= dt;
  if (!P.hidden && M.state !== 'lurk') M.tricks = 0;
  smell(dt);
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
  if (sanctuary()) turnedAway();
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
  // a shut door in the way
  const door = target && doorAt(M.x + Math.sin(M.yaw) * 1.1, M.z + Math.cos(M.yaw) * 1.1);
  if (door && !door.open && !door.lock) {
    const hurry = M.state === 'chase' || M.state === 'vanish';
    if (!M.door) M.door = hurry ? 0.45 : rnd(0.9, 1.7);
    if ((M.door -= dt) > 0) target = null;
    else {
      M.door = 0;
      openDoor(door, M, hurry ? 9 : 1.6);
      const p = { x: door.x, y: 1.2, z: door.z };
      hurry ? sfx.burst(p) : sfx.doorOpen(p, quiet());
      caption(hurry ? 'A door bursts open' : 'A door creaks', door, true);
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
    if (wading(M.x, M.z)) sfx.wade(1.6, { x: M.x, y: 0.1, z: M.z });
    quiet() ? sfx.pad({ x: M.x, y: 0.1, z: M.z }) : sfx.stomp({ x: M.x, y: 0.1, z: M.z });
    if (quiet()) {
      if (d < 7) caption('Soft steps', M);
    } else if (d < 20)
      caption(M.state === 'chase' ? 'Pounding steps' : d < 8 ? 'Heavy steps, close,' : 'Heavy steps, far off,', M);
    if (d < 5 && !calm && !quiet()) G.shake = Math.max(G.shake, 0.012);
  }
}
