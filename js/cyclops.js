// The one-eyed crawler: a model by DM-913, moved by the game. It pulls itself along on its hands and drags its legs.
import * as THREE from './three.js';
import { Puppet, elbow } from './puppet.js';
import { makeEye } from './eyes.js';
import { clamp } from './util.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z),
  E = new THREE.Euler(0, 0, 0, 'YXZ'),
  bend = (x, y = 0, z = 0) => new THREE.Quaternion().setFromEuler(E.set(x, y, z));
const FACE = V(-0.92, -0.1, -0.38), // where its eye looks in the model
  UP = V(-0.08, 1, 0);
const EYE = [-15.65, 30.8, -23.65];
const FINGERS = ['Thumb', 'IndexFinger', 'MFinger', 'RingFinger', 'Pinky'];
const mix = (a, b, k) => a + (b - a) * k;

export class Cyclops extends Puppet {
  // turned round, because the model looks backwards
  constructor(file, scale = 0.03) {
    super(file, { scale, turn: Math.PI, names: (n) => n.replace(/_\d+$/, '') });
    const p = (n) => this.rest(n).pos,
      len = (a, b) => p(a).distanceTo(p(b));
    this.size = {};
    for (const s of ['L', 'R'])
      this.size[s] = {
        upper: len('UpperArm' + s, 'Elbow' + s),
        lower: len('Elbow' + s, 'Hand' + s),
        thigh: len('Thigh' + s, 'Knee' + s),
        shin: len('Knee' + s, 'Foot' + s),
      };
    this.eye = makeEye(this.hang('Head', ...EYE), 0, 0, 0, 0, 0, 0.8);
    this.eye.eye.quaternion.setFromUnitVectors(V(0, 0, 1), V(-FACE.x, FACE.y, -FACE.z).normalize()); // seen from in front, x and z are the other way round
    // the flat hand it stands on, seen from the wrist. The other hand gets the same shape in a mirror
    this.palm = {};
    for (const f of FINGERS)
      for (let n = 1; n <= 3; n++)
        this.palm[f + n] =
          this.bones[f + n + 'R'] &&
          p(f + n + 'R')
            .clone()
            .sub(p('HandR'));
  }
  limb([a, b], from, to, upper, lower, pole) {
    // a: the first bone, b: the joint at its end
    const mid = elbow(from, to, upper, lower, pole);
    this.aim(a, this.rest(b).pos.clone().sub(this.rest(a).pos), mid.clone().sub(from));
    return mid;
  }
  /* gait: how far it has crawled. go: 0 = still, 1 = fast. leap: 0 = on the floor, 1 = in the air with its arms out.
     tilt, look: of its head. up: raises its chest, to listen or to scream */
  crawl({ gait, go, t, leap = 0, tilt = 0, look = 0, up = 0, breath = 0 }) {
    const sway = Math.sin(gait),
      air = leap,
      lean = -0.72 + up * 0.3 + air * 0.12 + Math.sin(t * 2.2) * 0.02 + breath;
    const drop = 5.2 + Math.abs(Math.sin(gait)) * 1.2 * go + air * 23;
    // the back: low at the hips and higher at the shoulders, swinging from side to side
    this.put('Pelvis', V(sway * 1.4 * go, drop, 9));
    this.turn('Pelvis', bend(lean, sway * 0.16 * go, sway * 0.1 * go));
    this.turn('Chest', bend(lean + 0.12, -sway * 0.24 * go, 0.12 - sway * 0.16 * go));
    // a long neck that carries the head forwards
    const chest = this.turned('Chest');
    const ahead = V(-look * 0.5, 0.25 + up * 0.5 - air * 0.1, -1).normalize(),
      p = (n) => this.rest(n).pos;
    let end;
    for (let n = 1; n <= 4; n++) {
      const name = `Neck${n}001`,
        next = n < 4 ? p(`Neck${n + 1}001`) : p('Head'),
        was = next.clone().sub(p(name)),
        dir = was
          .clone()
          .normalize()
          .applyQuaternion(chest)
          .lerp(ahead, [0.35, 0.7, 0.95, 1][n - 1])
          .normalize();
      this.aim(name, was, dir);
      if (n === 4) end = this.at(name).addScaledVector(dir, was.length());
    }
    this.put('Head_IK', end);
    this.face(
      'Head_IK',
      FACE,
      UP,
      V(-Math.sin(look), -0.08 + up * 0.35 + air * 0.55 + (1 - air) * go * 0.12, -Math.cos(look)),
      V(Math.sin(tilt), Math.cos(tilt), 0),
    );
    for (const s of ['L', 'R']) {
      const x = s === 'R' ? 1 : -1,
        turn = gait + (x > 0 ? 0 : Math.PI),
        c = this.size[s];
      // one hand holds the floor and pulls while the other reaches forward
      const from = this.at('UpperArm' + s),
        phase = ((turn / (Math.PI * 2)) % 1) * 2, // 0 to 1: pulling. 1 to 2: reaching
        pull = phase < 1,
        k = pull ? phase : phase - 1,
        z = pull ? mix(-31, -6, k) : mix(-6, -31, k * k * (3 - 2 * k)),
        lift = pull ? 0 : Math.sin(k * Math.PI) * 6;
      const still = clamp(1 - go * 4, 0, 1),
        hand = V(x * (13 + (pull ? 0 : Math.sin(k * Math.PI) * 3)), 0.95 + lift * (1 - still), mix(z, x > 0 ? -24 : -17, still));
      hand.lerp(V(x * 8, from.y + 1 + Math.sin(t * 31 + x) * 0.6, from.z - 26), air);
      const far = hand.clone().sub(from);
      if (far.length() > c.upper + c.lower - 0.3) hand.copy(from).addScaledVector(far, (c.upper + c.lower - 0.3) / far.length());
      const mid = this.limb(['UpperArm' + s, 'Elbow' + s], from, hand, c.upper, c.lower, V(x, 0.9 - air, 0.35));
      this.follow('ArmTwist1' + s, 'UpperArm' + s);
      this.aim(
        'ForeArm' + s,
        p('Hand' + s)
          .clone()
          .sub(p('ForeArm' + s)),
        hand.clone().sub(mid),
      );
      this.put('HandIK' + s, hand);
      this.spread(s, x, (pull ? 0 : lift * 0.07) * (1 - still) * (1 - air), air, t);
      // the legs lie behind it. They push a little in turn
      const hip = this.at('Thigh' + s),
        push = Math.sin(turn + 2.4) * go,
        foot = V(x * 7 + sway * go, 1.6 + air * (drop - 6), hip.z + 21 + push * 5);
      const knee = this.limb(['Thigh' + s, 'Knee' + s], hip, foot, c.thigh, c.shin, V(x, 0.55, 0));
      this.follow('LegTwist1' + s, 'Thigh' + s);
      this.aim(
        'Shin' + s,
        p('Foot' + s)
          .clone()
          .sub(p('Shin' + s)),
        foot.clone().sub(knee),
      );
      this.put('LegIK' + s, foot);
      this.turn('LegIK' + s, bend(-1.95 - push * 0.2, 0, x * -0.25));
    }
  }
  // while its own animation moves the rest, its eye keeps looking at you
  watch(look, tilt) {
    this.face('Head_IK', FACE, UP, V(Math.sin(look), 0.05, -Math.cos(look)), V(Math.sin(tilt), Math.cos(tilt), 0));
  }
  // bones that carry the skin between two joints
  follow(name, other) {
    if (this.bones[name]) this.turn(name, this.turned(other));
  }
  // the hand on the floor, or stretched out with bent claws
  spread(s, x, droop, reach, t) {
    const p = (n) => this.rest(n).pos,
      by = bend(droop * -1.2 + reach * 1.1, x * 0.12, 0),
      flat = (d) => {
        if (x < 0) d.x *= -1;
        return d.applyQuaternion(by);
      };
    const wrist = p('Hand' + s),
      mid = p('MFinger1' + s)
        .clone()
        .sub(wrist),
      side = p('Pinky1' + s)
        .clone()
        .sub(p('IndexFinger1' + s))
        .multiplyScalar(-x),
      ahead = flat(this.palm.MFinger1.clone()),
      across = flat(p('Pinky1R').clone().sub(p('IndexFinger1R'))).multiplyScalar(-x);
    // `side` and `across` run from the little finger to the first one, and the back of the hand is at right angles to both
    this.face('HandIK' + s, mid, mid.clone().cross(side), ahead, ahead.clone().cross(across));
    for (const f of FINGERS)
      for (let n = 1; n < 3; n++) {
        const name = f + n + s,
          next = f + (n + 1) + s;
        if (!this.bones[name] || !this.bones[next]) continue;
        const to = flat(
          p(f + (n + 1) + 'R')
            .clone()
            .sub(p(f + n + 'R')),
        );
        to.y += (n === 2 ? 0.2 : -0.6) * droop - reach * (n - 1) * 1.4 + reach * Math.sin(t * 9 + n) * 0.2;
        this.aim(name, p(next).clone().sub(p(name)), to);
      }
  }
}
