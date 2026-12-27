import * as THREE from '../vendor/three.module.js';
import { H, U, mat, pass, rt, floorY } from './glsl.js?v=1a114aa';
import { Water } from './water.js?v=1a114aa';
import { buildRoom } from './room.js?v=1a114aa';
import { Screen, Spray } from './screen.js?v=1a114aa';
import { Post, makeNoise } from './post.js?v=1a114aa';
import { Director } from './director.js?v=1a114aa';
import { shareTab, listen, Finder } from './source.js?v=1a114aa';

const $ = s => document.querySelector(s);
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t;
const ss = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

const r = new THREE.WebGLRenderer({ canvas: $('canvas'), antialias: false, powerPreference: 'high-performance', alpha: false, stencil: false, depth: false });
r.outputColorSpace = THREE.LinearSRGBColorSpace; r.toneMapping = THREE.NoToneMapping; r.info.autoReset = false; r.setPixelRatio(1);
const gl = r.getContext(), cam = new THREE.PerspectiveCamera(47, 16 / 9, 0.12, 110); U.uNF.value.set(0.12, 110);
U.uNoise.value = makeNoise(r).texture;

// the picture: a clean copy with mips, and a tiny slow one that lights the room
const frame = rt(1920, 1080, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 16 });
const tiny = [0, 1].map(() => rt(32, 18, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }));
const mFrame = mat('uniform sampler2D v; uniform vec4 crop; uniform vec2 fit; void main(){ vec2 q=(vUv-.5)*fit+.5; if(q!=clamp(q,0.,1.)){ o=vec4(0.,0.,0.,1.); return; } vec2 u=mix(crop.xy,crop.zw,q); vec3 c=texture(v,vec2(u.x,u.y)).rgb; c=mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c)); o=vec4(c,1.); }', { v: { value: null }, crop: { value: new THREE.Vector4(0, 0, 1, 1) }, fit: { value: new THREE.Vector2(1, 1) } });
const mTiny = mat('uniform sampler2D f, p; uniform float k; void main(){ vec3 c=vec3(0.); for(int y=0;y<4;y++) for(int x=0;x<4;x++) c+=textureLod(f,vUv+(vec2(x,y)-1.5)/vec2(128.,72.),4.).rgb; o=vec4(mix(texture(p,vUv).rgb,c/16.,k),1.); }', { f: { value: frame.texture }, p: { value: null }, k: { value: 1 } });
pass(r, mat('void main(){ o=vec4(0.,0.,0.,1.); }'), frame); U.uFrame.value = frame.texture; U.uTiny.value = tiny[0].texture;
const eyeT = [0, 1].map(() => rt(1, 1)); const mEye = mat('uniform sampler2D f, p; uniform float k; void main(){ o=mix(texture(p,vec2(.5)),textureLod(f,vec2(.5),6.),k); }', { f: { value: null }, p: { value: null }, k: { value: 1 } });
for (const t of eyeT) pass(r, mat('void main(){ o=vec4(.12); }'), t); U.uEye.value = eyeT[0].texture;
let vtex = null, seen = null, fresh1 = true; // the film's picture goes to the card only when it has changed
function follow(v) { if (seen === v) return; seen = v; fresh1 = true; const next = () => { if (seen !== v) return; fresh1 = true; v.requestVideoFrameCallback(next); }; v.requestVideoFrameCallback?.(next); }
const keep = rt(960, 540), mKeep = mat('uniform sampler2D a; uniform float k; void main(){ o=vec4(texture(a,vUv).rgb,k); }', { a: { value: null }, k: { value: 1 } }, { p: { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor } }); let kept = 0;
function remember(k) { mKeep.uniforms.a.value = k ? keep.texture : frame.texture; mKeep.uniforms.k.value = k || 1; r.autoClear = false; pass(r, mKeep, k ? frame : keep); r.autoClear = true; }
function takePicture(video, dt) {
  if (video && video.readyState >= 2) {
    if (!vtex || vtex.image !== video || video.width !== video.videoWidth || video.height !== video.videoHeight) { video.width = video.videoWidth; video.height = video.videoHeight; vtex?.dispose(); vtex = new THREE.VideoTexture(video); vtex.colorSpace = THREE.NoColorSpace; vtex.minFilter = vtex.magFilter = THREE.LinearFilter; vtex.generateMipmaps = false; }
    follow(video); if (fresh1 || dt > 1 || !video.requestVideoFrameCallback) { vtex.needsUpdate = true; fresh1 = false; }
    { const c = mFrame.uniforms.crop.value, a = (c.z - c.x) * video.videoWidth / ((c.w - c.y) * video.videoHeight) / (16 / 9); const k = a < 1 ? Math.min(1, a * 1.12) : Math.max(1, a / 1.12); // a square or a wide film fills the screen, a little stretched, a little trimmed; a tall one keeps its shape
      if (a < .7 || a > 1.5) mFrame.uniforms.fit.value.set(a < 1 ? 1 / a : 1, a > 1 ? a : 1); else mFrame.uniforms.fit.value.set(k > 1 ? 1 / k : 1, k < 1 ? k : 1); }
    mFrame.uniforms.v.value = vtex; pass(r, mFrame, frame);
    if (dir.phase === 'drain') remember(ss(0, 2, dir.sinceDrain)); else if (dir.energy > .35 && dir.quiet < .1 && E.t - kept > 4) { kept = E.t; remember(0); }
  }
  mTiny.uniforms.p.value = tiny[0].texture; mTiny.uniforms.k.value = 1 - Math.exp(-dt / 0.09); pass(r, mTiny, tiny[1]); tiny.reverse(); U.uTiny.value = tiny[0].texture;
  mEye.uniforms.f.value = tiny[0].texture; mEye.uniforms.p.value = eyeT[0].texture; mEye.uniforms.k.value = 1 - Math.exp(-dt / 2.5); pass(r, mEye, eyeT[1]); eyeT.reverse(); U.uEye.value = eyeT[0].texture;
}

const fresco = new THREE.TextureLoader().load(new URL('../assets/ceiling.jpg', import.meta.url).href); fresco.colorSpace = THREE.SRGBColorSpace; fresco.flipY = false; fresco.anisotropy = 8;
const water = new Water(r, null), room = buildRoom(r, { fresco }), screen = new Screen(r), spray = new Spray(r, water.bed), post = new Post(r);
const sRoom = new THREE.Scene(); sRoom.add(room.group, screen.mesh); const sWet = new THREE.Scene(); sWet.add(water.mesh, screen.skin, spray.mesh, screen.fall); screen.fall.renderOrder = -1; water.mesh.renderOrder = 0; screen.skin.renderOrder = 1; spray.mesh.renderOrder = 2;
// dust in the beam
{ const n = 2600, p = new Float32Array(n * 3); for (let i = 0; i < n; i++) { p[i * 3] = Math.random(); p[i * 3 + 1] = Math.random(); p[i * 3 + 2] = Math.random(); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const m = mat(`in float a_, z_; in vec3 c_; void main(){ vec2 q=gl_PointCoord*2.-1.; float r=dot(q,q); if(r>1.) discard; o=vec4(c_*a_*(1.-r)*(1.-r),0.); }`, {}, { vert: `VERT`, p: { transparent: true, blending: THREE.AdditiveBlending } });
  m.vertexShader = m.fragmentShader.slice(0, m.fragmentShader.indexOf('layout(location=0)')) + `out float a_, z_; out vec3 c_; void main(){ vec3 h=position; vec3 p=vec3((h.x-.5)*22.,h.y*15.+1.,mix(-14.,8.6,h.z)); p+=vec3(sin(uT*.11+h.y*40.),sin(uT*.07+h.z*50.),cos(uT*.09+h.x*60.))*vec3(.9,.7,.9); p.y=mod(p.y-uT*.03,15.)+1.;
    vec3 b=vec3(0.,17.5,30.); float k=(b.z-ZS)/(b.z-p.z); vec3 q=b+(p-b)*k; vec2 uv=vec2(q.x/SCRW+.5,(q.y-SCRY)/SCRH); vec2 e=smoothstep(vec2(0.),vec2(.04),uv)*smoothstep(vec2(0.),vec2(.04),1.-uv);
    vec4 m=viewMatrix*vec4(p,1.); z_=-m.z; gl_Position=projectionMatrix*m; float s=uRes.y*.0075/max(.6,z_)*(.5+h.x); gl_PointSize=max(1.3,s*2.); a_=min(1.,s*s)*(.5+.5*sin(uT*(.6+h.x)+h.y*70.))*smoothstep(.8,2.5,z_)*step(uLevel+.2,p.y);
    c_=(textureLod(uTiny,uv,1.).rgb*e.x*e.y*uPic*smoothstep(abs(uv.x-.5)*2.-.05,abs(uv.x-.5)*2.+.05,uCurtain*1.08)*.55+vec3(1.,.6,.3)*.05*(uHouse+.1*uSconce)); }`;
  const d = new THREE.Points(g, m); d.frustumCulled = false; d.renderOrder = 3; m.depthTest = true; sWet.add(d); }

// buffers
let A, M, R2, scale = 1, W = 0, Hh = 0;
function size() {
  const w = Math.max(64, Math.round(innerWidth * devicePixelRatio)), h = Math.max(64, Math.round(innerHeight * devicePixelRatio)); r.setSize(w, h, false); W = Math.round(w * scale); Hh = Math.round(h * scale);
  for (const t of [A, M, R2]) { t?.depthTexture?.dispose(); t?.dispose(); }
  A = new THREE.WebGLRenderTarget(W, Hh, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(W, Hh, THREE.UnsignedIntType) });
  M = new THREE.WebGLRenderTarget(W, Hh, { type: THREE.HalfFloatType, depthTexture: new THREE.DepthTexture(W, Hh, THREE.UnsignedIntType) });
  R2 = new THREE.WebGLRenderTarget(W >> 1, Hh >> 1, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  post.size(W, Hh); U.uRes.value.set(W, Hh); U.uScene.value = A.texture; U.uSceneD.value = A.depthTexture; U.uRefl.value = R2.texture;
  const a = w / h; cam.aspect = a; cam.fov = a > 1.6 ? 47 : Math.min(84, 2 * Math.atan(Math.tan(24 * Math.PI / 180) * 1.6 / a) * 180 / Math.PI); cam.updateProjectionMatrix();
}

// what the water is doing where we sit
const probeT = rt(4, 1, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
const mProbe = mat(`uniform sampler2D bed; uniform vec2 at; vec4 S(vec2 q){ return vec4(texture(uSim,simUV(q)).x+texture(bed,simUV(q)).x,texture(uSim,simUV(q)).xyz); }
  void main(){ int i=int(gl_FragCoord.x); if(i==0){ float s=0.,h=0.; for(int y=0;y<14;y++) for(int x=0;x<8;x++){ vec4 a=S(vec2((float(x)+.5)/8.*34.-17.,(float(y)+.5)/14.*40.-17.)); s+=a.y; h+=a.x*step(.05,a.y); } o=vec4(s/112.,h/112.,0.,0.); }
    else if(i==1){ float s=0.; for(int k=0;k<9;k++) s+=S(at+vec2(k%3-1,k/3-1)*.7).x; vec4 c=S(at); o=vec4(s/9.,c.y,c.zw); }
    else if(i==2){ o=vec4(S(at+vec2(1.6,0.)).x-S(at-vec2(1.6,0.)).x,S(at+vec2(0.,1.6)).x-S(at-vec2(0.,1.6)).x,0.,0.); }
    else { float m=0.; for(int k=0;k<20;k++) m=max(m,S(at+vec2(float(k%5)-2.,-float(k/5))*.6).x); o=vec4(m,0.,0.,0.); } }`, { bed: { value: water.bed }, at: { value: new THREE.Vector2(0, H.seatZ) } });
const probe = new Float32Array(16); let probing = false;
function readProbe(sync) { if (!water.wake) { probe.fill(0); return; } pass(r, mProbe, probeT); if (sync) r.readRenderTargetPixels(probeT, 0, 0, 4, 1, probe); else if (!probing) { probing = true; const b = new Float32Array(16); r.readRenderTargetPixelsAsync(probeT, 0, 0, 4, 1, b).then(() => { probe.set(b); probing = false; }, () => { probing = false; }); } }

// ---------------------------------------------------------------- the evening
const dir = new Director();
const E = { t: 0, sinceStart: -1, shake: 0, blast: 0, surge: 0, level: 0, camY: 0, camV: 0, lift: 0, roll: 0, pitchW: 0, calm: 0, look: 0, sway: [0, 0], swayV: [0, 0], rough: 1, dark: 0, pic: 0, tookOver: 0, silentFilm: false, energy: .5, kicks: 0 };
const wvOn = () => !!E.wv;
function fresh() { water.reset(); screen.reset(); spray.reset(); Object.assign(E, { sinceStart: -1, shake: 0, blast: 0, surge: 0, level: 0, wv: null, camV: 0, lift: 0, roll: 0, pitchW: 0, calm: 0, rough: 1, tookOver: 0, camY: 0, drainT: 0, rest: 0 }); probe.fill(0); U.uWave.value.w = 0;
  Object.assign(U.uFlood, { value: 0 }); U.uLevel.value = 0; U.uSoft.value = 0; U.uCurtain.value = 0; U.uReveal.value = 1; U.uMap.value.set(-22, 11, 34, 0); E.dark = 1; }

function onEvent(e) {
  const f = dir.temper;
  if (e.type === 'start') { if (E.sinceStart < 0) E.sinceStart = 0; }
  else if (e.type === 'kick') {
    E.kicks++;
    if (dir.phase === 'solid') screen.hit(e.power * mix(.35, 1, f) * (.15 + .95 * dir.soft));
    else if (dir.phase === 'flood' && dir.sinceBurst > 1.2) {
      const quiet = 1 - .85 * E.calm, side = (E.kicks & 1 ? 1 : -1) * (1.5 + Math.random() * 4.5);
      water.hit(side, H.seatZ - mix(9, 6.5, f) - Math.random() * 6, e.power * mix(.62, .95, f) * quiet * (.6 + .4 * E.energy), mix(3.1, 2.1, f));
      E.push = Math.max(E.push || 0, e.power * mix(8, 13, f) * quiet); E.shake = Math.max(E.shake, .10 * f * e.power);
    }
  } else if (e.type === 'burst') { E.still = f < .38; // a tender song gets no breaker: the screen lets go and a clear pool rises through the hall
    screen.burst(e.power * (E.still ? .6 : 1)); if (E.still) { water.fill(2.7, .6); E.burstPow = .3; E.blast = .08; E.shake = .12; return; }
    water.fill(mix(8, 13.6, e.power), 7 * e.power * e.power); E.blast = .20 + .15 * e.power; E.shake = e.power * .9; E.burstPow = e.power; E.wv = { t: 0, z: -19.6, h: mix(4.6, 8.2, e.power), v: mix(6.2, 7.6, e.power), flood: false, seed: Math.random() * 9 }; }
  else if (e.type === 'surge') { if (E.rest > 0 && E.rest < mix(12, 6, f) && e.power > .5) E.rest = 0; E.surge = Math.min(3, E.surge + 1.2 + 1.8 * e.power); E.push = 26 * e.power; E.shake = Math.max(E.shake, .35 * e.power); }
}

function step(dt, sync) {
  E.t += dt; U.uT.value = E.t;
  for (const e of dir.take()) onEvent(e);
  const f = dir.temper, ph = dir.phase, tb = dir.sinceBurst;
  if (E.silentFilm && E.sinceStart < 0) E.sinceStart = 0;
  if (E.sinceStart >= 0) E.sinceStart += dt;
  const ts = E.sinceStart; E.dark = Math.max(0, E.dark - dt * .7);
  E.energy += (dir.energy - E.energy) * (1 - Math.exp(-dt / .8));

  // lamps and curtain
  let open = ts < 0 ? 0 : ss(1.7, 7.2, ts), house = ts < 0 ? 1 : 1 - ss(.6, 6.2, ts);
  if (ph === 'drain') { const c = ss(10.5, 15.5, dir.sinceDrain); open *= 1 - c; house = Math.max(house, .35 * ss(3, 9, dir.sinceDrain), ss(12.5, 17, dir.sinceDrain)); }
  U.uCurtain.value = open; U.uHouse.value += (house - U.uHouse.value) * (1 - Math.exp(-dt / .5));
  const tender = 1 - f; U.uSconce.value += (mix(1, ph === 'flood' ? mix(.20, .62, tender) : mix(.42, .6, tender), 1 - house) - U.uSconce.value) * (1 - Math.exp(-dt / 1.2));
  U.uBass.value += (dir.bass * (ph === 'wait' ? 0 : 1) - U.uBass.value) * (1 - Math.exp(-dt / .05)); U.uTemper.value = f;

  // the screen
  if (ph === 'solid' || ph === 'wait') U.uSoft.value = ph === 'wait' ? 0 : dir.soft;
  screen.step(dt); E.pic += ((ph === 'flood' ? 0 : 1) - E.pic) * (1 - Math.exp(-dt / (ph === 'flood' ? .55 : 1.5)));
  U.uPic.value = E.pic * (ph === 'drain' ? ss(5, 9, dir.sinceDrain) : 1);

  // the water
  const m = U.uMap.value;
  let calmT = 0; const o = { eta: -100, rate: 0, both: false, drag: .02, foamTau: mix(1.6, 3.4, f), push: 0, sink: 0 };
  if (ph === 'flood') {
    const pw = E.burstPow, mean = probe[1]; E.surge *= Math.exp(-dt / 9);
    const want = mix(2.2, 3.6, f) + mix(7.4, 6.9, f) * (1 - Math.exp(-Math.max(0, tb - 1) / mix(46, 24, f))) + E.surge * .5 + (E.energy - .7) * 1.2 - E.calm * .5; E.want = Math.min(10.8, want);
    const head = clamp((E.want - mean) * .9, -.4, mix(.9, 3.2, f)); const first = mix(8, 13.2, pw);
    o.eta = mix(first, E.want + head + E.surge * .5, ss(mix(3.5, 1.6, pw), mix(9, 5, pw), tb)); if (pw < .7) o.eta = Math.min(o.eta, mix(6.5, 13, pw) + tb * .4);
    o.rate = 5; o.both = tb > 9; calmT = tb > 7 ? Math.max(dir.calm, tender * .12) : 0;
    if (E.still) { o.eta = mix(2.7 + tb * .38, E.want + clamp((E.want - mean) * .9, -.4, .9), ss(6, 14, tb)); calmT = Math.max(calmT, mix(.86, .38, ss(24, 34, tb)) * ss(.6, 2.5, tb)); }
    // every song gets its still water: the first dip that offers itself, and with patience an ordinary bar
    E.rest = (E.rest ?? 0) - dt; if (E.rest > 0) calmT = Math.max(calmT, .97); else if (!wvOn() && tb > 26) { const wait = -E.rest; if (dir.calm > mix(.34, .0, ss(24, 75, wait)) || wait > 90) E.rest = mix(20, 13, f); }
    o.drag = mix(.02, 1.1, E.calm * E.calm); o.push = E.push || 0; E.push = (E.push || 0) * Math.exp(-dt / .09);
  }
  if (ph === 'drain') { const q = dir.sinceDrain; o.eta = -1; o.rate = 5; o.both = true; o.sink = mix(.15, 1.1, ss(1, 6, q)) * (E.hurry ? 2 : 1); o.drag = .05; calmT = .3; }
  E.calm += (calmT - E.calm) * (1 - Math.exp(-dt / (calmT > E.calm ? 2.2 : .7)));
  E.rough += (clamp(mix(.7, 1, f) * (1 - E.calm * .97) * (.55 + .45 * E.energy)) - E.rough) * (1 - Math.exp(-dt / 1.1));
  U.uCalm.value = E.calm; U.uRough.value = E.rough;
  water.step(dt, o); readProbe(sync); U.uUp.value = m.w;
  { const w = ph === 'flood' && E.still && tb < 26 ? .75 * ss(.05, .9, tb) * (1 - ss(14, 26, tb)) : ph === 'flood' ? ss(.8, 4.5, tb) * mix(.55, 1, f) * (1 - E.calm * .97) * (.45 + .55 * E.energy) : 0; const k = screen.fall.material.uniforms.uFlow; k.value += (w - k.value) * (1 - Math.exp(-dt / (E.still && tb < 6 ? .3 : 1.3))); screen.fall.visible = k.value > .01; }
  const lev = water.wake ? probe[1] : 0; E.level += (lev - E.level) * (1 - Math.exp(-dt / .35)); U.uLevel.value = E.level;
  const fl = ph === 'flood' ? 1 : ph === 'drain' ? 1 - ss(5, 11, dir.sinceDrain) : 0; U.uFlood.value += (fl - U.uFlood.value) * (1 - Math.exp(-dt / .4));
  // the breaker on its way to us
  const wv = E.wv; if (wv) { wv.t += dt; wv.z += (wv.v + (wv.flood ? 0 : .55 * wv.t)) * dt; const run = (wv.z + 19.6) / (H.seatZ + 19.6);
    const ph = wv.flood ? ss(.05, .5, run) * 1.25 + ss(.5, .85, run) * 1.6 : .30 * ss(.02, .4, run); // it stays a whole, glassy swell
    const grow = wv.flood ? ss(0, 1.3, wv.t) : mix(.8, 1, ss(0, .8, wv.t)), w = ss(0, wv.flood ? .8 : .18, wv.t) * (1 - ss(.99, 1.22, run));
    U.uWave.value.set(wv.z, wv.h * grow * (1 - .30 * ss(.6, .95, run)), Math.min(3, ph), w); U.uWave2.value.set(wv.flood ? E.level - .15 : mix(.5, 1.5, ss(.1, .9, run)), mix(11.4, 18.4, wv.flood ? ss(.3, 1.6, wv.t) : ss(.25, 1.5, wv.t)), wv.seed, 0); if (run > 1.5) { E.wv = null; U.uWave.value.w = 0; } } else U.uWave.value.w = 0;
  E.blast = Math.max(0, E.blast - dt);
  spray.step(dt, screen, { speed: wv ? wv.v + .55 * wv.t : 8, blast: E.blast > 0 && ph === 'flood' ? .5 : 0, drip: ph === 'solid' ? .25 * ss(.35, .9, U.uSoft.value) : 0, amount: wv && !wv.flood ? 0 : ph === 'flood' ? mix(.12, .5, f) * (1 - E.calm) : 0 });

  // how the picture is stretched over the water
  if (ph === 'flood') { const go = 1 - Math.exp(-Math.max(0, tb) / mix(2.4, 1.0, E.burstPow)); const bot = mix(-18, mix(3.6, 5.0, E.calm), go); m.x = mix(-20.5, mix(-21.5, -15.5, E.calm), go); m.y = bot; m.w = Math.exp(-tb / mix(2.0, .9, E.burstPow)); m.z = mix(H.scrW, mix(33, 30, E.calm), go); }
  if (ph === 'drain') { const q = ss(1, 9, dir.sinceDrain); m.y = mix(m.y, mix(6.5, -15, q), .08); m.z = mix(m.z, mix(33, H.scrW, q), .05); m.w = ss(4, 9, dir.sinceDrain);
    const back = ss(4.5, 8.5, dir.sinceDrain); if (dir.sinceDrain > 4.5 && !screen.mesh.visible) { screen.mesh.visible = true; } U.uReveal.value = back * 1.05 - .05; U.uSoft.value = 1 - ss(5, 11, dir.sinceDrain);
    if (dir.sinceDrain > 18.5 || (dir.sinceDrain > 7 && dir.loud > .8)) { const again = dir.loud > .5 && dir.sinceDrain < 18.4; fresh(); dir.reset(); if (!again && E.silentFilm) E.silentFilm = false; } else if (dir.loud > .8) E.hurry = true; }
  if (ph !== 'drain') E.hurry = false;
  room.chand.rotation.x = E.sway[0]; room.chand.rotation.z = E.sway[1];
  for (const i of [0, 1]) { const kick = (i ? 1 : .6) * (U.uBass.value - .35) * Math.sin(E.t * (i ? 1.9 : 2.3)) * .05 * (ph === 'wait' ? 0 : 1); E.swayV[i] += (-E.sway[i] * 3.0 - E.swayV[i] * .35 + kick * (1 + 2 * f) + (E.shake > .5 ? (Math.random() - .5) * 1.2 : 0)) * dt; E.sway[i] += E.swayV[i] * dt; }
  camera(dt, ph, tb, f, ts);
}

const v3 = (x, y, z) => new THREE.Vector3(x, y, z), aim = v3(0, 7, -20), eye = v3(0, 0, 0);
const seatEye = floorY(H.seatZ) + 1.32;
function camera(dt, ph, tb, f, ts) {
  const wet = water.wake ? probe[5] : 0, here = water.wake ? probe[4] : 0, crest = water.wake ? probe[12] : 0; E.shake *= Math.exp(-dt / .45);
  // a body in water: carried up by what is under it, falling back slower
  const deep = ss(.4, 3.2, E.level), up = mix(1.5, mix(4.3, 6.4, E.calm), (E.still ? ss(1, 9, tb) : ss(3, 13, tb)) * (E.still ? ss(.15, 1.2, E.level) : deep));
  const W4 = U.uWave.value, bump = W4.w * W4.y * .72 * Math.exp(-(((W4.x - (W4.x < H.seatZ ? 0 : 2) - H.seatZ) / (W4.x < H.seatZ ? 5.2 : 7)) ** 2));
  const target0 = ph === 'flood' || ph === 'drain' ? Math.max(seatEye, wet > .35 ? here + up : seatEye, crest > seatEye - .6 ? crest + .55 : 0) : seatEye;
  const target = Math.max(target0, bump > .15 ? U.uWave2.value.x + bump + .9 : 0);
  if (!E.camY) E.camY = seatEye; const k = target > E.camY ? 11 : 3.2; E.camV += ((target - E.camY) * k - E.camV * 4.2) * dt; E.camY = Math.max(E.camY + E.camV * dt, crest > .5 && !(W4.w > .5) ? crest + .35 : 0, bump > .3 ? U.uWave2.value.x + bump * 1.0 : 0);
  const a = 1 - Math.exp(-dt / .5); E.roll += (clamp(-probe[8] * .06, -.07, .07) * (1 - E.calm) - E.roll) * a; E.pitchW += (clamp(probe[9] * .03, -.05, .05) * (1 - E.calm) - E.pitchW) * a;
  E.lift += (deep * ss(2.5, 10, tb) * (ph === 'flood' || ph === 'drain' ? 1 : 0) - E.lift) * (1 - Math.exp(-dt / 1.6));
  const T = E.t, sx = .9 + Math.sin(T * .11) * .22, drift = Math.sin(T * .061 + 1) * 1.7;
  // first look: the ceiling and its lamps, then down to the curtain
  const intro = ts < 0 ? .72 + .06 * Math.sin(T * .15) : 1 - ss(.2, 5.6, ts), idle = ph === 'solid' ? Math.max(0, Math.sin(T * .13 - 1)) ** 3 * .16 : 0;
  let pitch = Math.atan2(7.6 - E.camY, H.seatZ + 20) + (intro * .34 + idle * .10); let yaw = -.03 + drift * .012;
  const float_ = -mix(mix(.27, .31, f), .60, E.calm) + Math.sin(T * .083) * .035; pitch = mix(pitch, float_, E.lift);
  // high up, now and then, the eye goes to the painted ceiling
  E.gaze = (E.gaze || 0) + ((ph === 'flood' ? ss(.35, .9, Math.sin(tb * .13 - 2.2)) * (1 - ss(.45, .8, E.calm)) * ss(5.5, 7.5, E.level) : 0) - (E.gaze || 0)) * (1 - Math.exp(-dt / 1.8)); pitch = mix(pitch, .15, E.gaze); yaw += Math.sin(T * .047 + .6) * .13 * E.lift;
  const j = E.shake; pitch += E.pitchW + (Math.sin(T * 31) + Math.sin(T * 47 + 1)) * .0035 * j; yaw += (Math.sin(T * 27 + 2) + Math.sin(T * 41)) * .003 * j;
  const push = ph === 'solid' ? ss(8, 50, dir.music) * 1.6 : 1.6 * (1 - E.lift);
  eye.set(sx, E.camY + Math.sin(T * .5) * .012 + .10 * Math.sin(T * .37) * E.lift, H.seatZ + .7 - push * .5); cam.position.copy(eye);
  aim.set(eye.x + Math.sin(yaw) * Math.cos(pitch), eye.y + Math.sin(pitch), eye.z - Math.cos(yaw) * Math.cos(pitch)); cam.up.set(Math.sin(E.roll), Math.cos(E.roll), 0); cam.lookAt(aim); cam.updateMatrixWorld();
}

const cam2 = new THREE.PerspectiveCamera(); cam2.matrixAutoUpdate = false; cam2.matrixWorldAutoUpdate = false; const mir = new THREE.Matrix4(), PV = new THREE.Matrix4(), INV = new THREE.Matrix4(); let frames = 0;
const mCopy = mat('uniform sampler2D s, z; void main(){ o=texture(s,vUv); gl_FragDepth=texture(z,vUv).x; }', { s: { value: null }, z: { value: null } }, { p: { depthTest: true, depthWrite: true, depthFunc: THREE.AlwaysDepth } });
function draw() {
  frames++; r.info.reset(); U.uCam.value.copy(cam.position); const wet = water.wake && E.level > .02 || dir.phase === 'flood' && water.wake;
  if (wet && E.level > .5) {
    const L = E.level; mir.set(1, 0, 0, 0, 0, -1, 0, 2 * L, 0, 0, 1, 0, 0, 0, 0, 1); cam2.projectionMatrix.copy(cam.projectionMatrix); cam2.projectionMatrixInverse.copy(cam.projectionMatrixInverse); cam2.matrixWorld.multiplyMatrices(mir, cam.matrixWorld); cam2.matrixWorldInverse.multiplyMatrices(cam.matrixWorldInverse, mir);
    U.uCam.value.set(cam.position.x, 2 * L - cam.position.y, cam.position.z); U.uClipY.value = L - .15; U.uReflOn.value = 0; room.seats.visible = false; r.setRenderTarget(R2); r.setClearColor(0, 1); r.clear(); r.render(sRoom, cam2); room.seats.visible = true;
    if (screen.fall.visible) { const w = sWet.children.map(c => c.visible); sWet.children.forEach(c => { c.visible = c === screen.fall; }); r.autoClear = false; r.render(sWet, cam2); r.autoClear = true; sWet.children.forEach((c, i) => { c.visible = w[i]; }); }
    U.uCam.value.copy(cam.position); U.uClipY.value = -100; U.uReflOn.value = 1; U.uReflM.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
  } else U.uReflOn.value = 0;
  r.setRenderTarget(A); r.setClearColor(0, 1); r.clear(); r.render(sRoom, cam);
  mCopy.uniforms.s.value = A.texture; mCopy.uniforms.z.value = A.depthTexture; pass(r, mCopy, M);
  water.mesh.visible = !!water.wake; r.autoClear = false; r.setRenderTarget(M); r.render(sWet, cam); r.autoClear = true;
  INV.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).invert();
  post.run(M.texture, M.depthTexture, INV, frames % 61, (1 - E.dark) * bright);
}
let bright = 1;

// ---------------------------------------------------------------- running
let src = null, ears = [], finder = null, last = 0, running = false, ac = null; const stat = { fps: 0, gpu: 0, errors: [] };
addEventListener('error', e => stat.errors.push(String(e.message))); addEventListener('unhandledrejection', e => stat.errors.push(String(e.reason)));
// the card's own time per frame decides how sharp we can afford to be
const tq = gl.getExtension('EXT_disjoint_timer_query_webgl2'); let query = null, waitQ = null, gAvg = 0, gN = 0, slow = 0; const STEPS = [1, .86, .74, .64, .55]; let qi = 0;
function govern(ms) { slow += (ms - slow) * .03; gN++; if (gN < 90) return; const g = gAvg || slow * .8; if ((g > 14.6 || slow > 19) && qi < STEPS.length - 1) { qi++; scale = STEPS[qi]; size(); gN = 0; } else if (g < 7.2 && slow < 17.6 && qi > 0) { qi--; scale = STEPS[qi]; size(); gN = -600; } }
function loop(now) {
  requestAnimationFrame(loop); const ms = Math.min(200, now - last); last = now; const dt = Math.min(.05, ms / 1000);
  const j0 = performance.now(); while (ears.length) dir.push(ears.shift());
  if (tq && !query && !waitQ) { query = gl.createQuery(); gl.beginQuery(tq.TIME_ELAPSED_EXT, query); }
  takePicture(src?.video, dt); step(dt, false); draw();
  if (query) { gl.endQuery(tq.TIME_ELAPSED_EXT); waitQ = query; query = null; }
  if (waitQ && gl.getQueryParameter(waitQ, gl.QUERY_RESULT_AVAILABLE)) { if (!gl.getParameter(tq.GPU_DISJOINT_EXT)) { const g = gl.getQueryParameter(waitQ, gl.QUERY_RESULT) / 1e6; gAvg = gAvg ? gAvg + (g - gAvg) * .08 : g; } gl.deleteQuery(waitQ); waitQ = null; }
  stat.js = performance.now() - j0; govern(ms); stat.gpu = gAvg; stat.ms = slow; stat.frames = frames; stat.onFrame?.(now, ms);
}

const say = t => { $('#say').textContent = t; };
let open = shareTab;
const again = t => { src?.stream?.getTracks().forEach(t => t.stop()); src = null; ac?.close(); ac = null; $('#go').disabled = false; say(t); };
async function start() {
  $('#go').disabled = true; say('');
  try { src = await open(); } catch (e) { return again(e.name === 'NotAllowedError' ? 'Nothing was shared. Press “Choose the tab” to try again.' : 'The tab could not be shared. Press “Choose the tab” to try again.'); }
  if (!src.live) stat.video = src.video;
  if (!src.hasSound) return again('That share came without sound. Press “Choose the tab” again, pick a tab, and switch its audio on.');
  try { ac = await listen(src, f => { ears.push(f); if (ears.length > 400) ears.shift(); stat.onFeat?.(f); }); } catch { return again('The sound could not be opened. Press “Choose the tab” to try again.'); }
  mFrame.uniforms.crop.value.set(0, 0, 1, 1);
  running = true; if (src.live) { finder = new Finder(); src.stream.getVideoTracks()[0].addEventListener('ended', leave); watch(); } else { src.video.play(); src.video.onended = () => dir.end(); }
  document.body.classList.add('playing'); navigator.wakeLock?.request('screen').catch(() => {});
}
function leave(t = '') { dir.end(); running = false; setTimeout(() => { if (running) return; if (dir.phase === 'drain') { fresh(); dir.reset(); } src = null; ac?.close(); ac = null; $('#go').disabled = false; say(typeof t === 'string' ? t : ''); document.body.classList.remove('playing', 'note'); }, dir.phase === 'drain' ? 17000 : 800); }
// every so often: where in the tab is the film, and is there anything to hear or see
function watch() {
  const s = src; let quiet = 0, n = 0; const tick = () => {
    if (src !== s || !running) return; n++;
    let c = finder.look(s.video); if (c) { const i = (c[2] - c[0]) * .005, j = (c[3] - c[1]) * .008, a = c[0] > 0 ? i : 0, b = c[1] > 0 ? j : 0, d = c[2] < 1 ? i : 0, e = c[3] < 1 ? j : 0; ( mFrame.uniforms.crop.value).set(c[0] + a, 1 - c[3] + e, c[2] - d, 1 - c[1] - b); } // a hair inside, so no page shows at the edge
    quiet = dir.loud > 0 || dir.phase !== 'wait' ? 0 : quiet + 1; const waiting = dir.phase === 'wait' && E.sinceStart < 0;
    if (waiting && quiet > 24) { say(finder.dark ? 'The shared tab is dark and silent: start your video there and the curtain will open.' : 'The shared tab is silent: start your video there, unmuted, and the curtain will open.'); document.body.classList.add('note'); } else document.body.classList.remove('note');
    setTimeout(tick, finder.settled ? 250 : 125); }; tick();
}


size(); addEventListener('resize', size);
$('#go').onclick = start; let idle; addEventListener('mousemove', () => { document.body.classList.add('awake'); clearTimeout(idle); idle = setTimeout(() => document.body.classList.remove('awake'), 1600); });
const full = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(); addEventListener('dblclick', e => { if (!e.target.closest('form, a, button')) full(); }); addEventListener('keydown', e => { if (e.key === 'f' && !e.ctrlKey && !e.metaKey && !e.target.closest?.('input')) full(); });
// play a flood once behind the closed door, so that nothing has to be built at the moment of the burst
{ E.dark = 1; dir.temper = .9; step(1 / 60, false); draw(); onEvent({ type: 'burst', power: .9 }); dir.phase = 'flood'; dir.sinceBurst = .1; for (let i = 0; i < 3; i++) { step(1 / 60, false); draw(); }
  dir.sinceBurst = 12; screen.fall.material.uniforms.uFlow.value = .5; step(1 / 60, false); draw(); remember(0); remember(.5); dir.phase = 'drain'; dir.sinceDrain = 5; step(1 / 60, false); draw(); fresh(); dir.temper = .5; dir.reset(); screen.fall.visible = false; screen.fall.material.uniforms.uFlow.value = 0; }
camera(.016, 'wait', 0, .5, -1); fresh(); E.dark = 1; requestAnimationFrame(t => { last = t; loop(t); }); document.body.classList.add('ready'); $('#go').disabled = false;
