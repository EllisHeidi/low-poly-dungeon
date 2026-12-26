// Chests, doors, torches, skulls and the hand that holds your torch, from models made by other people (see CREDITS.md).
// Each function gets something the game built itself, and puts the model in its place once it has arrived.
// If a model never arrives, or with the low-poly look, everything stays as the game built it.
import * as THREE from './three.js';
import { POLY } from './look.js';
import { model } from './puppet.js';

// Iron is black where it has nothing to mirror, so it counts as only a little metal
const calm = new Map();
const plain = (mat) => {
  if (!calm.has(mat)) calm.set(mat, Object.assign(mat.clone(), { metalness: 0.3, roughness: 0.75, metalnessMap: null }));
  return calm.get(mat);
};
const part = (file, name) => {
  const m = file.scene.getObjectByName(name).clone();
  m.material = plain(m.material);
  return m;
};
// `ready` gets the model. `other` builds what stands there without it
export const place = (name, ready, other = () => {}) => (POLY ? other() : model(name).then(ready).catch(other));

export const dressChest = ({ o, lid, padlock }) =>
  place('chest', (file) => {
    const k = 0.27,
      put = (parent, names) => {
        parent.children.filter((c) => c.isMesh && c.name !== 'shine').forEach((c) => parent.remove(c));
        for (const n of names) {
          const m = part(file, n);
          m.scale.setScalar(k);
          m.position.set(-parent.position.x, -parent.position.y, -parent.position.z);
          if (parent === o) m.position.set(0, 0, 0);
          parent.add(m);
        }
      };
    lid.position.set(0, 1.06 * k, -1.1 * k);
    padlock.position.set(0, 0.6 * k, 1.09 * k);
    put(o, ['Metal_case_lp']);
    put(lid, ['Metal_case_lp001', 'Hinge_03', 'Plate']);
    put(padlock, ['Torus002', 'Cube']);
    smallPadlock(padlock, [1], 0.72, 0.03);
    // the dark inside, seen when the lid is up
    const dark = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.46), new THREE.MeshBasicMaterial({ color: 0x050302 }));
    dark.rotation.x = -Math.PI / 2;
    dark.position.set(0, 0.86 * k, 0.01);
    o.add(dark);
    // and the boards on the inside of the lid
    const lining = new THREE.Mesh(
      new THREE.PlaneGeometry(3.8 * k, 2 * k),
      new THREE.MeshLambertMaterial({ color: 0x120d09, side: THREE.DoubleSide }),
    );
    lining.rotation.x = -Math.PI / 2;
    lining.position.set(0, 0.12 * k, 1.05 * k);
    lid.add(lining);
  });

// The one in the ritual chamber is richer than the others
export const dressGold = ({ o, lid, padlock }) =>
  place('gold', (file) => {
    const k = 0.98,
      seam = 0.646 * k,
      back = -0.36 * k,
      put = (parent, name, y, z) => {
        parent.children.filter((c) => c.isMesh && c.name !== 'shine').forEach((c) => parent.remove(c));
        const m = part(file, name);
        m.scale.setScalar(k);
        m.position.set(0, 0.478 * k - y, -z);
        parent.add(m);
      };
    padlock.clear(); // its lock is part of the chest
    lid.position.set(0, seam, back);
    put(o, 'body', 0, 0);
    put(lid, 'lid', seam, back);
    const inside = new THREE.MeshLambertMaterial({ color: 0x120d09, side: THREE.DoubleSide }),
      floor = new THREE.Mesh(new THREE.PlaneGeometry(0.9 * k, 0.66 * k), new THREE.MeshBasicMaterial({ color: 0x050302 })),
      lining = new THREE.Mesh(new THREE.PlaneGeometry(0.9 * k, 0.66 * k), inside);
    floor.rotation.x = lining.rotation.x = -Math.PI / 2;
    floor.position.set(0, seam - 0.08, 0);
    lining.position.set(0, 0.03, -back);
    o.add(floor);
    lid.add(lining);
  });

export const dressDoor = (leaf, extras) =>
  place('door', (file) => {
    leaf.children.filter((c) => !extras.includes(c)).forEach((c) => leaf.remove(c));
    const m = part(file, 'Door');
    m.material.color.setHex(0xa39282);
    m.scale.set(17.1, 21.8, 15);
    m.position.set(0.63, 1.235, 0);
    leaf.add(m);
  });

// The old iron padlock on a locked door, once on each side
export const dressPadlock = (padlock) => smallPadlock(padlock, [-1, 1], 0.95, 0.1);
const smallPadlock = (padlock, sides, size, out) =>
  place('padlock-small', (file) => {
    padlock.clear();
    for (const s of sides)
      for (const n of ['bow', 'body']) {
        const m = part(file, n);
        m.material.color.setRGB(1.3, 1.45, 1.6);
        m.position.z = s * out;
        m.rotation.y = s < 0 ? Math.PI : 0;
        m.scale.setScalar(size);
        padlock.add(m);
      }
  });

// The same padlock, larger and sharper: on the gates, and open on the floor in the intro. `open` = how far its bow has swung
export const hangPadlock = (parent, size, open, other) =>
  place(
    'padlock',
    (file) => {
      const body = part(file, 'body'),
        bow = part(file, 'bow'),
        hinge = new THREE.Group();
      body.material.color.setRGB(1.5, 1.9, 2.3); // colder than the bars, so that it stands out
      hinge.position.set(0.044, 0.1, 0);
      hinge.rotation.z = -open;
      bow.position.set(-0.044, -0.1, 0);
      hinge.add(bow);
      const o = new THREE.Group();
      o.add(body, hinge);
      o.scale.setScalar(size);
      parent.add(o);
    },
    other,
  );

// A torch in its iron holder. x, y, z = where the holder touches the wall, `yaw` = where it looks
export const hangTorch = (parent, x, y, z, yaw, other) =>
  place(
    'torch',
    (file) => {
      const o = new THREE.Group();
      o.add(part(file, 'torchholder'), part(file, 'torch_2'));
      o.scale.setScalar(0.0062);
      o.position.set(x, y, z);
      o.rotation.y = yaw;
      parent.add(o);
    },
    other,
  );

// All skulls are one mesh, which keeps the game fast. list: [x, y, z, turn]
export const layBones = (parent, list, other) =>
  place(
    'skull',
    (file) => {
      const m = part(file, 'retopologia__0'),
        all = new THREE.InstancedMesh(m.geometry, m.material, list.length),
        at = new THREE.Object3D();
      m.material.color.setHex(0xb9b2a4);
      m.material.roughness = 1;
      const point = new THREE.Vector3(),
        spots = m.geometry.attributes.position;
      at.scale.setScalar(0.0037);
      list.forEach(([x, y, z, turn], i) => {
        // each lies back on its head in its own way, so that you see its face from above
        const own = Math.abs(Math.sin(x * 12.9 + z * 78.2));
        at.position.set(0, 0, 0);
        at.rotation.set(-0.45 - own * 0.4, turn, ((own * 7) % 1) * 0.5 - 0.25, 'YXZ');
        at.updateMatrix();
        let low = 0;
        for (let k = 0; k < spots.count; k++) low = Math.min(low, point.fromBufferAttribute(spots, k).applyMatrix4(at.matrix).y);
        at.position.set(x, y - low - 0.004, z);
        at.updateMatrix();
        all.setMatrixAt(i, at.matrix);
      });
      all.castShadow = all.receiveShadow = true;
      parent.add(all);
    },
    other,
  );

// Many copies of one model. list: a function that sets up a THREE.Object3D for each copy. `dye` darkens it
export const strew = (parent, name, parts, list, dye, other) => {
  if (!list.length) return;
  place(
    name,
    (file) => {
      const at = new THREE.Object3D();
      at.rotation.order = 'YXZ';
      for (const n of parts) {
        const m = part(file, n),
          all = new THREE.InstancedMesh(m.geometry, m.material, list.length);
        if (dye) m.material.color.setHex(dye);
        list.forEach((set, i) => {
          at.position.set(0, 0, 0);
          at.rotation.set(0, 0, 0);
          at.scale.setScalar(1);
          set(at);
          at.updateMatrix();
          all.setMatrixAt(i, at.matrix);
        });
        all.castShadow = all.receiveShadow = true;
        parent.add(all);
      }
    },
    other,
  );
};

/* ---------- Your own hand ---------- */
// It is so close to the flame that the light of the dungeon would burn it white. So it has its own light: one flame, just above it.
// for a model without a picture of its bumps
const FLAT = new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1);
FLAT.needsUpdate = true;
export const byFlame = (from, matrix, { light, eye, shine = 1 } = {}) => {
  const color = new THREE.Color(1, 1, 1),
    m = new THREE.ShaderMaterial({
      uniforms: {
        held: { value: color },
        map: { value: from.map },
        bumps: { value: from.normalMap ?? FLAT },
        place: { value: matrix },
        flame: { value: light ?? new THREE.Vector3(-0.03, 0.2, 0.05) },
        from: { value: eye ?? new THREE.Vector3(-0.3, 0.14, 0.47) },
        gloss: { value: shine },
        skin: { value: from.name === 'skin' ? 1 : 0 },
        dye: { value: from.dye ?? new THREE.Color(1, 1, 1) },
      },
      side: from.side,
      vertexShader: `
        uniform mat4 place;
        varying vec3 at, n;
        varying vec2 on;
        void main() {
          on = uv;
          at = (place * vec4(position, 1.0)).xyz;
          n = mat3(place) * normal;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        uniform vec3 held, dye, flame, from;
        uniform sampler2D map, bumps;
        uniform float skin, gloss;
        varying vec3 at, n;
        varying vec2 on;
        void main() {
          vec3 N = normalize(n), dx = dFdx(at), dy = dFdy(at);
          vec2 ux = dFdx(on), uy = dFdy(on);
          vec3 T = cross(dy, N) * ux.x + cross(N, dx) * uy.x, B = cross(dy, N) * ux.y + cross(N, dx) * uy.y;
          float k = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-12));
          vec3 b = texture2D(bumps, on).xyz * 2.0 - 1.0;
          N = normalize(T * k * b.x + B * k * b.y + N * b.z);
          vec3 eye = normalize(from - at), to = flame - at;
          float far = length(to);
          to /= far;
          float d = dot(N, to), soft = mix(0.05, 0.35, skin);
          float light = max(0.0, (d + soft) / (1.0 + soft)) * min(1.5, 0.05 / (far * far + 0.012));
          float shine = pow(max(0.0, dot(N, normalize(to + eye))), mix(18.0, 26.0, skin)) * mix(0.35, 0.12, skin) * gloss;
          vec3 c = texture2D(map, on).rgb * dye;
          // light goes a little way into skin and comes out red
          vec3 glow = mix(vec3(1.0, 0.72, 0.46), vec3(1.0, 0.62, 0.42) + vec3(0.25, 0.0, 0.0) * (1.0 - abs(d)), skin);
          gl_FragColor = vec4((c * (light * glow * 0.95 + 0.055) + shine * light * vec3(1.0, 0.75, 0.45)) * held, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
  m.color = color;
  return m;
};
export function dressHand(hand, sleeve) {
  if (POLY) return;
  Promise.all([model('torch'), model('hand')])
    .then(([torch, fist]) => {
      hand.children.filter((c) => c.isMesh).forEach((c) => hand.remove(c));
      const put = (mesh, matrix) => {
        const m = new THREE.Mesh(mesh.geometry, byFlame(mesh.material, matrix));
        m.matrixAutoUpdate = false;
        m.matrix.copy(matrix);
        hand.add(m);
      };
      const stick = torch.scene.getObjectByName('torch_2');
      put(
        stick,
        new THREE.Matrix4()
          .makeRotationY(0.5)
          .scale(new THREE.Vector3(0.0051, 0.0053, 0.0051))
          .setPosition(0, -0.02, 0),
      );
      // the thumb is up and the arm comes from below on the right. The stick runs through the hand at (-0.004, -0.027)
      const s = Math.sin(0.75),
        c = Math.cos(0.75),
        m = new THREE.Matrix4()
          .makeBasis(new THREE.Vector3(c, 0, -s), new THREE.Vector3(s, 0, c), new THREE.Vector3(0, -1, 0))
          .multiply(new THREE.Matrix4().makeTranslation(0.004, 0.027, 0));
      m.premultiply(new THREE.Matrix4().makeTranslation(0, -0.145, 0));
      put(fist.scene.getObjectByName('hand'), m);
      put(sleeve(), m);
    })
    .catch(() => {});
}
