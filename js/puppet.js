// Creatures made by other people (see CREDITS.md). They came without walking or attacking, so the game moves their bones itself.
import * as THREE from './three.js';
import { GLTFLoader } from './lib/gltf/GLTFLoader.js';
import { clone } from './lib/gltf/SkeletonUtils.js';
import { REAL, waitFor } from './look.js';

// Its pictures are opened as ordinary images, which also works on pages that block the loader's usual way
const loader = new GLTFLoader().register((file) => {
  file.textureLoader = new THREE.TextureLoader();
  return { name: 'ordinary-pictures' };
});
const files = {};
export function model(name) {
  if (!files[name]) {
    files[name] = loader.loadAsync(`models/${name}.glb`).then((file) => {
      file.scene.traverse((o) => {
        if (!o.isMesh) return;
        o.castShadow = o.receiveShadow = true;
        for (const t of [o.material.map, o.material.normalMap]) if (t) t.anisotropy = REAL ? 8 : 2;
      });
      return file;
    });
    waitFor(files[name]);
  }
  return files[name];
}

const v = () => new THREE.Vector3(),
  q = () => new THREE.Quaternion();
const a1 = v(),
  a2 = v(),
  a3 = v(),
  q1 = q(),
  q2 = q(),
  m1 = new THREE.Matrix4(),
  m2 = new THREE.Matrix4();
// the turn that has `ahead` as its z axis and `up` as close as possible to its y axis
const frame = (ahead, up, out) => {
  const z = a1.copy(ahead).normalize(),
    x = a2.crossVectors(up, z).normalize(),
    y = a3.crossVectors(z, x);
  return out.setFromRotationMatrix(m1.makeBasis(x, y, z));
};

/* A body on strings. Every place and direction is in the model's own space, in its own units.
   `rest` is how it stood when it was made: all turns are measured from there. */
export class Puppet {
  constructor(file, { scale, turn = 0, names = (n) => n }) {
    this.root = new THREE.Group();
    this.body = clone(file.scene);
    this.root.add(this.body);
    this.body.scale.setScalar(scale);
    this.body.rotation.y = turn;
    this.scale = scale;
    this.bones = {};
    this.meshes = [];
    this.body.updateMatrixWorld(true);
    const home = this.body.matrixWorld.clone().invert();
    this.body.traverse((o) => {
      if (o.isMesh) {
        this.meshes.push(o);
        o.material = o.material.clone();
      }
      if (!o.isBone) return;
      o.userData.rest = { pos: v().setFromMatrixPosition(m2.multiplyMatrices(home, o.matrixWorld)), turn: this.now(o, q()) };
      this.mirrored = m2.determinant() < 0; // some models are drawn as their own mirror image, and turn the other way
      this.bones[names(o.name)] = o;
    });
    for (const m of this.meshes) {
      // it moves far from where it was made, so it gets a roomy circle to decide whether you can see it
      m.geometry.computeBoundingSphere();
      m.boundingSphere = m.geometry.boundingSphere.clone();
      m.boundingSphere.radius *= 1.6;
    }
  }
  // a turn as you see it, or as a mirrored model has to make it. The same sum works both ways
  flip(by) {
    return this.mirrored ? by.set(by.x, -by.y, -by.z, by.w) : by;
  }
  // how a bone is turned now, all its parents counted
  now(bone, out) {
    out.identity();
    for (let o = bone; o && o !== this.body; o = o.parent) out.premultiply(o.quaternion);
    return out;
  }
  // how far a bone has turned from its rest
  turned(name) {
    return this.flip(this.now(this.bones[name], q()).multiply(q1.copy(this.rest(name).turn).invert()));
  }
  // where a bone is now
  at(name, out = v()) {
    out.set(0, 0, 0);
    for (let o = this.bones[name]; o && o !== this.body; o = o.parent)
      out.multiply(o.scale).applyQuaternion(o.quaternion).add(o.position);
    return out;
  }
  rest(name) {
    return this.bones[name].userData.rest;
  }
  // turn a bone away from its rest by `by`, whatever its parents do
  turn(name, by) {
    const bone = this.bones[name],
      want = this.flip(q1.copy(by)).multiply(bone.userData.rest.turn);
    bone.quaternion.copy(this.now(bone.parent, q2).invert().multiply(want));
  }
  // point a bone along a direction. `was`: which way it pointed at rest
  aim(name, was, to, twist) {
    const by = new THREE.Quaternion().setFromUnitVectors(a1.copy(was).normalize(), a2.copy(to).normalize());
    if (twist) by.multiply(twist);
    this.turn(name, by);
    return by;
  }
  // the same with a second direction, so that it cannot roll
  face(name, wasAhead, wasUp, ahead, up) {
    const by = frame(ahead, up, new THREE.Quaternion());
    by.multiply(frame(wasAhead, wasUp, new THREE.Quaternion()).invert());
    this.turn(name, by);
    return by;
  }
  // put a bone in a place
  put(name, to) {
    const bone = this.bones[name],
      chain = [];
    for (let o = bone.parent; o && o !== this.body; o = o.parent) chain.push(o);
    const p = bone.position.copy(to);
    for (const o of chain.reverse()) p.sub(o.position).applyQuaternion(q1.copy(o.quaternion).invert()).divide(o.scale);
  }
  // something in metres that moves with a bone, such as an eye. x, y, z: where it is at rest, in the model's units
  hang(name, x, y, z) {
    const bone = this.bones[name],
      { pos, turn } = bone.userData.rest,
      g = new THREE.Group(),
      back = turn.clone().invert();
    const flip = this.mirrored ? -1 : 1;
    g.position.set((x - pos.x) * flip, y - pos.y, z - pos.z).applyQuaternion(back);
    g.quaternion.copy(back).multiply(this.flip(q().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -this.body.rotation.y)));
    g.scale.set(flip, 1, 1).divideScalar(this.scale);
    bone.add(g);
    return g;
  }
}
// Two bones and a joint, like an arm: where the elbow must be so that the hand reaches `to`. `pole`: which way the elbow points
export function elbow(from, to, upper, lower, pole, out = v()) {
  const way = a1.subVectors(to, from),
    far = Math.min(way.length(), (upper + lower) * 0.995),
    k = (upper * upper - lower * lower + far * far) / (2 * far),
    side = a2.copy(pole);
  way.normalize();
  side.addScaledVector(way, -side.dot(way)).normalize();
  return out
    .copy(from)
    .addScaledVector(way, k)
    .addScaledVector(side, Math.sqrt(Math.max(0, upper * upper - k * k)));
}
