// The real microphone. Off until you turn it on. It only measures how loud it is, many times a second.
// Nothing is recorded or stored. It is only sent anywhere if you turn on the voice chat (js/coop.js).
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
  level = 0, // 0 = silence, 0.3 = a whisper, 1 = your normal voice, 2 = shouting
  floor = null, // how loud your room is by itself, in decibels. It keeps adjusting
  span = 24, // how many decibels your voice is louder than the room
  learned = false, // true once you have used the button
  calibrating = null,
  wait = 0,
  hush = 0;
export const micOn = () => !!stream;
export const micLevel = () => level;
export const voiceWord = () => (level < 0.12 ? 'Silent' : level < 0.6 ? 'Whispering' : level < 1.5 ? 'Talking' : 'Shouting');
// the voice chat uses the same microphone
export const mic = { changed: () => {} };
export const micStream = () => stream;
export const mute = (on) => stream?.getAudioTracks().forEach((t) => (t.enabled = !on));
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
export async function startMic(device) {
  if (!navigator.mediaDevices?.getUserMedia)
    return fail('This browser cannot use a microphone here. It needs a secure https page.');
  say('Your browser will ask for permission now.');
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        // Echo removal also makes your voice weaker, so it is only used without headphones
        echoCancellation: !$('phones').checked,
        noiseSuppression: false,
        autoGainControl: false,
        ...(device ? { deviceId: { exact: device } } : {}),
      },
    });
  } catch (e) {
    if (e.name === 'NotAllowedError' && self !== top) return refusedInPreview();
    return fail(WHY[e.name] ?? 'The microphone could not start. The game works fine without it.');
  }
  context = new (window.AudioContext || window.webkitAudioContext)();
  context.resume();
  meter = context.createAnalyser();
  meter.fftSize = 1024;
  data = new Float32Array(1024);
  // only the part where voices are: no hum from below, no hiss from above. Never connected to the speakers
  const low = context.createBiquadFilter(),
    high = context.createBiquadFilter();
  low.type = 'highpass';
  low.frequency.value = 140;
  high.type = 'lowpass';
  high.frequency.value = 5000;
  context.createMediaStreamSource(stream).connect(low).connect(high).connect(meter);
  stream.getAudioTracks()[0].onended = () => fail('The microphone was disconnected.');
  floor = null;
  span = 24;
  $('mic').checked = true;
  $('micbox').hidden = false;
  say('It is listening. Talk, and watch the bar.');
  listDevices();
  mic.changed();
}
// The browser may pick the wrong one, like a webcam across the room
async function listDevices() {
  const all = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'audioinput'),
    now = stream?.getAudioTracks()[0].getSettings().deviceId;
  $('micdev').replaceChildren(
    ...all.map((d, i) => new Option(d.label || `Microphone ${i + 1}`, d.deviceId, false, d.deviceId === now)),
  );
  $('micdev').parentElement.hidden = all.length < 2;
}
function restart(device) {
  if (!stream) return;
  stopMic();
  learned = false;
  startMic(device);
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
  mic.changed();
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
const middle = (list, k) => list.sort((a, b) => a - b)[Math.floor(list.length * k)];
// Optional: quiet first, then your normal voice, so that a shout really has to be a shout
function calibrateTick(dt, db) {
  const c = calibrating;
  c.t += dt;
  if (c.t < 3) {
    say(`Step 1 of 2. Stay silent... ${Math.ceil(3 - c.t)}`);
    if (c.t > 0.8) c.quiet.push(db);
  } else if (c.t < 8) {
    say(`Step 2 of 2. Talk in your normal voice, without stopping... ${Math.ceil(8 - c.t)}`);
    if (c.t > 3.6) c.loud.push(db);
  } else {
    calibrating = null;
    const quiet = middle(c.quiet, 0.4),
      gap = middle(c.loud, 0.8) - quiet;
    if (!(gap > 6)) {
      say('I could not hear a clear voice. Check that the right microphone is chosen, come closer, and try again.');
      return $('micmsg').classList.add('warn');
    }
    floor = quiet;
    span = clamp(gap, 9, 45);
    learned = true;
    say('Ready. Whisper and shout, and watch the bar.');
  }
}
export function micTick(dt) {
  if (!meter) return;
  const db = decibels();
  if (db < -85) return; // nothing has arrived yet
  floor ??= db;
  floor = db < floor ? floor + (db - floor) * Math.min(1, dt * 5) : Math.min(db, floor + dt * 0.6);
  floor = Math.max(floor, -68); // some microphones go completely silent between words
  // drops fast between words, rises slowly
  if (calibrating) return calibrateTick(dt, db);
  const over = db - floor;
  if (!learned && over > span) span = Math.min(40, span + (over - span) * dt * 0.5); // a strong microphone: slowly gets used to you
  const raw = over < 4 ? 0 : over < span ? (over - 4) / (span - 4) : 1 + (over - span) / 10,
    now = clamp(raw * sensitivity(), 0, 2.2);
  level += (now - level) * Math.min(1, dt * (now > level ? 22 : 2.5));
  $('micbar').style.width = Math.min(100, level * 50) + '%';
  $('micword').textContent = voiceWord();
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
  floor = -60;
  span = 30;
  learned = true;
  meter = analyser;
  data = new Float32Array(1024);
};
export function setUpMic() {
  $('mic').onchange = () => ($('mic').checked ? startMic() : stopMic());
  $('miccal').onclick = calibrate;
  $('micdev').onchange = () => restart($('micdev').value);
  $('phones').addEventListener('change', () => restart($('micdev').value));
}
