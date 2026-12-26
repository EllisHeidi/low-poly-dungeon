// The stitched man: the body of the Listener, and of a prisoner. Model by aziz, moved by the game.
import * as THREE from './three.js';
import { Puppet } from './puppet.js';
import { makeEye } from './eyes.js';

const SCALE = 0.318, // about 2.3 metres when it stands up straight
  MIDDLE = -0.491, // the model stands a little to one side
  SIDES = { L: 'Right', R: 'Left' }; // the game names sides by how you see it, the model by its own hands
const DOWN = new THREE.Vector3(0, -1, 0),
  E = new THREE.Euler(0, 0, 0, 'YXZ'),
  Q = new THREE.Quaternion(),
  D = new THREE.Vector3();
const bend = (x, y = 0, z = 0) => Q.setFromEuler(E.set(x, y, z));

export class Stitched extends Puppet {
  constructor(file) {
    super(file, { scale: SCALE, names: (n) => n.replace(/^mixamorig/, '').replace(/_\d+$/, '') });
    this.body.position.x = -MIDDLE * SCALE;
    const to = (a, b) => this.rest(b).pos.clone().sub(this.rest(a).pos);
    this.was = {};
    for (const s of ['Left', 'Right']) {
      this.was[s + 'Arm'] = to(s + 'Arm', s + 'ForeArm');
      this.was[s + 'ForeArm'] = to(s + 'ForeArm', s + 'Hand');
      this.was[s + 'UpLeg'] = to(s + 'UpLeg', s + 'Leg');
      this.was[s + 'Leg'] = to(s + 'Leg', s + 'Foot');
    }
    this.eyes = [-0.152, 0.152].map((x) => makeEye(this.hang('Head', MIDDLE + x, 6.84, 0.735), 0, 0, 0, x * 1.2, 0, 0.62));
  }
  /* lean: how far it bends forwards. sway, twist: of the chest. head: a turn in the space of the body.
     limb(name): how an arm or leg is turned, 0 = hanging straight down. claw: 0 = loose hands, 1 = fingers spread */
  pose({ lean, sway = 0, twist = 0, neck = 0.4, head, limb, heel = () => 0, claw = 0 }) {
    this.turn('Hips', bend(lean * 0.25, twist * -0.4, sway * 0.3));
    this.turn('Spine', bend(lean * 0.55, twist * 0.2, sway * 0.6));
    this.turn('Spine1', bend(lean * 0.85, twist * 0.7, sway));
    this.turn('Spine2', bend(lean, twist, sway));
    this.turn('Neck', bend(lean * neck, twist * 0.5, sway * 0.5));
    this.turn('Head', head);
    for (const k in SIDES) {
      const s = SIDES[k],
        out = k === 'L' ? -1 : 1;
      for (const [bone, joint] of [
        ['Arm', 'arm'],
        ['ForeArm', 'fore'],
        ['UpLeg', 'leg'],
        ['Leg', 'shin'],
      ])
        this.aim(s + bone, this.was[s + bone], D.copy(DOWN).applyQuaternion(limb(joint + k)));
      this.turn(s + 'Foot', bend(heel(k), out * 0.12, 0));
      this.turn(s + 'ToeBase', bend(Math.min(0, heel(k)) * 0.5, out * 0.12, 0));
      for (const f of ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'])
        for (const n of [1, 2, 3]) {
          const b = this.bones[`${s}Hand${f}${n}`];
          b.userData.loose ??= b.quaternion.clone();
          // straight joints and bent tips make a claw
          b.quaternion.copy(b.userData.loose).multiply(bend((n === 1 ? -0.55 : 0.35) * claw, 0, 0));
        }
    }
    // stand on the lowest foot
    let low = 9;
    for (const s of ['Left', 'Right'])
      low = Math.min(low, this.at(s + 'Foot', D).y - 0.4, this.at(s + 'ToeBase', D).y - 0.02, this.at(s + 'Toe_End', D).y - 0.02);
    this.body.position.y = -low * SCALE;
  }
}
