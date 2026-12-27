import * as THREE from '../vendor/three.module.js';

// The house, in metres. x across, y up, z towards the audience's back wall. The screen hangs at z = -20.
export const H = {
  W: 17, zS: -20, zStage: -29, zBack: 24, zApron: -16.4, stageY: 1.2,
  scrW: 19.2, scrH: 10.8, scrY: 2.0,          // the screen: width, height, bottom edge
  openW: 10.6, openTop: 14.8,                 // half width of the arch, its crown
  wallTop: 17.0, ceil: 21.8, seatZ: 7.1,
  DX: 0.1, NX: 340, NZ: 530,                  // water grid
};
export const floorY = z => z < H.zApron ? H.stageY : Math.max(0, (z + 13) * 0.07);

// uniforms every material shares
export const U = {
  uT: { value: 0 }, uFrame: { value: null }, uEye: { value: null }, uUp: { value: 0 }, uWave: { value: new THREE.Vector4(-40, 0, 0, 0) }, uWave2: { value: new THREE.Vector4(0, 10, 0, 0) }, uTiny: { value: null },
  uSim: { value: null }, uFoam: { value: null }, uNoise: { value: null }, uScene: { value: null }, uSceneD: { value: null },
  uRefl: { value: null }, uReflM: { value: new THREE.Matrix4() }, uReflOn: { value: 0 },
  uRes: { value: new THREE.Vector2(1, 1) }, uNF: { value: new THREE.Vector2(0.1, 120) },
  uMap: { value: new THREE.Vector4(-22, 11, 34, 0) },   // picture on the water: z of its top edge, z of its bottom edge, width, how much of it still stands upright
  uLevel: { value: 0 },          // mean water level
  uFlood: { value: 0 },          // 0 dry .. 1 the water is the light
  uPic: { value: 0 },            // light of the hanging screen (0 once it has burst, or behind the curtain)
  uCurtain: { value: 0 }, uHouse: { value: 1 }, uSconce: { value: 1 }, uSoft: { value: 0 }, uCalm: { value: 0 }, uTemper: { value: 0.5 },
  uBass: { value: 0 }, uGlow: { value: 1 }, uRough: { value: 1 }, uClipY: { value: -100 }, uCam: { value: new THREE.Vector3() },
  uReveal: { value: 1 },
};

const f = v => { const s = String(v); return /[.e]/.test(s) ? s : s + '.0'; };
export const COMMON = /* glsl */`
precision highp float; precision highp int; precision highp sampler2D;
#define PI 3.14159265
#define HW ${f(H.W)}
#define ZS ${f(H.zS)}
#define ZST ${f(H.zStage)}
#define ZB ${f(H.zBack)}
#define SCRW ${f(H.scrW)}
#define SCRH ${f(H.scrH)}
#define SCRY ${f(H.scrY)}
#define DX ${f(H.DX)}
#define NX ${f(H.NX)}
#define NZ ${f(H.NZ)}
uniform float uT, uLevel, uFlood, uPic, uCurtain, uHouse, uSconce, uSoft, uCalm, uTemper, uBass, uGlow, uRough, uClipY, uReveal;
uniform vec2 uRes, uNF; uniform vec4 uMap; uniform vec3 uCam;
uniform float uUp;
uniform sampler2D uEye, uFrame, uTiny, uSim, uFoam, uNoise;
float sat(float x){ return clamp(x,0.,1.); }
float lum(vec3 c){ return dot(c, vec3(.2126,.7152,.0722)); }
// the eye gets used to a dark film: light it throws on the room is judged against its own average
float eyeGain(){ return clamp(.20/(lum(texture(uEye,vec2(.5)).rgb)+.012),.75,4.2); }
float hash1(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec3 hash3(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yxz+33.33); return fract((q.xxy+q.yzz)*q.zyx); }
float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash1(i),hash1(i+vec2(1,0)),f.x),mix(hash1(i+vec2(0,1)),hash1(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*vnoise(p); p=p*2.03+17.1; a*=.5; } return s; }
vec2 simUV(vec2 xz){ return vec2((xz.x+HW)/(NX*DX), (xz.y-ZST)/(NZ*DX)); }
// where on the picture a point of the water lies. The top of the picture is the far end, by the stage.
vec2 picUV(vec2 xz, float y){
  float v=(xz.y-uMap.y)/(uMap.x-uMap.y);
  float wall=(y-SCRY)/SCRH;
  vec2 uv=vec2(.5+xz.x/uMap.z, mix(v,wall,uMap.w));
  return uv;
}
vec2 mirror(vec2 uv){ vec2 m=mod(uv,2.); return mix(m,2.-m,step(1.,m)); }
`;
export const VERT_FS = /* glsl */`out vec2 vUv; void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }`;

// full screen passes
const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
const cam = new THREE.Camera(), scene = new THREE.Scene(), quad = new THREE.Mesh(tri); quad.frustumCulled = false; scene.add(quad);
export function mat(frag, uniforms = {}, o = {}) {
  return new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: o.vert ?? VERT_FS, fragmentShader: COMMON + (o.vert ? '' : 'in vec2 vUv;\n') + (o.noOut ? '' : 'layout(location=0) out vec4 o;\n') + frag,
    uniforms: { ...U, ...uniforms }, depthTest: false, depthWrite: false, ...(o.p ?? {}) });
}
export function pass(r, m, target, clear = false) { quad.material = m; r.setRenderTarget(target); if (clear) r.clear(); r.render(scene, cam); }
export function rt(w, h, o = {}) {
  return new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, ...o });
}
