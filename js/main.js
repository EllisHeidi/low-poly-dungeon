// Starts everything: the menus, the story, and the loop that runs about 60 times a second.
import { $, clamp } from './util.js';
import { TUNE } from './config.js';
import { G, P, M, keys } from './state.js';
import { mid } from './map.js';
import { renderer, scene, cam, torchLight, lowerQuality } from './world.js';
import { gate, chests, notes, newLayout } from './objects.js';
import { startSound, pauseSound, setVolume, hush, hear, sfx, captionTick } from './sound.js';
import { drawHud, hudTick, toast, hideToast, showGoal, showNote } from './hud.js';
import { resetPlayer, playerTick } from './player.js';
import { resetMonster, monsterTick, wake } from './monster.js';
import { nearest, lockTick, chestTick, gateTick, stonesTick } from './actions.js';
import { resetScares, scaresTick } from './scares.js';
import { viewTick, dieTick } from './view.js';
import { listenForInput, captureMouse, letGo, showTouchState, settings } from './input.js';

const STORY = [
  'You are a locksmith. For three winters you made locks for Warden Harrow, and you never asked what he kept behind them.',
  'Then you asked. That same night his men took your tools, carried you down here and shut the gate with a lock you built yourself.',
  'You are not alone. The prisoners called it the Listener. It is blind, but it hears every step you take, and it can feel the heat of a flame.',
  'One of the chests still holds the key to the gate. Pick the locks by ear, find the key and get out. Whatever you do, do it quietly.',
];

/* A new game */
function newGame() {
  newLayout();
  resetPlayer();
  resetMonster();
  resetScares();
  G.stones.forEach((s) => scene.remove(s.m));
  Object.assign(G, { stones: [], lock: null, time: 0, hurt: 0, noise: 0, shake: 0, wakeIn: TUNE.quietSeconds });
  $('fade').style.opacity = 0;
  $('slats').hidden = $('lock').hidden = true;
  showNote(null);
  drawHud(true);
  showGoal();
}
function play() {
  G.mode = 'play';
  $('menu').hidden = $('intro').hidden = true;
  $('play').hidden = false;
  document.activeElement?.blur();
  captureMouse();
  if (G.time === 0) toast('Stay quiet. Listen.', 3.5);
}

/* Menus and story */
let toldStory = false;
function showStory(i) {
  if (i >= STORY.length) {
    toldStory = true;
    return play();
  }
  G.mode = 'intro';
  G.shot = i;
  $('menu').hidden = true;
  $('intro').hidden = false;
  $('story').textContent = STORY[i];
  $('next').textContent = i === STORY.length - 1 ? 'Start' : 'Next';
  $('next').focus();
  if (i === 2) sfx.growl({ x: P.x + 4, y: 1.7, z: P.z - 6 });
}
const menu = (title, lead, button) => {
  $('title').textContent = title;
  $('lead').textContent = lead;
  $('go').textContent = button;
  $('menu').hidden = false;
  $('play').hidden = true;
  $('menu').scrollTop = 0;
  $('go').focus();
  letGo();
};
const clock = (s) => `${(s / 60) | 0} min ${Math.floor(s % 60)} s`;
function finish(won) {
  G.mode = 'title';
  if (document.pointerLockElement) document.exitPointerLock();
  $('fade').style.opacity = $('hurt').style.opacity = 0;
  $('slats').hidden = true;
  showNote(null);
  hush();
  const did = `You opened ${P.opened} of ${chests.length} chests and read ${notes.filter((n) => n.read).length} of ${notes.length} notes.`;
  let best = '';
  if (won)
    try {
      const b = +localStorage.getItem('dungeonBest2') || 0;
      if (!b || G.time < b) localStorage.setItem('dungeonBest2', G.time);
      best = b ? (G.time < b ? ' That is your fastest escape.' : ` Your fastest is ${clock(b)}.`) : '';
    } catch (e) {}
  menu(
    won ? 'You got out' : 'It heard you',
    won
      ? `Cold air. Morning. Behind you, something picks up your lockpick and begins to turn it. You escaped in ${clock(G.time)}.${best} ${did}`
      : `You lasted ${clock(G.time)}. ${did} ${P.key ? 'You had the key.' : 'The chests move every time.'}`,
    'Play again',
  );
}
function pause() {
  if (G.mode !== 'play') return;
  G.mode = 'pause';
  pauseSound();
  if (document.pointerLockElement) document.exitPointerLock();
  menu('Paused', 'The dungeon holds its breath.', 'Keep playing');
}

const remember = (id, fallback, apply) => {
  const e = $(id);
  let v = fallback;
  try {
    v = localStorage.getItem('dungeon-' + id) ?? fallback;
  } catch (x) {}
  if (e.type === 'checkbox') e.checked = v === 'true';
  else e.value = v;
  apply?.(+e.value);
  e.addEventListener('input', () => {
    apply?.(+e.value);
    try {
      localStorage.setItem('dungeon-' + id, e.type === 'checkbox' ? e.checked : e.value);
    } catch (x) {}
  });
};
remember('caps', 'false');
remember('volume', '80', (v) => setVolume(v / 100));
remember('speed', '100', (v) => (settings.speed = v / 100));

$('go').onclick = () => {
  startSound($('volume').value / 100);
  if (G.mode === 'pause') return play();
  newGame();
  toldStory ? play() : showStory(0);
};
$('next').onclick = () => showStory(G.shot + 1);
$('skip').onclick = () => showStory(STORY.length);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause();
});
listenForInput(pause);

/* One small step of time */
let now = 0;
function step(dt) {
  now += dt;
  if (G.mode === 'play') {
    G.time += dt;
    playerTick(dt);
    if (G.lock) lockTick(dt);
    chests.forEach((c) => chestTick(c, dt));
    gateTick(dt);
    stonesTick(dt);
    if (M.state === 'asleep' && ((G.wakeIn -= dt) <= 0 || P.z < mid(14) || P.x > mid(7))) wake();
    monsterTick(dt);
    scaresTick(dt);
    hear();
    if (G.mode === 'play') {
      hudTick(dt, G.lock || G.note ? null : nearest());
      captionTick(dt);
      showTouchState();
      if (gate.state === 'open' && P.x > mid(25) - 0.95) {
        sfx.key();
        finish(true);
      }
    } else {
      hideToast();
      showNote(null);
      $('prompt').textContent = '';
      $('breath').hidden = true;
    }
  } else if (G.mode === 'dying') {
    G.dieTime += dt;
    dieTick(dt);
    $('fade').style.opacity = clamp((G.dieTime - 1.2) / 0.5, 0, 1);
    if (G.dieTime > 1.9) finish(false);
  }
  G.hurt = Math.max(0, G.hurt - dt * 0.8);
  $('hurt').style.opacity = G.mode === 'play' || G.mode === 'dying' ? Math.max(G.hurt, P.hp === 1 ? 0.22 : 0) : 0;
  viewTick(dt, now);
}
let last = 0,
  slow = 0,
  frames = 0;
function frame(t) {
  requestAnimationFrame(frame);
  const real = (t - last) / 1000;
  last = t;
  if (G.mode === 'pause' || document.hidden) return;
  step(Math.min(real, 0.05));
  renderer.render(scene, cam);
  if (real < 0.25) {
    slow += real;
    if (++frames === 90) {
      if (slow / 90 > 0.03 && torchLight.castShadow) lowerQuality();
      slow = frames = 0;
    }
  } // slower computers get simpler graphics
}
newGame();
$('go').disabled = false;
$('go').textContent = 'Enter the dungeon';
window.dungeon = { G, P, M, TUNE, keys, step, render: () => renderer.render(scene, cam) }; // handy for testing in the browser console
requestAnimationFrame((t) => {
  last = t;
  frame(t);
});
