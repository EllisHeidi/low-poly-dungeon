// Walking, running, sneaking, breathing and bumping into walls.
import { clamp } from './util.js';
import { TUNE } from './config.js';
import { G, P, keys, stick } from './state.js';
import { mid, boxes } from './map.js';
import { sfx } from './sound.js';
import { toast, showNote } from './hud.js';
import { makeNoise, gasped } from './monster.js';

export function resetPlayer() {
  Object.assign(P, {
    x: mid(3),
    z: mid(18),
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
  const going = L > 0.15 && !G.lock && !P.hidden;
  const running = going && (keys.ShiftLeft || keys.ShiftRight || keys.run) && !P.sneak && !P.tired && f > -0.1;
  P.stamina = clamp(P.stamina + (running ? -dt / TUNE.staminaSeconds : dt / 7), 0, 1);
  if (P.stamina <= 0 && !P.tired) {
    P.tired = true;
    toast('Out of breath', 1.3);
  }
  if (P.stamina > 0.35) P.tired = false;
  const speed = going ? (P.sneak ? TUNE.sneak : running ? TUNE.run : TUNE.walk) : 0;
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
      makeNoise(P.x, P.z, P.sneak ? TUNE.noiseSneak : running ? TUNE.noiseRun : TUNE.noiseWalk);
    }
  }
  if (G.note && Math.hypot(G.note.x - P.x, G.note.z - P.z) > 2.6) showNote(null);
  if (!P.hidden) bump();
  breathe(dt);
  P.y += ((P.hidden ? 1.5 : P.sneak || G.lock ? 1.08 : 1.62) - P.y) * Math.min(1, dt * 8);
  if (P.torch) {
    P.fuel = Math.max(0, P.fuel - dt / TUNE.torchSeconds);
    if (P.fuel <= 0) {
      P.torch = false;
      sfx.snuff();
      toast('Your torch has burned out');
    }
  }
}
