// Everything the player can do with a key press, plus the lockpicking.
import * as THREE from './three.js';
import { $, clamp, angDiff, calm, touchy } from './util.js';
import { TUNE } from './config.js';
import { G, P, M, keys } from './state.js';
import { F, share, huntsMe, forBoth, captionForBoth } from './team.js';
import { I, cell, tall } from './map.js';
import { scene, cam, V } from './world.js';
import { slipped } from './lockview.js';
import { chests, cabinets, notes, gate, gateBox, gateObj, entry } from './objects.js';
import { doors, openDoor, shutDoor, unlock, barHere } from './doors.js';
import { sfx as mySfx, caption as myCaption } from './sound.js';
import { toast, showGoal, showNote } from './hud.js';
import { makeNoise, wake } from './monster.js';
import { lightsOut } from './scares.js';
import { behindTheDoor } from './haunt.js';
import { director } from './dread.js';

const sfx = forBoth(mySfx),
  caption = captionForBoth(myCaption);

export function nearest() {
  if (P.down) return { type: 'call' };
  if (P.hidden) return { type: 'out' };
  let best = null,
    closest = 2.1;
  const fx = -Math.sin(P.yaw),
    fz = -Math.cos(P.yaw);
  for (const t of [...chests, ...cabinets, ...notes, gate, entry, ...doors, ...(F.down ? [F] : [])]) {
    if ((t.type === 'chest' || t.type === 'gate') && t.state !== 'locked') continue;
    const dx = t.x - P.x,
      dz = t.z - P.z,
      d = Math.hypot(dx, dz) + (t.type === 'note' ? 0.25 : 0);
    if (d < closest && (dx * fx + dz * fz) / d > 0.55) {
      closest = d;
      best = t;
    }
  }
  return best;
}
export function use() {
  if (G.mode !== 'play') return;
  if (G.lock) return setPin();
  if (G.note) return showNote(null);
  if (P.hidden) return leaveHide();
  const t = nearest();
  if (!t) return;
  if (t.type === 'call') callOut();
  else if (t.type === 'friend') P.help = P.help || 0.01;
  else if (t.type === 'chest') openLock(t);
  else if (t.type === 'hide') hide(t);
  else if (t.type === 'door') useDoor(t);
  else if (t.type === 'entry') {
    sfx.chains(entry);
    toast('No keyhole on this side. He knows how you work');
  } else if (t.type === 'note') {
    t.read = true;
    share('note', t.i);
    if (notes.every((n) => n.read)) toast('That was the last note. Now you remember all of it', 5);
    sfx.paper();
    showNote(t);
  } else if (!P.key) {
    sfx.chains(gate);
    makeNoise(gate.x, gate.z, 8);
    toast('Locked. The key is in one of the chests');
  } else {
    gate.state = 'opening';
    share('gate');
    wake();
    sfx.gate({ x: gate.x, y: 1.5, z: gate.z });
    caption('The gate screams open', gate, true);
    makeNoise(gate.x, gate.z, TUNE.noiseGate);
    toast('The gate is opening. It heard that!', 4);
    showGoal();
  }
}

/* Doors. Sneaking opens them slowly, and almost without a sound */
function useDoor(d) {
  const [soft, loud] = TUNE.noiseDoor,
    p = { x: d.x, y: 1.2, z: d.z };
  if (d.lock === 'locked') return openLock(d);
  if (d.lock === 'barred') {
    if (!barHere(d, P)) {
      sfx.rattle(p);
      makeNoise(d.x, d.z, 7);
      d.jammed = 0.3;
      return toast('Barred from the other side. There must be a way round');
    }
    sfx.unbar(p);
    caption('A wooden bar falls', d);
    makeNoise(d.x, d.z, TUNE.noiseBar);
    unlock(d);
    return toast('The shortcut is open', 2);
  }
  const pace = P.sneak ? 0.9 : 2.8;
  if (d.open ? !shutDoor(d, pace, P, M) : openDoor(d, P, pace)) return toast('Something is in the way', 1.2);
  if (d.open && behindTheDoor(d, director.tension)) return makeNoise(d.x, d.z, loud);
  d.open ? sfx.doorOpen(p, P.sneak) : sfx.doorShut(p, P.sneak);
  makeNoise(d.x, d.z, P.sneak ? soft : loud);
}

/* You are down, or your friend is */
let called = 0;
function callOut() {
  if (G.time < called && G.time > called - 3) return;
  called = G.time + 2.5;
  const p = { x: P.x, y: 0.4, z: P.z };
  sfx.gasp(p);
  caption('A call for help', p, true);
  makeNoise(P.x, P.z, TUNE.noiseGasp);
}
export function helpTick(dt) {
  if (!P.help) return;
  if (!F.down || P.down || P.moving > 0.6 || Math.hypot(F.x - P.x, F.z - P.z) > 2.4) {
    P.help = 0;
    return;
  }
  if ((P.help += dt) < TUNE.helpSeconds) return;
  P.help = 0;
  F.down = false;
  F.hp = 1;
  if (P.bandages) {
    P.bandages--;
    F.hp = 2;
  }
  share('up', F.hp);
  sfx.cloth({ x: F.x, y: 0.5, z: F.z });
  makeNoise(P.x, P.z, 5);
  toast('Your friend is back on their feet', 2.5);
  showGoal();
}

/* Hiding */
function hide(t) {
  if (F.on && F.hidden === t) return toast('Your friend is in there', 1.5);
  const saw = huntsMe() && M.state === 'chase' && M.lost < 0.7;
  if (huntsMe()) M.knowsHide = saw;
  P.hidden = t;
  if (P.torch) sfx.douse(); // the hiss gives you away a little
  const hiss = P.torch ? 4 : 0;
  P.torch = false;
  P.torchAct = null;
  P.x = t.x;
  P.z = t.z;
  P.yaw = t.face + Math.PI;
  P.pitch = 0;
  P.sneak = false;
  $('slats').hidden = false;
  sfx.door();
  makeNoise(t.x, t.z, 3.5 + hiss);
  toast(saw ? 'It saw you get in!' : 'Hidden. If it comes close, hold your breath', 2.6);
}
export function leaveHide(forced) {
  const t = P.hidden;
  P.x = t.x + Math.sin(t.face) * 0.95;
  P.z = t.z + Math.cos(t.face) * 0.95;
  P.hidden = null;
  P.holding = false;
  $('slats').hidden = true;
  if (!forced) {
    sfx.door();
    makeNoise(P.x, P.z, 4);
    if (P.fuel > 0) toast(touchy ? 'Tap Torch to light your torch' : 'F lights your torch', 1.8);
  }
}

/* Torch, bandages and stones */
// Both take a moment, and both can be heard
export function toggleTorch() {
  if (P.hidden || P.down || G.mode !== 'play' || P.torchAct) return;
  if (!P.torch && P.fuel <= 0) return toast('Your torch is empty. Look for oil');
  if (G.scare && !P.torch) {
    sfx.light();
    return toast('It will not light', 1.2);
  }
  P.torchAct = { lighting: !P.torch, t: 0, done: 0 };
}
export function torchTick(dt) {
  const a = P.torchAct;
  if (!a) return;
  a.t += dt;
  const cue = (n, at) => a.done === n && a.t >= at && ++a.done;
  if (a.lighting) {
    if (P.moving > 3 || G.scare || P.hidden) {
      P.torchAct = null;
      if (!P.hidden) toast('The match went out. Stand still or walk', 1.6);
      return;
    }
    if (cue(0, 0.25) || cue(1, 0.95)) {
      sfx.light();
      makeNoise(P.x, P.z, TUNE.noiseTorch[1]);
    }
    if (a.t >= TUNE.torchLight) {
      P.torch = true;
      sfx.whoomp();
      P.torchAct = null;
    }
  } else {
    if (cue(0, 0.3)) {
      sfx.douse();
      caption('Your torch hisses', null, true);
      makeNoise(P.x, P.z, TUNE.noiseTorch[0]);
    }
    if (a.t >= TUNE.torchOut * 0.6) P.torch = false;
    if (a.t >= TUNE.torchOut) P.torchAct = null;
  }
}
export function heal() {
  if (G.mode !== 'play' || P.down) return;
  if (!P.bandages) return toast('You have no bandages', 1.5);
  if (P.hp >= 3) return toast('You are not hurt', 1.5);
  P.bandages--;
  P.hp++;
  sfx.cloth();
  toast('You feel better', 1.5);
}
const stoneShape = new THREE.IcosahedronGeometry(0.07, 0),
  stoneLook = new THREE.MeshLambertMaterial({ color: 0x9a96a6 });
// `theirs` is an id your friend gave it. Their stone makes its noise in their game, so here it is silent
export function addStone(p, v, id, theirs) {
  const m = new THREE.Mesh(stoneShape, stoneLook);
  m.position.copy(p);
  scene.add(m);
  G.stones.push({ m, v, id, theirs, age: 0, hits: 0 });
}
export function removeStone(id) {
  const s = G.stones.find((k) => k.id === id);
  if (!s) return;
  scene.remove(s.m);
  G.stones.splice(G.stones.indexOf(s), 1);
}
export function throwStone() {
  if (G.mode !== 'play' || G.lock || P.hidden || P.down) return;
  if (!P.stones) return toast('You have no stones', 1.5);
  P.stones--;
  const v = cam
      .getWorldDirection(V())
      .multiplyScalar(11)
      .add(V(0, 2, 0)),
    id = Math.random();
  addStone(cam.position, v, id);
  share('stone', cam.position.toArray(), v.toArray(), id);
  sfx.throw();
}
export function stonesTick(dt) {
  for (const s of [...G.stones]) {
    s.age += dt;
    const p = s.m.position;
    if (!s.rest) {
      s.v.y -= 13 * dt;
      s.m.rotation.x += dt * 9;
      for (const a of ['x', 'z']) {
        const old = p[a];
        p[a] += s.v[a] * dt;
        if (
          tall[I(cell(p.x), cell(p.z))] ||
          (!gateBox.off && Math.abs(p.z - gateBox.z) < 0.15 && cell(p.x) === cell(gateBox.x))
        ) {
          p[a] = old;
          s.v[a] *= -0.3;
          land(s);
        }
      }
      p.y += s.v.y * dt;
      if (p.y > 2.9 && s.v.y > 0) s.v.y = 0;
      if (p.y < 0.07) {
        p.y = 0.07;
        land(s);
        if (Math.abs(s.v.y) < 1.5) s.rest = true;
        s.v.y *= -0.3;
        s.v.x *= 0.5;
        s.v.z *= 0.5;
      }
    }
    if (s.rest && s.age > 1 && Math.hypot(p.x - P.x, p.z - P.z) < 0.8 && !P.hidden && !P.down) {
      if (s.id) share('took', s.id);
      scene.remove(s.m);
      G.stones.splice(G.stones.indexOf(s), 1);
      P.stones++;
      toast('Picked up a stone', 1.2);
    }
  }
}
function land(s) {
  if (s.hits++ || s.theirs) return;
  const p = s.m.position,
    mine = G.noise;
  sfx.stone({ x: p.x, y: p.y, z: p.z });
  caption('Stone clatters', p);
  makeNoise(p.x, p.z, s.soft ? TUNE.noiseFall : TUNE.noiseStone);
  G.noise = mine;
}

/* Lockpicking: turn the pick, listen for the bright click, set the pin */
const width = (c) => TUNE.pinWidth[c.pins] * (c.easy ? 1.6 : 1);
function openLock(c) {
  G.lock = { c, angle: 0, notch: 0, on: false, cool: 0.25 };
  P.sneak = true;
  $('lock').hidden = false;
  drawPins();
  $('lockmsg').innerHTML =
    (c.easy ? 'Dull ticks mean keep turning. A bright click means you found it.<br>' : '') +
    (touchy
      ? 'Drag to turn the pick. Tap Use at the bright click.'
      : 'Turn the pick with the mouse. Press <b>E</b> at the bright click. <b>S</b> steps back.');
}
const drawPins = () =>
  ($('pins').innerHTML = [0, 1, 2]
    .map(
      (i) =>
        `<circle cx="${-22 + i * 22}" cy="58" r="7" fill="${i < G.lock.c.pins ? '#ff9d45' : '#15141a'}" stroke="#6b6873" stroke-width="2"/>`,
    )
    .join(''));
export function closeLock() {
  G.lock = null;
  $('lock').hidden = true;
}
export function turnPick(d) {
  if (G.lock) G.lock.angle = clamp(G.lock.angle + d, -85, 85);
}
export function lockTick(dt) {
  const L = G.lock,
    c = L.c;
  L.cool -= dt;
  turnPick(((keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0)) * 38 * dt);
  if (keys.KeyS || keys.ArrowDown) return closeLock();
  const off = Math.abs(L.angle - c.sweet[c.pins]),
    w = width(c),
    on = off < w,
    notch = Math.round(L.angle / 9);
  if (on && !L.on) {
    sfx.click();
    caption('Bright click', null, true);
  } else if (notch !== L.notch && !on) sfx.tick();
  L.notch = notch;
  L.on = on;
  const strong = $('caps').checked || c.easy ? 0.65 : 0.28;
  L.glow = on ? strong : clamp(1 - (off - w) / 14, 0, 1) * strong * 0.3;
  $('glow').setAttribute('opacity', L.glow);
  $('pick').setAttribute('transform', `rotate(${L.angle + (on && !calm ? Math.sin(performance.now() / 28) * 0.9 : 0)})`);
  P.yaw += angDiff(Math.atan2(-(c.x - P.x), -(c.z - P.z)), P.yaw) * Math.min(1, dt * 6);
  P.pitch += (-0.5 - P.pitch) * Math.min(1, dt * 6);
}
export function setPin() {
  const L = G.lock;
  if (!L || L.cool > 0) return;
  const c = L.c;
  L.cool = 0.35;
  if (Math.abs(L.angle - c.sweet[c.pins]) < width(c)) {
    c.pins++;
    L.on = false;
    sfx.pin();
    drawPins();
    if (c.pins === 3 && c.type === 'door') {
      closeLock();
      unlock(c);
      sfx.click();
      makeNoise(c.x, c.z, 5);
      toast('The lock is open', 1.8);
    } else if (c.pins === 3) {
      openChest(c);
      share('chest', chests.indexOf(c));
      closeLock();
      sfx.creak({ x: c.x, y: 0.5, z: c.z });
      caption('The lid creaks loudly', null, true);
      makeNoise(c.x, c.z, TUNE.noiseChest);
    }
  } else {
    sfx.scrape();
    slipped();
    caption('The pick scrapes loudly', null, true);
    G.shake = calm ? 0 : 0.02;
    makeNoise(c.x, c.z, TUNE.noiseScrape);
    if (c.easy) toast('Too early. Wait for the bright click', 2);
  }
}
export function openChest(c, theirs = false) {
  Object.assign(c, { state: 'opening', theirs });
  c.padlock.visible = false;
  if (theirs && G.lock?.c === c) closeLock();
}
export function chestTick(c, dt) {
  if (c.state !== 'opening') return;
  c.t += dt;
  const k = clamp(c.t / 1.6, 0, 1);
  c.lid.rotation.x = -1.9 * k * k * (3 - 2 * k);
  c.shine.visible = k > 0.3 && k < 1;
  c.shine.rotation.y += dt * 3;
  c.shine.position.y = 0.56 + k * 0.2;
  if (k < 1) return;
  c.state = 'open';
  P.opened++;
  if (c.easy) G.wakeIn = 4.5;
  const l = c.loot,
    got = [];
  if (l.key) G.finder = c.theirs ? F : P;
  if (c.theirs) {
    // the one who picks the lock keeps what is inside. The key counts for both of you
    if (l.key) {
      P.key = true;
      sfx.key();
      toast('Your friend found the gate key!', 4);
      lightsOut();
    }
    return showGoal();
  }
  if (l.key) {
    P.key = true;
    got.push('the gate key');
  }
  if (l.oil) {
    P.fuel = Math.min(1, P.fuel + TUNE.oilSeconds / TUNE.torchSeconds);
    got.push('lamp oil');
  }
  if (l.bandages) {
    P.bandages += l.bandages;
    got.push('a bandage');
  }
  if (l.stones) {
    P.stones += l.stones;
    got.push(l.stones > 1 ? l.stones + ' stones' : 'a stone');
  }
  l.key ? sfx.key() : sfx.loot();
  toast(`You found ${got.join(' and ')}${l.key ? '!' : ''}`, 4);
  showGoal();
  if (l.key) lightsOut();
}
export function gateTick(dt) {
  if (gate.state !== 'opening') return;
  gate.t += dt;
  gateObj.lock.visible = false;
  gateObj.position.y = clamp(gate.t / 4, 0, 1) * 2.7;
  if (gate.t >= 4) {
    gate.state = 'open';
    gateBox.off = true;
  }
}
