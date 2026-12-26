// The director. It decides when the dungeon does something, and when it does nothing at all.
// Fear goes in waves: a quiet stretch, a few small wrong things, sometimes something bigger, then relief.
import { rnd, pickOne, clamp, dist, angDiff } from './util.js';
import { TUNE } from './config.js';
import { G, P, M } from './state.js';
import { huntsMe } from './team.js';
import { ROOMS, mid, solid, tall, I, W, H, clearLine, safeAt } from './map.js';
import { HAUNT_SMALL, HAUNT_BIG } from './haunt.js';
import { sfx, caption, background } from './sound.js';

const D = { phase: 'quiet', left: 30, small: 0, tension: 0, heart: 0, drip: 2, follow: null, last: [], noise: '' };
export const director = D; // for testing
export function resetDread() {
  Object.assign(D, {
    phase: 'quiet',
    left: rnd(...TUNE.quietSpell),
    small: 0,
    tension: 0,
    heart: 0,
    drip: 2,
    follow: null,
    last: [],
    noise: '',
  });
  for (const n in heard) delete heard[n];
}

const inChapel = () => !G.hunted && safeAt(P.x, P.z);
/* Finding places */
const cells = (test) => {
  const list = [];
  for (let z = 0; z < H; z++)
    for (let x = 0; x < W; x++)
      if (!solid[I(x, z)]) {
        const p = { x: mid(x), z: mid(z) };
        p.d = dist(p, P);
        if (test(p)) list.push(p);
      }
  return list;
};
export const facing = (p) => Math.abs(angDiff(Math.atan2(P.x - p.x, P.z - p.z), P.yaw)); // 0 = you look straight at it
export const seen = (p) => clearLine(P.x, P.z, p.x, p.z, tall);
const behindYou = (d) => ({ x: P.x + Math.sin(P.yaw) * d, y: 1.5, z: P.z + Math.cos(P.yaw) * d });
const aroundCorner = () => pickOne(cells((p) => p.d > 4 && p.d < 9 && !seen(p)));
const farAway = () =>
  pickOne(
    Object.values(ROOMS)
      .map((r) => ({ x: mid(r.c[0]), y: 1.5, z: mid(r.c[1]) }))
      .filter((p) => dist(p, P) > 13),
  );
// inside the wall beside you
const inWall = () => {
  const list = [];
  for (let z = 0; z < H; z++)
    for (let x = 0; x < W; x++) {
      const p = { x: mid(x), y: rnd(0.4, 2.2), z: mid(z) };
      if (solid[I(x, z)] && tall[I(x, z)] && dist(p, P) < 4.5 && facing(p) > 0.7) list.push(p);
    }
  return pickOne(list);
};

// true if this sound was heard less than so many seconds ago. Some sounds only frighten when they are rare
const heard = {};
const rare = (name, seconds) => {
  if (heard[name] > G.time - seconds) return true;
  heard[name] = G.time;
  return false;
};

/* The old building itself. These mean nothing, which is why you keep listening. */
export const NOISES = {
  drip: (p) => sfx.drip({ ...p, y: 2 }),
  drips: (p) => [0, 0.5, 0.9].forEach((d) => later(d, () => sfx.drip({ ...p, y: 2 }))),
  rats: (p) => {
    sfx.patter({ ...p, y: 0.1 });
    if (Math.random() < 0.6) later(0.3, () => sfx.squeak({ ...p, y: 0.1 }));
  },
  pebbles: (p) => sfx.pebbles({ ...p, y: 0.3 }),
  draught: (p) => sfx.draught({ ...p, y: 1.8 }),
  groan: (p) => sfx.groan({ ...p, y: 2.4 }),
  chain: (p) => sfx.chains({ ...p, y: 2.4 }),
};
function noiseTick(dt) {
  if ((D.drip -= dt) > 0) return;
  // the gaps are uneven: sometimes two sounds together, sometimes a long nothing
  D.drip = Math.random() < 0.2 ? rnd(9, 16) : rnd(1.5, 7);
  const p = pickOne(cells((c) => c.d > 3 && c.d < 16));
  if (!p) return;
  const names = Object.keys(NOISES).filter((n) => n !== D.noise);
  D.noise = Math.random() < 0.35 && D.noise !== 'drip' ? 'drip' : pickOne(names);
  NOISES[D.noise](p);
}

/* Small wrong things. Each returns false if it does not fit this moment. */
export const SMALL = {
  scratching() {
    const p = inWall();
    if (!p) return false;
    sfx.scratch(p, 1.3);
    caption('Scratching inside the wall', p, true);
  },
  whisper() {
    const p = Math.random() < 0.5 ? behindYou(2.2) : aroundCorner();
    if (!p) return false;
    sfx.whisper({ ...p, y: 1.6 }, 1.7);
    caption('Whispering', p, true);
  },
  breathing() {
    const p = aroundCorner();
    if (!p) return false;
    sfx.breathe({ ...p, y: 1.6 });
    later(1.5, () => sfx.breathe({ ...p, y: 1.6 }));
    later(3, () => sfx.breathe({ ...p, y: 1.6 }));
    caption('Breathing in the dark', p, true);
  },
  follower() {
    if (D.follow || P.hidden) return false;
    D.follow = { left: rnd(12, 22), walked: 0, extra: 0, step: 0 };
  },
  farDoor() {
    const p = farAway();
    if (!p) return false;
    sfx.creak(p);
    later(rnd(1.6, 3), () => sfx.slam(p));
    caption('A door opens somewhere', p, true);
  },
  knocking() {
    const p = inWall();
    if (!p) return false;
    sfx.knock(p);
    caption('Three knocks', p, true);
  },
  scream() {
    const p = farAway();
    if (!p || rare('scream', 150)) return false;
    sfx.scream(p);
    caption('A scream, far away', p, true);
  },
  chains() {
    const p = aroundCorner();
    if (!p) return false;
    sfx.chains({ ...p, y: 2.4 });
    caption('Chains rattle', p, true);
  },
  hum() {
    const p = farAway();
    if (!p || rare('hum', 200)) return false;
    sfx.hum(p);
    caption('Somebody hums a song', p, true);
  },
  crying() {
    const p = aroundCorner();
    if (!p || rare('sob', 200)) return false;
    sfx.sob({ ...p, y: 1 });
    caption('Someone is crying', p, true);
  },
  heavy() {
    const p = farAway();
    if (!p) return false;
    sfx.shove(p);
    later(1.4, () => sfx.shove(p));
    caption('Something heavy is dragged', p, true);
  },
  above() {
    // somebody walks over your head, and stops right above you
    if (rare('above', 90)) return false;
    const a = rnd(0, 6.28);
    for (let k = 0; k < 6; k++)
      later(k * 0.62, () => sfx.boot({ x: P.x + Math.sin(a) * (5 - k) * 1.1, y: 4.5, z: P.z + Math.cos(a) * (5 - k) * 1.1 }));
    caption('Footsteps above you', null, true);
  },
  dash() {
    // quick feet on the other side of the wall
    const p = inWall();
    if (!p) return false;
    const a = rnd(0, 6.28);
    for (let k = 0; k < 8; k++)
      later(k * 0.17, () => sfx.dash({ x: p.x + Math.sin(a) * (k - 4) * 1.2, y: 0.2, z: p.z + Math.cos(a) * (k - 4) * 1.2 }));
    caption('Something runs past', p, true);
  },
  picking() {
    // somebody else is opening a lock
    const p = aroundCorner();
    if (!p || rare('picking', 120)) return false;
    sfx.picking({ ...p, y: 0.7 });
    caption('A lock clicks', p, true);
  },
  bars() {
    const p = farAway();
    if (!p) return false;
    sfx.rattle(p);
    caption('Iron bars rattle', p, true);
  },
  metal() {
    const p = aroundCorner();
    if (!p) return false;
    sfx.clank({ ...p, y: 0.1 });
    caption('Metal hits the floor', p, true);
  },
  rasp() {
    const p = aroundCorner();
    if (!p) return false;
    sfx.rasp({ ...p, y: 1.4 });
    caption('Something gasps', p, true);
  },
  toll() {
    // the chapel bell, but nobody is left to ring it
    if (rare('toll', 260)) return false;
    sfx.toll({ x: P.x + 14, y: 14, z: P.z - 14 });
    caption('A bell rings, far above', null, true);
  },
};
/* Bigger things, only after the small ones have done their work */
export const BIG = {
  nothing() {
    // the background stops, and then nothing happens
    G.silence = rnd(6, 11);
  },
  behind() {
    if (P.hidden) return false;
    G.silence = 4;
    later(2.6, () => {
      const p = behindYou(0.9);
      sfx.breathe(p);
      caption('Something breathes', p, true);
    });
  },
  torch() {
    if (!P.torch) return false;
    G.gutter = 2.4;
    sfx.snuff();
    later(1.2, () => sfx.whisper(behindYou(1.4), 1.6));
  },
  candles() {
    if (G.hunted) return false;
    G.candlesOut = Math.max(G.candlesOut, 12);
    G.silence = 5;
    sfx.powerDown();
    caption('The candles go out', null, true);
  },
};

/* Things that happen a moment later. They stop when the game stops. */
let queue = [];
export const later = (seconds, act) => queue.push({ at: G.time + seconds, act });

/* Footsteps behind you. They keep your pace, and stop just after you do. */
function followTick(dt) {
  const f = D.follow;
  if (!f) return;
  f.left -= dt;
  const walking = P.moving > 0.8,
    beat = Math.floor(P.bob);
  if (walking) {
    if (beat !== f.beat) {
      f.beat = beat;
      f.walked++;
      if (f.walked > 3) later(0.2, () => sfx.follow({ ...behindYou(3.4), y: 0.1 }));
      if (f.walked === 5) caption('Footsteps', behindYou(3), true);
    }
    f.extra = f.walked > 6 ? 2 : 0;
  } else if (f.extra > 0 && (f.step -= dt) <= 0) {
    f.extra--;
    f.step = 0.55;
    sfx.follow({ ...behindYou(3.4 - (2 - f.extra) * 0.6), y: 0.1 }); // one or two steps too many
  }
  if (f.left <= 0 && !f.extra) D.follow = null;
}

function pickFrom(list) {
  const names = Object.keys(list)
    .filter((n) => !D.last.includes(n))
    .sort(() => Math.random() - 0.5);
  for (const n of names)
    if (list[n]() !== false) {
      D.last = [n, ...D.last].slice(0, 6); // the same thing never comes back soon
      return n;
    }
}
/* Waves of fear */
function waveTick(dt) {
  const hunting = huntsMe() && ['chase', 'sniff', 'lurk', 'stalk'].includes(M.state);
  if (G.lock?.c.easy || G.scare) return;
  if (inChapel()) {
    // nothing happens in here. That is the whole point of it
    D.phase = 'relief';
    D.left = Math.max(D.left, 15);
    return;
  }
  if (hunting) {
    // the real thing is enough
    D.phase = 'relief';
    D.left = Math.max(D.left, rnd(...TUNE.reliefSpell));
    return;
  }
  if ((D.left -= dt) > 0) return;
  if (D.phase === 'quiet' || D.phase === 'relief') {
    D.phase = 'build';
    D.small = Math.round(rnd(3, 5));
    D.left = 1;
  } else if (D.phase === 'build') {
    pickFrom({ ...SMALL, ...HAUNT_SMALL });
    D.left = rnd(...TUNE.smallEvery);
    if (--D.small <= 0) {
      D.phase = 'peak';
      D.left = rnd(6, 14);
    }
  } else {
    if (Math.random() < TUNE.bigChance) pickFrom({ ...BIG, ...HAUNT_BIG });
    D.phase = 'relief';
    D.left = rnd(...TUNE.reliefSpell);
  }
}
export function dreadTick(dt) {
  while (true) {
    const k = queue.findIndex((q) => q.at <= G.time);
    if (k < 0) break;
    queue.splice(k, 1)[0].act();
  }
  G.silence = Math.max(0, G.silence - dt);
  const near = M.state === 'asleep' || inChapel() ? 0 : clamp(1.2 - dist(M, P) / 14, 0, 1),
    hunted = huntsMe() && (M.state === 'chase' || M.state === 'sniff'),
    want = clamp(
      near * 0.7 +
        { quiet: 0.05, relief: 0, build: 0.35, peak: 0.55 }[D.phase] +
        (P.torch || inChapel() ? 0 : 0.12) +
        (G.hunted ? 0.15 : 0),
      0,
      1,
    );
  D.tension += (want - D.tension) * Math.min(1, dt * (want > D.tension ? 0.5 : 0.2));
  // when it is really after you, every other sound stops
  const silent = G.silence > 0 || hunted || (huntsMe() && M.state === 'lurk') || !!G.scare;
  background(D.tension, silent, inChapel());
  if (!silent && !inChapel()) noiseTick(dt);
  const fear = hunted ? 1 : clamp(near * 0.9 + (G.silence > 0 ? 0.35 : 0), 0, 0.9);
  if ((D.heart -= dt) < 0 && fear > 0.12) {
    D.heart = 1.5 - fear * 0.72;
    sfx.heart(fear * 0.8);
  }
  followTick(dt);
  waveTick(dt);
}
export const clearLater = () => (queue = []);
