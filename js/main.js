// Starts everything: the menus, the story, and the loop that runs about 60 times a second.
import { $, clamp, touchy } from './util.js';
import { TUNE } from './config.js';
import { G, P, M, keys } from './state.js';
import { mid } from './map.js';
import { renderer, scene, cam, torchLight, lowerQuality } from './world.js';
import { draw, warmUp } from './shine.js';
import { LOOK, picturesArrived } from './look.js';
import { gate, chests, notes, newLayout } from './objects.js';
import { startSound, pauseSound, setVolume, hush, hear, sfx, captionTick, soundsArrived } from './sound.js';
import { drawHud, hudTick, toast, hideToast, showGoal, showNote } from './hud.js';
import { resetPlayer, playerTick } from './player.js';
import { resetMonster, monsterTick, wake, giveUp } from './monster.js';
import { doorsTick } from './doors.js';
import { resetCrawler, crawlerTick } from './crawler.js';
import { resetCaptives } from './captives.js';
import { F, share, guest, players, standing, resetFriend } from './team.js';
import { setUpTeam, go, leave, teamTick, followMonsters, forgetMonsters, besideHost } from './coop.js';
import { setUpInstall, keepForOffline } from './install.js';
import { setUpMic, micTick, micPlay, micReply } from './mic.js';
import { nearest, lockTick, chestTick, gateTick, stonesTick, torchTick, helpTick } from './actions.js';
import { resetScares, scaresTick } from './scares.js';
import { viewTick, dieTick } from './view.js';
import { listenForInput, captureMouse, letGo, showTouchState, settings, looksByDragging, DRAG_HINT } from './input.js';
import { roll, filmTick, endFilm, backInside } from './cinema.js';

const EXPOSURE = renderer.toneMappingExposure;
/* A new game. `plan` is the dungeon of the friend you joined */
function newGame(plan) {
  const made = newLayout(undefined, plan);
  resetPlayer();
  resetFriend();
  forgetMonsters();
  resetMonster();
  resetScares();
  resetCrawler();
  resetCaptives();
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
    away: false,
    finder: null,
  });
  $('fade').style.opacity = 0;
  $('slats').hidden = $('lock').hidden = true;
  showNote(null);
  drawHud(true);
  showGoal();
  return made;
}
function play() {
  G.mode = 'play';
  G.away = false;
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
  const paused = G.mode === 'pause' || G.away;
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
  for (const p of ['choices', 'settingspage', 'howtopage', 'installpage', 'friendpage']) $(p).hidden = p !== id;
  $('menu').classList.toggle('page', id !== 'choices');
  $('panel').scrollTop = 0;
}
$('settings').onclick = () => openPage('settingspage');
$('friend').onclick = () => openPage('friendpage');
$('howto').onclick = () => openPage('howtopage');
document
  .querySelectorAll('#panel section > .back:not(#again, #teamback)')
  .forEach((b) => (b.onclick = () => openPage('choices')));
$('quit').onclick = () => {
  if (G.mode === 'pause' || G.away) {
    if (F.on) leave();
    G.away = false;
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
// How it ended, when you were two
const TOGETHER = {
  together: [
    'You all got out',
    'You found the secret ending. On still mornings the chapel bell rings, and nobody is ever seen ringing it.',
  ],
  out: [
    'You both got out',
    'Nobody has ever left that place together. They say it ends differently for those who read every note.',
  ],
  alone: ['You got out alone', 'Your friend is still down there. For a while you could hear them calling.'],
  left: ['You were left behind', 'The gate is open, and you cannot reach it. Something heavy walks down the corridor.'],
  dead: ['It heard you both', 'Two names are scratched into the wall, one below the other.'],
};
function finishTogether(won) {
  const secret = notes.every((n) => n.read),
    end = !won ? 'dead' : P.down ? 'left' : F.down ? 'alone' : secret ? 'together' : 'out',
    [title, text] = TOGETHER[end];
  roll(end === 'together' ? 'together' : end === 'out' || end === 'alone' ? 'out' : 'dead', () => {
    backInside();
    hush();
    G.mode = 'title';
    const time = won ? `${clock(G.time)}. ` : `You lasted ${clock(G.time)}. `;
    menu(title, time + text, 'Play again');
  });
}
function finish(won) {
  G.away = false;
  $('menu').hidden = true;
  if (document.pointerLockElement) document.exitPointerLock();
  letGo();
  $('fade').style.opacity = $('hurt').style.opacity = 0;
  $('slats').hidden = true;
  hideToast();
  showNote(null);
  if (F.on) return finishTogether(won);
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
  if (G.mode !== 'play' || G.away) return;
  if (F.on) {
    // your friend is still in there, so the game goes on
    G.away = true;
    if (document.pointerLockElement) document.exitPointerLock();
    return menu('Menu', 'The dungeon does not wait. You are still standing in it, and so is your friend.', 'Keep playing');
  }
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
remember('look', LOOK);
$('look').addEventListener('change', () => ($('looknote').hidden = $('look').value === LOOK));
$('lookgo').onclick = () => location.replace(location.pathname); // the dungeon is built again with the new graphics
remember('micsense', '100');
remember('phones', 'true');
remember('speed', '100', (v) => (settings.speed = v / 100));

$('go').onclick = () => {
  startSound($('volume').value / 100);
  if (G.mode === 'pause' || G.away) return play();
  if (F.on) return go();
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
// With a friend there is no intro: the host's dungeon is sent over, and you both stand in it
function begin(plan) {
  startSound($('volume').value / 100);
  if (G.mode === 'film') endFilm();
  const made = newGame(plan);
  toldStory = true;
  if (plan) besideHost();
  else share('start', made);
  play();
  toast(plan && !touchy ? 'You are not alone. Click to look around' : 'You are not alone. Stay close', 5);
}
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
// Browsers stop drawing a page you cannot see. With a friend in there the dungeon still has to go on
let beat = 0;
setInterval(() => {
  const t = performance.now(),
    gap = Math.min(1.5, (t - beat) / 1000);
  beat = t;
  if (!document.hidden || !F.on) return;
  micTick(Math.min(gap, 0.1));
  for (let left = gap; left > 0 && !['pause', 'title'].includes(G.mode); left -= 0.05) step(Math.min(left, 0.05));
}, 100);
listenForInput(pause);
setUpMic();
setUpInstall(() => openPage('installpage'));
const invited = setUpTeam({
  begin,
  start: begin,
  sound: () => startSound($('volume').value / 100),
  home: () => openPage('choices'),
  won: () => finish(true),
  lost() {
    if (G.mode !== 'play') return;
    if (P.down) return giveUp();
    toast('Your friend is gone. You are alone now', 5);
    showGoal();
    if (!G.away) return;
    G.away = false;
    pause();
  },
});

// With a friend, everyone who can still stand has to be there
function atTheExit() {
  const there = P.z < mid(1) + 0.95;
  if (!F.on) return there && finish(true);
  if (there && !P.out && !F.out && !F.down) toast('You can see the sky. Wait for your friend', 5);
  P.out = there;
  if (there) P.z = Math.max(P.z, mid(1) + 0.5);
  if (guest() || !standing().length || !standing().every((p) => p.out)) return;
  share('won');
  finish(true);
}

/* One small step of time */
let now = 0;
function step(dt) {
  now += dt;
  if (G.mode === 'play') {
    G.time += dt;
    playerTick(dt);
    torchTick(dt);
    helpTick(dt);
    teamTick(dt);
    if (G.lock) lockTick(dt);
    chests.forEach((c) => chestTick(c, dt));
    gateTick(dt);
    doorsTick(dt, now);
    stonesTick(dt);
    if (guest()) followMonsters(dt);
    else {
      const left = players().some((p) => p.z < mid(26) || p.x < mid(12) || p.x > mid(18)); // the first room
      if (M.state === 'asleep' && ((G.wakeIn -= dt) <= 0 || left)) wake();
      monsterTick(dt);
      if (G.mode === 'play') crawlerTick(dt, now);
    }
    micPlay(dt);
    micReply();
    scaresTick(dt);
    hear();
    if (G.mode === 'play') {
      hudTick(dt, G.lock || G.note ? null : nearest());
      captionTick(dt);
      showTouchState();
      if (gate.state === 'open') atTheExit();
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
  $('hurt').style.opacity = G.mode === 'play' || G.mode === 'dying' ? Math.max(G.hurt, P.hp <= 1 ? 0.22 : 0) : 0;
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
  draw();
  if (real < 0.25) {
    slow += real;
    if (++frames === 90) {
      if (slow / 90 > 0.03 && torchLight.castShadow) lowerQuality();
      slow = frames = 0;
    }
  } // slower computers get simpler graphics
}
newGame();
window.dungeon = { G, P, M, TUNE, keys, step, roll, render: () => draw() }; // handy for testing in the browser console
requestAnimationFrame((t) => {
  last = t;
  frame(t);
});

/* The loading screen (js/loading.js) fills up as the sounds arrive, then the home screen fades in */
const { progress, whenFull } = window.loading;
viewTick(0.01, 0);
const warm = warmUp();
progress(0.4); // the code and the dungeon itself are ready by now
Promise.all([
  soundsArrived((k) => progress(0.4 + k * 0.55)),
  picturesArrived()
    .then(() => warm)
    .then(warmUp)
    .then(draw),
]).then(() => {
  // it was drawn once now, which avoids a stutter when you press Play
  progress(1);
  keepForOffline();
});
whenFull(() => {
  $('load').classList.add('done');
  setTimeout(() => ($('load').hidden = true), 1000);
  $('menu').classList.add('first');
  $('menu').hidden = false;
  if (invited) openPage('friendpage');
});
