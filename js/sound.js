// Sound. Recordings are CC0 (see CREDITS.md). A few very short clicks are made by code so they are always exact.
import { $, rnd, pickOne, angDiff } from './util.js';
import { clearLine, tall } from './map.js';
import { G, P, M } from './state.js';

const FILES = {
  step: 5,
  stomp: 3,
  roar: 3,
  growl: 3,
  sniff: 2,
  gasp: 2,
  chain: 3,
  creak: 3,
  door: 2,
  gate: 2,
  drip: 2,
  stone: 2,
  pant: 0,
  slam: 0,
  heart: 0,
  wind: 0,
  fire: 0,
  scream: 0,
  sting: 0,
  dread: 0,
  match: 0,
  paper: 0,
  scrape: 0,
  click: 0,
  tick: 0,
  pin: 0,
  hit: 0,
  cloth: 0,
  loot: 0,
  hiss: 0,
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

let AC = null,
  drone,
  master,
  wet,
  loops = null;
export const audioReady = () => !!AC && AC.state === 'running',
  loaded = () => Object.keys(buffers).length;
export function setVolume(v) {
  if (master) master.gain.value = v;
}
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
  // stone-room echo
  const len = (AC.sampleRate * 2.6) | 0,
    echo = AC.createBuffer(2, len, AC.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = echo.getChannelData(c);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2);
  }
  const room = AC.createConvolver();
  room.buffer = echo;
  wet = AC.createGain();
  wet.gain.value = 0.38;
  wet.connect(room).connect(master);
  // low drone under everything
  drone = AC.createGain();
  drone.connect(master);
  [
    [41, 0.07],
    [55.3, 0.035],
    [61.9, 0.025],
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
function loop(name, rate, to) {
  const s = AC.createBufferSource(),
    g = AC.createGain();
  s.buffer = buffers[name] || null;
  s.loop = true;
  s.playbackRate.value = rate;
  g.gain.value = 0;
  s.connect(g).connect(to);
  s.start();
  return g;
}
function startLoops() {
  const muffle = AC.createBiquadFilter();
  muffle.type = 'lowpass';
  const pan = panner({ x: 0, y: 1.7, z: 0 });
  muffle.connect(pan);
  pan.connect(master);
  pan.connect(wet);
  loops = {
    wind: loop('wind', 0.7, master),
    fire: loop('fire', 1, master),
    breath: loop('pant', 0.55, muffle),
    birds: loop('birds', 1, master),
    muffle,
    pan,
  };
  loops.wind.gain.value = 0.16;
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
    m = AC.createBiquadFilter();
  m.type = 'lowpass';
  m.frequency.value = clearLine(pos.x, pos.z, P.x, P.z, tall) ? 11000 : 850;
  g.connect(m).connect(n);
  n.connect(master);
  n.connect(wet);
  return g;
}
export function play(name, { pos, gain = 1, rate = 1, wobble = 0.06, delay = 0, from = 0, echo } = {}) {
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
  s.start(AC.currentTime + delay, from);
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
// A church bell: a few tones that are slightly out of step and fade at different speeds
function bell(pos) {
  if (!audioReady()) return;
  const t = AC.currentTime,
    to = output(pos);
  to.gain.value = 5;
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
const chord = (notes, g) => notes.forEach((f, k) => beep(f, f, 1, g, 'triangle', k * 0.12));

// Every sound in the game by name. `p` is a position in the dungeon.
export const sfx = {
  step: (v) => play('step', { gain: v, echo: 0.35 }),
  stomp: (p) => {
    play('stomp', { pos: p, gain: 1.7, rate: 0.72 });
    play('step', { pos: p, gain: 0.5, rate: 0.6, delay: 0.05 });
  },
  roar: (p, g = 1.6) => play('roar', { pos: p, gain: g, rate: 0.95 }),
  growl: (p) => play('growl', { pos: p, gain: 1.5, rate: 0.72 }),
  sniff: (p) => {
    play('sniff', { pos: p, gain: 1.8, rate: 1.15 });
    play('sniff', { pos: p, gain: 1.4, rate: 1.3, delay: 0.26 });
  },
  gasp: () => play('gasp', { gain: 1 }),
  inhale: () => play('sniff', { gain: 0.35, rate: 0.8 }),
  drip: (p) => play('drip', { pos: p, gain: 1.1, wobble: 0.2 }),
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
  door: () => play('door', { gain: 0.7 }),
  slam: (p) => {
    play('slam', { pos: p, gain: 2.4, rate: 0.6 });
    play('stomp', { pos: p, gain: 1.5, rate: 0.5 });
  },
  gate: (p) => {
    play('gate', { pos: p, gain: 1.6, rate: 0.8 });
    play('gate', { pos: p, gain: 1.4, rate: 0.7, delay: 1.6 });
    play('chain', { pos: p, gain: 1.2, rate: 0.6, delay: 0.5 });
  },
  stone: (p) => {
    play('stone', { pos: p, gain: 1.8, rate: 1.4 });
    play('stone', { pos: p, gain: 0.8, rate: 1.7, delay: 0.17 });
  },
  throw: () => play('cloth', { gain: 0.4, rate: 1.5 }),
  light: () => play('match', { gain: 0.7, from: 0.08 }),
  snuff: (p) => play('hiss', { pos: p, gain: 0.35, rate: 0.8 }),
  cloth: () => play('cloth', { gain: 0.6 }),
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
  drag: () => play('cloth', { gain: 0.8, rate: 0.6 }),
  boot: (p) => play('step', { pos: p, gain: 1.6, rate: 0.75 }),
  fall: () => play('stomp', { gain: 0.8, rate: 0.9 }),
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
  const want = G.breath ?? (M.state === 'asleep' ? 0 : M.state === 'chase' ? 1.5 : M.state === 'sniff' ? 1.2 : 0.8);
  loops.breath.gain.value += (want - loops.breath.gain.value) * 0.05;
  loops.muffle.frequency.value = clearLine(M.x, M.z, P.x, P.z, tall) ? 6000 : 600;
  loops.fire.gain.value += ((P.torch ? 0.1 : 0) - loops.fire.gain.value) * 0.1;
}
// Outside there is birdsong instead of the drone
export function morning(on) {
  if (!loops) return;
  drone.gain.setTargetAtTime(on ? 0 : 1, AC.currentTime, 0.6);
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
