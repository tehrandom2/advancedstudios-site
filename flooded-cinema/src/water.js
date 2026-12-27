import * as THREE from '../vendor/three.module.js';
import { H, U, COMMON, mat, pass, rt, floorY } from './glsl.js?v=1a114aa';
import { LIGHT } from './light.js?v=1a114aa';
import { BREAKER } from './breaker.js?v=1a114aa';

const { NX, NZ, DX } = H;

export const WAVES = /* glsl */`
// flow mapped ripple slope and foam lace. xy slope, z lace
vec3 flowTex(vec2 xz, vec2 vel, float scale, float drift){
  float a=fract(uT*.42), b=fract(uT*.42+.5), w=abs(1.-2.*a);
  vec2 d=vec2(drift*.13,-drift*.09)*uT; vel*=1.1;
  vec4 p=texture(uNoise,(xz-vel*(a-.5)+d)*scale), q=texture(uNoise,(xz-vel*(b-.5)+d)*scale+.37);
  vec4 m=mix(p,q,w); return vec3(m.yz,m.w);
}
vec4 simAt(vec2 xz){ return texture(uSim, simUV(xz)); }
`;

export class Water {
  constructor(r, noise) {
    this.r = r; this.noise = noise;
    const F = { type: THREE.FloatType, wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping };
    this.S = [rt(NX, NZ, F), rt(NX, NZ, F)]; this.Fm = [rt(NX, NZ), rt(NX, NZ)];
    this.bed = this.makeBed();
    const common = /* glsl */`
      uniform sampler2D s, bed; uniform float dt; uniform vec4 src; uniform vec4 kick; uniform float push;
      vec4 S(ivec2 p){ return texelFetch(s, clamp(p,ivec2(0),ivec2(NX-1.,NZ-1.)),0); }
      vec2 B(ivec2 p){ return texelFetch(bed, clamp(p,ivec2(0),ivec2(NX-1.,NZ-1.)),0).xy; }
      vec2 pos(ivec2 p){ return (vec2(p)+.5)*DX+vec2(-HW,ZST); }`;
    this.mV = mat(common + /* glsl */`
      void main(){
        ivec2 p=ivec2(gl_FragCoord.xy), X=ivec2(1,0), Y=ivec2(0,1); vec2 sz=vec2(NX,NZ);
        vec4 c=S(p), l=S(p-X), d=S(p-Y), rr=S(p+X), t=S(p+Y); vec2 b=B(p), bl=B(p-X), bd=B(p-Y);
        float eta=c.x+b.x, el=l.x+bl.x, ed=d.x+bd.x;
        vec2 fu=vec2(c.y,.25*(c.z+t.z+l.z+S(p-X+Y).z)), fw=vec2(.25*(c.y+rr.y+d.y+S(p+X-Y).y),c.z);
        float u=texture(s,(gl_FragCoord.xy-fu*dt/DX)/sz).y, w=texture(s,(gl_FragCoord.xy-fw*dt/DX)/sz).z;
        u=mix(u,.25*(l.y+rr.y+d.y+t.y),.012); w=mix(w,.25*(l.z+rr.z+d.z+t.z),.012);
        u-=9.81*dt*(eta-el)/DX; w-=9.81*dt*(eta-ed)/DX;
        float hu=max(c.x,l.x), hw=max(c.x,d.x);
        if((c.x<=1e-3&&b.x>el)||(l.x<=1e-3&&bl.x>eta)||hu<2e-3) u=0.;
        if((c.x<=1e-3&&b.x>ed)||(d.x<=1e-3&&bd.x>eta)||hw<2e-3) w=0.;
        // the rows of seats drag on shallow water; deep water only slowly forgets
        float cf=.035; u/=1.+dt*(cf*abs(u)/max(hu,.12)+src.w); w/=1.+dt*(cf*abs(w)/max(hw,.12)+src.w);
        if(p.x==0||b.y>.5||bl.y>.5) u=0.; if(p.y==0||b.y>.5||bd.y>.5) w=0.;
        vec2 q=pos(p); w+=push*dt*smoothstep(-23.,-20.,q.y)*smoothstep(-13.,-17.,q.y)*step(.1,c.x);
        float vm=.47*DX/dt; o=vec4(c.x,clamp(u,-vm,vm),clamp(w,-vm,vm),0.);
      }`, { s: { value: null }, bed: { value: this.bed }, dt: { value: 0 }, src: { value: new THREE.Vector4() }, kick: { value: new THREE.Vector4() }, push: { value: 0 } });
    this.mH = mat(common + /* glsl */`
      uniform vec4 kick2; uniform float sink;
      float drum(vec2 q, vec4 k){ vec2 d=(q-k.xy)/k.w; float r=dot(d,d); return k.z*(1.-r*.5)*exp(-r*.5); }
      void main(){
        ivec2 p=ivec2(gl_FragCoord.xy), X=ivec2(1,0), Y=ivec2(0,1);
        vec4 c=S(p), l=S(p-X), d=S(p-Y), rr=S(p+X), t=S(p+Y); vec2 b=B(p);
        float ur=p.x==int(NX)-1?0.:rr.y, wt=p.y==int(NZ)-1?0.:t.z;
        float fl=c.y*(c.y>0.?l.x:c.x), fr=ur*(ur>0.?c.x:rr.x), fd=c.z*(c.z>0.?d.x:c.x), ft=wt*(wt>0.?c.x:t.x);
        float h=c.x-dt/DX*(fr-fl+ft-fd);
        vec2 q=pos(p);
        if(b.y<.5){
          // where the picture keeps coming from: the stage house behind the arch
          float in_=smoothstep(-20.6,-21.6,q.y); float gap=src.x-(h+b.x);
          h+=in_*dt*src.y*(src.z>.5?gap:max(gap,0.));
          if(h>.25) h+=(drum(q,kick)+drum(q,kick2))*min(1.,h*.4);
        }
        h-=sink*dt; o=vec4(clamp(h,0.,24.),c.yz,0.);
      }`, { ...this.mV.uniforms, kick2: { value: new THREE.Vector4(0, 0, 0, 1) }, sink: { value: 0 } });
    this.mF = mat(/* glsl */`
      uniform sampler2D s, f, bed; uniform float dt, tau;
      void main(){
        vec2 px=1./vec2(NX,NZ); vec4 c=texture(s,vUv); vec4 b=texture(bed,vUv);
        vec2 v=c.yz; float wet=smoothstep(.01,.08,c.x);
        vec4 a=texture(f,vUv-v*dt/DX*px);
        float ex=texture(s,vUv+vec2(px.x,0)).x+texture(bed,vUv+vec2(px.x,0)).x-texture(s,vUv-vec2(px.x,0)).x-texture(bed,vUv-vec2(px.x,0)).x;
        float ez=texture(s,vUv+vec2(0,px.y)).x+texture(bed,vUv+vec2(0,px.y)).x-texture(s,vUv-vec2(0,px.y)).x-texture(bed,vUv-vec2(0,px.y)).x;
        float slope=length(vec2(ex,ez))/(2.*DX);
        float div=(texture(s,vUv+vec2(px.x,0)).y-texture(s,vUv-vec2(px.x,0)).y+texture(s,vUv+vec2(0,px.y)).z-texture(s,vUv-vec2(0,px.y)).z)/(2.*DX);
        float sp=length(v);
        float gen=smoothstep(.32,1.1,slope)*smoothstep(1.,4.,sp)*1.6+smoothstep(1.2,5.,-div)*smoothstep(1.,3.,sp)+smoothstep(.5,.05,c.x)*smoothstep(1.5,5.,sp)*1.2;
        float fo=a.x*exp(-dt/tau)+gen*dt*4.5*wet, tu=a.w*exp(-dt/.9)+gen*dt*6.*wet;
        vec2 D=(a.yz-v*dt)*exp(-dt/1.7); float L=length(D); D*=min(1.,4.5/max(L,1e-3));
        o=vec4(min(fo,1.25)*mix(.9,1.,wet),D,min(tu,1.5));
      }`, { s: { value: null }, f: { value: null }, bed: { value: this.bed }, dt: { value: 0 }, tau: { value: 3 } });
    this.mClear = mat('void main(){ o=vec4(0.); }');
    this.mFill = mat('uniform sampler2D bed; uniform float eta, push; void main(){ vec2 b=texture(bed,vUv).xy; float z=vUv.y*NZ*DX+ZST; bool in_=z<-20.05&&b.y<.5; o=vec4(in_?max(0.,eta-b.x):0.,0.,in_?push:0.,0.); }', { bed: { value: this.bed }, eta: { value: 13 }, push: { value: 0 } });
    this.eta = 0; this.rate = 0; this.kicks = []; this.pushV = 0; this.wake = 0;
    this.mesh = this.makeMesh();
    this.reset();
  }

  makeBed() {
    const a = new Float32Array(NX * NZ * 4);
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
      const x = (i + .5) * DX - H.W, z = (j + .5) * DX + H.zStage; let b = floorY(z), s = 0;
      if (z < H.zS + 0.3 && Math.abs(x) > H.openW) s = 1;
      // rows of seats: low, rounded weirs, open at the aisles
      if (z > -11 && z < 22.5 && Math.abs(x) < 15.4 && Math.abs(Math.abs(x) - 5.6) > 0.75) { const r = Math.cos((z + rowBend(x)) / 1.15 * 2 * Math.PI); b += 0.05 * Math.max(0, r) ** 1.5; }
      const k = (j * NX + i) * 4; a[k] = b; a[k + 1] = s;
    }
    const t = new THREE.DataTexture(a, NX, NZ, THREE.RGBAFormat, THREE.FloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
  }

  makeMesh() {
    const nx = NX, nz = NZ, p = new Float32Array((nx + 1) * (nz + 1) * 3), idx = new Uint32Array(nx * nz * 6);
    let k = 0; for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { p[k++] = i * DX - H.W; p[k++] = 0; p[k++] = j * DX + H.zStage; }
    k = 0; for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i; idx[k++] = a; idx[k++] = a + nx + 1; idx[k++] = a + 1; idx[k++] = a + 1; idx[k++] = a + nx + 1; idx[k++] = a + nx + 2; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1));
    const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms: { ...U, bed: { value: this.bed } },
      vertexShader: COMMON + WAVES + BREAKER + /* glsl */`
        uniform sampler2D bed; out vec3 vP, vNw; out vec2 vB; out float vDepth, vH, vQ, vW;
        float eta(vec2 xz, out float h){ vec4 s=simAt(xz); vec2 b=texture(bed,simUV(xz)).xy; if(b.y>.01&&s.x<.01) s=simAt(xz+vec2(-sign(xz.x)*.15,0.)); h=s.x; return s.x+b.x-(s.x<.012?.12:0.); }
        vec3 surf(vec2 xz, out float h, out float q, out float w){
          float y=eta(xz,h); if(uLevel>1.5&&uUp<.05){ float d=y-uLevel-1.1; if(d>0.) y-=d-d/(1.+d*1.3); } vec3 p=vec3(xz.x,y,xz.y); w=0.; q=8.; if(uWave.w<.002) return p; if(uWave2.x<2.) p.y=mix(p.y,min(p.y,texture(bed,simUV(xz)).x+.25),uWave.w*smoothstep(uWave2.y-1.2,uWave2.y,abs(xz.x)));
          float zf=waveFront(xz.x), s=zf-xz.y; float in_=smoothstep(uWave2.y,uWave2.y-1.2,abs(xz.x))*step(-26.,xz.y);
          if(s<0.){ // ahead of it only a thin tongue runs between the seats
            float cap=mix(texture(bed,simUV(xz)).x+.25,uWave2.x+.1,step(2.,uWave2.x)); p.y=mix(p.y,min(p.y,cap),uWave.w*in_*exp(s*.015)); return p; }
          p.y=mix(p.y,min(p.y,uWave2.x+uWave.y*.5),uWave.w); vec3 c=breaker(xz.x,s,w); q=c.z; w*=in_; p=mix(p,vec3(xz.x,uWave2.x+c.y,zf+c.x),w); h=mix(h,max(h,2.),w); return p; }
        void main(){
          vec2 xz=position.xz; float a,b,c; vec3 p=surf(xz,vH,vQ,vW); vNw=vec3(0.,1.,0.);
          if(vW>.002){ vec3 px=surf(xz+vec2(.12,0.),a,b,c)-surf(xz-vec2(.12,0.),a,b,c), pz=surf(xz+vec2(0.,.1),a,b,c)-surf(xz-vec2(0.,.1),a,b,c); vNw=normalize(cross(pz,px)+1e-6); }
          p.x=clamp(p.x,-HW+.02,HW-.02); vP=p; vB=mix(xz,p.xz,smoothstep(0.,1.,vW));
          vec4 mv=viewMatrix*vec4(vP,1.); vDepth=-mv.z; gl_Position=projectionMatrix*mv;
        }`,
      fragmentShader: COMMON + WAVES + LIGHT + SURFACE + /* glsl */`
        in vec3 vP, vNw; in vec2 vB; in float vDepth, vH, vQ, vW; uniform sampler2D bed; layout(location=0) out vec4 o;
        void main(){
          if(vH<.012) discard;
          vec2 e=vec2(DX,0.);
          #define ETA(q) (texture(uSim,simUV(q)).x+texture(bed,simUV(q)).x)
          float gx=ETA(vB+e.xy)-ETA(vB-e.xy), gz=ETA(vB+e.yx)-ETA(vB-e.yx);
          float gx2=ETA(vB+e.xy*3.)-ETA(vB-e.xy*3.), gz2=ETA(vB+e.yx*3.)-ETA(vB-e.yx*3.);
          vec2 g=mix(vec2(gx,gz)/(2.*DX),vec2(gx2,gz2)/(6.*DX),.7); g/=1.+max(0.,length(g)-1.5)*.4;
          o=vW>.01?roller(vP,normalize(vNw),vQ,vDepth,uWave.z):vec4(0.);
          if(vW<.99){ vec4 f=surface(vP,vB,g,vH,vDepth,1.); o=mix(f,o,smoothstep(0.,1.,vW)); }
        }` });
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; return mesh;
  }

  reset() { for (const t of [...this.S, ...this.Fm]) pass(this.r, this.mClear, t); this.kicks.length = 0; this.wake = 0; U.uSim.value = this.S[0].texture; U.uFoam.value = this.Fm[0].texture; }
  // the reservoir behind the screen
  fill(eta, push) { this.mFill.uniforms.eta.value = eta; this.mFill.uniforms.push.value = push; pass(this.r, this.mFill, this.S[1]); this.S.reverse(); U.uSim.value = this.S[0].texture; this.wake = 1; }
  // a blow from underneath: x, z, height in metres, width
  hit(x, z, amp, sig) { this.kicks.push({ x, z, amp, sig, t: 0 }); if (this.kicks.length > 6) this.kicks.shift(); }

  step(dt, o) {      // o: eta, rate, both, drag, foamTau, push
    if (!this.wake) return;
    const n = Math.max(1, Math.min(8, Math.round(dt / 0.0034))), h = dt / n, V = this.mV.uniforms, K = this.mH.uniforms;
    V.dt.value = h; V.src.value.set(o.eta, o.rate, o.both ? 1 : 0, o.drag); V.push.value = o.push; K.sink.value = o.sink || 0;
    for (let i = 0; i < n; i++) {
      const T = 0.09; const act = [[0, 0, 0, 1], [0, 0, 0, 1]]; let c = 0;
      for (const k of this.kicks) { if (k.t < T && c < 2) { act[c++] = [k.x, k.z, k.amp * h / T, k.sig]; } k.t += h; }
      while (this.kicks.length && this.kicks[0].t >= T) this.kicks.shift();
      K.kick.value.set(...act[0]); K.kick2.value.set(...act[1]);
      V.s.value = this.S[0].texture; pass(this.r, this.mV, this.S[1]);
      V.s.value = this.S[1].texture; pass(this.r, this.mH, this.S[0]);
    }
    const f = this.mF.uniforms; f.s.value = this.S[0].texture; f.f.value = this.Fm[0].texture; f.dt.value = dt; f.tau.value = o.foamTau;
    pass(this.r, this.mF, this.Fm[1]); this.Fm.reverse();
    U.uSim.value = this.S[0].texture; U.uFoam.value = this.Fm[0].texture;
  }
}
export const rowBend = x => x * x * 0.012;     // rows curve gently round the stage

// How water looks. Shared by the flood and by the torn skin of the screen.
export const SURFACE = /* glsl */`
// what a wave's face mirrors: lamps along the walls, dark seats below, the glow of the ceiling
vec3 roomSeen(vec3 p, vec3 R){ float t=(sign(R.x)*HW-p.x)/(abs(R.x)<1e-3?1e-3:R.x); vec3 h=p+R*t; vec3 c=vec3(0.); if(h.y>0.&&h.y<17.&&h.z<ZB){ float lz=round((h.z-1.5)/6.3)*6.3+1.5; vec2 d=vec2(h.z-lz,h.y-8.1); c+=vec3(1.,.52,.2)*(uSconce*.9+.25)*(.9*exp(-dot(d,d)*1.4)+.10*exp(-dot(d,d)*.05)); }
  c+=vec3(.05,.032,.02)*smoothstep(0.,.8,R.y); return c+textureLod(uTiny,vec2(.5),6.).rgb*eyeGain()*(.10+.25*sat(R.y)); }
uniform sampler2D uScene, uSceneD, uRefl; uniform mat4 uReflM; uniform float uReflOn;
float linZ(float d){ float n=uNF.x,f=uNF.y; return 2.*n*f/(f+n-(d*2.-1.)*(f-n)); }
// p where it is, b where it is in the tank, g slope, h depth of water, z distance from the eye
vec4 surface(vec3 p, vec2 b, vec2 g, float h, float z, float solid){
  vec2 suv=gl_FragCoord.xy/uRes; float sd=linZ(texture(uSceneD,suv).x);
  if(sd<z-.02) discard;
  vec4 s=simAt(b), f=texture(uFoam,simUV(b));
  vec3 V=normalize(uCam-p); float far=sat(1.-z/70.);
  float turb=sat(f.w), calm=1.-uRough;
  // ripples: more where the water is torn, none when it rests
  float amp=.012+(.075+.26*turb+.09*sat(length(s.yz)*.3))*uRough*mix(.8,1.,uTemper);
  vec3 n1=flowTex(b,s.yz,1./6.3,1.), n2=flowTex(b+3.1,s.yz,1./2.3,-1.6), n3=flowTex(b+7.7,s.yz,1./.83,2.3);
  float nearD=exp(-z*.035);
  vec2 rip=n1.xy*1.2+n2.xy*.7+n3.xy*.35*nearD;
  // on a standing face the detail runs down the face
  float steep=smoothstep(.7,2.2,length(g)); vec2 fc=vec2(b.x+b.y*.35,p.y*.8+uT*3.2); vec4 t1=texture(uNoise,fc*vec2(.22,.10)), t2=texture(uNoise,fc*vec2(.61,.23)+.3), t3=texture(uNoise,fc*vec2(1.7,.6)+.6);
  if(steep>0.){ rip=mix(rip,(t1.yz*1.8+t2.yz*1.1+t3.yz*.45)*vec2(1.6,.8),steep); amp=mix(amp,.34,steep); }
  vec3 N=normalize(vec3(-g.x-rip.x*amp,1.,-g.y-rip.y*amp));
  if(dot(N,V)<.02) N=normalize(N+V*(.04-dot(N,V)));
  // the picture lies inside the water; the surface bends the look down to it
  vec3 T=refract(-V,N,.75); float lie=mix(.9,2.8,calm)*sat(h*.6);
  vec2 off=T.xz/max(.25,-T.y)*lie; off*=min(1.,2.6/max(length(off),1e-3));
  vec2 flat0=refract(-V,vec3(0,1,0),.75).xz; off-=flat0/max(.25,.7)*lie*(1.-calm)*.6;
  vec2 q=b+off+f.yz;
  vec2 uv=picUV(q,p.y-g.y*.0);
  vec2 dx=dFdx(uv), dy=dFdy(uv); float cap=.02; dx=clamp(dx,-cap,cap); dy=clamp(dy,-cap,cap);
  vec2 muv=mirror(uv); vec3 pic=textureGrad(uFrame,muv,dx*.75,dy*.75).rgb;
  vec3 soft=textureLod(uTiny,muv,1.2).rgb, amb=textureLod(uTiny,vec2(.5),6.).rgb;
  // light gathered by the swell runs over the sunken picture in bright nets
  { float c1=caustic(q*1.5+N.xz*2.), c2=caustic(q*2.6+7.+N.xz*2.); float net=c1*.75+c2*.45; pic*=mix(1.,.62+1.25*net,sat(h*.35)*(1.-uUp)*(1.-.75*steep)*mix(1.,.7,uTemper)); }
  float edge=1.-.65*smoothstep(1.0,1.45,uv.y)-.6*smoothstep(0.,-.8,uv.y);
  // weight: light comes through crests from behind, faces turned to us sink into shade
  float back=sat(.5+.5*dot(N,normalize(vec3(0.,.72,-.7))));
  float crest=smoothstep(.2,2.4,p.y-uLevel)*uRough;
  vec3 body=pic*edge*mix(mix(.42,.92,max(uUp,steep*.6)),1.22,back*back)*(1.+.7*crest);
  body+=soft*edge*(.10+.45*crest*sat(1.-N.y)+.95*steep*smoothstep(-2.,4.,p.y-uCam.y+2.))*(.4+back);
  { float e=(rip.y*1.5+rip.x*.6)*amp*mix(1.7,.75,steep); body*=1.+e/(1.+abs(e)*1.3); }
  body*=mix(1.,.72,(1.-uUp)*sat(h*.5))*uGlow*mix(1.,sqrt(eyeGain()),.75);
  // what stands in the water shows through where it is thin
  float thick=max(0.,sd-z); vec2 ruv=suv+N.xz*vec2(.045,-.045)*sat(thick*.5)*sat(4./z);
  float rd=linZ(texture(uSceneD,ruv).x); if(rd<z) ruv=suv; else thick=rd-z;
  vec3 under=texture(uScene,ruv).rgb; float clear_=exp(-min(thick,h*3.+thick*.3)*mix(1.5,.75,calm));
  vec3 col=mix(body,under*(.6+.4*soft)+body*.35,clear_);
  // the room in the mirror
  float c0=sat(dot(N,V)); float F=.085+.915*pow(1.-c0,4.2); F=mix(min(F,.72),min(F,.5),uRough*.7);
  vec4 rp=uReflM*vec4(p.x,uLevel,p.z,1.); vec2 r2=rp.xy/rp.w*.5+.5; r2+=(N.xz-vec2(0.))*vec2(.22,-.30)/(1.+z*.04);
  vec3 refl=uReflOn>.5?1.7*textureLod(uRefl,clamp(r2,.002,.998),uRough*1.5).rgb:amb*.08;
  vec3 R=reflect(-V,N); R.y=abs(R.y);
  // glints of the wall lamps and the stage mouth
  refl+=soft*eyeGain()*(.6*pow(sat(dot(R,normalize(vec3(0.,.22,-1.)))),14.)+5.*pow(sat(dot(R,normalize(vec3(.12,.34,-1.)))),160.)*uRough)*uFlood;
  col=mix(col,refl,F);
  // foam: torn lace, lit by the picture round it and a little by the lamps
  float fo=f.x*(.6+.4*turb)+(.04+.30*smoothstep(.12,.5,length(g))+.16*sat(length(s.yz)*.25))*uRough*uRough*uTemper; vec2 fq=b+f.yz*.5+rip*.35; vec3 a1=flowTex(fq,s.yz,1./2.9,.4), a2=flowTex(fq.yx+5.,s.zy,1./1.13,.7), a3=flowTex(fq+9.,s.yz,1./.47,.9);
  float lace=a1.z*.42+a2.z*.36+a3.z*.30*nearD+.10*(1.-nearD); float patchy=texture(uNoise,b*.031+uT*.004).x; fo*=.55+.9*smoothstep(.25,.75,patchy); if(steep>0.){ float run=t1.w*.35+t2.w*.45+t3.w*.35; lace=mix(lace,run,steep); fo=max(fo,steep*(.42+.35*smoothstep(1.5,-1.,g.y-length(g))+.45*exp(-h*.5)+.95*smoothstep(.45,.8,t1.x))*min(1.,length(s.yz)*.2)*uRough); }
  float m=smoothstep(.98-fo,mix(1.42,1.75,steep)-fo*.9,lace+.18*turb);
  m=max(m,.55*smoothstep(.55,1.2,fo+turb*.4)); m*=solid;
  float shade=.55+.45*lace; vec3 lit=(soft*1.35+amb*.75)*uGlow*eyeGain()*.8+vec3(.030,.021,.013)*(uSconce+uHouse);
  vec3 foam=lit*(.5+.5*back)*shade*mix(vec3(1.),vec3(.96,.99,1.03),.6);
  foam=mix(foam,foam*(.35+pic*1.4),.45); foam=max(foam,body*1.12+soft*.05);
  col=mix(col,foam,sat(m*.93));
  float al=smoothstep(.0,.10,h)*smoothstep(-.02,.18,sd-z);
  return vec4(col,al);
}

// the breaker. q: 0 toe, 2-3 hollow face, 4 under the lip, 5 the lip, 6-7 the back
uniform vec4 uWave, uWave2;
vec4 roller(vec3 p, vec3 N, float q, float z, float ph){
  vec2 suv=gl_FragCoord.xy/uRes; float sd=linZ(texture(uSceneD,suv).x); if(sd<z-.02) discard;
  vec3 V=normalize(uCam-p); if(dot(N,V)<0.) N=-N;
  float H0=max(uWave.y,1.), e=q-5., arc=abs(e)*.42*H0;             // metres from the lip along the skin of the wave
  vec2 w=vec2(p.x,arc+uT*2.2);                                     // everything below is laid out in metres, hardly stretched
  vec4 a=texture(uNoise,w*vec2(.050,.034)), b=texture(uNoise,w*vec2(.17,.12)+.31), d=texture(uNoise,w*vec2(.52,.40)+.7);
  float up=smoothstep(.55,1.15,ph), land=smoothstep(1.3,1.9,ph), pile=smoothstep(2.05,2.75,ph);
  // the thrown sheet thins to its edge and opens in holes and clumps of every size
  float rag=a.x*.58+b.x*.30+d.x*.16, near=exp(-e*e*(1.9-.9*land))*up*(1.-.8*pile), tear=near*1.02-rag; if(tear>.30) discard;
  vec3 S=normalize(cross(N,vec3(1.,0.,0.))+1e-5), X=cross(S,N), N0=N; vec2 rp=a.yz*.10+b.yz*.055*mix(.5,1.,uTemper); N=normalize(N+X*rp.x+S*rp.y);
  float nv=sat(dot(N,V));
  float thin=smoothstep(1.6,4.7,q)*(1.-.65*smoothstep(5.4,7.4,q)), thick=mix(2.5,.08,thin)*(.75+.5*a.x);
  // seen through the water: the sight line bends at the skin and lands on the film glowing behind the wave
  vec3 T=refract(-V,normalize(mix(N0,N,.55)),.80); if(dot(T,T)<.1) T=-V; float back=(1.2+2.6*(1.-thin))/max(.35,-T.z); vec3 at=p+T*back;
  vec2 uv=vec2(.5+at.x/(H0*3.3),(at.y-uWave2.x)/(H0*1.08)); vec2 mu=mirror(uv), dx=clamp(dFdx(uv),-.02,.02), dy=clamp(dFdy(uv),-.02,.02);
  vec3 pic=textureGrad(uFrame,mu,dx,dy).rgb, soft=textureLod(uTiny,mu,1.).rgb, amb=textureLod(uTiny,vec2(.5),6.).rgb; float g=sqrt(eyeGain());
  vec3 through=exp(-thick*vec3(1.22,.98,.92)); float hollow=smoothstep(.4,1.2,ph)*(1.-smoothstep(2.2,2.8,ph))*exp(-(q-2.6)*(q-2.6)*.5);
  vec3 col=pic*g*(through*2.5+.10)*(1.-.45*hollow)+(soft*.75+amb*.35)*g*pow(thin,3.);
  // the mirror: dark seats low down, lamps, the glow of the ceiling, and a wet edge
  vec3 R=reflect(-V,N); float F=.025+.975*pow(1.-nv,5.); col=mix(col,roomSeen(p,R)*1.3+soft*g*.25,sat(F));
  float gl=pow(sat(dot(R,normalize(vec3(.45,.5,.72)))),90.)+pow(sat(dot(R,normalize(vec3(-.6,.42,.68)))),140.); col+=(soft*g*1.4+amb*g*.6)*gl*smoothstep(3.3,4.8,q);
  // white only where it breaks: along the torn edge, where it lands, the pile it leaves, a few veins drawn up the face
  float fo=1.05*smoothstep(-.12,.26,tear)*up+smoothstep(.0,.35,ph)*(1.05*exp(-pow((q-5.9+2.2*(a.x-.45))/.6,2.))*smoothstep(.35,.60,a.x*.6+b.x*.5)+.98*smoothstep(2.5,.5,q+3.4*(a.x-.45)+1.3*(b.x-.45)))+land*exp(-q*.9)*mix(.75,1.15,uTemper)+pile*(1.1-.06*q)+.34*up*smoothstep(.56,.80,a.x)*smoothstep(.2,1.5,q);
  float lace=b.w*.42+d.w*.36+texture(uNoise,w*1.35).w*.30, mk=smoothstep(.95-fo,1.36-fo*.7,lace);
  vec3 foam=(soft*1.05+amb*.75)*eyeGain()*(.42+.75*lace*b.x*1.5)*(.60+.40*sat(N.y+.35))+vec3(.02,.014,.009); col=mix(col,foam*(1.-.45*hollow),sat(mk));
  float al=smoothstep(0.,.35,sd-z)*smoothstep(.30,.22,tear); return vec4(col*uGlow,al*mix(1.,.80,thin*(1.-sat(mk))));
}
`;
