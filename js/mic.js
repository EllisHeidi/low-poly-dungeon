// The real microphone. Off until you turn it on. It only measures how loud it is, many times a second.
// Nothing is recorded, stored or sent anywhere.
import { $, clamp } from './util.js';
import { TUNE } from './config.js';
import { G, P } from './state.js';
import { sfx, caption } from './sound.js';
import { toast } from './hud.js';
import { makeNoise } from './monster.js';

let stream = null,
  context = null,
  meter = null,
  data = null,
  level = 0, // 0 = your quiet room, 1 = your normal voice, 2 or more = shouting
  quietDb = -55,
  voiceDb = -25,
  calibrating = null,
  wait = 0,
  hush = 0;
export const micOn = () => !!stream;
export const micLevel = () => level;
const sensitivity = () => +$('micsense').value / 100;
const say = (text) => {
  $('micmsg').textContent = text;
  $('micmsg').classList.remove('warn');
};

const WHY = {
  NotAllowedError: 'The browser blocked the microphone. Allow it with the icon next to the web address, then try again.',
  NotFoundError: 'No microphone was found. Plug one in and try again.',
  NotReadableError: 'Another program is using the microphone. Close it and try again.',
};
// A preview inside another website may refuse the microphone, so the message says where it does work
function refusedInPreview() {
  stopMic();
  $('micmsg').classList.add('warn');
  $('micmsg').innerHTML =
    'This preview did not let the microphone through. If you just pressed Allow, tick the box once more. Otherwise play on <a href="https://low-poly-dungeon.vercel.app" target="_blank" rel="noopener">the real page</a>.';
}
export async function startMic() {
  if (!navigator.mediaDevices?.getUserMedia)
    return fail('This browser cannot use a microphone here. It needs a secure https page.');
  say('Your browser will ask for permission now.');
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: false, autoGainControl: false },
    });
  } catch (e) {
    if (e.name === 'NotAllowedError' && self !== top) return refusedInPreview();
    return fail(WHY[e.name] ?? 'The microphone could not start. The game works fine without it.');
  }
  context = new (window.AudioContext || window.webkitAudioContext)();
  meter = context.createAnalyser();
  meter.fftSize = 1024;
  data = new Float32Array(1024);
  context.createMediaStreamSource(stream).connect(meter); // never connected to the speakers
  stream.getAudioTracks()[0].onended = () => fail('The microphone was disconnected.');
  $('mic').checked = true;
  $('micbox').hidden = false;
  calibrate();
}
function fail(text) {
  stopMic();
  say(text);
  $('micmsg').classList.add('warn');
}
export function stopMic() {
  stream?.getTracks().forEach((t) => {
    t.onended = null;
    t.stop();
  });
  context?.close();
  stream = context = meter = calibrating = null;
  level = 0;
  $('mic').checked = false;
  $('micbox').hidden = true;
  say('Off. Nothing is listening except the monster.');
}
export function calibrate() {
  if (!stream) return;
  calibrating = { t: 0, quiet: [], loud: [] };
}
const decibels = () => {
  meter.getFloatTimeDomainData(data);
  let sum = 0;
  for (const v of data) sum += v * v;
  return Math.max(-90, 10 * Math.log10(sum / data.length + 1e-9));
};
const middle = (list, k) => list.sort((a, b) => a - b)[Math.floor(list.length * k)] ?? -60;
// Quiet first, then your normal voice. Everything else is measured between those two
function calibrateTick(dt, db) {
  const c = calibrating;
  c.t += dt;
  if (c.t < 3) {
    say(`Step 1 of 2. Stay silent... ${Math.ceil(3 - c.t)}`);
    if (c.t > 0.5) c.quiet.push(db);
  } else if (c.t < 7) {
    say(`Step 2 of 2. Say something in your normal voice... ${Math.ceil(7 - c.t)}`);
    if (c.t > 3.6) c.loud.push(db);
  } else {
    quietDb = middle(c.quiet, 0.8);
    voiceDb = middle(c.loud, 0.8);
    calibrating = null;
    if (voiceDb - quietDb < 8) {
      voiceDb = quietDb + 25;
      say('I could not hear a clear voice, so I made a guess. Try again closer to the microphone, or move the slider.');
    } else say('Ready. Whisper and shout, and watch the bar.');
  }
}
export function micTick(dt) {
  if (!meter) return;
  const db = decibels();
  if (calibrating) return calibrateTick(dt, db);
  const now = clamp(((db - quietDb - 4) / Math.max(6, voiceDb - quietDb - 4)) * sensitivity(), 0, 2.2);
  level += (now - level) * Math.min(1, dt * (now > level ? 18 : 5));
  $('micbar').style.width = Math.min(100, level * 50) + '%';
}
// In the game: your voice makes noise like your feet do
export function micPlay(dt) {
  if (!meter || calibrating) return;
  wait -= dt;
  if (level < 0.3) {
    hush += dt;
    return;
  }
  if (wait > 0) return;
  wait = 0.35;
  const [whisper, talk, shout] = TUNE.noiseVoice,
    radius = level < 1 ? whisper + (talk - whisper) * ((level - 0.3) / 0.7) : talk + (shout - talk) * (level - 1);
  makeNoise(P.x, P.z, radius);
  if (P.holding && level > 0.45) P.air = Math.max(0, P.air - 0.3); // you cannot talk and hold your breath
  if (!G.voiced) {
    G.voiced = true;
    toast('It can hear your real voice', 3);
  }
  // sometimes, long after you speak, something whispers back
  if (hush > 25 && level < 1.2 && Math.random() < 0.35) {
    G.reply = G.time + 1.6 + Math.random() * 2;
  }
  hush = 0;
}
export function micReply() {
  if (!G.reply || G.time < G.reply) return;
  G.reply = 0;
  const p = { x: P.x + Math.sin(P.yaw) * 1.3, y: 1.6, z: P.z + Math.cos(P.yaw) * 1.3 };
  sfx.whisper(p, 1.8);
  caption('Something whispers back', p, true);
}
// for testing without a real microphone
export const pretend = (analyser) => {
  meter = analyser;
  data = new Float32Array(1024);
};
export function setUpMic() {
  $('mic').onchange = () => ($('mic').checked ? startMic() : stopMic());
  $('miccal').onclick = calibrate;
}
