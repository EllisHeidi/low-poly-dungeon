import * as THREE from './three.js';
import { $, rnd } from './util.js';
import { HIGH, mid } from './map.js';

/* ---------- Drawing setup ---------- */
export let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true, powerPreference: 'high-performance' });
} catch (e) {
  $('go').textContent = 'This browser cannot show 3D graphics';
  throw e;
}
export let ratio = Math.min(devicePixelRatio || 1, 1.5);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.2;
export const scene = new THREE.Scene();
scene.background = new THREE.Color(0x050406);
scene.fog = new THREE.FogExp2(0x050406, 0.045);
export const cam = new THREE.PerspectiveCamera(72, 1, 0.04, 60);
cam.rotation.order = 'YXZ';
scene.add(cam);
export const resize = () => {
  renderer.setPixelRatio(ratio);
  renderer.setSize(innerWidth, innerHeight, false);
  cam.aspect = innerWidth / innerHeight;
  cam.fov = cam.aspect < 1 ? 84 : 72;
  cam.updateProjectionMatrix();
};
export function lowerQuality() {
  if (ratio > 0.75) {
    ratio = Math.max(0.75, ratio - 0.35);
    resize();
  } else torchLight.castShadow = false;
}
addEventListener('resize', resize);
resize();

/* Low-poly pieces are gathered into big meshes so the game stays fast */
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export class Builder {
  constructor() {
    this.parts = new Map();
  }
  add(geo, x, y, z, color, { ry = 0, rx = 0, rz = 0, wob = 0, shade = 0.12 } = {}) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone(),
      p = g.attributes.position;
    if (wob) {
      const seen = {};
      for (let i = 0; i < p.count; i++) {
        const k = [p.getX(i), p.getY(i), p.getZ(i)].map((n) => n.toFixed(3)).join();
        const o = (seen[k] ??= [rnd(-wob, wob), rnd(-wob, wob), rnd(-wob, wob)]);
        p.setXYZ(i, p.getX(i) + o[0], p.getY(i) + o[1], p.getZ(i) + o[2]);
      }
    }
    g.applyMatrix4(
      new THREE.Matrix4().compose(
        V(x, y, z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')),
        V(1, 1, 1),
      ),
    );
    g.computeVertexNormals();
    const key = ((x / 12) | 0) + ',' + ((z / 12) | 0);
    let c = this.parts.get(key);
    if (!c) this.parts.set(key, (c = { p: [], n: [], c: [] }));
    const col = new THREE.Color(color).multiplyScalar(1 + rnd(-shade, shade)),
      n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      c.p.push(p.getX(i), p.getY(i), p.getZ(i));
      c.n.push(n.getX(i), n.getY(i), n.getZ(i));
      c.c.push(col.r, col.g, col.b);
    }
    return this;
  }
  box(w, h, d, x, y, z, col, o) {
    return this.add(new THREE.BoxGeometry(w, h, d), x, y, z, col, o);
  }
  cyl(r1, r2, h, n, x, y, z, col, o) {
    return this.add(new THREE.CylinderGeometry(r1, r2, h, n), x, y, z, col, o);
  }
  // A stone with worn, bevelled edges. The bevelled side faces +z.
  stone(w, h, d, x, y, z, col, o) {
    const e = Math.min(0.05, w / 4, h / 4),
      a = [
        [-w / 2, -h / 2],
        [w / 2, -h / 2],
        [w / 2, h / 2],
        [-w / 2, h / 2],
      ],
      ring = (k, zz) => a.map(([px, py]) => [px - Math.sign(px) * k, py - Math.sign(py) * k, zz]),
      back = ring(0, -d / 2),
      side = ring(0, d / 2 - e),
      front = ring(e, d / 2),
      v = [];
    const quad = (p, q, r, s) => v.push(...p, ...q, ...r, ...p, ...r, ...s);
    quad(...front);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      quad(side[i], side[j], front[j], front[i]);
      quad(back[i], back[j], side[j], side[i]);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    g.setIndex([...Array(v.length / 3).keys()]);
    return this.add(g, x, y, z, col, o);
  }
  build(parent, mat = stoneMat) {
    for (const c of this.parts.values()) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(c.p, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(c.n, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(c.c, 3));
      const m = new THREE.Mesh(g, mat);
      m.castShadow = m.receiveShadow = true;
      parent.add(m);
    }
    return parent;
  }
}
export const stoneMat = new THREE.MeshLambertMaterial({ vertexColors: true });
export const glowMat = (c) => new THREE.MeshBasicMaterial({ color: c, fog: true });
export const STONE = [0x766c58, 0x6b614f, 0x80755f, 0x5f5748, 0x746552], // walls of the rooms
  COLD = [0x62748f, 0x566883, 0x6d809a, 0x4d5e78, 0x587277], // walls of the corridors
  FLOOR = [0x5b5447, 0x50493e, 0x665d4e],
  COLDFLOOR = [0x4c5a70, 0x435066, 0x566479],
  WOOD = 0x54402a,
  IRON = 0x34302f,
  BONE = 0xc9b88c;

/* ---------- Lights ---------- */
scene.add(new THREE.HemisphereLight(0x46639c, 0x1c130c, 0.4));
export const torchLight = new THREE.PointLight(0xffa244, 0, 18, 1.35);
torchLight.castShadow = true;
torchLight.shadow.mapSize.set(512, 512);
torchLight.shadow.bias = -0.004;
torchLight.shadow.normalBias = 0.03;
torchLight.shadow.camera.near = 0.12;
torchLight.shadow.camera.far = 17;
scene.add(torchLight);
export const moon = new THREE.SpotLight(0x8db8ee, 70, 12, 0.5, 0.7, 1.4);
moon.position.set(26, HIGH + 1.6, mid(11));
moon.target.position.set(26, 0, mid(11));
scene.add(moon, moon.target);
export const point = (c, i, x, y, z, d) => {
  const l = new THREE.PointLight(c, i, d, 1.6);
  l.position.set(x, y, z);
  scene.add(l);
  return l;
};
point(0x8dbdf0, 9, mid(24) - 0.2, 1.8, mid(17), 8);
// A few lights are shared: each frame they move to the lamps and corridors nearest to you, which keeps the game fast.
export const warmLights = [0, 1, 2].map(() => point(0xff9a3a, 0, 0, 1, 0, 8)),
  coldLights = [0, 1, 2].map(() => point(0x7db2f2, 0, 0, 1, 0, 8.5));

/* ---------- Torch in your hand ---------- */
export const hand = new THREE.Group();
cam.add(hand);
{
  const b = new Builder(),
    iron = 0x2b211c,
    skin = 0xa85f2c;
  b.cyl(0.02, 0.017, 0.34, 6, 0, -0.13, 0, 0x5a2a12); // handle
  b.cyl(0.05, 0.036, 0.085, 8, 0, 0.07, 0, 0x8a7a60)
    .cyl(0.056, 0.054, 0.02, 8, 0, 0.115, 0, iron)
    .cyl(0.043, 0.039, 0.02, 8, 0, 0.025, 0, iron);
  // four fingers wrapped round the handle, a thumb, the palm and the wrist
  for (let k = 0; k < 4; k++) {
    b.box(0.062, 0.024, 0.03, -0.006, -0.115 - k * 0.027, 0.026, skin, { rz: 0.12, wob: 0.003 });
    b.box(0.022, 0.023, 0.034, -0.036, -0.119 - k * 0.027, 0.008, skin, { ry: 0.5, wob: 0.003 });
  }
  b.box(0.07, 0.024, 0.026, 0.004, -0.088, 0.022, skin, { rz: -0.35, wob: 0.003 });
  b.box(0.045, 0.125, 0.06, 0.036, -0.155, 0.002, skin, { wob: 0.005 });
  b.box(0.06, 0.2, 0.06, 0.072, -0.285, 0.02, skin, { rz: 0.4, wob: 0.006 }).box(
    0.085,
    0.16,
    0.085,
    0.115,
    -0.39,
    0.03,
    0x3a2417,
    { rz: 0.4, wob: 0.006 },
  );
  b.build(hand, new THREE.MeshBasicMaterial({ vertexColors: true }));
  // paint soft shading from the flame straight onto the surfaces
  hand.children.forEach((m) => {
    m.castShadow = m.receiveShadow = false;
    const { position: p, normal: n, color: c } = m.geometry.attributes;
    for (let i = 0; i < p.count; i++) {
      const up = V(-p.getX(i) - 0.05, 0.16 - p.getY(i), 0.12 - p.getZ(i)).normalize(),
        k = 0.22 + 0.95 * Math.max(0, up.x * n.getX(i) + up.y * n.getY(i) + up.z * n.getZ(i));
      c.setXYZ(i, c.getX(i) * k, c.getY(i) * k, c.getZ(i) * k);
    }
  });
}
// A faceted flame: three layers, each a wide base and a tall point
export function makeFlame(size) {
  const f = new THREE.Group();
  [
    [1, 0xf0701c],
    [0.7, 0xffa850],
    [0.4, 0xffe9b8],
  ].forEach(([s, c], k) => {
    const g = new THREE.LatheGeometry(
        [
          [0.018, 0],
          [0.042, 0.03],
          [0.034, 0.075],
          [0, 0.17],
        ].map(([x, y]) => new THREE.Vector2(x * s, y * s)),
        6,
      ),
      m = new THREE.Mesh(g, glowMat(c));
    m.renderOrder = 5 + k;
    m.material.polygonOffset = true;
    m.material.polygonOffsetFactor = m.material.polygonOffsetUnits = -k * 40;
    f.add(m);
  });
  f.scale.setScalar(size);
  return f;
}
export const flame = new THREE.Group();
{
  const f = makeFlame(1);
  f.children.forEach((m) => {
    m.material.depthTest = m.renderOrder === 5;
  });
  flame.add(f);
  flame.position.y = 0.12;
}
hand.add(flame);
hand.scale.setScalar(0.9);
hand.rotation.set(-0.05, 0, 0.16);
