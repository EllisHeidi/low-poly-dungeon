// Playing with a friend. PeerJS introduces the two browsers to each other with a short code. After that the games
// talk directly. The host's game moves the monsters; both games tell each other about everything the players do.
import { $, clamp, angDiff, dist } from './util.js';
import { TUNE } from './config.js';
import { G, P, M } from './state.js';
import { S, I, cell, mid, tall, field, freeNear, clearLine } from './map.js';
import { V } from './world.js';
import { F, link, share, guest, resetFriend } from './team.js';
import { chests, cabinets, notes, gate } from './objects.js';
import { doors, doorMoved, unlock } from './doors.js';
import { sfx, caption, voiceFrom } from './sound.js';
import { toast, showGoal } from './hud.js';
import { makeNoise, wake, gasped, struck, giveUp } from './monster.js';
import { C, bitten } from './crawler.js';
import { openChest, closeLock, addStone, removeStone } from './actions.js';
import { mic, micOn, micStream, mute, startMic } from './mic.js';

const VERSION = 2, // both players need the same one. Raise it when the messages below change
  NAME = 'low-poly-dungeon-',
  LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ', // no I, L or O, which look like numbers
  SITE = 'https://low-poly-dungeon.vercel.app/',
  framed = window.top !== window;
let peer = null,
  line = null, // the connection for the game
  call = null, // your voice, going out
  voice = null, // your friend's voice, coming in
  muted = false,
  heard = 0,
  tries = 0,
  game = {}; // what main.js wants to know about

const say = (text, wrong) => {
  $('teammsg').textContent = text;
  $('teammsg').classList.toggle('warn', !!wrong);
};
const WHY = {
  'peer-unavailable': 'There is no game with that code. Check the letters, and ask your friend to keep their page open.',
  network: 'Could not reach the service that connects you. Check your internet and try again.',
  'server-error': 'The service that connects you is not answering. Try again in a minute.',
  'socket-error': 'The service that connects you is not answering. Try again in a minute.',
  'browser-incompatible': 'This browser cannot connect two players. Try Chrome, Edge, Firefox or Safari.',
};

/* ---------- Finding each other ---------- */
let library = null;
const loadLibrary = () =>
  (library ??= new Promise((done, fail) => {
    const s = document.createElement('script');
    s.src = 'js/lib/peerjs.min.js';
    s.onload = done;
    s.onerror = () => {
      library = null;
      fail();
    };
    document.head.append(s);
  }));
// These only tell each browser its own address on the internet. The two games then connect directly.
const STUN = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }];
// Some networks block that. Then a relay (a TURN server) passes everything on. api/relay.mjs knows which one
async function helpers() {
  try {
    const answer = await fetch('api/relay', { signal: AbortSignal.timeout(5000) }),
      list = answer.ok ? await answer.json() : [];
    return Array.isArray(list) ? [...STUN, ...list] : STUN;
  } catch (e) {
    return STUN; // without a relay it still works between most networks
  }
}
let attempt = 0, // goes up with every press of a button, so that an old try cannot disturb a new one
  waiting = false; // true while your code is on the screen
async function open(id) {
  leave();
  const mine = ++attempt;
  say('Connecting...');
  let servers;
  try {
    [servers] = await Promise.all([helpers(), loadLibrary()]);
  } catch (e) {
    if (mine === attempt) say('Could not load. Check your internet and try again.', true);
    return null;
  }
  if (mine !== attempt) return null;
  // dungeonServer is only used by the tests
  const p = (peer = new window.Peer(id, { config: { iceServers: servers }, ...window.dungeonServer }));
  p.on('call', (c) => {
    if (c.peer !== line?.peer) return c.close();
    c.on('stream', hearFriend);
    c.on('close', silence);
    c.answer();
  });
  return p;
}
const problem = (type) =>
  say(
    framed && type !== 'peer-unavailable'
      ? 'Playing together does not work in this preview. Open the real page: ' + SITE
      : (WHY[type] ?? 'That did not work. Try again.'),
    true,
  );
const newCode = () => Array.from({ length: 5 }, () => LETTERS[(Math.random() * LETTERS.length) | 0]).join('');
async function host(code = newCode()) {
  const mine = await open(NAME + code);
  if (!mine) return;
  let ready = false;
  mine.on('open', () => {
    if (peer !== mine) return;
    tries = 0;
    ready = true;
    if (!F.on) showCode(code);
  });
  mine.on('error', (e) => {
    if (peer !== mine || F.on) return;
    if (e.type === 'unavailable-id' && !ready && tries++ < 4) return host();
    // once you have a code it stays yours. stayInTouch() connects again
    if (ready) return e.type !== 'webrtc' && say('The connection dropped. Trying again...', true);
    leave();
    problem(e.type);
  });
  mine.on('connection', (c) => {
    if (F.on) return c.on('open', () => c.close()); // two players at most
    say('Your friend typed the code. Connecting...');
    // somebody whose first try failed may be trying again, so only one that works counts
    c.on('open', () => (F.on ? c.close() : use(c, 'host')));
  });
}
function showCode(code) {
  waiting = true;
  $('code').textContent = code;
  $('codebox').hidden = false;
  $('meet').hidden = $('teamgo').hidden = true;
  $('invite').hidden = framed;
  say('Send this code to your friend. Keep this page open, and come back to it when they join.');
}
// A page in the background loses its connection to the service, for example when you switch to your messages
// to send the code. Without this the code would stop working
function stayInTouch() {
  if (peer?.open && !peer.disconnected && waiting) peer.socket?.send({ type: 'HEARTBEAT' }); // "I am still here"
  if (!peer || peer.open || !(waiting || F.on)) return;
  if (peer.destroyed) return waiting && !F.on ? host($('code').textContent) : undefined;
  if (peer.disconnected) peer.reconnect();
}
async function join() {
  const typed = $('joincode').value,
    code = (typed.match(/join=([a-z]+)/i)?.[1] ?? typed).toUpperCase().replace(/[^A-Z]/g, ''); // the whole link works too
  $('joincode').blur(); // closes the keyboard of a phone, which covers the message
  if (code.length !== 5) return say('A code has five letters.', true);
  const mine = await open();
  if (!mine) return;
  const started = performance.now();
  let reached = false,
    next = 0,
    slow = 0;
  $('join').disabled = true;
  $('join').textContent = 'Joining...';
  $('teammsg').scrollIntoView({ block: 'center' });
  const stop = (type) => {
    leave();
    type ? problem(type) : say(reached ? BLOCKED : WHY['peer-unavailable'], true);
  };
  function knock() {
    clearTimeout(next);
    if (peer !== mine || F.on) return;
    if (performance.now() - started > 75000) return stop();
    if (!mine.open) {
      if (mine.disconnected && !mine.destroyed) mine.reconnect();
      next = setTimeout(knock, 1500);
      return;
    }
    const c = mine.connect(NAME + code, { reliable: true, serialization: 'json' });
    c?.on('open', () => (F.on || peer !== mine ? c.close() : use(c, 'guest')));
    slow = setTimeout(() => {
      if (peer === mine && !F.on && !c?.peerConnection?.remoteDescription)
        say('Your friend does not answer yet. Ask them to open the page with the code.');
    }, 7000);
    const seen = setInterval(() => {
      if (peer !== mine || F.on || !c) return clearInterval(seen);
      if (!c.peerConnection?.remoteDescription) return;
      clearInterval(seen);
      reached = true;
      say('Found your friend. Connecting...');
    }, 300);
    next = setTimeout(() => {
      clearInterval(seen);
      clearTimeout(slow);
      if (!F.on) c?.close();
      knock();
    }, 16000);
  }
  mine.on('open', () => {
    if (peer !== mine || F.on || next) return;
    say('Looking for your friend...');
    knock();
  });
  mine.on('error', (e) => {
    if (peer !== mine || F.on) return;
    if (e.type === 'peer-unavailable' && performance.now() - started < 60000) {
      // maybe your friend's page is only asleep. Knock again
      say('No game with that code yet. Still looking... Ask your friend to open the page with the code.');
      clearTimeout(slow);
      clearTimeout(next);
      next = setTimeout(knock, 3000);
    } else if (e.type !== 'webrtc') stop(e.type);
  });
}
const BLOCKED = 'I found your friend, but your networks would not connect to each other. Try a phone hotspot on one side.';
function use(c, role) {
  line = c;
  heard = performance.now();
  c.on('data', (m) => {
    if (line !== c || !Array.isArray(m)) return;
    heard = performance.now();
    if (m[0] === 'hello') return met(m[1], role);
    if (!F.on || !Object.hasOwn(HEAR, m[0])) return;
    try {
      HEAR[m[0]](...m.slice(1));
    } catch (e) {
      console.warn('A message from your friend did not work', m[0], e);
    }
  });
  c.on('close', () => line === c && lost());
  c.send(['hello', VERSION]);
}
function met(version, role) {
  if (version !== VERSION) {
    setTimeout(leave, 300);
    return say('You two have different versions of the game. Refresh the page on both sides.', true);
  }
  link.role = role;
  link.send = (m) => line?.open && line.send(m);
  resetFriend();
  F.on = true;
  $('codebox').hidden = $('meet').hidden = true;
  $('teamgo').hidden = false;
  say('You are connected! Either of you can start.');
  talk();
}
// Closes everything. Also used before you try again
export function leave() {
  const old = peer;
  peer = line = null;
  waiting = false;
  attempt++;
  $('join').disabled = false;
  $('join').textContent = 'Join';
  F.on = false;
  link.role = null;
  link.send = () => {};
  hangUp();
  silence();
  old?.destroy();
  $('codebox').hidden = $('teamgo').hidden = true;
  $('meet').hidden = false;
  showVoice();
  say('');
}
function lost() {
  const wasGuest = guest(),
    playing = F.on;
  if (!playing && !wasGuest && waiting) return;
  if (playing && !wasGuest && G.mode === 'title' && !$('friendpage').hidden) {
    // they left before you started, so your code can be used again
    F.on = false;
    line = null;
    hangUp();
    silence();
    showCode($('code').textContent);
    return say('Your friend left. The same code still works.', true);
  }
  leave();
  say(playing ? 'Your friend is gone.' : 'That game already has two players, or it was just closed.', true);
  if (!playing) return;
  if (wasGuest) {
    // from now on this game moves the monsters
    if (M.state !== 'asleep') Object.assign(M, { state: 'roam', goal: null, path: null, wait: 2, stun: 0 });
    Object.assign(C, { state: 'still', goal: null, path: null, rest: 3 });
  }
  G.finder = null;
  game.lost();
}

/* ---------- What the other game tells this one ---------- */
const place = (p) => p && { x: +p.x, y: p.y === undefined ? undefined : +p.y, z: +p.z };
const HEAR = {
  hi() {},
  start: (plan) => guest() && game.start(plan),
  // the guest pressed the button. The host makes the dungeon
  begin: () => !guest() && G.mode !== 'play' && G.mode !== 'dying' && game.begin(),
  // where they are, about 15 times a second
  me(x, z, yaw, pitch, moving, flags, hiding, sweat, hp) {
    const was = { hidden: F.hidden, torch: F.torch, down: F.down },
      spot = { x: F.x, y: 1.2, z: F.z };
    F.goal = { x, z, yaw, pitch };
    F.moving = moving;
    [F.torch, F.sneak, F.holding, F.down, F.out, F.wading] = [1, 2, 4, 8, 16, 32].map((n) => !!(flags & n));
    F.hidden = cabinets[hiding] ?? null;
    F.sweat = sweat;
    F.hp = hp;
    if (G.mode !== 'play') return;
    if (F.hidden && !was.hidden && !guest() && M.prey === 1) M.knowsHide = M.state === 'chase' && M.lost < 0.7;
    if (!!F.hidden !== !!was.hidden) sfx.door(spot);
    else if (F.torch !== was.torch) F.torch ? sfx.whoomp(spot) : sfx.douse(spot);
    if (F.down !== was.down) {
      showGoal();
      if (F.down) {
        toast('Your friend is down! Find them', 4);
        closeLock();
      }
    }
  },
  // where the monsters are, from the host
  them(m, c) {
    if (!guest()) return;
    [M.tx, M.tz, M.tyaw, M.speed, M.state, M.lost, M.stun, M.prey] = m;
    [C.tx, C.tz, C.tyaw, C.speed, C.state] = c;
  },
  noise: (x, z, radius) => !guest() && G.mode === 'play' && makeNoise(+x, +z, +radius, F),
  gasp: () => !guest() && G.mode === 'play' && gasped(F),
  wake: () => !guest() && wake(),
  struck: () => guest() && G.mode === 'play' && struck(),
  bitten: () => guest() && G.mode === 'play' && !P.down && bitten(),
  over: () => G.mode === 'play' && giveUp(),
  won: () => G.mode === 'play' && game.won(),
  up(hp) {
    if (!P.down) return;
    Object.assign(P, { down: false, hp: clamp(hp, 1, 3) });
    sfx.cloth();
    toast(P.fuel > 0 ? 'You are up again. Light your torch' : 'You are up again', 3);
    showGoal();
  },
  sound(name, ...args) {
    if (G.mode === 'play' && Object.hasOwn(sfx, name))
      sfx[name](...args.map((a) => (a && typeof a === 'object' ? place(a) : (a ?? undefined))));
  },
  caption(text, pos, important) {
    if (G.mode === 'play' && (important || !pos || dist(pos, P) < 20)) caption(String(text), place(pos), important);
  },
  toast: (text, seconds) => G.mode === 'play' && toast(String(text), seconds),
  door: doorMoved,
  unlock(i) {
    if (G.lock?.c === doors[i]) closeLock();
    unlock(doors[i], true);
  },
  chest: (i) => chests[i].state === 'locked' && openChest(chests[i], true),
  gate() {
    if (gate.state !== 'locked') return;
    gate.state = 'opening';
    toast('Your friend is opening the gate!', 4);
    showGoal();
  },
  note(i) {
    notes[i].read = true;
  },
  stone: (p, v, id) => addStone(V(...p), V(...v), id, true),
  took: removeStone,
};

/* ---------- Every moment of the game ---------- */
let wait = 0,
  measure = 0,
  far = 0;
const slide = (o, x, z, yaw, k) => {
  // a big jump is not walked, it is just there
  if (Math.hypot(x - o.x, z - o.z) > 4) k = 1;
  o.x += (x - o.x) * k;
  o.z += (z - o.z) * k;
  o.yaw += angDiff(yaw, o.yaw) * k;
};
export function teamTick(dt) {
  if (!F.on) return;
  if (P.down && F.down) {
    // nobody is left to help
    share('over');
    return giveUp();
  }
  if ((wait -= dt) <= 0) {
    wait = 1 / 15;
    const flags = [P.torch, P.sneak, P.holding, P.down, P.out, P.wading].reduce((sum, on, i) => sum + (on ? 2 ** i : 0), 0),
      n = (v) => Math.round(v * 1000) / 1000;
    share('me', n(P.x), n(P.z), n(P.yaw), n(P.pitch), n(P.moving), flags, cabinets.indexOf(P.hidden), n(P.sweat), P.hp);
    if (!guest())
      share(
        'them',
        [n(M.x), n(M.z), n(M.yaw), n(M.speed), M.state, n(M.lost), n(M.stun), M.prey],
        [n(C.x), n(C.z), n(C.yaw), n(C.speed), C.state],
      );
  }
  if (F.goal) {
    slide(F, F.goal.x, F.goal.z, F.goal.yaw, Math.min(1, dt * 12));
    F.pitch += (F.goal.pitch - F.pitch) * Math.min(1, dt * 12);
  }
  // their steps
  const before = Math.floor(F.bob);
  if (!F.hidden && !F.down && F.moving > 0.4) F.bob += (F.moving * dt) / (F.moving > 3.4 ? 1.15 : F.sneak ? 0.6 : 0.78);
  if (Math.floor(F.bob) !== before) {
    const p = { x: F.x, y: 0.1, z: F.z };
    sfx.mate(p, F.sneak ? 0.15 : F.moving > 3.4 ? 1 : 0.55);
    if (F.wading) sfx.wade(F.sneak ? 0.4 : 1, p);
  }
  // their voice fades with the distance you would have to walk, not through solid rock
  if (voice) {
    if ((measure -= dt) <= 0) {
      measure = 0.2;
      const a = freeNear(P.x, P.z),
        b = freeNear(F.x, F.z),
        squares = field(cell(a.x), cell(a.z))[I(cell(b.x), cell(b.z))],
        straight = dist(P, F),
        metres = squares < 0 ? straight * 2 : squares < 3 ? straight : Math.max(straight, squares * S);
      far = clamp((metres - 2) / (TUNE.voiceFar - 2), 0, 1);
    }
    voice.move(F, far, !clearLine(P.x, P.z, F.x, F.z, tall));
  }
}
// The guest's monsters: they slide to where the host says they are
export function followMonsters(dt) {
  for (const [o, pace] of [
    [M, 2.3],
    [C, 4.2],
  ]) {
    if (o.tx === undefined) continue;
    slide(o, o.tx, o.tz, o.tyaw, Math.min(1, dt * 12));
    o.gait += o.speed * dt * pace;
  }
}
export const forgetMonsters = () => {
  M.tx = C.tx = undefined;
};
// The guest starts one step to the side
export const besideHost = () => (P.x = mid(15) + 1.1);

/* ---------- The voice chat ---------- */
function hearFriend(stream) {
  silence();
  voice = voiceFrom(stream);
  measure = 0;
}
function silence() {
  voice?.stop();
  voice = null;
}
function hangUp() {
  call?.close();
  call = null;
}
// Your voice only goes to your friend while the box is ticked, the microphone is on and somebody has joined
function talk() {
  hangUp();
  if (F.on && $('talk').checked && micOn() && peer && !peer.disconnected) {
    call = peer.call(line.peer, micStream());
    mute(muted);
  }
  showVoice();
}
const talking = () => !!call && micOn();
function showVoice() {
  $('live').hidden = !talking();
  $('live').textContent = muted ? 'Muted' : 'Your friend can hear you';
  $('live').classList.toggle('off', muted);
  const b = $('mutebutton');
  if (b) {
    b.hidden = !talking();
    b.classList.toggle('on', muted);
  }
}
export function toggleMute() {
  if (!talking()) return;
  muted = !muted;
  mute(muted);
  showVoice();
  toast(muted ? 'Muted. Your friend and the monsters cannot hear your voice' : 'Your friend can hear you again', 2);
}

/* ---------- Buttons ---------- */
export const go = () => F.on && (guest() ? share('begin') : game.begin());
export function setUpTeam(callbacks) {
  game = callbacks;
  $('host').onclick = () => {
    game.sound();
    host();
  };
  $('join').onclick = () => {
    game.sound();
    join();
  };
  $('joincode').addEventListener('keydown', (e) => e.key === 'Enter' && $('join').click());
  $('teamgo').onclick = go;
  $('teamback').onclick = () => {
    leave();
    game.home();
  };
  $('invite').onclick = async () => {
    const address = `${location.origin}${location.pathname}?join=${$('code').textContent}`;
    try {
      await navigator.clipboard.writeText(address);
      say('Copied. Paste it in a message to your friend.');
    } catch (e) {
      say(address);
    }
  };
  $('talk').onchange = async () => {
    muted = false;
    if ($('talk').checked && !micOn()) {
      say('Your browser will ask for the microphone now.');
      await startMic();
      if (!micOn()) {
        $('talk').checked = false;
        return say($('micmsg').textContent, true);
      }
      say(F.on ? 'Voice chat is on.' : 'Voice chat is on. It starts when your friend is here.');
    } else talk();
  };
  mic.changed = talk;
  // browsers slow down the clock of a hidden page to one tick a minute, too slow for the service. A worker keeps time
  let clock = null;
  try {
    clock = new Worker('js/clock.js');
    clock.onmessage = stayInTouch;
  } catch (e) {}
  if (clock) clock.onerror = () => setInterval(stayInTouch, 2500);
  else setInterval(stayInTouch, 2500);
  addEventListener('online', stayInTouch);
  document.addEventListener('visibilitychange', () => document.hidden || stayInTouch());
  setInterval(() => {
    if (!F.on) return;
    share('hi');
    if (performance.now() - heard > 15000) lost();
  }, 2000);
  addEventListener('pagehide', leave);
  const code = new URLSearchParams(location.search).get('join');
  if (code) {
    $('joincode').value = code.slice(0, 5).toUpperCase();
    return true;
  }
}
