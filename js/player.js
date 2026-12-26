// Walking, running, sneaking, breathing and bumping into walls.
import { clamp } from './util.js';
import { TUNE } from './config.js';
import { G, P, keys, stick } from './state.js';
import { F, link } from './team.js';
import { mid, boxes, wading, safeAt } from './map.js';
import { puddles } from './dungeon.js';
import { sfx, caption } from './sound.js';
import { toast, showNote } from './hud.js';
import { makeNoise, gasped } from './monster.js';

export function resetPlayer() {
  Object.assign(P, {
    x: mid(15),
    z: mid(30),
    yaw: 0,
    pitch: 0,
    y: 1.6,
    hp: 3,
    torch: true,
    fuel: 1,
    stones: 2,
    bandages: 0,
    key: false,
    sneak: false,
    stamina: 1,
    tired: false,
    bob: 0,
    moving: 0,
    hidden: null,
    opened: 0,
    air: 1,
    holding: false,
    winded: false,
    sweat: 0,
    torchAct: null,
    puff: 0,
    told: {},
    down: false,
    out: false,
    help: 0,
  });
}
function breathe(dt) {
  const wants = !!P.hidden && !!keys.Space;
  if (!keys.Space && P.air > 0.3) P.winded = false;
  if (wants && !P.holding && !P.winded) sfx.inhale();
  P.holding = wants && !P.winded;
  P.air = clamp(P.air + (P.holding ? -dt / TUNE.breathSeconds : dt / 3.5), 0, 1);
  if (P.holding && P.air <= 0) {
    P.holding = false;
    P.winded = true;
    gasped();
  }
}
// Out of breath after running: you pant, and it hears that
function pant(dt) {
  if (P.stamina > 0.55 || P.holding || (P.puff -= dt) > 0) return;
  P.puff = 1.15;
  sfx.pant(0.25 + (0.55 - P.stamina) * 0.8);
  if (P.hidden || P.moving < 1) makeNoise(P.x, P.z, TUNE.noisePant);
  if (P.hidden) caption('You are panting', null, true);
}
const once = (name, text) => {
  if (P.told[name]) return;
  P.told[name] = true;
  toast(text, 4.5);
};
// Heat and running make you sweat. Darkness dries you slowly, cold water quickly
function sweat(dt, running) {
  const wet = !P.hidden && (P.wading || puddles.some((p) => Math.hypot(p.x - P.x, p.z - P.z) < p.r));
  const safe = safeAt(P.x, P.z) && !G.hunted;
  if (safe) once('chapel', 'The chapel. It will not come in here. Rest a while');
  let change = safe ? -1 / 12 : running ? 1 / TUNE.sweatRun : P.torch ? 1 / TUNE.sweatTorch : -1 / TUNE.sweatDry;
  if (wet && !running) change = -1 / TUNE.sweatWash;
  if (wet && !P.wet) {
    sfx.splash();
    if (P.sweat > 0.25) once('wash', 'The cold water washes the sweat off. Stand still');
  }
  P.wet = wet;
  P.sweat = clamp(P.sweat + change * dt, 0, 1);
  if (P.sweat > 0.4) once('sweat', 'You are sweating, and it can smell that. Cool down in the dark, or in water');
}
function bump() {
  // push the player out of anything solid
  const R = 0.36;
  for (const b of boxes) {
    if (b.off) continue;
    const qx = clamp(P.x, b.x - b.hx, b.x + b.hx),
      qz = clamp(P.z, b.z - b.hz, b.z + b.hz),
      dx = P.x - qx,
      dz = P.z - qz,
      d = Math.hypot(dx, dz);
    if (d >= R) continue;
    if (d > 1e-4) {
      P.x = qx + (dx / d) * R;
      P.z = qz + (dz / d) * R;
    } else {
      const ox = b.hx + R - Math.abs(P.x - b.x),
        oz = b.hz + R - Math.abs(P.z - b.z);
      if (ox < oz) P.x += Math.sign(P.x - b.x || 1) * ox;
      else P.z += Math.sign(P.z - b.z || 1) * oz;
    }
  }
}
export function playerTick(dt) {
  let f = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0) - stick.y,
    s = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0) + stick.x;
  if (!G.lock) P.yaw += ((keys.ArrowLeft ? 1 : 0) - (keys.ArrowRight ? 1 : 0)) * dt * 2;
  const L = Math.hypot(f, s);
  if (L > 1) {
    f /= L;
    s /= L;
  }
  const going = L > 0.15 && !G.lock && !P.hidden && !P.down;
  const running = going && (keys.ShiftLeft || keys.ShiftRight || keys.run) && !P.sneak && !P.tired && f > -0.1;
  P.stamina = clamp(P.stamina + (running ? -dt / TUNE.staminaSeconds : dt / 7), 0, 1);
  if (P.stamina <= 0 && !P.tired) {
    P.tired = true;
    toast('Out of breath', 1.3);
  }
  if (P.stamina > 0.35) P.tired = false;
  P.wading = wading(P.x, P.z);
  const speed = (going ? (P.sneak ? TUNE.sneak : running ? TUNE.run : TUNE.walk) : 0) * (P.wading ? TUNE.waterSlow : 1);
  P.moving += (speed - P.moving) * Math.min(1, dt * 10);
  if (going) {
    const c = Math.cos(P.yaw),
      n = Math.sin(P.yaw);
    P.x += (-n * f + c * s) * P.moving * dt;
    P.z += (-c * f - n * s) * P.moving * dt;
    const before = P.bob;
    P.bob += (P.moving * dt) / (running ? 1.15 : P.sneak ? 0.6 : 0.78);
    if (Math.floor(before) !== Math.floor(P.bob)) {
      sfx.step(P.sneak ? 0.1 : running ? 0.95 : 0.45);
      let loud = P.sneak ? TUNE.noiseSneak : running ? TUNE.noiseRun : TUNE.noiseWalk;
      if (P.wading) {
        sfx.wade(P.sneak ? 0.35 : running ? 1.1 : 0.7);
        loud = loud * TUNE.waterLoud + 1.5;
        once('wade', 'Water is loud. Creep through it, or go round');
      }
      makeNoise(P.x, P.z, loud);
    }
  }
  if (G.note && Math.hypot(G.note.x - P.x, G.note.z - P.z) > 2.6) showNote(null);
  if (!P.hidden) bump();
  breathe(dt);
  pant(dt);
  sweat(dt, running);
  P.y += ((P.down ? 0.32 : P.help ? 0.9 : P.hidden ? 1.5 : P.sneak || G.lock ? 1.08 : 1.62) - P.y) * Math.min(1, dt * 8);
  if (P.torch) {
    if (G.hunted || !safeAt(P.x, P.z)) P.fuel = Math.max(0, P.fuel - dt / TUNE.torchSeconds);
    if (P.fuel <= 0) {
      P.torch = false;
      sfx.snuff();
      toast('Your torch has burned out');
    }
  }
}
