// Moonlight in the air: soft rays with mist and streaks in them, the light they leave on the floor, and the sky above the grate
import * as THREE from './three.js';
import { clock, REAL } from './look.js';

const NOISE = `float h(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float mist(vec2 p){return n(p)*.6+n(p*2.3)*.28${REAL ? '+n(p*5.1)*.12' : '+.06'};}`;
const add = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
const END = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}';

// For a cone without lids. Its sides fade where you look along them, so that you never see an edge.
// tall = its height, bars = it falls through an iron grate. `opacity` can be changed as with any other material
export function rayLook({ tall, power = 1, bars = 0 }) {
  const m = new THREE.ShaderMaterial({
    ...add,
    side: THREE.DoubleSide,
    uniforms: {
      t: clock,
      tall: { value: tall },
      power: { value: REAL ? power : power * 0.6 }, // the light look has no soft limit for bright things
      see: { value: 1 },
      id: { value: Math.random() * 40 },
    },
    vertexShader: `varying vec3 at,world,side,eye;
void main(){at=position;vec4 w=modelMatrix*vec4(position,1.);world=w.xyz;side=mat3(modelMatrix)*normal;eye=cameraPosition-w.xyz;
gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader: `varying vec3 at,world,side,eye;uniform float t,tall,power,see,id;
${NOISE}
void main(){float up=clamp(at.y/tall+.5,0.,1.),far=length(eye);
vec2 flat_=normalize(eye.xz+1e-4);
float edge=abs(dot(normalize(side.xz+1e-4),flat_));
edge=edge*edge*(3.-2.*edge);edge*=edge;
float round_=atan(at.z,at.x);
float streak=.35+1.1*n(vec2(round_*3.2+id,id+t*.03))*n(vec2(round_*8.+id*2.,t*.05));
${bars ? 'float wide=mix(2.,1.1,up);float gap=.5+.5*cos(at.x/wide*15.);streak*=mix(.45,1.35,smoothstep(.2,.75,gap));' : ''}
float air=.35+1.1*mist(vec2(world.x+world.z,world.y*.8)*1.1+vec2(t*.045,-t*.03)+id);
float fall=smoothstep(0.,.3,up)*mix(.35,1.,up)*smoothstep(1.,.72,up);
float near=smoothstep(.5,4.5,far);
vec3 c=mix(vec3(.30,.46,.72),vec3(.62,.78,1.),up*up);
gl_FragColor=vec4(c*edge*streak*air*fall*near*power*see,1.);${END}`,
  });
  Object.defineProperty(m, 'opacity', {
    get: () => m.uniforms.see.value,
    set: (v) => m.uniforms && (m.uniforms.see.value = v),
  });
  return m;
}

// The patch of light where a ray lands
export function pool(x, z, r, power) {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(r * 2, r * 2),
    new THREE.ShaderMaterial({
      ...add,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -8,
      uniforms: { t: clock, power: { value: power }, id: { value: Math.random() * 40 } },
      vertexShader: 'varying vec2 u;void main(){u=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec2 u;uniform float t,power,id;
${NOISE}
void main(){float d=length(u*vec2(1.,1.25)+(vec2(n(u*2.+id),n(u*2.+id+9.))-.5)*.5);
gl_FragColor=vec4(vec3(.34,.5,.78)*pow(max(0.,1.-d),1.6)*(.5+mist(u*2.5+id+t*.03))*power,1.);${END}`,
    }),
  );
  m.rotation.x = -Math.PI / 2;
  m.position.set(x, 0.035, z);
  m.renderOrder = 3;
  return m;
}

// Clouds in front of the moon
export const nightSky = () =>
  new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { t: clock },
    vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec2 u;uniform float t;
${NOISE}
void main(){vec2 p=(u-vec2(.56,.5))*vec2(6.,2.);float d=length(p),cloud=mist(p*.8+vec2(t*.05,2.))*.75+mist(p*2.1-vec2(t*.03,0.))*.35;
vec3 c=vec3(.012,.02,.04)+vec3(.16,.24,.38)*exp(-d*1.1)*(1.3-cloud)+vec3(1.1,1.2,1.3)*smoothstep(.34,.3,d)*smoothstep(.95,.35,cloud);
gl_FragColor=vec4(c,1.);${END}`,
  });
