// Everything that changes while you play lives here, so every file can share it.
export const G = {
  mode: 'title',
  time: 0,
  lock: null,
  stones: [],
  noise: 0,
  shake: 0,
  hurt: 0,
  dieTime: 0,
  shot: 0,
  gutter: 0,
  candlesOut: 0,
  note: null,
  wakeIn: 0,
};
export const P = { x: 0, z: 0, yaw: 0, pitch: 0, y: 1.6 }; // the player
export const M = { x: 0, z: 0, yaw: 0, speed: 0, gait: 0 }; // the monster
export const keys = {};
export const stick = { x: 0, y: 0 }; // the left thumb on a touch screen
