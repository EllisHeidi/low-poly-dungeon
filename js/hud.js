// What you see on top of the game: health, torch, items, messages and hints.
import { $, touchy } from './util.js';
import { G, P } from './state.js';
import { F } from './team.js';
import { gate, notes } from './objects.js';
import { barHere } from './doors.js';
import { micOn, micLevel, voiceWord } from './mic.js';

const ICON = {
  life: '<svg viewBox="0 0 24 24"><path d="M12 21 3 12V7l4-4 5 4 5-4 4 4v5z" fill="#c4372b"/></svg>',
  lost: '<svg viewBox="0 0 24 24"><path d="M12 20 4 12V7l3-3 5 4 5-4 3 3v5z" fill="none" stroke="#7d6a66" stroke-width="2"/></svg>',
  torch:
    '<svg viewBox="0 0 24 24"><path d="M12 1 17 8 15 12H9L7 8z" fill="#ff9d45"/><path d="M10 13h4l-1 10h-2z" fill="#a06b3e"/></svg>',
  sweat:
    '<svg viewBox="0 0 24 24"><path d="M12 1 19 13 17 20 12 23 7 20 5 13z" fill="#7fa9c9"/><path d="M12 1 12 23 7 20 5 13z" fill="#9cc3de"/></svg>',
  stone: '<svg viewBox="0 0 24 24"><path d="M4 15 7 7l8-2 6 7-3 7H8z" fill="#8b8795"/></svg>',
  band: '<svg viewBox="0 0 24 24"><path d="M3 7h18v10H3z" fill="#e6dcc6"/><path d="M11 9h2v2h2v2h-2v2h-2v-2H9v-2h2z" fill="#c4372b"/></svg>',
  key: '<svg viewBox="0 0 24 24"><path d="M7 7a5 5 0 1 0 4 7h5v3h3v-3h3v-3H11a5 5 0 0 0-4-4zm0 3a2 2 0 1 1 0 4 2 2 0 0 1 0-4z" fill="#ffcf70"/></svg>',
};
const count = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;
let drawn = '';
export function drawHud(force) {
  const now = [P.hp, Math.ceil(P.fuel * 50), Math.ceil(P.sweat * 20), P.stones, P.bandages, P.key, F.on && F.hp].join();
  if (now === drawn && !force) return;
  drawn = now;
  $('stats').innerHTML = `<span aria-label="Health ${P.hp} of 3">${ICON.life.repeat(P.hp) + ICON.lost.repeat(3 - P.hp)}</span>
    <span aria-label="Torch fuel">${ICON.torch}<span class="bar"><i style="width:${P.fuel * 100}%"></i></span></span>
    <span aria-label="How much you sweat" class="${P.sweat > 0.4 ? 'smelly' : ''}">${ICON.sweat}<span class="bar small"><i style="width:${P.sweat * 100}%"></i></span></span>
    <span>${ICON.stone}${count(P.stones, 'stone')}</span><span>${ICON.band}${count(P.bandages, 'bandage')}</span>${P.key ? `<span>${ICON.key}Gate key</span>` : ''}${F.on ? `<span class="mate" aria-label="Your friend's health">Friend ${F.hp > 0 ? ICON.life.repeat(F.hp) : 'is down'}</span>` : ''}`;
}
let left = 0;
export function toast(text, seconds = 3) {
  $('toast').textContent = text;
  $('toast').style.opacity = 1;
  left = seconds;
}
export function hideToast() {
  $('toast').style.opacity = 0;
  left = 0;
}
export function showGoal() {
  $('goal').textContent = P.down
    ? 'You are down. Call out, and wait for your friend'
    : F.on && F.down
      ? 'Your friend is down. Find them and help them up'
      : gate.state !== 'locked'
        ? 'Get out through the gate'
        : P.key
          ? 'Take the key to the Lower Gate, in the north'
          : P.opened
            ? 'Find the gate key in one of the chests'
            : 'Pick the lock of the chest in this room';
}
export function showNote(n) {
  G.note = n;
  $('note').hidden = !n;
  if (!n) return;
  hideToast();
  const [head, text] = $('note').children;
  head.textContent = n.head;
  // every second part was scratched out by whoever wrote it, but you can still read it
  text.replaceChildren(
    ...n.text.split('~').map((words, k) => {
      const e = document.createElement(k % 2 ? 's' : 'span');
      e.textContent = words;
      return e;
    }),
  );
  $('note').lastElementChild.textContent = `Note ${notes.filter((x) => x.read).length} of ${notes.length}`;
}
const doorWord = (d) =>
  d.lock === 'locked'
    ? 'Pick the lock'
    : d.lock
      ? barHere(d, P)
        ? 'Lift the bar'
        : 'Try the door'
      : d.open
        ? 'Close the door'
        : P.sneak
          ? 'Open it quietly'
          : 'Open the door';
export function hudTick(dt, target) {
  if (left > 0 && (left -= dt) <= 0) $('toast').style.opacity = 0;
  G.noise = Math.max(0, G.noise - dt * 0.9);
  $('nbar').style.setProperty('--on', Math.ceil(G.noise * 14));
  drawHud();
  $('stamina').className = (P.stamina < 0.99 ? 'on ' : '') + (P.tired ? 'tired' : '');
  $('stamina').firstElementChild.textContent = P.tired ? 'Out of breath' : 'Stamina';
  $('voice').hidden = !micOn();
  if (micOn()) {
    $('voicebar').style.width = Math.min(100, micLevel() * 50) + '%';
    $('voiceword').textContent = voiceWord();
  }
  $('stambar').style.width = P.stamina * 100 + '%';
  $('breath').hidden = !P.hidden;
  if (P.hidden) {
    $('air').style.width = P.air * 100 + '%';
    $('breathmsg').textContent = P.holding
      ? 'Holding your breath'
      : P.winded
        ? 'Catching your breath'
        : touchy
          ? 'Hold the Breath button'
          : 'Hold Space to hold your breath';
  }
  const key = touchy ? '<kbd>Use</kbd>' : '<kbd>E</kbd>';
  const text = P.help
    ? 'Helping your friend up. Stay still'
    : target
      ? `${key} ${{ chest: 'Pick the lock', hide: 'Hide inside', out: 'Step out', call: 'Call for help', friend: 'Help your friend up', note: 'Read the note', gate: P.key ? 'Unlock the gate' : 'Try the gate', entry: 'Try the gate', door: doorWord(target) }[target.type]}`
      : '';
  if ($('prompt').innerHTML !== text) $('prompt').innerHTML = text;
  $('dot').hidden = !!G.lock;
}
