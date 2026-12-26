// Sound. Recordings are CC0 (see CREDITS.md). A few very short clicks are made by code so they are always exact.
import { $, rnd, pickOne, angDiff } from './util.js';
import { ROOMS, S, cell, roomAt, clearLine, tall } from './map.js';
import { G, P, M } from './state.js';

// name: how many versions there are of it. 0 means one file without a number
const FILES = {
  // you
  step: 8,
  bone: 4,
  wade: 5,
  gasp: 2,
  pant: 0,
  heart: 0,
  hit: 0,
  cloth: 0,
  match: 2,
  torchOn: 0,
  torchOut: 0,
  // the Listener
  stomp: 5,
  pad: 4,
  roar: 4,
  growl: 5,
  sniff: 3,
  breath: 0,
  claw: 3,
  jaw: 3,
  // the Crawler
  skitter: 5,
  chitter: 3,
  shriek: 3,
  // the dungeon
  doorOpen: 3,
  doorShut: 3,
  slam: 2,
  knock: 3,
  shove: 3,
  creak: 3,
  door: 2,
  gate: 2,
  chain: 3,
  drip: 4,
  stone: 3,
  scrape: 0,
  hiss: 0,
  scream: 0,
  // locks and things you find
  click: 0,
  tick: 0,
  pin: 0,
  paper: 0,
  loot: 0,
  // frights
  sting: 0,
  dread: 0,
  // loops
  air: 0,
  depth: 0,
  flow: 0,
  voices: 0,
  wind: 0,
  fire: 0,
  birds: 0,
};
const raw = {},
  buffers = {};
for (const n in FILES)
  for (let i = 1; i <= (FILES[n] || 1); i++) {
    const f = n + (FILES[n] ? i : '');
    raw[f] = fetch(`sounds/${f}.mp3`)
      .then((r) => (r.ok ? r.arrayBuffer() : null))
      .catch(() => null);
  }

// How much has arrived so far, for the loading screen. Nobody waits longer than `seconds`.
export function soundsArrived(progress, seconds = 9) {
  const all = Object.values(raw);
  let n = 0;
  all.forEach((p) => p.then(() => progress(++n / all.length)));
  return Promise.race([Promise.all(all), new Promise((r) => setTimeout(r, seconds * 1000))]);
}

// for testing: how loud each background loop is now
export const loopLevels = () => Object.fromEntries(['air', 'depth', 'flow', 'voices'].map((n) => [n, loops[n].gain.value]));
let AC = null,
  drone,
  bed,
  rumble,
  unease,
  master,
  world, // everything that is not you. It gets muffled when you hide
  walls,
  wet,
  loops = null;
export const audioReady = () => !!AC && AC.state === 'running',
  loaded = () => Object.keys(buffers).length;
export function setVolume(v) {
  if (master) master.gain.value = v;
}
// for testing: measures how loud the game is
export const probe = () => {
  const a = AC.createAnalyser();
  master.connect(a);
  return a;
};
export const pauseSound = () => AC && AC.suspend();
export function startSound(volume) {
  if (AC) {
    AC.resume();
    return;
  }
  const C = window.AudioContext || window.webkitAudioContext;
  if (!C) return;
  AC = new C();
  master = AC.createGain();
  master.gain.value = volume;
  master.connect(AC.createDynamicsCompressor()).connect(AC.destination);
  walls = AC.createBiquadFilter();
  walls.type = 'lowpass';
  walls.frequency.value = 18000;
  world = AC.createGain();
  world.connect(walls).connect(master);
  wet = AC.createGain();
  wet.gain.value = 0.38;
  for (let k = 0; k < 2; k++) {
    const from = AC.createGain(),
      echo = AC.createConvolver();
    from.gain.value = 0;
    wet.connect(from).connect(echo).connect(world);
    halls.push({ from, echo });
  }
  enterRoom('start');
  // low drone under everything
  // Everything in the background goes through `bed`, so it can all fall silent at once
  bed = AC.createGain();
  bed.connect(world);
  drone = AC.createGain();
  drone.connect(bed);
  makeRumble();
  [
    [41, 0.05],
    [55.3, 0.015],
    [61.9, 0.01],
  ].forEach(([f, g], k) => {
    const o = AC.createOscillator(),
      a = AC.createGain(),
      l = AC.createOscillator(),
      lg = AC.createGain();
    o.type = k ? 'triangle' : 'sine';
    o.frequency.value = f;
    a.gain.value = g;
    l.frequency.value = 0.05 + k * 0.03;
    lg.gain.value = g * 0.6;
    l.connect(lg).connect(a.gain);
    o.connect(a).connect(drone);
    o.start();
    l.start();
  });
  Promise.all(
    Object.keys(raw).map(async (n) => {
      const a = await raw[n];
      if (a)
        try {
          buffers[n] = await AC.decodeAudioData(a);
        } catch (e) {}
    }),
  ).then(startLoops);
}
/* Every room has its own echo: [how long, how bright, how strong].
   Two echoes take turns, so the old one rings out while you walk into the next room. */
const ECHO = {
  start: [1.3, 3600, 0.32],
  store: [0.9, 2600, 0.28],
  prison: [1.9, 6000, 0.4],
  hall: [4.2, 4200, 0.5],
  flood: [3.6, 6500, 0.5],
  crypt: [1.1, 1700, 0.38],
  ritual: [3.4, 2000, 0.52],
  gate: [2.6, 3800, 0.42],
  chapel: [3.8, 3000, 0.44],
  tunnel: [1.7, 2400, 0.44],
};
const halls = [],
  echoes = {};
let now = 0,
  room = '',
  moved = -9;
function makeEcho([seconds, bright]) {
  const rate = AC.sampleRate,
    n = (rate * seconds) | 0,
    b = AC.createBuffer(2, n, rate);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c);
    let v = 0;
    for (let i = 0; i < n; i++) {
      const t = i / n,
        soft = 1 - Math.exp((-2 * Math.PI * bright * (1 - t * 0.75)) / rate); // the walls swallow the high tones first
      v += (Math.random() * 2 - 1 - v) * soft;
      d[i] = (v * Math.pow(1 - t, 3.4) * Math.min(1, i / (rate * 0.012))) / Math.sqrt(soft);
    }
    // the first few times it bounces, off the nearest walls
    for (let k = 1; k < 6; k++) d[(rate * seconds * 0.011 * k * rnd(0.8, 1.2)) | 0] += (k % 2 ? 2.4 : -2.4) / k;
  }
  return b;
}
function enterRoom(name) {
  if (name === room || AC.currentTime - moved < 1.2) return;
  room = name;
  moved = AC.currentTime;
  halls[now].from.gain.setTargetAtTime(0, moved, 0.25);
  now = 1 - now;
  halls[now].echo.buffer = echoes[name] ??= makeEcho(ECHO[name]);
  halls[now].from.gain.setTargetAtTime(1, moved, 0.25);
}
function loop(name, rate, to) {
  const s = AC.createBufferSource(),
    g = AC.createGain();
  s.buffer = buffers[name] || null;
  s.loop = true;
  s.playbackRate.value = rate;
  g.gain.value = 0;
  s.connect(g).connect(to);
  s.start();
  g.tape = s;
  return g;
}
function startLoops() {
  const muffle = AC.createBiquadFilter();
  muffle.type = 'lowpass';
  const pan = panner({ x: 0, y: 1.7, z: 0 });
  muffle.connect(pan);
  pan.connect(world);
  pan.connect(wet);
  loops = {
    wind: loop('wind', 0.7, bed),
    air: loop('air', 1, bed),
    depth: loop('depth', 1, bed),
    flow: loop('flow', 1, bed),
    voices: loop('voices', 1, bed),
    fire: loop('fire', 1, master),
    breath: loop('breath', 1, muffle),
    birds: loop('birds', 1, master),
    muffle,
    pan,
  };
  loops.wind.gain.value = 0.07;
}
function panner(p) {
  const n = AC.createPanner();
  n.panningModel = 'HRTF';
  n.distanceModel = 'inverse';
  n.refDistance = 2;
  n.rolloffFactor = 1.2;
  n.positionX.value = p.x;
  n.positionY.value = p.y ?? 1;
  n.positionZ.value = p.z;
  return n;
}
// Where a sound comes from. Walls in between make it duller.
function output(pos, echo = 0.5) {
  const g = AC.createGain();
  if (!pos) {
    g.connect(master);
    const w = AC.createGain();
    w.gain.value = echo;
    g.connect(w).connect(wet);
    return g;
  }
  const n = panner(pos),
    m = AC.createBiquadFilter(),
    send = AC.createGain(),
    far = Math.hypot(pos.x - P.x, pos.z - P.z);
  m.type = 'lowpass';
  m.frequency.value = clearLine(pos.x, pos.z, P.x, P.z, tall) ? 15000 / (1 + far / 14) : 850;
  send.gain.value = Math.pow(2 / (2 + 1.2 * Math.max(0, far - 2)), 0.7); // the echo carries further than the sound itself
  g.connect(m).connect(n).connect(world);
  m.connect(send).connect(wet);
  return g;
}
export function play(name, { pos, gain = 1, rate = 1, wobble = 0.06, delay = 0, from = 0, echo, long } = {}) {
  if (!audioReady()) return;
  const n = FILES[name],
    b = buffers[name + (n ? (1 + Math.random() * n) | 0 : '')];
  if (!b) return;
  const s = AC.createBufferSource(),
    o = output(pos, echo);
  s.buffer = b;
  s.playbackRate.value = rate * rnd(1 - wobble, 1 + wobble);
  o.gain.value = gain;
  s.connect(o);
  long ? s.start(AC.currentTime + delay, from, long) : s.start(AC.currentTime + delay, from);
}
function beep(f1, f2, dur, g, type = 'triangle', delay = 0) {
  if (!audioReady()) return;
  const t = AC.currentTime + delay,
    o = AC.createOscillator(),
    a = AC.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f1, t);
  o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  a.gain.setValueAtTime(0, t);
  a.gain.linearRampToValueAtTime(g, t + 0.004);
  a.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  o.connect(a).connect(output());
  o.start(t);
  o.stop(t + dur + 0.02);
}
// Shapes hissing noise into something. `f` sets the filters, `loud` the volume, over time
let hissing = null;
function hissy(pos, long, gain, build, delay = 0) {
  if (!audioReady()) return;
  if (!hissing) {
    hissing = AC.createBuffer(1, AC.sampleRate * 3, AC.sampleRate);
    const d = hissing.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const t = AC.currentTime + delay,
    s = AC.createBufferSource(),
    env = AC.createGain(),
    out = output(pos);
  s.buffer = hissing;
  s.loop = true;
  out.gain.value = gain;
  env.gain.setValueAtTime(0, t);
  build(s, env, t);
  env.connect(out);
  s.start(t, Math.random() * 2);
  s.stop(t + long);
}
// A voice without words. Each syllable moves two filters, the way a mouth does
function whisper(pos, gain = 1.5) {
  const n = 3 + ((Math.random() * 4) | 0),
    VOWELS = [
      [760, 1250],
      [500, 1850],
      [330, 2250],
      [560, 900],
      [350, 750],
    ];
  let at = 0.05;
  const words = Array.from({ length: n }, () => {
    const w = { at, long: rnd(0.12, 0.3), v: pickOne(VOWELS), s: Math.random() < 0.45 };
    at += w.long + (Math.random() < 0.3 ? 0.22 : 0.05);
    return w;
  });
  hissy(pos, at + 0.4, gain, (s, env, t) => {
    [0, 1, 2].forEach((k) => {
      const b = AC.createBiquadFilter(),
        g = AC.createGain();
      b.type = 'bandpass';
      b.Q.value = k === 2 ? 1.2 : 7;
      g.gain.value = k === 2 ? 0 : [3, 2][k];
      for (const w of words)
        if (k < 2) b.frequency.setTargetAtTime(w.v[k] * rnd(0.92, 1.08), t + w.at, 0.04);
        else {
          b.frequency.value = 5600;
          if (w.s) {
            g.gain.setTargetAtTime(0.5, t + w.at, 0.015);
            g.gain.setTargetAtTime(0, t + w.at + 0.07, 0.02);
          }
        }
      s.connect(b).connect(g).connect(env);
    });
    for (const w of words) {
      env.gain.setTargetAtTime(rnd(0.5, 1), t + w.at, 0.03);
      env.gain.setTargetAtTime(0.02, t + w.at + w.long * 0.7, 0.04);
    }
    env.gain.setTargetAtTime(0, t + at, 0.05);
  });
}
// A voice that hums or cries, muffled by the stone. Each note is [pitch at the start, pitch at the end, seconds, pause after it]
function voice(pos, notes, gain = 1, rough = 0) {
  if (!audioReady()) return;
  const to = output(pos),
    soft = AC.createBiquadFilter(),
    mouth = AC.createBiquadFilter();
  to.gain.value = gain;
  soft.type = 'lowpass';
  soft.frequency.value = 1300;
  mouth.type = 'peaking';
  mouth.frequency.value = 620;
  mouth.gain.value = 9;
  soft.connect(mouth).connect(to);
  let t = AC.currentTime + 0.05;
  for (const [from, end, long, pause] of notes) {
    const o = AC.createOscillator(),
      a = AC.createGain(),
      shake = AC.createOscillator(),
      depth = AC.createGain();
    o.type = rough ? 'sawtooth' : 'triangle';
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(end, t + long);
    shake.frequency.value = rough ? rnd(8, 11) : 5;
    depth.gain.value = from * (rough ? 0.035 : 0.012);
    shake.connect(depth).connect(o.frequency);
    a.gain.setValueAtTime(0, t);
    a.gain.linearRampToValueAtTime(0.5, t + long * 0.3);
    a.gain.linearRampToValueAtTime(0, t + long);
    o.connect(a).connect(soft);
    for (const n of [o, shake]) {
      n.start(t);
      n.stop(t + long + 0.02);
    }
    t += long + pause;
  }
}
// Air that moves through a corridor somewhere, almost like a groan
function draught(pos, gain = 1) {
  const long = rnd(2.5, 5);
  hissy(pos, long + 0.1, gain, (s, env, t) => {
    const b = AC.createBiquadFilter(),
      low = rnd(170, 300);
    b.type = 'bandpass';
    b.Q.value = 14;
    b.frequency.setValueAtTime(low, t);
    b.frequency.linearRampToValueAtTime(low * rnd(1.3, 1.8), t + long * 0.45);
    b.frequency.linearRampToValueAtTime(low * 0.85, t + long);
    s.connect(b).connect(env);
    env.gain.linearRampToValueAtTime(3.2, t + long * 0.4);
    env.gain.linearRampToValueAtTime(0, t + long);
  });
}
// A church bell: a few tones that are slightly out of step and fade at different speeds
function bell(pos, gain = 5) {
  if (!audioReady()) return;
  const t = AC.currentTime,
    to = output(pos);
  to.gain.value = gain;
  [
    [0.5, 0.5, 6],
    [1, 0.6, 5],
    [1.19, 0.4, 4],
    [1.5, 0.25, 3],
    [2, 0.35, 2.5],
    [2.74, 0.15, 1.4],
    [4.07, 0.08, 0.7],
  ].forEach(([f, g, long]) => {
    const o = AC.createOscillator(),
      a = AC.createGain();
    o.frequency.value = 262 * f;
    a.gain.setValueAtTime(0, t);
    a.gain.linearRampToValueAtTime(g * 0.35, t + 0.006);
    a.gain.exponentialRampToValueAtTime(0.0005, t + long);
    o.connect(a).connect(to);
    o.start(t);
    o.stop(t + long);
  });
}
// a rat
const rat = (pos, delay) =>
  hissy(
    pos,
    0.1,
    1.1,
    (s, env, t) => {
      const b = AC.createBiquadFilter();
      b.type = 'bandpass';
      b.Q.value = 30;
      b.frequency.setValueAtTime(rnd(3000, 3600), t);
      b.frequency.linearRampToValueAtTime(rnd(3900, 4600), t + 0.06);
      s.connect(b).connect(env);
      env.gain.linearRampToValueAtTime(3, t + 0.015);
      env.gain.linearRampToValueAtTime(0, t + 0.08);
    },
    delay,
  );
const chord = (notes, g) => notes.forEach((f, k) => beep(f, f, 1, g, 'triangle', k * 0.12));

// Every sound in the game by name. `p` is a position in the dungeon.
export const sfx = {
  step: (v) => {
    play('step', { gain: v * 0.42, echo: 0.4 });
    if (roomAt(cell(P.x), cell(P.z)) === 'crypt' && Math.random() < 0.55) play('bone', { gain: v * 0.45, echo: 0.4 }); // old bones underfoot
  },
  stomp: (p) => play('stomp', { pos: p, gain: 1.4, rate: 0.95 }),
  roar: (p, g = 1.6) => {
    play('roar', { pos: p, gain: g * 0.8 });
    play('jaw', { pos: p, gain: 0.5, delay: 2.4 });
  },
  growl: (p) => {
    play('growl', { pos: p, gain: 1.05 });
    if (Math.random() < 0.5) play('jaw', { pos: p, gain: 0.8, delay: rnd(1.2, 2.2) });
  },
  sniff: (p) => {
    play('sniff', { pos: p, gain: 1.1, rate: 1.05 });
    play('sniff', { pos: p, gain: 0.9, rate: 1.2, delay: 0.5 });
  },
  gasp: (p) => play('gasp', { pos: p, gain: 1 }),
  inhale: () => play('sniff', { gain: 0.3, rate: 1.15, echo: 0.1 }),
  drip: (p) => play('drip', { pos: p, gain: 1.2, wobble: 0.2 }),
  chains: (p) => {
    play('chain', { pos: p, gain: 0.8, rate: 0.7 });
    play('chain', { pos: p, gain: 0.6, rate: 0.8, delay: 0.3 });
  },
  tick: () => play('tick', { gain: 0.2, rate: 0.7, from: 0.02, echo: 0.1 }),
  click: () => {
    beep(2500, 1900, 0.05, 0.3);
    play('click', { gain: 0.9, from: 0.08, wobble: 0 });
  },
  pin: () => {
    play('pin', { gain: 0.9, from: 0.16 });
    beep(320, 170, 0.13, 0.25);
  },
  scrape: () => {
    play('scrape', { gain: 1.3, rate: 0.75 });
    play('scrape', { gain: 0.9, rate: 0.55, delay: 0.1 });
  },
  creak: (p) => [0, 0.42, 0.85].forEach((d, k) => play('creak', { pos: p, gain: 1.3, rate: 0.62 + k * 0.06, delay: d })),
  door: (p) => play('door', { pos: p, gain: 0.7 }),
  slam: (p) => play('slam', { pos: p, gain: 1.05 }),
  gate: (p) => {
    play('gate', { pos: p, gain: 1.6, rate: 0.8 });
    play('gate', { pos: p, gain: 1.4, rate: 0.7, delay: 1.6 });
    play('chain', { pos: p, gain: 1.2, rate: 0.6, delay: 0.5 });
  },
  stone: (p) => play('stone', { pos: p, gain: 1.4 }),
  throw: () => play('cloth', { gain: 0.4, rate: 1.5 }),
  light: (p) => play('match', { pos: p, gain: 0.5, echo: 0.2 }),
  douse: (p) => play('torchOut', { pos: p, gain: 0.65, echo: 0.3 }),
  whoomp: (p) => play('torchOn', { pos: p, gain: 0.45, echo: 0.3 }),
  splash: () => play('wade', { gain: 0.3, rate: 1.2, wobble: 0.15 }),
  wade: (g, p) => play('wade', { pos: p, gain: g * 0.6, rate: p ? 0.8 : 1, wobble: 0.12 }),
  doorOpen: (p, soft) => play('doorOpen', { pos: p, gain: soft ? 0.4 : 1.15, rate: soft ? 0.75 : 1 }),
  doorShut: (p, soft) => play('doorShut', { pos: p, gain: soft ? 0.25 : 0.85, rate: soft ? 0.9 : 1 }),
  unbar: (p) => {
    play('shove', { pos: p, gain: 0.9, rate: 1.3 });
    play('knock', { pos: p, gain: 0.6, rate: 0.8, delay: 1.1 });
  },
  burst: (p) => {
    play('slam', { pos: p, gain: 1.1, rate: 1.1 });
    play('claw', { pos: p, gain: 0.9, rate: 1.2, delay: 0.1 });
  },
  clicks: (p) => play('chitter', { pos: p, gain: 1.5, rate: 0.7, wobble: 0.15 }),
  chitter: (p) => {
    play('chitter', { pos: p, gain: 2.2 });
    play('chitter', { pos: p, gain: 1.8, rate: 1.15, delay: 0.5 });
  },
  scuttle: (p) => play('skitter', { pos: p, gain: 1.1, wobble: 0.15 }),
  shriek: (p) => play('shriek', { pos: p, gain: 2 }),
  snuff: (p) => play('hiss', { pos: p, gain: 0.35, rate: 0.8 }),
  cloth: (p) => play('cloth', { pos: p, gain: 0.6 }),
  paper: () => play('paper', { gain: 0.7 }),
  loot: () => {
    play('loot', { gain: 0.6 });
    chord([523, 659, 784], 0.07);
  },
  key: () => {
    play('chain', { gain: 0.5, rate: 1.4 });
    chord([392, 523, 622, 784], 0.1);
  },
  heart: (v) => play('heart', { gain: v * 1.3, rate: 1.3, echo: 0 }),
  hit: () => play('hit', { gain: 1.3, rate: 0.8 }),
  scream: (p) => play('scream', { pos: p, gain: 0.9, rate: 0.8 }),
  whisper: (p, g) => whisper(p, g),
  draught: (p) => draught(p, 1.6),
  // an old song, a little out of tune, and it always stops before the last note
  hum: (p) => {
    const off = rnd(0.94, 1.03);
    voice(
      p,
      [
        [294, 294],
        [349, 347],
        [330, 328],
        [294, 290],
        [262, 261],
        [294, 288],
      ].map(([a, b], k) => [a * off, b * off, k === 5 ? 1.5 : rnd(0.55, 0.75), 0.06]),
      1,
    );
  },
  sob: (p) =>
    voice(
      p,
      Array.from({ length: 5 }, (_, k) => [
        rnd(430, 520) - k * 18,
        rnd(290, 340) - k * 12,
        k === 4 ? 0.9 : rnd(0.16, 0.3),
        rnd(0.08, 0.2),
      ]),
      0.8,
      1,
    ),
  squeak: (p) => [0, 0.09, 0.24].forEach((d) => rat(p, d)),
  patter: (p) => {
    for (let k = 0; k < 9; k++) play('tick', { pos: p, gain: 0.7, rate: 1.5, wobble: 0.3, delay: k * 0.07 + rnd(0, 0.03) });
  },
  pebbles: (p) => {
    let at = 0;
    for (let k = 0; k < 5; k++)
      play('stone', { pos: p, gain: 0.38 / (k + 1) + 0.09, rate: 1.9 + k * 0.12, delay: (at += rnd(0.06, 0.3)) });
  },
  groan: (p) => play('creak', { pos: p, gain: 1.7, rate: 0.28, wobble: 0.15 }), // old stone or old wood
  shove: (p) => play('shove', { pos: p, gain: 1.15, wobble: 0.1 }), // something heavy moves
  picking: (p) => [0, 0.7, 1.1, 1.9].forEach((d) => play('click', { pos: p, gain: 3, from: 0.08, delay: d })),
  rattle: (p) => [0, 0.22, 0.4].forEach((d) => play('gate', { pos: p, gain: 0.7, rate: 1.5, delay: d, from: 0.02 })),
  clank: (p) => {
    play('pin', { pos: p, gain: 1.7, rate: 0.55, from: 0.1 });
    play('pin', { pos: p, gain: 0.8, rate: 0.7, from: 0.1, delay: 0.28 });
    play('pin', { pos: p, gain: 0.4, rate: 0.8, from: 0.1, delay: 0.43 });
  },
  dash: (p) => play('step', { pos: p, gain: 0.7, rate: 1.05 }),
  mate: (p, g) => play('step', { pos: p, gain: g }), // your friend walking
  toll: (p) => bell(p, 2.2),
  rasp: (p) => play('gasp', { pos: p, gain: 1.3, rate: 0.6 }),
  claw: (p, g = 1) => play('claw', { pos: p, gain: g, wobble: 0.12 }),
  scratch: (p, g = 1) => {
    play('claw', { pos: p, gain: g });
    play('claw', { pos: p, gain: g * 0.7, delay: rnd(1.4, 2.4) });
  },
  // somebody else's footsteps
  follow: (p) => {
    play('step', { pos: p, gain: 0.62, rate: 0.85, wobble: 0.1 });
    play('cloth', { pos: p, gain: 0.25, rate: 0.7 });
  },
  pad: (p) => play('pad', { pos: p, gain: 0.6 }), // the monster when it does not want to be heard
  breathe: (p) => play('sniff', { pos: p, gain: 0.9, rate: 0.7, wobble: 0.1 }),
  knock: (p) => [0, 0.55, 1.1].forEach((d) => play('knock', { pos: p, gain: 0.6, rate: 0.85, delay: d, wobble: 0.03 })),
  topple: (p) => {
    play('knock', { pos: p, gain: 0.65, rate: 1.1 });
    play('stone', { pos: p, gain: 1, rate: 0.9, delay: 0.12 });
    play('knock', { pos: p, gain: 0.3, rate: 1.4, delay: 0.3 });
  },
  pant: (g) => play('pant', { gain: g, rate: 1.05, from: rnd(0, 1), echo: 0.1, long: 1.1 }),
  drag: () => play('cloth', { gain: 0.8, rate: 0.6 }),
  boot: (p) => play('step', { pos: p, gain: 0.7, rate: 0.75 }),
  fall: () => play('stomp', { gain: 0.38, rate: 1.1 }),
  gateShut: (p) => {
    play('gate', { pos: p, gain: 1.6, rate: 1.1 });
    play('chain', { pos: p, gain: 1.4, rate: 0.7, delay: 0.15 });
  },
  bell: (p) => bell(p),
  powerDown: () => {
    play('hiss', { gain: 0.5, rate: 0.55 });
    beep(180, 30, 1.1, 0.4, 'sine');
  },
  sting: () => play('sting', { gain: 0.9 }),
  dread: () => play('dread', { gain: 0.75 }),
};

// Your friend's real voice, from the place where they stand
export function voiceFrom(stream) {
  if (!AC) return null;
  // some browsers only play a voice through this if an audio element has it too
  const tag = new Audio();
  tag.srcObject = stream;
  tag.muted = true;
  tag.play().catch(() => {});
  const source = AC.createMediaStreamSource(stream),
    gain = AC.createGain(),
    dull = AC.createBiquadFilter(),
    echo = AC.createGain(),
    place = panner({ x: 0, y: 1.6, z: 0 });
  gain.gain.value = 0;
  place.rolloffFactor = 0.6; // a voice carries further than a footstep
  dull.type = 'lowpass';
  echo.gain.value = 0.5;
  source.connect(gain).connect(dull).connect(place).connect(world);
  dull.connect(echo).connect(wet);
  return {
    // far: 0 = beside you, 1 = too far to hear
    move(p, far, blocked) {
      const t = AC.currentTime;
      place.positionX.setTargetAtTime(p.x, t, 0.05);
      place.positionY.setTargetAtTime(p.down ? 0.4 : 1.6, t, 0.05);
      place.positionZ.setTargetAtTime(p.z, t, 0.05);
      gain.gain.setTargetAtTime(2.6 * (1 - far * far), t, 0.12);
      dull.frequency.setTargetAtTime(p.hidden ? 700 : blocked ? 900 : 12000 - far * 7000, t, 0.12);
    },
    stop() {
      source.disconnect();
      place.disconnect();
      echo.disconnect();
      tag.srcObject = null;
    },
  };
}
export function hear() {
  // each frame: move your ears and the monster's breathing
  if (!AC) return;
  const l = AC.listener,
    fx = -Math.sin(P.yaw),
    fz = -Math.cos(P.yaw);
  if (l.positionX) {
    l.positionX.value = P.x;
    l.positionY.value = 1.6;
    l.positionZ.value = P.z;
    l.forwardX.value = fx;
    l.forwardY.value = 0;
    l.forwardZ.value = fz;
  } else {
    l.setPosition(P.x, 1.6, P.z);
    l.setOrientation(fx, 0, fz, 0, 1, 0);
  }
  if (!loops) return;
  loops.pan.positionX.value = M.x;
  loops.pan.positionZ.value = M.z;
  const want =
    G.breath ??
    (M.state === 'asleep'
      ? 0
      : M.state === 'chase'
        ? 1.3
        : M.state === 'sniff'
          ? 1.1
          : ['stalk', 'vanish', 'gone', 'return', 'lurk'].includes(M.state)
            ? 0.22
            : 0.8);
  loops.breath.gain.value += (want - loops.breath.gain.value) * 0.05;
  loops.muffle.frequency.value = clearLine(M.x, M.z, P.x, P.z, tall) ? 6000 : 600;
  const pace = M.state === 'chase' ? 1.35 : ['stalk', 'lurk'].includes(M.state) ? 0.8 : 1;
  loops.breath.tape.playbackRate.value += (pace - loops.breath.tape.playbackRate.value) * 0.03;
  walls.frequency.setTargetAtTime(P.hidden ? 2200 : 18000, AC.currentTime, 0.15); // the cabinet door is between you and the rest
  enterRoom(roomAt(cell(P.x), cell(P.z)) ?? 'tunnel');
  loops.fire.gain.value += ((P.torch ? 0.1 : 0) - loops.fire.gain.value) * 0.1;
}
// A deep rumble you feel more than hear, and two thin tones that do not fit together
function makeRumble() {
  const n = AC.sampleRate * 9,
    b = AC.createBuffer(2, n, AC.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c);
    let v = 0;
    for (let i = 0; i < n; i++) {
      v = (v + (Math.random() * 2 - 1) * 0.02) / 1.002;
      d[i] = v * 3.2 * Math.min(1, i / 9000, (n - i) / 9000);
    }
  }
  const s = AC.createBufferSource(),
    low = AC.createBiquadFilter();
  s.buffer = b;
  s.loop = true;
  low.type = 'lowpass';
  low.frequency.value = 85;
  low.Q.value = 2;
  rumble = AC.createGain();
  rumble.gain.value = 0;
  s.connect(low).connect(rumble).connect(bed);
  s.start();
  unease = AC.createGain();
  unease.gain.value = 0;
  unease.connect(bed);
  unease.connect(wet);
  for (const [f, slow] of [
    [311, 0.07],
    [329.5, 0.11],
    [466, 0.05],
  ]) {
    const o = AC.createOscillator(),
      w = AC.createOscillator(),
      wide = AC.createGain();
    o.type = 'sine';
    o.frequency.value = f;
    w.frequency.value = slow;
    wide.gain.value = 5;
    w.connect(wide).connect(o.frequency);
    o.connect(unease);
    o.start();
    w.start();
  }
}
/* How the background feels right now.
   tension 0 to 1: the rumble and the thin tones grow.   hush true: nothing at all, which is worse. */
// 1 inside a room, less when you walk away from it, 0 when it is `reach` metres off
function nearRoom(name, reach) {
  const [x0, z0, x1, z1] = ROOMS[name].r,
    dx = Math.max(x0 * S - P.x, 0, P.x - (x1 + 1) * S),
    dz = Math.max(z0 * S - P.z, 0, P.z - (z1 + 1) * S);
  return Math.max(0, 1 - Math.hypot(dx, dz) / reach);
}
export function background(tension, silent, safe) {
  if (!AC || !bed) return;
  const t = AC.currentTime;
  bed.gain.setTargetAtTime(silent ? 0 : 1, t, silent ? 0.12 : 2.5);
  wet.gain.setTargetAtTime((ECHO[room]?.[2] ?? 0.38) * (silent ? 0.6 : 1), t, 0.5);
  if (loops) {
    loops.air.gain.setTargetAtTime(safe ? 0.25 : 0.6, t, 2);
    loops.depth.gain.setTargetAtTime(safe ? 0 : 0.3 + tension * 0.6, t, 2);
    loops.flow.gain.setTargetAtTime(nearRoom('flood', 18) ** 2 * 1.7, t, 0.6);
    loops.voices.gain.setTargetAtTime(nearRoom('ritual', 12) ** 2 * (0.7 + tension), t, 1); // a crowd, far too slow
  }
  rumble.gain.setTargetAtTime(safe ? 0 : 0.04 + tension * 0.22, t, 1.2);
  unease.gain.setTargetAtTime(safe ? 0 : Math.max(0, tension - 0.35) * 0.022, t, 2);
  drone.gain.setTargetAtTime(safe ? 0.25 : 1, t, 1.5);
}
// Outside there is birdsong instead of the drone
export function morning(on) {
  if (!loops) return;
  bed.gain.setTargetAtTime(on ? 0 : 1, AC.currentTime, 0.6);
  loops.birds.gain.setTargetAtTime(on ? 0.5 : 0, AC.currentTime, on ? 1.5 : 0.4);
}
export const hush = () => {
  if (loops) loops.breath.gain.value = loops.fire.gain.value = 0;
};

let shown = 0;
export function caption(text, pos, important) {
  // the same information as text, for playing without sound
  if (!$('caps').checked || (shown > 0.9 && !important)) return;
  let where = '';
  if (pos) {
    const a = angDiff(Math.atan2(-(pos.x - P.x), -(pos.z - P.z)), P.yaw);
    where = Math.abs(a) < 0.6 ? ' ahead' : Math.abs(a) > 2.4 ? ' behind you' : a > 0 ? ' to your left' : ' to your right';
  }
  $('cap').textContent = text + where;
  shown = 1.8;
}
export function captionTick(dt) {
  if (shown > 0 && (shown -= dt) <= 0) $('cap').textContent = '';
}
