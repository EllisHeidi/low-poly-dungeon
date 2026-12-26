// The scenes you watch instead of play: how you got here, dying, and the two ways out.
// Each scene is a small film: lines of text, sounds at exact moments, and a `view` that moves the camera.
import { $, clamp, calm, dist, pickOne } from './util.js';
import { G, P, M } from './state.js';
import { mid, ROOMS, HUNTED, route } from './map.js';
import { scene, cam, torchLight, resize } from './world.js';
import { beast, poseBeast, openEyes } from './beast.js';
import { intro, clearIntro } from './intro.js';
import { smooth, turn, mix, fade, zoom, look, lamp, showBeast } from './filmkit.js';
import { outside, OUT, HAZE, CHAPEL } from './outside.js';
import { sfx, hush, morning } from './sound.js';

let film = null,
  time = 0;

/* ---------- It got you ---------- */
const LAST = [
  'It takes the lockpick from your hand. It has all the time in the world.',
  'By morning, another name is scratched into the wall.',
  'Far above, Warden Harrow writes to the next locksmith.',
];
const dead = {
  length: 6.2,
  start() {
    const far = HUNTED.map((n) => ROOMS[n])
      .map((r) => ({ x: mid(r.c[0]), z: mid(r.c[1]) }))
      .sort((a, b) => dist(b, P) - dist(a, P))[0];
    this.path = route(M.x, M.z, far.x, far.z) ?? [{ x: M.x, z: M.z + 4 }];
    this.at = { x: M.x, z: M.z, yaw: M.yaw, gait: 0 };
    this.eye = { x: P.x, z: P.z };
    this.lines = [[0.9, 4.4, pickOne(LAST)]];
    this.cues = [0.8, 1.7, 2.6, 3.5, 4.4].map((t) => [t, () => sfx.stomp({ x: this.at.x, y: 0.1, z: this.at.z })]);
  },
  view(t, dt) {
    const a = this.at,
      next = this.path[0];
    while (this.path.length > 1 && dist(this.path[0], a) < 0.5) this.path.shift();
    const yaw = Math.atan2(next.x - a.x, next.z - a.z);
    a.yaw += Math.atan2(Math.sin(yaw - a.yaw), Math.cos(yaw - a.yaw)) * Math.min(1, dt * 5);
    if (dist(next, a) > 0.1) {
      a.x += Math.sin(a.yaw) * dt * 1.5;
      a.z += Math.cos(a.yaw) * dt * 1.5;
    }
    a.gait += dt * 3.4;
    showBeast(a.x, a.z, a.yaw, 1.5, 'roam', t, a.gait);
    look(this.eye.x, 0.24, this.eye.z, a.x, 1.1, a.z, 0.5);
    G.hand = false;
    lamp([this.eye.x + 0.2, 0.5, this.eye.z + 0.2], 16 * (1 - smooth(2, 5, t)) * (0.7 + Math.random() * 0.3));
    G.dark = smooth(2.5, 5.2, t);
    fade(Math.max(1 - smooth(0, 0.8, t), smooth(5, 6, t)));
  },
};

/* ---------- Out ---------- */
function goOutside() {
  outside.visible = true;
  scene.fog.color.set(HAZE);
  scene.fog.density = 0.011;
  cam.far = 400;
  cam.updateProjectionMatrix();
  G.dark = 1;
  morning(true);
}
export function backInside() {
  outside.visible = false;
  scene.fog.color.set(0x030304);
  scene.fog.density = 0.075;
  cam.far = 60;
  G.dark = 0;
  G.hand = false;
  resize();
  openEyes(1);
  clearIntro();
  fade(0);
  morning(false);
}
// Walk out towards the sun, then look back at the hole in the hill
function walkOut(t) {
  const z = 0.9 + smooth(0, 7.6, t) * 6.4,
    k = turn(8, 10, t),
    a = mix(0.18, Math.PI + 0.02, k),
    bob = calm ? 0 : Math.sin(t * 5.4) * 0.022 * (1 - smooth(6.4, 7.6, t));
  look(
    OUT.x + mix(0, 0.7, smooth(3, 7.6, t)),
    1.62 + bob,
    z,
    OUT.x + Math.sin(a) * 10 + 0.4,
    mix(2.6, 1.5, k) + bob,
    z + Math.cos(a) * 10,
  );
  G.hand = false;
  fade(1 - smooth(0.2, 2.6, t), '#fff3df');
}
const steps = [0.5, 1.1, 1.7, 2.3, 2.9, 3.6, 4.3, 5, 5.8, 6.6].map((t) => [t, () => sfx.step(0.3)]);
const chapelBell = () => sfx.bell({ x: OUT.x + CHAPEL.x, y: 7, z: CHAPEL.z });
const out = {
  length: 18.5,
  lines: [
    [1.6, 2.6, 'Cold air. Grass. Morning.'],
    [4.8, 3.2, 'You did not think you would see it again.'],
    [10.2, 3.4, 'Behind you, something picks up your lockpick.'],
    [14, 3.6, 'It has been listening to how you do it.'],
  ],
  cues: [
    ...steps,
    [10.8, () => sfx.tick()],
    [11.5, () => sfx.tick()],
    [12.1, () => sfx.click()],
    [13.2, () => sfx.pin()],
    [15.6, () => sfx.growl({ x: OUT.x, y: 1.5, z: 0 })],
  ],
  start: goOutside,
  view(t) {
    walkOut(t);
    lamp([OUT.x, 3, 60], 0);
    showBeast(OUT.x + 0.05, -1.7, 0, 0, 'listen', t);
    openEyes(smooth(13.2, 14.2, t));
    zoom(1 - 0.55 * (calm ? (t > 10 ? 1 : 0) : smooth(10.5, 17, t))); // creep closer to the door
    if (t > 16.6) fade(smooth(16.6, 18, t));
  },
};
const together = {
  length: 31,
  lines: [
    [1.6, 2.6, 'Cold air. Grass. Morning.'],
    [4.6, 3.6, 'You leave the gate open. You read what the others wrote, and you remember who it was.'],
    [11.2, 3.6, 'A bell. It used to ring that bell.'],
    [17.4, 3.6, 'It stops in front of you, and listens to you breathe.'],
    [22, 4, 'Then it turns towards the sound.'],
    [26.6, 3.8, 'Nobody finds either of you.'],
  ],
  cues: [
    ...steps,
    ...[10.6, 14.6, 18.8, 22.6, 26.4].map((t) => [t, chapelBell]),
    ...[12.9, 13.9, 14.9, 15.9, 22.8, 23.8, 24.8, 25.8, 26.8].map((t) => [t, () => sfx.stomp(beast.position)]),
    [18, () => sfx.sniff(beast.position)],
  ],
  start() {
    goOutside();
    this.at = { x: 0, z: -1.7, yaw: 0, gait: 0, speed: 0 };
  },
  view(t, dt) {
    const a = this.at,
      going = (t > 12.2 && a.z < 3.6 && t < 21) || t > 22.4,
      want = t > 21.6 ? Math.atan2(CHAPEL.x - a.x, CHAPEL.z - a.z) : 0;
    a.speed += ((going ? 1.35 : 0) - a.speed) * Math.min(1, dt * 3);
    a.yaw += (want - a.yaw) * Math.min(1, dt * 1.4);
    a.x += Math.sin(a.yaw) * a.speed * dt;
    a.z += Math.cos(a.yaw) * a.speed * dt;
    a.gait += a.speed * dt * 2.3;
    walkOut(t);
    if (t > 12) {
      // keep it in the middle of the picture as it passes
      const k = smooth(12, 14, t);
      look(OUT.x + 0.7, 1.62, 7.3, OUT.x + mix(0.5, a.x, k), mix(1.5, 1.6, k), mix(-2.7, a.z, k));
    }
    showBeast(OUT.x + a.x, a.z, a.yaw, a.speed, a.speed > 0.2 ? 'roam' : 'listen', t, a.gait);
    openEyes(smooth(10.6, 11.6, t) * (1 - 0.75 * smooth(16, 18, t))); // it closes its eyes to the sun
    lamp([OUT.x + a.x + 2, 3.4, a.z + 3.5], 34 * smooth(-0.6, 1, a.z));
    if (t > 28.6) fade(smooth(28.6, 30.6, t));
  },
};

const FILMS = { intro, dead, out, together };

/* ---------- The projector ---------- */
export function roll(name, done) {
  film = FILMS[name];
  film.done = done;
  time = 0;
  G.mode = 'film';
  G.shake = 0;
  hush();
  film.start?.();
  film.queue = [...film.cues].sort((a, b) => a[0] - b[0]);
  $('menu').hidden = $('play').hidden = true;
  $('film').hidden = false;
  $('story').textContent = '';
}
export function filmTick(dt) {
  if (!film) return;
  time += dt;
  while (film.queue.length && film.queue[0][0] <= time) film.queue.shift()[1]();
  const line = film.lines.find(([at, long]) => time >= at && time < at + long);
  const say = $('story');
  if (line && say.textContent !== line[2]) {
    say.textContent = line[2];
    say.classList.toggle('big', !!line[3]);
  }
  say.classList.toggle('on', !!line && time < line[0] + line[1] - 0.6);
  film.view(time, dt);
  G.shake *= Math.exp(-dt * 5);
  if (time >= film.length) endFilm();
}
export function endFilm() {
  if (!film) return;
  const { done } = film;
  film = null;
  G.breath = null;
  $('film').hidden = true;
  done();
}
