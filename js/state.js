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
  gutter: 0,
  silence: 0, // seconds without any background sound
  candlesOut: 0,
  note: null,
  wakeIn: 0,
  dark: 0, // 1 = every light except the torch is out
  voiced: false, // the microphone was heard in this game
  reply: 0,
  hunted: false, // true once you take the key
  scare: null, // the moment after you take the key
  glow: 0,
  hand: false,
  breath: null, // used by the story scenes
  away: false, // the menu is open, but the game goes on because your friend is still in there
  finder: null, // who took the key
};
export const P = { x: 0, z: 0, yaw: 0, pitch: 0, y: 1.6 }; // the player
export const M = { x: 0, z: 0, yaw: 0, speed: 0, gait: 0 }; // the monster
export const keys = {};
export const stick = { x: 0, y: 0 }; // the left thumb on a touch screen
