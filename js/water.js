// The water in the flooded tunnels. It moves on its own, and rings spread from whatever walks through it.
import * as THREE from './three.js';
import { S, W, H, I, water, wading } from './map.js';
import { scene, renderer, cam, hand, torchLight, warmLights, coldLights } from './world.js';
import { LOOK, REAL, POLY, clock, picture } from './look.js';

const LEVEL = 0.2,
  N = LOOK === 'real' ? 8 : 3; // triangles per square
const points = [],
  seen = new Map(),
  index = [];
const point = (x, z) => {
  const k = x + ',' + z;
  if (!seen.has(k)) {
    seen.set(k, points.length / 3);
    points.push((x * S) / N, LEVEL, (z * S) / N);
  }
  return seen.get(k);
};
for (let z = 0; z < H; z++)
  for (let x = 0; x < W; x++)
    if (water[I(x, z)])
      for (let b = 0; b < N; b++)
        for (let a = 0; a < N; a++) {
          const [p, q, r, s] = [
            [0, 0],
            [1, 0],
            [1, 1],
            [0, 1],
          ].map(([i, j]) => point(x * N + a + i, z * N + b + j));
          (a + b) % 2 ? index.push(p, s, q, q, s, r) : index.push(p, s, r, p, r, q);
        }
const shape = new THREE.BufferGeometry();
shape.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
shape.setIndex(index);
shape.computeVertexNormals();
shape.computeBoundingSphere();
const simple = () =>
  new THREE.MeshPhongMaterial({
    color: 0x0f3a44,
    emissive: 0x01080b,
    specular: 0x9fd8dc,
    shininess: 60,
    transparent: true,
    opacity: 0.82,
    flatShading: true,
  });

/* Dark, murky water. The torch and the lamps glitter on it, and with the best graphics it mirrors the dungeon */
const RINGS = 8,
  rings = Array.from({ length: RINGS }, () => new THREE.Vector4(0, 0, -99, 0)), // where, when, how strong
  lights = [torchLight, ...warmLights, ...coldLights],
  lampAt = lights.map(() => new THREE.Vector4()),
  lampColor = lights.map(() => new THREE.Color()),
  mirror = REAL ? new THREE.WebGLRenderTarget(512, 512, { type: THREE.HalfFloatType, samples: 2 }) : null,
  flip = new THREE.Matrix4();
const murky = () =>
  new THREE.ShaderMaterial({
    transparent: true,
    defines: REAL ? { MIRROR: 1 } : {},
    uniforms: {
      t: clock,
      waves: { value: picture('water-normal') },
      mirror: { value: mirror?.texture ?? null },
      flip: { value: flip },
      rings: { value: rings },
      lampAt: { value: lampAt },
      lampColor: { value: lampColor },
      fogColor: { value: scene.fog.color },
    },
    vertexShader: `uniform mat4 flip;varying vec3 at;varying vec4 seen;
void main(){at=(modelMatrix*vec4(position,1.)).xyz;seen=flip*vec4(at,1.);gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);}`,
    fragmentShader: `uniform float t;uniform sampler2D waves,mirror;uniform vec4 rings[${RINGS}];
uniform vec4 lampAt[${lights.length}];uniform vec3 lampColor[${lights.length}];uniform vec3 fogColor;
varying vec3 at;varying vec4 seen;
void main(){
vec2 p=at.xz;
vec2 w=(texture2D(waves,p*.21+t*vec2(.011,.007)).xy-.5)+(texture2D(waves,p*.47-t*vec2(.013,.019)).xy-.5)*.6;
w*=.5;
for(int i=0;i<${RINGS};i++){vec2 d=p-rings[i].xy;float a=t-rings[i].z,r=length(d);
 if(a<4.&&r<4.5){float f=r-a*1.15;w+=d/max(r,.05)*cos(f*17.)*exp(-f*f*7.)*rings[i].w*(1.-a/4.);}}
vec3 n=normalize(vec3(w.x,1.,w.y)),v=cameraPosition-at;float far=length(v);v/=far;
float edge=.03+.97*pow(1.-max(dot(n,v),0.),5.);
vec3 c=vec3(0.),shine=vec3(0.);
for(int i=0;i<${lights.length};i++){vec3 l=lampAt[i].xyz-at;float d=length(l);l/=d;
 vec3 e=lampColor[i]*pow(max(1.-pow(d/lampAt[i].w,4.),0.),2.)/max(pow(d,1.65),.05);
 c+=e*max(dot(n,l),0.)*vec3(.0052,.0098,.0088);
 float s=max(dot(n,normalize(l+v)),0.);
 shine+=e*(pow(s,420.)*1.5+pow(s,60.)*.13);}
#ifdef MIRROR
vec2 q=seen.xy/seen.w+w*vec2(.32,.5);
vec3 m=texture2D(mirror,clamp(q,.002,.998)).rgb;
c=mix(c,m,clamp(edge*2.2+.16,0.,.9));
#endif
c+=shine;
// scum that drifts on the top
float scum=smoothstep(.56,.7,texture2D(waves,p*.09+t*.0012).x*.6+texture2D(waves,p*.9).y*.4);
c=mix(c,c*vec3(.5,.62,.34)+vec3(.0008,.0012,.0004),scum*.7);
float fog=1.-exp(-.075*.075*far*far);
gl_FragColor=vec4(mix(c,fogColor,fog),mix(.945,.99,edge));
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
  });
const surface = new THREE.Mesh(shape, POLY ? simple() : murky());
surface.receiveShadow = true;
scene.add(surface);
const pos = shape.attributes.position;
// what you see upside down in the water: the same room, drawn from below the surface
const below = new THREE.PerspectiveCamera();
surface.onBeforeRender = () => {
  if (!mirror || below.busy) return;
  below.busy = true;
  below.copy(cam, false);
  below.matrixAutoUpdate = below.matrixWorldAutoUpdate = false;
  const over = new THREE.Matrix4().set(1, 0, 0, 0, 0, -1, 0, 2 * LEVEL, 0, 0, 1, 0, 0, 0, 0, 1);
  // turning the picture round once more keeps front and back sides the right way
  below.matrixWorld.multiplyMatrices(over, cam.matrixWorld).multiply(new THREE.Matrix4().makeScale(1, -1, 1));
  below.matrixWorldInverse.copy(below.matrixWorld).invert();
  below.projectionMatrix.copy(cam.projectionMatrix);
  // nothing under the water may show in the mirror
  const cut = new THREE.Plane(new THREE.Vector3(0, 1, 0), -LEVEL).applyMatrix4(below.matrixWorldInverse),
    c = new THREE.Vector4(cut.normal.x, cut.normal.y, cut.normal.z, cut.constant),
    e = below.projectionMatrix.elements,
    q = new THREE.Vector4((Math.sign(c.x) + e[8]) / e[0], (Math.sign(c.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
  c.multiplyScalar(2 / c.dot(q));
  e[2] = c.x;
  e[6] = c.y;
  e[10] = c.z + 1;
  e[14] = c.w;
  below.projectionMatrixInverse.copy(below.projectionMatrix).invert();
  flip.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
  flip.multiply(below.projectionMatrix).multiply(below.matrixWorldInverse);
  const target = renderer.getRenderTarget(),
    shadows = renderer.shadowMap.autoUpdate,
    held = hand.visible;
  surface.visible = hand.visible = false;
  renderer.shadowMap.autoUpdate = false;
  renderer.setRenderTarget(mirror);
  renderer.clear();
  renderer.render(scene, below);
  renderer.setRenderTarget(target);
  renderer.shadowMap.autoUpdate = shadows;
  surface.visible = true;
  hand.visible = held;
  below.busy = false;
};
let ring = 0,
  drip = 0;
const steps = new Map();
function addRing(x, z, t, strong) {
  rings[ring++ % RINGS].set(x, z, t, strong);
}
const wetSquares = [];
for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) if (water[I(x, z)]) wetSquares.push([x, z]);
export function waterTick(t, calm, near, ...walkers) {
  surface.visible = near.x < 32 && near.z < 50 && near.z > 4;
  if (!surface.visible) return;
  const wet = walkers.filter((w) => w.speed > 0.2 && wading(w.x, w.z)),
    slow = calm ? 0.3 : 1;
  if (!POLY) {
    lights.forEach((l, i) => {
      lampAt[i].set(l.position.x, l.position.y, l.position.z, l.distance || 9);
      lampColor[i].copy(l.color).multiplyScalar(l.intensity);
    });
    // a ring for every step in the water, and now and then for a drop from the ceiling
    walkers.forEach((w, i) => {
      if (!wet.includes(w) || t < (steps.get(i) ?? 0)) return;
      steps.set(i, t + 0.75 / Math.max(1, w.speed));
      addRing(w.x, w.z, t, 0.16 + Math.min(0.2, w.speed * 0.05));
    });
    if (t > drip) {
      drip = t + 0.5 + Math.random() * 1.6;
      const near2 = wetSquares.filter(([x, z]) => Math.hypot((x + 0.5) * S - near.x, (z + 0.5) * S - near.z) < 9);
      if (near2.length) {
        const [x, z] = near2[(Math.random() * near2.length) | 0];
        addRing((x + Math.random()) * S, (z + Math.random()) * S, t, 0.13);
      }
    }
    return;
  }
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      z = pos.getZ(i);
    let y = LEVEL + (Math.sin(x * 1.7 + t * 0.9 * slow) + Math.sin(z * 2.1 - t * 0.7 * slow + x)) * 0.012;
    for (const w of wet) {
      const d = Math.hypot(x - w.x, z - w.z);
      if (d < 4) y += Math.sin(d * 5 - t * 9) * 0.035 * Math.min(1, w.speed / 2) * (1 - d / 4);
    }
    pos.setY(i, y);
  }
  pos.needsUpdate = true;
}
