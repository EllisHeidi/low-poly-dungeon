// Background sounds, your heartbeat, and small surprises at random moments. None of these can hurt you.
import { rnd, pickOne, clamp, dist, angDiff, calm, touchy } from './util.js';
import { TUNE } from './config.js';
import { G, P, M } from './state.js';
import { ROOMS, mid, freeNear, clearLine, solid, tall, I, W, H } from './map.js';
import { sfx, caption } from './sound.js';
import { toast, hideToast } from './hud.js';
import { hunt } from './monster.js';
import { beast, poseBeast, openEyes } from './beast.js';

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
    G.candlesOut = Math.max(G.candlesOut, 9);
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
/* The big one: you take the key, every light dies, and something opens its eyes behind you. */
export const lightsOut = () => (G.scare = { t: 0, stage: 0, seen: 0 });
function placeBehind() {
  // a clear spot 3 to 6 metres away, as far behind your back as possible
  let best = null,
    score = -9;
  for (let z = 0; z < H; z++)
    for (let x = 0; x < W; x++) {
      const p = { x: mid(x), z: mid(z) },
        d = dist(p, P);
      if (solid[I(x, z)] || d < 2.8 || d > 6.5 || !clearLine(P.x, P.z, p.x, p.z, tall)) continue;
      const s = Math.abs(angDiff(Math.atan2(P.x - p.x, P.z - p.z), P.yaw)) - Math.abs(d - 4) * 0.25;
      if (s > score) {
        score = s;
        best = p;
      }
    }
  return best ?? freeNear(P.x, P.z);
}
function scareTick(dt) {
  const s = G.scare;
  s.t += dt;
  if (s.stage === 0 && s.t > 1.1) {
    s.stage = 1;
    s.torch = P.torch || (P.hidden && P.wasTorch);
    P.torch = P.wasTorch = false;
    G.candlesOut = Infinity;
    sfx.powerDown();
    hideToast();
    caption('Every light goes out', null, true);
  }
  if (s.stage >= 1 && s.stage < 4) G.dark = Math.min(1, G.dark + dt * 5);
  if (s.stage === 1 && s.t > 2.6) {
    s.stage = 2;
    s.at = placeBehind();
    const p = { ...s.at, y: 1.7 };
    sfx.sniff(p);
    sfx.growl(p);
    caption('Breathing', p, true);
  }
  if (s.stage === 2) {
    const facing = Math.abs(angDiff(Math.atan2(P.x - s.at.x, P.z - s.at.z), P.yaw)) < 0.55;
    s.seen += facing ? dt : 0;
    if (s.seen > 0.7 || s.t > 6.5) {
      s.stage = 3;
      s.roar = s.t;
      sfx.roar({ ...s.at, y: 1.7 }, 2.6);
      sfx.sting();
      caption('It roars', s.at, true);
      if (!calm) G.shake = 0.07;
    }
  }
  if (s.stage === 3 && s.t > s.roar + 0.7) {
    s.stage = 4;
    s.end = s.t;
    hunt();
    toast(
      s.torch
        ? `It knows you have the key. ${touchy ? 'Tap Torch' : 'Press F'} for light, then get out`
        : 'It knows you have the key. Get out',
      5,
    );
  }
  if (s.stage === 4) {
    // the corridors flicker back, but only half as bright
    const k = clamp((s.t - s.end - 0.5) / 1.6, 0, 1);
    G.dark = 1 - k * TUNE.huntedLight * (k < 1 && !calm && Math.random() < 0.3 ? 0.3 : 1);
    if (k === 1) G.scare = null;
  }
}
// Draws the shape in the dark. view.js calls this after it has placed the real monster.
export function drawScare(t) {
  const s = G.scare;
  if (!s || s.stage < 1 || s.stage > 3) return;
  beast.visible = s.stage > 1;
  if (!beast.visible) return;
  const rush = s.stage === 3 && !calm ? clamp((s.t - s.roar) / 0.7, 0, 1) * 0.42 : 0;
  beast.position.set(s.at.x + (P.x - s.at.x) * rush, 0, s.at.z + (P.z - s.at.z) * rush);
  beast.rotation.y = Math.atan2(P.x - s.at.x, P.z - s.at.z);
  poseBeast(0, s.stage === 3 ? 'chase' : 'idle', t, 0);
  openEyes(clamp((s.t - 2.6) / 0.35, 0, 1));
}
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
  if (G.scare) return scareTick(dt);
  if (M.state === 'chase' || M.state === 'sniff' || G.lock?.c.easy) return;
  if ((next -= dt) < 0) {
    next = rnd(...TUNE.scareEvery);
    const name = pickOne(Object.keys(SCARES).filter((n) => n !== last && (n !== 'candles' || !G.hunted)));
    last = name;
    SCARES[name]();
  }
}
