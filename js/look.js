// How everything looks: the pictures on stone, wood, metal and skin, and the three graphics settings.
//   real  = rounded stones, wet floors, mirrors in the water, glowing fire
//   light = the same pictures on simple shapes, for phones and older computers
//   poly  = the low-poly look the game started with, and the fastest
import * as THREE from './three.js';
import { rnd, touchy } from './util.js';

const SETTINGS = ['real', 'light', 'poly'];
export const LOOK = (() => {
  let v = new URLSearchParams(location.search).get('look');
  try {
    v ??= localStorage.getItem('dungeon-look');
  } catch (e) {}
  return SETTINGS.includes(v) ? v : touchy ? 'light' : 'real';
})();
export const REAL = LOOK === 'real',
  POLY = LOOK === 'poly';
export const clock = { value: 0 }; // time for everything that moves by itself, such as fire and water

/* ---------- Pictures ---------- */
const waiting = [];
export function picture(name) {
  let done;
  waiting.push(new Promise((r) => (done = r)));
  const t = new THREE.TextureLoader().load(`images/surfaces/${name}.webp`, done, undefined, done);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = REAL ? 8 : 2;
  return t;
}
// anything else the loading screen should wait for
export const waitFor = (promise) => waiting.push(promise.catch(() => {}));
export const picturesArrived = () => Promise.all(waiting);

/* ---------- Which material a colour stands for ---------- */
const BRASS = new Set([0xd6a040, 0xb08a3e]),
  IRONS = new Set([0x34302f, 0x453f36, 0x2b211c, 0x3c3734, 0x3a3533, 0x3b332f, 0x15151a, 0x4c4c57]);
export function kindOf(color, isStone) {
  if (BRASS.has(color)) return 'brass';
  if (IRONS.has(color)) return 'metal';
  if (isStone) return 'stone';
  const h = new THREE.Color(color).getHSL({}, THREE.SRGBColorSpace);
  if (h.s < 0.09 && h.l > 0.3 && h.l < 0.65) return 'metal';
  if (h.s > 0.26 && h.h > 0.03 && h.h < 0.13 && h.l < 0.5) return 'wood';
  return 'stone';
}
// real things are less colourful than painted ones
const GREY = {
  stone: [0.55, 0.35],
  floor: [0.6, 0.35],
  wood: [0.35, 0.1],
  metal: [0.4, 0.4],
  brass: [0.1, 0.1],
  cloth: [0.25, 0.1],
  rock: [0.6, 0.35],
  moss: [0.2, 0.1],
};
export function tone(color, kind) {
  if (POLY) return color;
  const l = color.r * 0.3 + color.g * 0.55 + color.b * 0.15;
  return color.lerp(new THREE.Color(l, l, l), GREY[kind][REAL ? 0 : 1]);
}
// Where each triangle lies on the picture, seen from the side it faces most. Wood grain runs along the longest side
const SIZE = { wood: 1.1, metal: 1.6, brass: 1.6, cloth: 1.4, rock: 0.7, moss: 1.8 };
export function layPicture(geo, flat, kind) {
  const p = flat.attributes.position,
    ou = Math.random() * 7,
    ov = Math.random() * 7,
    k = SIZE[kind] ?? 0.62,
    out = [],
    a = [0, 0, 0],
    b = [0, 0, 0];
  geo.computeBoundingBox();
  const s = geo.boundingBox.getSize(new THREE.Vector3()),
    along = kind !== 'wood' ? -1 : s.x >= s.y && s.x >= s.z ? 0 : s.y >= s.z ? 1 : 2;
  for (let i = 0; i < p.count; i += 3) {
    for (let c = 0; c < 3; c++) {
      a[c] = p.getComponent(i + 1, c) - p.getComponent(i, c);
      b[c] = p.getComponent(i + 2, c) - p.getComponent(i, c);
    }
    const n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]].map(Math.abs),
      m = n.indexOf(Math.max(...n));
    let [u, v] = m === 0 ? [2, 1] : m === 1 ? [0, 2] : [0, 1];
    if (v === along) [u, v] = [v, u];
    for (let j = 0; j < 3; j++) out.push(p.getComponent(i + j, u) * k + ou, p.getComponent(i + j, v) * k + ov);
  }
  return out;
}
// one number for a place, to a tenth of a millimetre: corners at the same place get the same one
const spot = ([x, y, z]) => (Math.round(x * 1e4) + 1e5) * 4e10 + (Math.round(y * 1e4) + 1e5) * 2e5 + Math.round(z * 1e4) + 1e5;
// A block with soft, worn edges and a bumpy surface. open: without its back, which is inside the wall. r = how round, bump = how rough, step = size of its triangles
export function carved(w, h, d, r, bump, step, open) {
  const n = (L, most) => Math.min(most, Math.max(3, Math.round(L / step))),
    g = new THREE.BoxGeometry(w, h, d, n(w, 7), n(h, 7), open ? 2 : n(d, 3)),
    p = g.attributes.position,
    nn = g.attributes.normal,
    half = [w / 2, h / 2, d / 2],
    waves = [];
  for (let k = 0; k < 9; k++) {
    const f = k < 5 ? 9 : 28;
    waves.push([rnd(-f, f), rnd(-f, f), rnd(-f, f), rnd(0, 6), k < 5 ? 0.3 : 0.12]);
  }
  const same = [];
  for (let i = 0; i < p.count; i++) {
    const q = [p.getX(i), p.getY(i), p.getZ(i)];
    same.push(spot(q));
    const inner = q.map((v, k) => Math.max(r - half[k], Math.min(half[k] - r, v)));
    let dir = q.map((v, k) => v - inner[k]);
    const L = Math.hypot(...dir) || 1;
    dir = dir.map((v) => v / L);
    let b = 0;
    for (const f of waves) b += Math.sin(f[0] * q[0] + f[1] * q[1] + f[2] * q[2] + f[3]) * f[4];
    const worn = dir.filter((v) => Math.abs(v) > 0.3).length > 1 ? 1.6 : 1,
      o = r + b * bump * worn;
    p.setXYZ(i, inner[0] + dir[0] * o, inner[1] + dir[1] * o, inner[2] + dir[2] * o);
  }
  if (open) g.setIndex([...g.index.array].slice(0, g.groups[5].start));
  // the six sides share their normals, so the light runs softly over the edges
  g.computeVertexNormals();
  const sum = new Map();
  for (let i = 0; i < p.count; i++) {
    let a = sum.get(same[i]);
    if (!a) sum.set(same[i], (a = new THREE.Vector3()));
    a.x += nn.getX(i);
    a.y += nn.getY(i);
    a.z += nn.getZ(i);
  }
  for (const a of sum.values()) a.normalize();
  for (let i = 0; i < p.count; i++) {
    const a = sum.get(same[i]);
    nn.setXYZ(i, a.x, a.y, a.z);
  }
  g.userData.smooth = true;
  return g;
}

// Skulls, rocks and moss: a round version of a ball that was made from a few flat sides
export function boulder(ball, bump) {
  const big = ball.parameters.radius,
    g = new THREE.IcosahedronGeometry(big, big < 0.12 ? 2 : big < 0.4 ? 3 : 5),
    p = g.attributes.position,
    waves = Array.from({ length: 7 }, (_, k) =>
      [0, 1, 2].map(() => rnd(-1, 1) * (k < 4 ? 2.2 : 7)).concat(rnd(6), k < 4 ? 0.4 : 0.14),
    );
  ball.computeBoundingBox();
  const s = ball.boundingBox.getSize(new THREE.Vector3()).multiplyScalar(ball.parameters.detail ? 1 : 0.8),
    m = ball.boundingBox.getCenter(new THREE.Vector3()),
    was = new THREE.IcosahedronGeometry(big, ball.parameters.detail);
  was.computeBoundingBox();
  const o = was.boundingBox.getSize(new THREE.Vector3());
  for (let i = 0; i < p.count; i++) {
    const q = [p.getX(i) / big, p.getY(i) / big, p.getZ(i) / big];
    let b = 1;
    for (const w of waves) b += Math.sin(w[0] * q[0] + w[1] * q[1] + w[2] * q[2] + w[3]) * w[4] * (bump / big);
    p.setXYZ(i, m.x + (q[0] * b * big * s.x) / o.x, m.y + (q[1] * b * big * s.y) / o.y, m.z + (q[2] * b * big * s.z) / o.z);
  }
  // points in the same place share their normal
  g.computeVertexNormals();
  const n = g.attributes.normal,
    sum = new Map(),
    keys = [];
  for (let i = 0; i < p.count; i++) {
    keys[i] = spot([p.getX(i), p.getY(i), p.getZ(i)]);
    if (!sum.has(keys[i])) sum.set(keys[i], new THREE.Vector3());
    sum.get(keys[i]).add(m.fromBufferAttribute(n, i));
  }
  for (const a of sum.values()) a.normalize();
  for (let i = 0; i < p.count; i++) n.setXYZ(i, ...sum.get(keys[i]));
  g.userData.smooth = true;
  return g;
}

/* ---------- Materials ---------- */
export const looks = {};
// Damp and dirt that depend on the place in the dungeon: puddles on the floor, moss and grime low on the walls
const PLACE = `varying vec3 vAt;varying vec3 vUp;float wetness;
float hh(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hh(i),hh(i+vec2(1,0)),f.x),mix(hh(i+vec2(0,1)),hh(i+vec2(1,1)),f.x),f.y);}
float clouds(vec2 p){return vn(p)*.6+vn(p*2.9)*.28+vn(p*8.7)*.12;}`;
function placed(m, floor) {
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vAt;varying vec3 vUp;')
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvAt=(modelMatrix*vec4(position,1.)).xyz;vUp=mat3(modelMatrix)*normal;',
      );
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + PLACE)
      .replace(
        '#include <map_fragment>',
        '#include <map_fragment>\n' +
          (floor
            ? `wetness=smoothstep(.45,.62,clouds(vAt.xz*.8)-vAt.y*2.5);
diffuseColor.rgb*=mix(1.,.42,wetness);`
            : `vec2 wall=vec2(vAt.x+vAt.z,vAt.y);
float damp=clouds(wall*vec2(.9,.45)),low=smoothstep(1.3,0.,vAt.y);
wetness=smoothstep(.56,.74,damp+low*.12)*.8;
diffuseColor.rgb*=mix(1.,.55,wetness)*mix(1.,.62,low*low);
float green=smoothstep(.5,.72,clouds(wall*1.7+7.)*.8+low*.2+max(vUp.y,0.)*.12);
diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.62,.95,.42),green*.75);`),
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,${floor ? '.16' : '.42'},wetness);`,
      );
    if (floor)
      sh.fragmentShader = sh.fragmentShader.replace(
        '#include <normal_fragment_maps>',
        'vec3 still=normal;\n#include <normal_fragment_maps>\nnormal=normalize(mix(normal,still,wetness*.8));',
      );
  };
  m.customProgramCacheKey = () => (floor ? 'floor' : 'wall');
}
if (!POLY) {
  const files = {},
    file = (n) => (files[n] ??= picture(n));
  const make = (name, bright, bumps, more) => {
    const m = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: file(name + '-color'),
      normalMap: file(name + '-normal'),
      roughnessMap: file(name + '-rough'),
      normalScale: new THREE.Vector2(bumps, bumps),
      ...more,
    });
    m.color.setScalar(bright); // the pictures are saved at half brightness, so that light spots are not cut off
    return m;
  };
  looks.stone = make('stone', 2, REAL ? 1.1 : 0.7);
  looks.floor = make('stone', 2, REAL ? 1 : 0.7);
  placed(looks.stone, false);
  placed(looks.floor, true);
  looks.wood = make('wood', 2, 1, { roughness: 0.95 });
  looks.metal = make('metal', 4, 1, { metalness: 0.55, roughness: 0.75 });
  looks.brass = make('metal', 2.4, 0.6, { metalness: 0.75, roughness: 0.5 });
  looks.cloth = make('stone', 2, 0.3);
  looks.rock = make('rock', 1.7, REAL ? 1.7 : 1);
  placed(looks.rock, false);
  looks.moss = make('moss', 1.05, 1.8);
  looks.barrel = make('barrel', 0.5, 1);
  looks.barrel.vertexColors = false;
}

/* ---------- Fire ---------- */
export function fire(size) {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(0.26, 0.42),
    new THREE.ShaderMaterial({
      uniforms: { t: clock, id: { value: Math.random() * 50 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      // it always faces you
      vertexShader: `varying vec2 u;void main(){u=uv;vec4 c=modelViewMatrix*vec4(0.,position.y,0.,1.);
c.x+=position.x*length(modelMatrix[0].xyz);gl_Position=projectionMatrix*c;}`,
      fragmentShader: `varying vec2 u;uniform float t,id;
float h(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){return n(p)*.5+n(p*2.1)*.27+n(p*4.3)*.14+n(p*8.7)*.08;}
void main(){float y=u.y,x=(u.x-.5)*2.,s=t*2.6+id;
x+=(fb(vec2(u.x*3.+id,y*3.-s))-.5)*1.1*y+(n(vec2(u.x*9.,y*8.-s*2.2))-.5)*.35*y;
float w=.5*pow(max(1.-y,0.),.75)*smoothstep(-.02,.22,y)+.02,d=abs(x)/w;
float a=smoothstep(1.,.15,d)*smoothstep(1.,.55,y+.25*fb(vec2(u.x*6.,y*5.-s*1.3)));
a*=.55+.75*fb(vec2(u.x*5.+id,y*4.-s));
float core=smoothstep(.75,0.,d)*smoothstep(.75,.05,y);
vec3 c=mix(vec3(1.4,.22,.02),vec3(2.,.78,.14),smoothstep(.15,.7,a));c=mix(c,vec3(1.9,1.35,.62),core*.85);
gl_FragColor=vec4(c*a*${REAL ? '1.1' : '.5'},a);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
    }),
  );
  m.position.y = 0.155 * size;
  m.scale.setScalar(size);
  m.renderOrder = 9;
  const g = new THREE.Group();
  g.add(m);
  return g;
}
