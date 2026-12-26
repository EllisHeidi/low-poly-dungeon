// The lock you are picking, close up: a padlock with a keyhole that turns, your pick, and three studs that show how far you are.
import * as THREE from './three.js';
import { $, clamp, calm } from './util.js';
import { G, P } from './state.js';
import { cam } from './world.js';
import { POLY, looks } from './look.js';
import { byFlame, place } from './props.js';

const root = new THREE.Group(),
  back = new THREE.Matrix4(),
  shades = [];
root.position.set(0, 0.022, -0.42);
root.scale.setScalar(0.95);
root.visible = false;
if (!POLY) {
  cam.add(root);
  $('lock').classList.add('solid');
}

// Everything here has its own light, like your hand: the flame of your torch, up on the right
const FLAME = new THREE.Vector3(0.13, 0.17, 0.2),
  EYE = new THREE.Vector3(0, 0, 0.4);
const METAL = { iron: 0x77706a, brass: 0xffc56a, steel: 0x9a958c, leather: 0x6b4128 };
const paint = (geometry, kind, from) => {
  const look = from ?? {
      name: kind,
      map: (kind === 'leather' ? looks.wood : looks.metal).map,
      normalMap: (kind === 'leather' ? looks.wood : looks.metal).normalMap,
      side: THREE.DoubleSide,
      dye: new THREE.Color(METAL[kind]).multiplyScalar(kind === 'iron' ? 2.4 : 3.2),
    },
    m = new THREE.Mesh(
      geometry,
      byFlame(look, new THREE.Matrix4(), { light: FLAME, eye: EYE, shine: kind === 'leather' ? 0.1 : 1 }),
    );
  m.onBeforeRender = () => m.material.uniforms?.place.value.multiplyMatrices(back, m.matrixWorld);
  shades.push(m);
  return m;
};
const at = (parent, mesh, x = 0, y = 0, z = 0) => {
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
};

const lock = new THREE.Group(), // the part that shakes when you slip
  shackle = new THREE.Group(),
  plug = new THREE.Group(),
  pick = new THREE.Group(),
  wrench = new THREE.Group(),
  studs = [];
let glow,
  swings = false;
const HINGE = { x: 0.044, y: 0.1 };
if (!POLY) {
  root.add(lock);
  lock.add(shackle, plug, wrench, pick);
  // the shackle: a bow of iron that jumps up when the lock opens
  const bow = new THREE.CatmullRomCurve3(
    [
      [-0.056, -0.02],
      [-0.056, 0.05],
      [-0.05, 0.085],
      [-0.028, 0.112],
      [0, 0.12],
      [0.028, 0.112],
      [0.05, 0.085],
      [0.056, 0.05],
      [0.056, -0.02],
    ].map(([x, y]) => new THREE.Vector3(x, y, 0)),
  );
  at(shackle, paint(new THREE.TubeGeometry(bow, 48, 0.0125, 14), 'iron'), 0, 0.05, -0.03);
  // its body, until the model arrives
  const shape = new THREE.Shape();
  shape.moveTo(-0.07, 0.075).lineTo(0.07, 0.075).quadraticCurveTo(0.098, 0.07, 0.096, 0.035);
  shape.bezierCurveTo(0.092, -0.04, 0.05, -0.095, 0, -0.112).bezierCurveTo(-0.05, -0.095, -0.092, -0.04, -0.096, 0.035);
  shape.quadraticCurveTo(-0.098, 0.07, -0.07, 0.075);
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: 0.04,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.01,
    bevelSegments: 5,
    curveSegments: 24,
  });
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 4, uv.getY(i) * 4);
  at(lock, paint(g, 'iron'), 0, 0, -0.054);
  // a brass plate with rivets round the keyhole
  const round = (r, h, kind, n = 40) => {
    const c = new THREE.CylinderGeometry(r, r * 1.04, h, n);
    c.rotateX(Math.PI / 2);
    return paint(c, kind);
  };
  at(lock, round(0.05, 0.006, 'brass'), 0, 0.006, 0.001);
  at(lock, paint(new THREE.TorusGeometry(0.049, 0.0035, 10, 48), 'brass'), 0, 0.006, 0.004);
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2 + Math.PI / 6;
    at(lock, paint(new THREE.SphereGeometry(0.0036, 12, 8), 'iron'), Math.sin(a) * 0.0415, 0.006 + Math.cos(a) * 0.0415, 0.004);
  }
  // the part that turns, with the keyhole in it
  plug.position.set(0, 0.006, 0.004);
  at(plug, round(0.028, 0.008, 'steel'), 0, 0, 0);
  at(plug, paint(new THREE.TorusGeometry(0.028, 0.0022, 8, 40), 'iron'), 0, 0, 0.004);
  const hole = new THREE.Shape();
  hole
    .absarc(0, 0.007, 0.0085, -Math.PI * 0.3, Math.PI * 1.3)
    .lineTo(-0.0072, -0.02)
    .lineTo(0.0072, -0.02);
  at(plug, new THREE.Mesh(new THREE.ShapeGeometry(hole, 20), new THREE.MeshBasicMaterial({ color: 0x030202 })), 0, 0, 0.0046);
  glow = at(
    plug,
    new THREE.Mesh(
      new THREE.CircleGeometry(0.045, 32),
      new THREE.ShaderMaterial({
        uniforms: { power: { value: 0 } },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader:
          'varying vec2 u;uniform float power;void main(){float d=1.-smoothstep(0.,.5,length(u-.5));gl_FragColor=vec4(vec3(1.6,.72,.2)*d*d*power,1.);}',
      }),
    ),
    0,
    0,
    0.006,
  );
  // your pick: a thin hook of steel with a wrapped grip. It comes out of the keyhole towards you
  pick.position.set(0, 0.012, 0.008);
  const lean = new THREE.Group();
  lean.rotation.x = 0.62;
  pick.add(lean);
  const wire = (r0, r1, L, y, kind) => at(lean, paint(new THREE.CylinderGeometry(r1, r0, L, 12), kind), 0, y, 0);
  wire(0.0016, 0.0024, 0.085, 0.036, 'steel');
  wire(0.0046, 0.0054, 0.055, 0.104, 'leather');
  for (const y of [0.079, 0.0925, 0.106, 0.1195, 0.131]) {
    const ring = at(lean, paint(new THREE.TorusGeometry(0.0053, 0.0012, 6, 18), 'brass'), 0, y, 0);
    ring.rotation.x = Math.PI / 2 + 0.2;
  }
  // the bent iron that keeps the lock under tension
  wrench.position.copy(plug.position);
  const bar = at(wrench, paint(new THREE.BoxGeometry(0.0055, 0.1, 0.0022), 'steel'), 0, -0.068, 0.014);
  bar.rotation.x = -0.08;
  at(wrench, paint(new THREE.BoxGeometry(0.0055, 0.0022, 0.014), 'steel'), 0, -0.018, 0.009);
  // three studs. Each turns to gold when a pin is set
  for (let k = 0; k < 3; k++) {
    const s = at(lock, paint(new THREE.SphereGeometry(0.0075, 18, 12), 'iron'), (k - 1) * 0.024, k === 1 ? -0.076 : -0.0685, 0.0);
    s.scale.z = 0.6;
    s.userData = { dark: s.material, lit: new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 0.75, 0.2) }) };
    studs.push(s);
  }
}

// The old iron padlock with its brass dials takes the place of ours. Our keyhole goes over the one it has
place('padlock', (file) => {
  const metal = file.scene.getObjectByName('body').material,
    look = { name: 'padlock', map: metal.map, side: THREE.DoubleSide, dye: new THREE.Color(2.5, 2.3, 2.1) },
    keep = [plug, pick, wrench, shackle, ...studs];
  for (const c of lock.children.slice()) if (!keep.includes(c)) lock.remove(c);
  shackle.clear();
  for (const [name, parent] of [
    ['body', lock],
    ['bow', shackle],
  ])
    at(parent, paint(file.scene.getObjectByName(name).geometry, 'padlock', look), 0, 0, -0.036);
  // its bow swings open round its right end
  shackle.children[0].position.x = -HINGE.x;
  shackle.children[0].position.y = -HINGE.y;
  swings = true;
  plug.position.set(0.002, -0.07, 0.001);
  plug.scale.setScalar(0.72);
  wrench.position.copy(plug.position);
  pick.position.set(0.002, -0.066, 0.004);
  studs.forEach((s, k) => s.position.set((k - 1) * 0.024, -0.1125, 0.004));
});

let seen = null, // the lock you last had in front of you
  gone = 1, // how long ago you left it
  turned = 0,
  slip = 0;
export const slipped = () => (slip = 1);
export function drawLock(t, dt) {
  if (POLY) return;
  const L = G.lock;
  if (L) {
    if (seen !== L) turned = L.c.pins * 0.3;
    seen = L;
    gone = 0;
  } else gone += dt;
  const c = seen?.c,
    won = !L && c?.pins === 3 && G.mode === 'play' && !P.hidden && !P.down;
  // an opened lock stays for a moment, so that you see it give
  root.visible = !!L || (won && gone < 0.75);
  if (!root.visible) return;
  slip = Math.max(0, slip - dt * 4);
  const angle = seen.angle * (Math.PI / 180),
    trembling = L?.on && !calm ? Math.sin(t * 36) * 0.016 : 0,
    pop = won ? 1 - Math.pow(1 - clamp((gone - 0.08) / 0.16, 0, 1), 3) : 0;
  turned += ((won ? 1.57 : c.pins * 0.3) - turned) * Math.min(1, dt * 14);
  pick.rotation.z = -angle - trembling;
  pick.visible = !won;
  plug.rotation.z = -turned;
  wrench.rotation.z = -turned + 0.15;
  if (swings) {
    shackle.position.set(HINGE.x, HINGE.y, 0);
    shackle.rotation.z = -pop * 0.75;
  } else {
    shackle.position.y = pop * 0.034;
    shackle.rotation.y = pop * 0.5;
  }
  lock.position.set(calm ? 0 : Math.sin(t * 90) * 0.003 * slip, won ? -Math.max(0, gone - 0.4) * 0.9 : 0, 0);
  lock.rotation.set(-0.06, 0.12 + angle * 0.05, Math.sin(t * 1.1) * 0.008 - slip * 0.03);
  glow.material.uniforms.power.value = L?.glow ?? 0;
  studs.forEach((s, k) => (s.material = k < c.pins ? s.userData.lit : s.userData.dark));
  const light = P.torch ? 1.25 + Math.sin(t * 13) * 0.05 + Math.sin(t * 7.3) * 0.05 : 0.38;
  for (const m of shades) m.userData.dark ? m.userData.dark.color.setScalar(light) : m.material.color.setScalar(light);
  root.updateWorldMatrix(true, false);
  back.copy(root.matrixWorld).invert();
}
