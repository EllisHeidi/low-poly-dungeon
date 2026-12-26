// Draws the picture. With the best graphics, bright things glow, the corners are darker and there is a little film grain.
import * as THREE from './three.js';
import { REAL } from './look.js';
import { renderer, scene, cam } from './world.js';
import { EffectComposer } from './lib/post/EffectComposer.js';
import { RenderPass } from './lib/post/RenderPass.js';
import { UnrealBloomPass } from './lib/post/UnrealBloomPass.js';
import { OutputPass } from './lib/post/OutputPass.js';
import { ShaderPass } from './lib/post/ShaderPass.js';

let composer = null;
if (REAL) {
  const size = () => renderer.getDrawingBufferSize(new THREE.Vector2()),
    z = size();
  composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(z.x, z.y, { type: THREE.HalfFloatType, samples: 4 }));
  composer.setPixelRatio(1);
  composer.addPass(new RenderPass(scene, cam));
  composer.addPass(new UnrealBloomPass(z, 0.2, 0.55, 0.85));
  composer.addPass(new OutputPass());
  composer.addPass(
    new ShaderPass({
      uniforms: { tDiffuse: { value: null }, seed: { value: 0 } },
      vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: `varying vec2 u;uniform sampler2D tDiffuse;uniform float seed;
float h(vec2 p){return fract(sin(dot(p,vec2(12.98,78.2)))*43758.5);}
void main(){vec3 c=texture2D(tDiffuse,u).rgb;c*=mix(.6,1.,smoothstep(.95,.25,length(u-.5)));
gl_FragColor=vec4(c+(h(u*917.+seed)-.5)*.02,1.);}`,
    }),
  );
  const fit = () => composer.setSize(...size());
  fit();
  addEventListener('resize', fit); // world.js has already changed the size by now
  let slow = 0;
  addEventListener('simpler', () => {
    if (++slow > 1)
      composer = null; // still too slow with fewer pixels: leave the glow out
    else fit();
  });
}
/* Gets every material ready before the first picture. The graphics card works on many of them at the same time,
   instead of one after the other while the page stands still */
export async function warmUp() {
  if (composer) renderer.setRenderTarget(composer.readBuffer); // what they are drawn on decides how they are made
  const ready = renderer.compileAsync(scene, cam).catch(() => {});
  renderer.setRenderTarget(null);
  await Promise.race([ready, new Promise((r) => setTimeout(r, 15000))]);
}
let count = 0;
if (REAL) renderer.shadowMap.autoUpdate = false;
export function draw() {
  // the shadows are drawn again every second frame, which nobody can see and saves a lot of work
  if (REAL && (++count & 1 || count < 9)) renderer.shadowMap.needsUpdate = true;
  if (!composer) return renderer.render(scene, cam);
  composer.passes.at(-1).uniforms.seed.value = Math.random();
  composer.render();
}
