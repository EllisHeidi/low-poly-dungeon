// The other player, when there is one. When you play alone F.on is false, and nothing in here does anything.
// One of the two games (the "host") moves the monsters. The other one (the "guest") shows what the host tells it.
import { P, M } from './state.js';

export const F = { on: false, type: 'friend', x: 0, z: 0, yaw: 0, pitch: 0, moving: 0, bob: 0, hp: 3, hidden: null, sweat: 0 }; // your friend
export const link = { role: null, send: () => {} }; // js/coop.js fills this in
export const share = (...message) => F.on && link.send(message);
export const guest = () => F.on && link.role === 'guest';
export const players = () => (F.on ? [P, F] : [P]);
export const standing = () => players().filter((p) => !p.down);
// true if it is after you, and not after your friend
export const huntsMe = () => !F.on || M.prey === (link.role === 'guest' ? 1 : 0);

const at = (p) => p && { x: p.x, y: p.y, z: p.z };
// Sounds that come from a place are heard by both of you. The others only by the player it happens to
export const forBoth = (sfx, who = () => P) =>
  new Proxy(sfx, {
    get:
      (_, name) =>
      (...args) => {
        const place = args.some((a) => a?.x !== undefined);
        if (place || who() === P) sfx[name](...args);
        if (F.on && (place || who() === F)) share('sound', name, ...args.map((a) => (a?.x === undefined ? a : at(a))));
      },
  });
export const captionForBoth =
  (caption, who = () => P) =>
  (text, pos, important) => {
    if (pos || who() === P) caption(text, pos, important);
    if (F.on && (pos || who() === F)) share('caption', text, at(pos) ?? null, !!important);
  };
export const resetFriend = () =>
  Object.assign(F, {
    x: P.x,
    z: P.z,
    yaw: 0,
    pitch: 0,
    moving: 0,
    bob: 0,
    hp: 3,
    hidden: null,
    sweat: 0,
    torch: true,
    sneak: false,
    holding: false,
    wading: false,
    down: false,
    out: false,
    goal: null,
  });
