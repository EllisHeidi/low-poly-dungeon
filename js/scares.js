// Background sounds, your heartbeat, and small surprises at random moments. None of these can hurt you.
import { rnd, pickOne, clamp, dist } from './util.js';
import { TUNE } from './config.js';
import { G, P, M } from './state.js';
import { ROOMS, mid, freeNear } from './map.js';
import { sfx, caption } from './sound.js';

let drip = 1,
  heart = 0,
  next = 30,
  last = null;
export function resetScares() {
  next = rnd(...TUNE.scareEvery);
  last = null;
  G.gutter = G.candlesOut = 0;
}
const farRoom = () => {
  const far = Object.values(ROOMS)
    .map((r) => ({ x: mid(r.c[0]), y: 1.5, z: mid(r.c[1]) }))
    .filter((p) => dist(p, P) > 12);
  return pickOne(far);
};
const behind = (d) => {
  const p = freeNear(P.x + Math.sin(P.yaw) * d, P.z + Math.cos(P.yaw) * d);
  return { x: p.x, y: 0.2, z: p.z };
};
export const SCARES = {
  door() {
    const p = farRoom();
    sfx.slam(p);
    caption('A door slams', p, true);
  },
  torch() {
    if (P.torch) {
      G.gutter = 1.6;
      sfx.snuff();
    } else sfx.chains(behind(3));
  },
  steps() {
    [0, 480, 960].forEach((t, k) =>
      setTimeout(() => {
        if (G.mode === 'play') {
          const p = behind(5 - k);
          sfx.stone(p);
          if (!k) caption('Something moves', p, true);
        }
      }, t),
    );
  },
  candles() {
    G.candlesOut = 9;
    sfx.snuff();
    caption('The candles go out', null, true);
  },
  scream() {
    const p = farRoom();
    sfx.scream(p);
    caption('A scream, far away', p, true);
  },
  chains() {
    const p = behind(4);
    p.y = 2.5;
    sfx.chains(p);
    caption('Chains rattle', p, true);
  },
};
export function scaresTick(dt) {
  if ((drip -= dt) < 0) {
    drip = rnd(1.5, 5);
    const r = pickOne(Object.values(ROOMS)).r;
    sfx.drip({ x: mid(rnd(r[0], r[2]) | 0), y: 2, z: mid(rnd(r[1], r[3]) | 0) });
  }
  const fear = M.state === 'asleep' ? 0 : M.state === 'chase' || M.state === 'sniff' ? 1 : clamp(1.25 - dist(M, P) / 9, 0, 0.9);
  if ((heart -= dt) < 0 && fear > 0.1) {
    heart = 1.5 - fear * 0.7;
    sfx.heart(fear * 0.8);
  }
  G.gutter = Math.max(0, G.gutter - dt);
  G.candlesOut = Math.max(0, G.candlesOut - dt);
  if (M.state === 'chase' || M.state === 'sniff' || G.lock?.c.easy) return;
  if ((next -= dt) < 0) {
    next = rnd(...TUNE.scareEvery);
    const name = pickOne(Object.keys(SCARES).filter((n) => n !== last));
    last = name;
    SCARES[name]();
  }
}
