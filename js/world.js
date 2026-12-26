import * as THREE from './three.js';
import { $, rnd } from './util.js';
import { HIGH, mid } from './map.js';
import { dressHand } from './props.js';
import { REAL, POLY, looks, kindOf, tone, layPicture, carved, boulder, fire } from './look.js';

/* ---------- Drawing setup ---------- */
export let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true, powerPreference: 'high-performance' });
} catch (e) {
  window.loading.fail('This browser cannot show 3D graphics');
  throw e;
}
// asking the graphics card about mistakes in every material makes the start slower. ?check asks anyway
renderer.debug.checkShaderErrors = location.search.includes('check');
export let ratio = Math.min(devicePixelRatio || 1, 1.5);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.2;
export const scene = new THREE.Scene();
scene.background = new THREE.Color(0x050406);
scene.fog = new THREE.FogExp2(0x030304, 0.075);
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
  dispatchEvent(new Event('simpler'));
}
addEventListener('resize', resize);
resize();

/* Low-poly pieces are gathered into big meshes so the game stays fast */
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export class Builder {
  // kind: what everything in it is made of. Left out, the colours decide.   plain: simple shapes with every graphics setting
  constructor({ kind, plain, small } = {}) {
    this.parts = new Map();
    this.kind = kind;
    this.round = REAL && !plain;
    this.least = small ? 0 : 0.0004; // rounding things smaller than this (cubic metres) costs more than it shows
  }
  add(geo, x, y, z, color, { ry = 0, rx = 0, rz = 0, wob = 0, shade = 0.12, stone, floor } = {}) {
    if (this.round && geo.type === 'IcosahedronGeometry') {
      geo = boulder(geo, wob);
      wob = 0;
    }
    // about one wall stone in three is cracked rock
    const smooth = geo.userData.smooth,
      kind = this.kind ?? (floor ? 'floor' : stone && !POLY && Math.random() < 0.35 ? 'rock' : kindOf(color, stone)),
      g = geo.index ? geo.toNonIndexed() : geo.clone(),
      p = g.attributes.position;
    if (wob) {
      const seen = {};
      for (let i = 0; i < p.count; i++) {
        const k = [p.getX(i), p.getY(i), p.getZ(i)].map((n) => n.toFixed(3)).join();
        const o = (seen[k] ??= [rnd(-wob, wob), rnd(-wob, wob), rnd(-wob, wob)]);
        p.setXYZ(i, p.getX(i) + o[0], p.getY(i) + o[1], p.getZ(i) + o[2]);
      }
    }
    const uv = POLY ? null : layPicture(geo, g, kind);
    g.applyMatrix4(
      new THREE.Matrix4().compose(
        V(x, y, z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')),
        V(1, 1, 1),
      ),
    );
    if (!smooth) g.computeVertexNormals();
    const key = ((x / 12) | 0) + ',' + ((z / 12) | 0) + (POLY ? '' : kind);
    let c = this.parts.get(key);
    if (!c) this.parts.set(key, (c = { p: [], n: [], c: [], uv: [], kind }));
    const col = tone(new THREE.Color(color), kind).multiplyScalar(1 + rnd(-shade, shade)),
      n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      c.p.push(p.getX(i), p.getY(i), p.getZ(i));
      c.n.push(n.getX(i), n.getY(i), n.getZ(i));
      c.c.push(col.r, col.g, col.b);
    }
    if (uv) for (const v of uv) c.uv.push(v);
    return this;
  }
  box(w, h, d, x, y, z, col, o) {
    const thin = Math.min(w, h, d);
    if (this.round && thin > 0.012 && w * h * d > this.least && Math.max(w, h, d) < 5)
      return this.add(carved(w, h, d, Math.min(0.02, thin * 0.3), Math.min(0.006, thin * 0.05), 0.3), x, y, z, col, {
        ...o,
        wob: 0,
      });
    return this.add(new THREE.BoxGeometry(w, h, d), x, y, z, col, o);
  }
  cyl(r1, r2, h, n, x, y, z, col, o) {
    if (this.round) {
      const g = new THREE.CylinderGeometry(r1, r2, h, Math.max(n, 14));
      g.userData.smooth = true;
      return this.add(g, x, y, z, col, { ...o, wob: 0 });
    }
    return this.add(new THREE.CylinderGeometry(r1, r2, h, n), x, y, z, col, o);
  }
  // A rough-cut block. The side facing +z has a wide bevel and every corner is cut off a little differently.
  stone(w, h, d, x, y, z, col, o) {
    o = { ...o, stone: true, floor: o?.rx === -Math.PI / 2 && d === 0.14 };
    if (this.round)
      return this.add(carved(w, h, d, Math.min(0.045, w / 5, h / 5, d / 3), Math.min(0.02, w / 12), 0.2, true), x, y, z, col, {
        ...o,
        wob: 0,
      });
    const e = Math.min(0.075, w / 4, h / 4),
      most = Math.min(w, h) * 0.3,
      cuts = [0, 1, 2, 3].map(() => (Math.random() < 0.6 ? rnd(0.03, 0.12) : 0.02)).map((c) => Math.min(c, most, o?.trim ?? 1)),
      W2 = w / 2,
      H2 = h / 2;
    // eight points: two for each corner, going round
    const ring = (k, zz) => {
      const X = W2 - k,
        Y = H2 - k,
        [a, b, c, f] = cuts;
      return [
        [-X, -Y + a],
        [-X + a, -Y],
        [X - b, -Y],
        [X, -Y + b],
        [X, Y - c],
        [X - c, Y],
        [-X + f, Y],
        [-X, Y - f],
      ].map(([px, py]) => [px, py, zz]);
    };
    const side = ring(0, d / 2 - e),
      front = ring(e, d / 2),
      back = ring(0, -d / 2),
      v = [];
    // the face is tilted a touch, so neighbouring stones catch the light differently
    const tx = rnd(-0.03, 0.03),
      ty = rnd(-0.03, 0.03);
    for (const p of front) p[2] += (p[0] / w) * tx * 2 + (p[1] / h) * ty * 2;
    for (let k = 1; k < 7; k++) v.push(...front[0], ...front[k], ...front[k + 1]);
    for (let k = 0; k < 8; k++) {
      const n = (k + 1) % 8;
      v.push(...side[k], ...side[n], ...front[n], ...side[k], ...front[n], ...front[k]);
      v.push(...back[k], ...back[n], ...side[n], ...back[k], ...side[n], ...side[k]);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    g.computeVertexNormals();
    return this.add(g, x, y, z, col, o);
  }
  build(parent, mat) {
    for (const c of this.parts.values()) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(c.p, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(c.n, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(c.c, 3));
      if (!POLY) g.setAttribute('uv', new THREE.Float32BufferAttribute(c.uv, 2));
      const m = new THREE.Mesh(g, mat ?? looks[c.kind] ?? stoneMat);
      m.receiveShadow = true;
      m.castShadow = c.kind !== 'floor'; // nothing lies below the floor
      parent.add(m);
    }
    return parent;
  }
}
export const stoneMat = new THREE.MeshLambertMaterial({ vertexColors: true });
export const glowMat = (c) => new THREE.MeshBasicMaterial({ color: c, fog: true });
export const STONE = [0x7a6656, 0x6a5748, 0x8a725c, 0x5a4a42, 0x745c4c], // walls of the rooms
  COLD = [0x3f5874, 0x364d66, 0x486382, 0x2e445c, 0x3a556b], // walls of the corridors
  LOOKS = {
    grey: [0x625d5a, 0x54504f, 0x6f6963, 0x4a4746],
    wet: [0x4c6b5e, 0x3f5b52, 0x587a68, 0x374f49, 0x47614a],
    bone: [0x5d574d, 0x4d4840, 0x6a6356, 0x433f39],
    red: [0x7a4a42, 0x683c37, 0x86564a, 0x553230],
  }, // stones of the special rooms
  FLOOR = [0x63503f, 0x544539, 0x705a46, 0x4b4038],
  COLDFLOOR = [0x334661, 0x2c3e56, 0x3b516e],
  WOOD = 0x54402a,
  IRON = 0x34302f,
  BONE = 0xc9b88c;

/* ---------- Lights ---------- */
export const skyLight = new THREE.HemisphereLight(0x4a5cb0, 0x1f1a38, 0.5);
scene.add(skyLight);
export const torchLight = new THREE.PointLight(POLY ? 0xffa65a : 0xffb07a, 0, 10, 1.7);
torchLight.castShadow = true;
torchLight.shadow.mapSize.set(REAL ? 1024 : 512, REAL ? 1024 : 512);
torchLight.shadow.bias = -0.004;
torchLight.shadow.normalBias = 0.03;
torchLight.shadow.camera.near = 0.12;
torchLight.shadow.camera.far = 17;
scene.add(torchLight);
export const moon = new THREE.SpotLight(0x8db8ee, 70, 12, 0.5, 0.7, 1.4);
moon.position.set(mid(15), HIGH + 1.6, mid(17));
moon.target.position.set(mid(15), 0, mid(17));
scene.add(moon, moon.target);
export const point = (c, i, x, y, z, d) => {
  const l = new THREE.PointLight(c, i, d, 1.6);
  l.position.set(x, y, z);
  scene.add(l);
  return l;
};
export const gateLight = point(0x8dbdf0, 9, mid(18), 1.8, mid(2) + 0.2, 8);
// A few lights are shared: each frame they move to the lamps and corridors nearest to you, which keeps the game fast.
export const warmLights = [0, 1, 2].map(() => point(0xff9440, 0, 0, 1, 0, 9)),
  coldLights = [0, 1, 2].map(() => point(0x3f9dff, 0, 0, 1, 0, 9));

/* ---------- Torch in your hand ---------- */
export const hand = new THREE.Group();
cam.add(hand);
{
  const b = new Builder({ small: true }),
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
  b.build(hand, new THREE.MeshBasicMaterial({ vertexColors: true, map: looks.stone?.map ?? null }));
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
// A torn sleeve round the wrist, for the hand that came without an arm
const sleeve = () => {
  const g = new THREE.CylinderGeometry(0.036, 0.062, 0.34, 28, 22, true),
    p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const a = Math.atan2(p.getX(i), p.getZ(i)),
      y = p.getY(i),
      fold = 1 + Math.sin(y * 95 + Math.sin(a * 2) * 1.4) * 0.05 + Math.sin(a * 5 + y * 40) * 0.035;
    p.setXYZ(i, p.getX(i) * fold, y + (y > 0.16 ? Math.sin(a * 3) * 0.004 : 0), p.getZ(i) * fold);
  }
  g.rotateX(Math.PI); // wide towards you
  g.scale(0.85, 1, 1);
  g.translate(0.036, 0.225, 0.006);
  g.computeVertexNormals();
  const cloth = looks.cloth ?? looks.wood;
  return {
    geometry: g,
    material: {
      name: 'cloth',
      map: cloth.map,
      normalMap: cloth.normalMap,
      dye: new THREE.Color(0x4a3426),
      side: THREE.DoubleSide,
    },
  };
};
dressHand(hand, sleeve);
// A faceted flame: three layers, each a wide base and a tall point
export function makeFlame(size) {
  if (!POLY) return fire(size);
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
    m.material.polygonOffsetFactor = -k * 2;
    m.material.polygonOffsetUnits = -k * 40;
    f.add(m);
  });
  f.scale.setScalar(size);
  return f;
}
export const flame = new THREE.Group();
{
  const f = makeFlame(1);
  f.children.forEach((m) => {
    m.material.depthTest = !POLY || m.renderOrder === 5;
  });
  flame.add(f);
  flame.position.y = 0.12;
}
hand.add(flame);
hand.scale.setScalar(0.9);
hand.rotation.set(-0.05, 0, 0.16);

// A soft glow round a flame. It always faces you.
const glowMap = (() => {
  const c = document.createElement('canvas'),
    g = c.getContext('2d');
  c.width = c.height = 128;
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,190,100,.85)');
  r.addColorStop(0.18, 'rgba(255,140,50,.38)');
  r.addColorStop(0.5, 'rgba(255,100,20,.1)');
  r.addColorStop(1, 'rgba(255,80,10,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
})();
export function makeGlow(x, y, z, size, power = 0.7) {
  const s = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowMap,
      transparent: true,
      opacity: power,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    }),
  );
  s.position.set(x, y, z);
  s.scale.setScalar(size);
  s.userData.power = power;
  scene.add(s);
  return s;
}
