// Starts everything: the menus, the story, and the loop that runs about 60 times a second.
import { $, clamp } from './util.js';
import { TUNE } from './config.js';
import { G, P, M, keys } from './state.js';
import { mid } from './map.js';
import { renderer, scene, cam, torchLight, lowerQuality } from './world.js';
import { gate, chests, notes, newLayout } from './objects.js';
import { startSound, pauseSound, setVolume, hush, hear, sfx, captionTick, soundsArrived } from './sound.js';
import { drawHud, hudTick, toast, hideToast, showGoal, showNote } from './hud.js';
import { resetPlayer, playerTick } from './player.js';
import { resetMonster, monsterTick, wake } from './monster.js';
import { doorsTick } from './doors.js';
import { resetCrawler, crawlerTick } from './crawler.js';
import { setUpInstall, keepForOffline } from './install.js';
import { setUpMic, micTick, micPlay, micReply } from './mic.js';
import { nearest, lockTick, chestTick, gateTick, stonesTick, torchTick } from './actions.js';
import { resetScares, scaresTick } from './scares.js';
import { viewTick, dieTick } from './view.js';
import { listenForInput, captureMouse, letGo, showTouchState, settings, looksByDragging, DRAG_HINT } from './input.js';
import { roll, filmTick, endFilm, backInside } from './cinema.js';

const EXPOSURE = renderer.toneMappingExposure;
/* A new game */
function newGame() {
  newLayout();
  resetPlayer();
  resetMonster();
  resetScares();
  resetCrawler();
  G.stones.forEach((s) => scene.remove(s.m));
  Object.assign(G, {
    stones: [],
    lock: null,
    time: 0,
    hurt: 0,
    noise: 0,
    voiced: false,
    reply: 0,
    shake: 0,
    wakeIn: TUNE.quietSeconds,
  });
  $('fade').style.opacity = 0;
  $('slats').hidden = $('lock').hidden = true;
  showNote(null);
  drawHud(true);
  showGoal();
}
function play() {
  G.mode = 'play';
  $('menu').hidden = true;
  $('play').hidden = false;
  document.activeElement?.blur();
  captureMouse();
  if (G.time === 0) looksByDragging() ? toast(DRAG_HINT, 5) : toast('Stay quiet. Listen.', 3.5);
}

/* Menus and story */
let toldStory = false;
function skipFilm(e) {
  if (G.mode !== 'film') return;
  e?.preventDefault();
  endFilm();
}
// The same screen is used at the start, when you pause and when a game ends
function menu(title, lead, button) {
  const paused = G.mode === 'pause';
  $('menu').classList.remove('first');
  $('menu').classList.toggle('ingame', paused);
  $('title').textContent = title;
  $('title').classList.toggle('long', !!lead);
  $('lead').textContent = lead;
  $('lead').hidden = !lead;
  $('go').lastElementChild.textContent = button;
  $('quit').lastElementChild.textContent = paused ? 'Leave the game' : 'Quit';
  openPage('choices');
  $('menu').hidden = false;
  $('play').hidden = true;
  $('go').focus();
  letGo();
}
const home = () => menu('Low Poly Dungeon', '', 'Play');
function openPage(id) {
  for (const p of ['choices', 'settingspage', 'howtopage', 'installpage']) $(p).hidden = p !== id;
  $('menu').classList.toggle('page', id !== 'choices');
  $('panel').scrollTop = 0;
}
$('settings').onclick = () => openPage('settingspage');
$('howto').onclick = () => openPage('howtopage');
document.querySelectorAll('#panel section > .back:not(#again)').forEach((b) => (b.onclick = () => openPage('choices')));
$('quit').onclick = () => {
  if (G.mode === 'pause') {
    hush();
    G.mode = 'title';
    return home();
  }
  pauseSound();
  $('menu').hidden = true;
  $('bye').hidden = false;
  window.close(); // browsers only allow this for some tabs, so there is a goodbye screen too
};
$('relight').onclick = () => {
  $('bye').hidden = true;
  home();
};
const clock = (s) => `${(s / 60) | 0} min ${Math.floor(s % 60)} s`;
function finish(won) {
  if (document.pointerLockElement) document.exitPointerLock();
  letGo();
  $('fade').style.opacity = $('hurt').style.opacity = 0;
  $('slats').hidden = true;
  hideToast();
  showNote(null);
  const read = notes.filter((n) => n.read).length,
    secret = won && read === notes.length,
    did = `You opened ${P.opened} of ${chests.length} chests and read ${read} of ${notes.length} notes.`,
    hadKey = P.key;
  let best = '';
  if (won)
    try {
      const b = +localStorage.getItem('dungeonBest2') || 0;
      if (!b || G.time < b) localStorage.setItem('dungeonBest2', G.time);
      best = b ? (G.time < b ? ' That is your fastest escape.' : ` Your fastest is ${clock(b)}.`) : '';
    } catch (e) {}
  roll(secret ? 'together' : won ? 'out' : 'dead', () => {
    backInside();
    hush();
    G.mode = 'title';
    menu(
      secret ? 'You both got out' : won ? 'You got out' : 'It heard you',
      secret
        ? `You found the secret ending, in ${clock(G.time)}.${best} On still mornings the chapel bell rings, and nobody is ever seen ringing it.`
        : won
          ? `You escaped in ${clock(G.time)}.${best} ${did} They say it ends differently for someone who reads every note.`
          : `You lasted ${clock(G.time)}. ${did} ${hadKey ? 'You had the key.' : 'The chests move every time.'}`,
      'Play again',
    );
  });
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
remember('brightness', '100', (v) => (renderer.toneMappingExposure = (EXPOSURE * v) / 100));
remember('micsense', '100');
remember('phones', 'true');
remember('speed', '100', (v) => (settings.speed = v / 100));

$('go').onclick = () => {
  startSound($('volume').value / 100);
  if (G.mode === 'pause') return play();
  newGame();
  if (toldStory) return play();
  toldStory = true;
  captureMouse(); // browsers only allow this straight after a click
  roll('intro', () => {
    backInside();
    newGame();
    play();
  });
};
$('again').onclick = () => {
  startSound($('volume').value / 100);
  toldStory = true;
  newGame();
  roll('intro', () => {
    backInside();
    hush();
    newGame();
    G.mode = 'title';
    home();
  });
};
$('skip').onclick = skipFilm;
addEventListener('keydown', (e) => {
  if ((e.code === 'Space' || e.code === 'Enter') && !e.repeat && e.target.id !== 'skip' && G.mode === 'film') skipFilm(e);
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause();
});
listenForInput(pause);
setUpMic();
setUpInstall(() => openPage('installpage'));

/* One small step of time */
let now = 0;
function step(dt) {
  now += dt;
  if (G.mode === 'play') {
    G.time += dt;
    playerTick(dt);
    torchTick(dt);
    if (G.lock) lockTick(dt);
    chests.forEach((c) => chestTick(c, dt));
    gateTick(dt);
    doorsTick(dt, now);
    stonesTick(dt);
    if (M.state === 'asleep' && ((G.wakeIn -= dt) <= 0 || P.z < mid(26) || P.x < mid(12) || P.x > mid(18))) wake();
    monsterTick(dt);
    if (G.mode === 'play') crawlerTick(dt, now);
    micPlay(dt);
    micReply();
    scaresTick(dt);
    hear();
    if (G.mode === 'play') {
      hudTick(dt, G.lock || G.note ? null : nearest());
      captionTick(dt);
      showTouchState();
      if (gate.state === 'open' && P.z < mid(1) + 0.95) {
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
  } else if (G.mode === 'film') {
    filmTick(dt);
    hear();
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
  if (!document.hidden) micTick(Math.min(real, 0.1));
  if (G.mode === 'pause' || G.mode === 'title' || document.hidden) return;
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
window.dungeon = { G, P, M, TUNE, keys, step, roll, render: () => renderer.render(scene, cam) }; // handy for testing in the browser console
requestAnimationFrame((t) => {
  last = t;
  frame(t);
});

/* The loading screen (js/loading.js) fills up as the sounds arrive, then the home screen fades in */
const { progress, whenFull } = window.loading;
viewTick(0.01, 0);
renderer.render(scene, cam); // drawing once now avoids a stutter when you press Play
progress(0.4); // the code and the dungeon itself are ready by now
soundsArrived((k) => progress(0.4 + k * 0.6)).then(() => {
  progress(1);
  keepForOffline();
});
whenFull(() => {
  $('load').classList.add('done');
  setTimeout(() => ($('load').hidden = true), 1000);
  $('menu').classList.add('first');
  $('menu').hidden = false;
});
