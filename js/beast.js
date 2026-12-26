import * as THREE from './three.js';
import { clamp } from './util.js';
import { scene } from './world.js';
import { REAL, POLY, picture } from './look.js';

// pictures of old, wrinkled skin
const hide = POLY ? null : { color: picture('skin-color'), normal: picture('skin-normal'), rough: picture('skin-rough') };
/* ---------- The Listener: tall, bent over, with arms that reach the floor and a mouth like a beak.
   Built from Heidi's design sheet. ---------- */
export const mat = (color, more) =>
  !POLY
    ? skinned(color, more)
    : new THREE.MeshStandardMaterial({ color, roughness: 0.78, flatShading: true, side: THREE.DoubleSide, ...more });
const skin = mat(0x5e5358, { emissive: 0x05060a }),
  dark = mat(0x4a3c42, { emissive: 0x040508 }),
  plate = mat(0x4f454b, { emissive: 0x040508 }),
  claw = mat(0x3a2d30, { roughness: 0.5 }),
  maw = mat(0x4a0b0c, { roughness: 0.3, emissive: 0x260203 }),
  tooth = mat(0x8d7f74, { roughness: 0.5 });
export const joint = (par, x, y, z) => {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  par.add(g);
  return g;
};
function skinned(color, more) {
  const c = new THREE.Color(color).multiplyScalar(1.55),
    hard = [0x3a2d30, 0x8d7f74, 0xb5a78e, 0x9aa4ad].includes(color);
  const wet = REAL ? { clearcoat: hard ? 0.5 : 0.32, clearcoatRoughness: 0.34 } : {}, // a damp film on its skin
    Kind = REAL ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial;
  const m = new Kind({
    side: THREE.DoubleSide,
    map: hide.color,
    normalMap: hide.normal,
    roughnessMap: hide.rough,
    normalScale: new THREE.Vector2(hard ? 0.35 : 1.25, hard ? 0.35 : 1.25),
    ...more,
    flatShading: false,
    roughness: hard ? 0.7 : 1,
    color: c,
    ...wet,
  });
  // a little red light comes through thin skin at the edges
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <opaque_fragment>',
      'float rim=pow(1.-abs(dot(normal,normalize(vViewPosition))),3.);outgoingLight+=rim*reflectedLight.directDiffuse*vec3(.9,.25,.16);\n#include <opaque_fragment>',
    );
  };
  return m;
}
let seed = 1;
// the same body part with a smooth, muscled surface
function flesh(par, rings, material, turn) {
  const N = REAL ? 26 : 12, // points round it
    R = rings.map(([y, w, d, x = 0, z = 0]) => [y, w, d, x, z]),
    long = Math.abs(R.at(-1)[0] - R[0][0]),
    big = Math.max(...R.map((q) => q[1])),
    rows = [],
    id = seed++ * 1.7;
  // limbs stay thick at the joints, so that they run into each other
  if (long > 0.3)
    for (const [e, n] of [
      [0, 1],
      [R.length - 1, R.length - 2],
    ])
      if (R[e][1] > 0.03) for (const j of [1, 2]) R[e][j] = Math.max(R[e][j], R[n][j] * 0.86);
  // round off both ends
  const cap = (q, dir) =>
    [0.9999, 0.85, 0.5, 0.0].map((k, i) => {
      const s = Math.sqrt(1 - k * k);
      return [q[0] + dir * k * Math.min(q[1], q[2], long * 0.3) * 0.75, q[1] * s, q[2] * s, q[3], q[4]];
    });
  const down = R.at(-1)[0] < R[0][0] ? 1 : -1;
  rows.push(...cap(R[0], down).slice(0, 3));
  const at = (i) => R[Math.max(0, Math.min(R.length - 1, i))];
  const steps = (long > 0.3 ? 7 : 4) >> (REAL ? 0 : 1);
  for (let i = 0; i + 1 < R.length; i++)
    for (let k = 0; k < steps; k++) {
      const t = k / steps,
        [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
      rows.push(
        b.map((_, j) => {
          const v =
            0.5 *
            (2 * b[j] +
              (c[j] - a[j]) * t +
              (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t +
              (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3);
          return j === 1 || j === 2 ? Math.max(v, Math.min(b[j], c[j]) * 0.92) : v;
        }),
      );
    }
  rows.push(R.at(-1), ...cap(R.at(-1), -down).slice(0, 3).reverse());
  const pos = [],
    uv = [],
    idx = [],
    turns = Math.max(1, Math.round((big * 2 * Math.PI) / 0.42));
  const amp = big > 0.03 ? 1 : 0.35;
  rows.forEach(([y, w, d, x, z], r) => {
    for (let k = 0; k <= N; k++) {
      const a = turn + (k / N) * Math.PI * 2,
        // sinews run along the limb, and soft folds go across it
        sin = Math.sin(a * 5 + id + Math.sin(y * 7 + id) * 1.1) * 0.05 + Math.sin(a * 9 - id * 2 + y * 6) * 0.022,
        fold = Math.sin(y * 46 + Math.sin(a * 2 + id) * 1.6) * 0.014,
        lump = Math.sin(a * 2 + y * 9 + id * 3) * 0.05,
        q = 1 + (sin + fold + lump) * amp;
      pos.push(x + Math.sin(a) * w * q, y, z + Math.cos(a) * d * q);
      uv.push((k / N) * turns, y / 0.42 + id);
      if (r && k < N) {
        const b = r * (N + 1) + k,
          c = b - N - 1;
        idx.push(c, c + 1, b + 1, c, b + 1, b);
      }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const n = g.attributes.normal;
  // no visible seam where the two edges meet, and the outside is the outside
  for (let r = 0; r < rows.length; r++) {
    const i = r * (N + 1),
      j = i + N,
      v = [n.getX(i) + n.getX(j), n.getY(i) + n.getY(j), n.getZ(i) + n.getZ(j)],
      L = Math.hypot(...v) || 1;
    n.setXYZ(i, ...v.map((q) => q / L));
    n.setXYZ(j, ...v.map((q) => q / L));
  }
  let facing = 0;
  for (let r = 3; r < rows.length - 3; r++) {
    const i = r * (N + 1) + 5,
      a = turn + (5 / N) * Math.PI * 2;
    facing += n.getX(i) * Math.sin(a) + n.getZ(i) * Math.cos(a);
  }
  if (facing < 0) {
    const ix = g.index.array;
    for (let i = 0; i < ix.length; i += 3) [ix[i], ix[i + 1]] = [ix[i + 1], ix[i]];
    for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
  }
  const m = new THREE.Mesh(g, material);
  m.castShadow = m.receiveShadow = true;
  par.add(m);
  return m;
}
// A faceted body part. Each ring is [y, width, depth, x, z]: how wide it is there, and where its middle lies
export function part(par, rings, material, sides = 6, turn = 0) {
  if (!POLY) return flesh(par, rings, material, turn);
  const v = [],
    ring = ([y, w, d, x = 0, z = 0]) =>
      Array.from({ length: sides }, (_, k) => {
        const a = turn + (k / sides) * Math.PI * 2;
        return [x + Math.sin(a) * w, y, z + Math.cos(a) * d];
      });
  const all = rings.map(ring);
  for (let r = 0; r + 1 < all.length; r++)
    for (let k = 0; k < sides; k++) {
      const n = (k + 1) % sides,
        [p, q, t, u] = [all[r][k], all[r][n], all[r + 1][n], all[r + 1][k]];
      v.push(...p, ...q, ...t, ...p, ...t, ...u);
    }
  for (const end of [all[0], all[all.length - 1]])
    for (let k = 1; k + 1 < sides; k++) v.push(...end[0], ...end[k], ...end[k + 1]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, material);
  m.castShadow = m.receiveShadow = true;
  par.add(m);
  return m;
}
const bone = !POLY ? mat(0x8d7f74, { roughness: 0.6 }) : null;
if (bone) bone.color.multiplyScalar(0.55);
const spike = (par, x, y, z, long, wide, rx, rz = 0, material = plate) => {
  if (!POLY && material === plate) material = bone;
  if (bone && material === bone) wide *= 0.72;
  const m = part(
    par,
    [
      [0, wide, wide * 0.55],
      [long * 0.45, wide * 0.7, wide * 0.4],
      [long, 0.004, 0.004],
    ],
    material,
    4,
  );
  m.position.set(x, y, z);
  m.rotation.set(rx, 0, rz);
  return m;
};
export const beast = new THREE.Group();
scene.add(beast);
export const J = {};
J.hips = joint(beast, 0, 1.14, -0.5);
part(
  J.hips,
  [
    [0.16, 0.13, 0.12],
    [0.04, 0.2, 0.17],
    [-0.1, 0.15, 0.14],
    [-0.2, 0.05, 0.06],
  ],
  dark,
);
spike(J.hips, 0, -0.08, -0.12, 0.42, 0.05, -2.7, 0, dark); // a stub of a tail
J.spine = joint(J.hips, 0, 0.05, 0);
// belly, ribs, and shoulders that are far too wide
part(
  J.spine,
  [
    [-0.06, 0.15, 0.13],
    [0.16, 0.125, 0.12, 0, 0.01],
    [0.38, 0.2, 0.19, 0, 0.02],
    [0.62, 0.29, 0.25, 0, 0],
    [0.84, 0.31, 0.24, 0, -0.03],
    [1, 0.16, 0.15, 0, -0.02],
  ],
  skin,
  7,
);
for (let k = 0; k < 4; k++)
  for (const s of [-1, 1]) {
    const rib = part(
      J.spine,
      [
        [-0.13, 0.012, 0.02],
        [0, 0.026, 0.03],
        [0.13, 0.012, 0.02],
      ],
      dark,
      4,
    );
    rib.position.set(s * (0.085 + k * 0.022), 0.34 + k * 0.105, 0.185 + k * 0.018);
    rib.rotation.set(0, s * 0.45, s * 1.2);
  }
// plates and spikes down its back
for (let k = 0; k < 6; k++)
  spike(J.spine, 0, 0.08 + k * 0.16, -0.1 - Math.min(k, 4) * 0.028, 0.2 + k * 0.022, 0.1 + k * 0.012, -0.8 + k * 0.03);
for (const s of [-1, 1]) {
  spike(J.spine, s * 0.17, 0.8, -0.12, 0.34, 0.17, -0.7, -s * 0.3);
  spike(J.spine, s * 0.2, 0.56, -0.13, 0.26, 0.12, -0.85, -s * 0.4);
  // slabs of muscle between the neck and the shoulders
  part(
    J.spine,
    [
      [0.6, 0.1, 0.14, s * 0.2, -0.05],
      [0.86, 0.17, 0.2, s * 0.21, -0.05],
      [1.02, 0.07, 0.08, s * 0.13, -0.04],
    ],
    skin,
    5,
  );
}
J.neck = joint(J.spine, 0, 0.94, 0.06);
part(
  J.neck,
  [
    [-0.08, 0.13, 0.13],
    [0.1, 0.085, 0.09],
    [0.28, 0.075, 0.08],
  ],
  skin,
);
J.head = joint(J.neck, 0, 0.3, 0.02);
// a smooth bald skull that narrows into a snout
part(
  J.head,
  [
    [0.235, 0.05, 0.07, 0, -0.03],
    [0.2, 0.115, 0.145, 0, -0.02],
    [0.1, 0.168, 0.205, 0, 0],
    [-0.01, 0.17, 0.2, 0, 0.02],
    [-0.1, 0.135, 0.15, 0, 0.055],
    [-0.175, 0.088, 0.09, 0, 0.1],
    [-0.2, 0.05, 0.05, 0, 0.115],
  ],
  skin,
  8,
  Math.PI / 8,
);
for (const s of [-1, 1]) {
  // the bone above each eye hangs lower in the middle, so it always looks angry
  const brow = part(
    J.head,
    [
      [-0.08, 0.014, 0.03],
      [0, 0.026, 0.045],
      [0.09, 0.01, 0.02],
    ],
    skin,
    4,
  );
  brow.position.set(s * 0.088, 0.058, !POLY ? 0.143 : 0.158);
  brow.rotation.set(0.2, 0, -s * 1.15);
  if (!POLY) brow.scale.set(1.5, 0.85, 1);
}
part(
  J.head,
  [
    [-0.12, 0.09, 0.09, 0, 0.06],
    [-0.27, 0.035, 0.03, 0, 0.055],
  ],
  maw,
  5,
);
// Eyes: black with a small white dot. They burn red once it has found you.
const halo = (() => {
  const c = document.createElement('canvas'),
    g = c.getContext('2d');
  c.width = c.height = 64;
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,.95)');
  r.addColorStop(0.25, 'rgba(255,255,255,.35)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
})();
export function makeEye(parent, x, y, z, turn, tilt, size = 1) {
  const eye = new THREE.Group(),
    ball = new THREE.Mesh(new THREE.IcosahedronGeometry(0.047 * size, 1), new THREE.MeshBasicMaterial({ fog: false })),
    dot = new THREE.Mesh(new THREE.IcosahedronGeometry(0.0115 * size, 1), new THREE.MeshBasicMaterial({ fog: false })),
    glow = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: halo, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }),
    );
  ball.scale.set(1, 0.78, 0.5);
  ball.rotation.z = tilt;
  dot.position.z = 0.022 * size;
  if (!POLY) {
    ball.geometry = new THREE.SphereGeometry(0.043 * size, 24, 16);
    dot.geometry = new THREE.SphereGeometry(0.008 * size, 12, 8);
  }
  glow.position.z = 0.05 * size;
  eye.add(ball, dot, glow);
  eye.position.set(x, y, z);
  eye.rotation.y = turn;
  parent.add(eye);
  return { eye, ball, dot, glow, size };
}
const BLACK = new THREE.Color(0x020203),
  RED = new THREE.Color(0xff1206),
  WHITE = new THREE.Color(0xffffff),
  HOT = new THREE.Color(0xffc9b0);
// open: 0 = shut, 1 = wide open.   rage: 0 = black with a white dot, 1 = red
export function setEye({ eye, ball, dot, glow, size }, open, rage) {
  eye.visible = open > 0.02;
  eye.scale.y = open;
  ball.material.color.lerpColors(BLACK, RED, rage);
  dot.material.color.lerpColors(WHITE, HOT, rage);
  glow.material.color.lerpColors(WHITE, RED, rage);
  glow.material.opacity = open * ((!POLY ? 0.14 : 0.4) + rage * 0.6);
  glow.scale.setScalar((!POLY ? 0.13 + rage * 0.07 : 0.15 + rage * 0.21) * size);
}
const eyes = [-1, 1].map((s) => makeEye(J.head, s * 0.082, 0.02, 0.2, s * 0.4, s * 0.42));
// long uneven fangs round the snout
for (let k = -4; k <= 4; k++) {
  const a = k * 0.3,
    long = [0.135, 0.08, 0.12, 0.07, 0.06][Math.abs(k)];
  spike(
    J.head,
    Math.sin(a) * 0.085,
    -0.165 + Math.abs(k) * 0.012,
    0.1 + Math.cos(a) * 0.085,
    long,
    0.024,
    Math.PI - 0.1,
    0,
    tooth,
  );
}
J.jaw = joint(J.head, 0, -0.08, 0.0);
// the lower jaw is a long hooked point, hollow and red inside
const jawRings = [
  [0.03, 0.125, 0.06, 0, -0.02],
  [-0.1, 0.11, 0.055, 0, 0.02],
  [-0.24, 0.068, 0.045, 0, 0.08],
  [-0.46, 0.004, 0.006, 0, 0.17],
];
part(J.jaw, jawRings, skin, 5);
part(
  J.jaw,
  [
    [0.0, 0.09, 0.03, 0, 0.035],
    [-0.13, 0.078, 0.03, 0, 0.066],
    [-0.33, 0.02, 0.014, 0, 0.14],
  ],
  maw,
  5,
);
for (let k = 0; k < 4; k++)
  for (const s of [-1, 1])
    spike(J.jaw, s * (0.095 - k * 0.021), -0.05 - k * 0.075, 0.05 + k * 0.026, 0.085 - k * 0.008, 0.018, 0.75, s * 0.15, tooth);
const drool = part(
  J.jaw,
  [
    [-0.45, 0.0025, 0.0025, 0, 0.17],
    [-0.68, 0.001, 0.001, 0, 0.17],
  ],
  mat(0x9aa4ad, { roughness: 0.1 }),
  3,
);
drool.castShadow = false;

for (const s of [-1, 1]) {
  const k = s < 0 ? 'L' : 'R';
  const a = (J['arm' + k] = joint(J.spine, s * 0.33, 0.86, 0.0));
  part(
    a,
    [
      [0.17, 0.06, 0.08],
      [0.07, 0.15, 0.17],
      [-0.12, 0.15, 0.155],
      [-0.34, 0.085, 0.09],
      [-0.6, 0.055, 0.06],
      [-0.7, 0.078, 0.092],
      [-0.76, 0.05, 0.05],
    ],
    skin,
    5,
  );
  spike(a, s * 0.05, 0.07, -0.05, 0.2, 0.075, -0.7, -s * 0.5);
  const f = (J['fore' + k] = joint(a, 0, -0.7, 0));
  part(
    f,
    [
      [0.05, 0.05, 0.055],
      [-0.1, 0.088, 0.085],
      [-0.34, 0.062, 0.066],
      [-0.68, 0.036, 0.04],
      [-0.76, 0.05, 0.048],
    ],
    skin,
    5,
  );
  spike(f, 0, 0.02, -0.04, 0.12, 0.04, -1.2, 0);
  const h = (J['hand' + k] = joint(f, 0, -0.75, 0));
  part(
    h,
    [
      [0.03, 0.042, 0.035],
      [-0.09, 0.078, 0.04],
      [-0.18, 0.068, 0.032],
    ],
    dark,
  );
  // three long fingers and a thumb, each with a knuckle and a claw
  for (const [x, out, long, y] of [
    [-0.055, -0.22, 1, -0.16],
    [0, 0, 1.12, -0.17],
    [0.055, 0.22, 1, -0.16],
    [-s * 0.07, -s * 0.85, 0.72, -0.07],
  ]) {
    const n = joint(h, x, y, 0);
    n.rotation.set(-0.5, 0, out);
    part(
      n,
      [
        [0.02, 0.022, 0.024],
        [-0.1 * long, 0.024, 0.019],
        [-0.19 * long, 0.024, 0.026],
      ],
      skin,
      5,
    );
    const tip = joint(n, 0, -0.18 * long, 0);
    tip.rotation.x = 0.62;
    part(
      tip,
      [
        [0.02, 0.022, 0.024],
        [-0.12 * long, 0.016, 0.02],
        [-0.32 * long, 0.001, 0.002, 0, -0.03],
      ],
      claw,
      4,
    );
  }
  const t = (J['leg' + k] = joint(J.hips, s * 0.15, -0.03, 0));
  part(
    t,
    [
      [0.1, 0.09, 0.12],
      [-0.06, 0.135, 0.17],
      [-0.28, 0.105, 0.13],
      [-0.52, 0.06, 0.07],
      [-0.6, 0.078, 0.095],
    ],
    skin,
    5,
  );
  const sh = (J['shin' + k] = joint(t, 0, -0.58, 0));
  part(
    sh,
    [
      [0.05, 0.05, 0.055],
      [-0.1, 0.075, 0.09],
      [-0.32, 0.05, 0.062],
      [-0.6, 0.036, 0.044],
    ],
    skin,
    5,
  );
  const ft = (J['foot' + k] = joint(sh, 0, -0.59, 0));
  part(
    ft,
    [
      [0.04, 0.036, 0.042],
      [-0.06, 0.044, 0.05],
      [-0.27, 0.05, 0.05],
    ],
    dark,
  );
  const toes = (J['toes' + k] = joint(ft, 0, -0.27, 0.02));
  for (const x of [-0.05, 0, 0.05]) {
    const c = part(
      toes,
      [
        [0.02, 0.034, 0.034],
        [-0.13, 0.027, 0.028],
        [-0.33, 0.002, 0.004],
      ],
      dark,
      4,
    );
    c.position.x = x;
    c.rotation.set(-1.45, 0, x * 5);
  }
}

export const openEyes = (open, rage = 0) => eyes.forEach((e) => setEye(e, open, rage));
export function poseBeast(speed, mode, t, gait) {
  const amp = clamp(speed / 3, 0, 1) * 0.55 + (speed > 0.1 ? 0.16 : 0),
    run = mode === 'chase' ? 1 : 0,
    still = speed < 0.1 ? 1 : 0,
    bend = 0.95 + run * 0.12 + Math.sin(t * 1.5) * 0.022; // it is always bent over; its chest moves as it breathes
  J.spine.rotation.x = bend;
  J.spine.rotation.z = Math.sin(gait) * 0.09 * amp;
  J.spine.rotation.y = Math.sin(gait) * 0.14 * amp;
  for (const [k, o, s1] of [
    ['L', 0, -1],
    ['R', Math.PI, 1],
  ]) {
    const s = Math.sin(gait + o),
      c = Math.cos(gait + o);
    // back legs like an animal: knee forward, heel high
    const thigh = -0.72 - s * amp,
      shin = 0.62 + Math.max(0, c) * amp * 0.9 - s * amp * 0.25,
      foot = -0.3 + s * amp * 0.35;
    J['leg' + k].rotation.x = thigh;
    J['leg' + k].rotation.z = s1 * 0.1;
    J['shin' + k].rotation.x = shin - thigh;
    J['foot' + k].rotation.x = foot - shin;
    J['toes' + k].rotation.x = -foot;
    // the arms swing against the legs and almost touch the floor. When it hunts, they reach for you
    const arm = run ? -1.15 + Math.sin(gait * 0.5 + o) * 0.35 : -0.42 + s * amp * 0.75 + still * Math.sin(t * 0.9 + o) * 0.03,
      fore = run ? -1.05 + Math.sin(gait * 0.5 + o) * 0.3 : 0.08 + s * amp * 0.45;
    J['arm' + k].rotation.x += (arm - bend - J['arm' + k].rotation.x) * 0.25;
    J['arm' + k].rotation.z = s1 * (run ? 0.42 : 0.36);
    J['fore' + k].rotation.x += (fore - arm - J['fore' + k].rotation.x) * 0.25;
    J['fore' + k].rotation.z = -s1 * 0.3;
    J['hand' + k].rotation.x = (run ? -0.35 : -0.25) + Math.sin(t * 2.1 + o) * 0.07;
  }
  J.hips.position.y = 1.2 + Math.abs(Math.cos(gait)) * 0.05 * amp - run * 0.06;
  J.neck.rotation.x = 0.42 - run * 0.15;
  const listen = mode === 'listen';
  J.head.rotation.x = 0.12 - bend - J.neck.rotation.x + (listen ? Math.sin(t * 0.6) * 0.1 : 0);
  // it tilts its head to hear you, with a sudden jerk now and then
  J.head.rotation.z = listen ? Math.sin(t * 1.1) * 0.45 + (Math.sin(t * 7) > 0.93 ? 0.3 : 0) : Math.sin(t * 2.3) * 0.08;
  J.head.rotation.y = listen ? Math.sin(t * 0.8) * 0.7 : 0;
  J.jaw.rotation.x = run ? 0.5 + Math.sin(t * 22) * 0.07 : 0.16 + Math.sin(t * 1.5) * 0.07;
}
