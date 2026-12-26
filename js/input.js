// Keyboard, mouse and touch.
import { $, clamp, angDiff, touchy } from './util.js';
import { G, P, keys, stick } from './state.js';
import { use, toggleTorch, heal, throwStone, closeLock, turnPick, setPin } from './actions.js';
import { toast } from './hud.js';
import { toggleMute } from './coop.js';

const view = $('view');
export const settings = { speed: 1 };
let dragLook = false,
  held = false; // some browsers refuse to capture the mouse; then you drag to look
export function captureMouse() {
  if (touchy) return;
  try {
    const r = view.requestPointerLock();
    if (r && r.catch) r.catch(useDrag);
  } catch (e) {
    useDrag();
  }
}
export const looksByDragging = () => dragLook,
  DRAG_HINT = 'Hold the mouse button and drag to look. G throws a stone';
function useDrag() {
  if (dragLook) return;
  dragLook = true;
  if (G.mode === 'play') toast(DRAG_HINT, 5);
}
export const letGo = () => {
  for (const k in keys) keys[k] = false;
  stick.x = stick.y = 0;
};

function turn(dx, dy, s) {
  if (G.mode !== 'play' || G.away) return;
  if (G.lock) return turnPick(dx * 0.16);
  s *= settings.speed;
  P.yaw -= dx * s;
  P.pitch = clamp(P.pitch - dy * s, -1.35, 1.35);
  if (P.hidden) {
    const out = P.hidden.face + Math.PI;
    P.yaw = out + clamp(angDiff(P.yaw, out), -0.7, 0.7);
    P.pitch = clamp(P.pitch, -0.4, 0.4);
  }
}
export function listenForInput(pause) {
  document.addEventListener('pointerlockchange', () => {
    if (document.pointerLockElement) dragLook = false;
    else if (G.mode === 'play' && !G.away && !dragLook) pause();
  });
  document.addEventListener('pointerlockerror', useDrag);
  addEventListener('blur', letGo);
  addEventListener('keydown', (e) => {
    if (G.mode !== 'play' || G.away || e.target.tagName === 'INPUT') return;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    keys[e.code] = true;
    const k = e.key.toLowerCase();
    if (k === 'e' || (e.code === 'Space' && !P.hidden)) use();
    else if (k === 'f') toggleTorch();
    else if (k === 'g') throwStone();
    else if (k === 'h') heal();
    else if (k === 'v') toggleMute();
    else if (k === 'c' && !e.ctrlKey && !P.hidden && !P.down) {
      P.sneak = !P.sneak;
      toast(P.sneak ? 'Sneaking' : 'Standing', 1);
    } else if (k === 'p' || k === 'escape') pause();
  });
  addEventListener('keyup', (e) => (keys[e.code] = false));
  addEventListener('mousemove', (e) => {
    if (document.pointerLockElement || (dragLook && (held || G.lock)))
      turn(clamp(e.movementX, -200, 200), clamp(e.movementY, -200, 200), dragLook ? 0.004 : 0.0021);
  });
  view.addEventListener('mousedown', (e) => {
    if (G.mode !== 'play' || G.away || touchy) return;
    held = true;
    if (!document.pointerLockElement) captureMouse();
    else if (e.button === 0) G.lock ? setPin() : throwStone();
  });
  addEventListener('mouseup', () => (held = false));
  addEventListener('contextmenu', (e) => {
    if (G.mode === 'play') e.preventDefault();
  });
  // touch: left thumb walks, right thumb looks
  const fingers = new Map();
  view.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch')
      fingers.set(e.pointerId, {
        x: e.clientX,
        y: e.clientY,
        sx: e.clientX,
        sy: e.clientY,
        left: e.clientX < innerWidth * 0.45 && !G.lock,
      });
  });
  addEventListener('pointermove', (e) => {
    const f = fingers.get(e.pointerId);
    if (!f) return;
    if (f.left) {
      stick.x = clamp((e.clientX - f.sx) / 55, -1, 1);
      stick.y = clamp((e.clientY - f.sy) / 55, -1, 1);
    } else turn((e.clientX - f.x) * (G.lock ? 1.6 : 1), e.clientY - f.y, 0.0055);
    f.x = e.clientX;
    f.y = e.clientY;
  });
  for (const n of ['pointerup', 'pointercancel'])
    addEventListener(n, (e) => {
      if (fingers.get(e.pointerId)?.left) stick.x = stick.y = 0;
      fingers.delete(e.pointerId);
    });
  if (touchy) touchButtons();
}
const sneakButton = () => $('touch').children[3];
function touchButtons() {
  const list = [
    ['Use', use],
    ['Torch', toggleTorch],
    ['Throw', throwStone],
    [
      'Sneak',
      () => {
        if (P.hidden) keys.Space = true;
        else {
          P.sneak = !P.sneak;
          if (P.sneak) keys.run = false;
        }
      },
    ],
    [
      'Run',
      () => {
        keys.run = !keys.run;
        if (keys.run) P.sneak = false;
      },
    ],
    ['Heal', heal],
    ['Mute', toggleMute],
  ];
  $('touch').hidden = false;
  list.forEach(([name, act]) => {
    const b = document.createElement('button');
    b.textContent = name;
    if (name === 'Mute') {
      b.id = 'mutebutton';
      b.hidden = true; // only there while your friend can hear you
    }
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (G.lock && name !== 'Use') closeLock();
      else act();
    });
    $('touch').append(b);
  });
  for (const n of ['pointerup', 'pointercancel', 'pointerleave']) sneakButton().addEventListener(n, () => (keys.Space = false));
  $('keys').innerHTML =
    '<dt>Left thumb</dt><dd>Drag to walk</dd><dt>Right thumb</dt><dd>Drag to look, or to turn the lock pick</dd><dt>Use</dt><dd>Pick a lock, read, hide, open the gate</dd><dt>Breath</dt><dd>Hold it while you hide and it sniffs outside</dd>';
}
export function showTouchState() {
  if (!touchy) return;
  const b = sneakButton(),
    name = P.hidden ? 'Breath' : 'Sneak';
  if (b.textContent !== name) b.textContent = name;
  b.classList.toggle('on', P.hidden ? P.holding : P.sneak);
  $('touch').children[4].classList.toggle('on', !!keys.run);
}
