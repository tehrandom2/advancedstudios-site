import * as THREE from '../vendor/three.module.js';
import { H, U, COMMON, mat, pass, rt } from './glsl.js?v=1a114aa';
import { LIGHT } from './light.js?v=1a114aa';
import { WAVES, SURFACE } from './water.js?v=1a114aa';
import { BREAKER } from './breaker.js?v=1a114aa';

// The hanging picture. First cloth, then something softer: it sags, drips, and is struck from behind.
const SX = 256, SY = 144;
const SHAPE = /* glsl */`
uniform vec4 uHit[6]; uniform float uDripT;     // hits from behind: x,y (0..1), strength, age
float finger(float x, float k, float w){ float c=(floor(x*k)+.5+.6*(hash1(vec2(floor(x*k),k))-.5))/k; float d=(x-c)*k/w; float h=hash1(vec2(floor(x*k)+3.,k*1.7)); float ph=fract(uDripT*(.05+.07*h)+h*7.);
  float grow=smoothstep(0.,.75,ph)*(1.-smoothstep(.86,1.,ph)); return exp(-d*d*2.2)*grow*(.35+.65*h); }
float dripLen(float x){ float s=smoothstep(.12,1.,uSoft); return s*s*(2.3*finger(x,9.,.34)+1.5*finger(x+.31,17.,.30)+.8*finger(x+.7,31.,.3)+.35*(.5+.5*sin(x*19.+uT*.6))*s); }
vec3 cloth(vec2 u){
  float s=uSoft; vec2 q=u; vec3 p=vec3((u.x-.5)*SCRW,SCRY+u.y*SCRH,ZS+.05);
  float pin=smoothstep(0.,.10,u.x)*smoothstep(1.,.90,u.x)*smoothstep(1.,.86,u.y);
  float low=1.-u.y;
  // it hangs in slow heavy folds and its lower part runs
  float s2=s*s; p.z+=s2*pin*(.55*sin(u.x*7.+uT*.5+sin(u.y*4.+uT*.31))*sin(u.y*5.-uT*.43)+.30*sin(u.x*17.-uT*.8)*sin(u.y*11.+uT*.6)+1.0*low*low);
  p.y-=s2*.35*low*pin*(1.+.5*sin(u.x*9.+uT*.4));
  float dl=dripLen(u.x); float zone=mix(.10,.34,s); float g=smoothstep(zone,0.,u.y); p.y-=dl*g*g; p.z+=g*g*min(dl,.8)*.30;
  for(int i=0;i<6;i++){ vec4 h=uHit[i]; if(h.z<=0.) continue; vec2 d=(u-h.xy)*vec2(SCRW,SCRH); float r=length(d); float a=h.w;
    float env=exp(-a*(3.4-1.6*s)); float bump=exp(-r*r/(5.5+7.*a))*(1.-exp(-a*55.))*cos(a*(9.-3.*s)); float ring=exp(-pow(r-a*13.,2.)*.35)*sin((r-a*13.)*2.)*.22;
    p.z+=h.z*env*(bump*(.35+3.2*s)+ring*(.2+s))*pin; }
  p.x+=s2*.10*sin(u.y*9.+uT*.7)*low; return p; }
`;

export class Screen {
  constructor(r) {
    this.r = r; this.hits = Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, 0, 9)); this.hi = 0;
    this.uni = { ...U, uHit: { value: this.hits }, uDripT: { value: 0 }, uPos: { value: null }, uAge: { value: 0 }, uPow: { value: 1 } };
    const g = new THREE.PlaneGeometry(1, 1, SX - 1, SY - 1);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms: this.uni, vertexShader: COMMON + SHAPE + /* glsl */`
      out vec3 vP, vN; out vec2 vT; out float vG; void main(){ vec3 p=cloth(uv); float e=.004; vec3 a=cloth(uv+vec2(e,0.))-p, b=cloth(uv+vec2(0.,e))-p; vN=normalize(cross(a,b)); vP=p; vT=uv; vG=dripLen(uv.x); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragmentShader: COMMON + LIGHT + /* glsl */`
      in vec3 vP, vN; in vec2 vT; in float vG; layout(location=0) out vec4 o;
      void main(){ if(vP.y<uClipY) discard; vec3 N=normalize(vN); if(N.z<0.) N=-N; vec3 V=normalize(uCam-vP); float s=smoothstep(.05,.7,uSoft);
        vec2 rip=(texture(uNoise,vT*vec2(1.8,1.)*1.6+vec2(0.,uT*.03)).yz)*.10*s; N=normalize(N+vec3(rip,0.));
        vec2 uv=vT-N.xy*.035*s; vec2 dx=dFdx(uv), dy=dFdy(uv); vec3 c=textureGrad(uFrame,clamp(uv,.001,.999),dx*.8,dy*.8).rgb;
        float fall=mix(1.,.62+.55*pow(sat(dot(N,V)),1.5),s*.8); vec3 col=c*fall;
        // wet: the sides of a bulge mirror the lamps and pass the picture's own light
        vec3 R=reflect(-V,N); float F=.03+.97*pow(1.-sat(dot(N,V)),5.); vec3 soft=textureLod(uTiny,clamp(vT+N.xy*.35,0.,1.),2.).rgb;
        float gl=pow(sat(dot(R,normalize(vec3(.35,.55,.75)))),60.)+pow(sat(dot(R,normalize(vec3(-.6,.35,.7)))),90.)*.7; col+=s*(soft*F*1.2+(soft*1.6+vec3(.10,.07,.045))*gl);
        float rim=smoothstep(.35,0.,vT.y)*s; col+=soft*rim*.18*(1.-sat(N.z)); col*=mix(1.,sqrt(eyeGain()),.6);
        vec2 b=smoothstep(vec2(0.),vec2(.004,.007),vT)*smoothstep(vec2(0.),vec2(.004,.007),1.-vT); col*=mix(b.x*b.y,1.,s*step(vT.y,.5));
        o=vec4(col*uGlow*smoothstep(-.02,.1,uReveal),1.); }` }));
    this.mesh.frustumCulled = false;

    // the skin after it has burst: a thrown sheet that keeps its picture while it stretches, tears and falls
    const F = { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter };
    this.P = [rt(SX, SY, { ...F, count: 2 }), rt(SX, SY, { ...F, count: 2 })];
    const two = 'layout(location=0) out vec4 oP; layout(location=1) out vec4 oV;\n';
    this.mInit = mat(two + SHAPE + /* glsl */`uniform float uPow;
      void main(){ vec2 u=(gl_FragCoord.xy-.5)/vec2(${SX - 1}.,${SY - 1}.); vec3 p=cloth(u); vec2 d=u-vec2(.5,.42);
        float n=fbm(u*vec2(5.,3.)+3.), n2=fbm(u*vec2(16.,9.)+9.), core=exp(-dot(d*vec2(1.7,1.9),d*vec2(1.7,1.9))*2.2);
        float rim=smoothstep(0.,.16,min(min(u.x,1.-u.x),min(u.y+.25,1.-u.y)));
        vec3 v=vec3(d.x*13.*(.5+n),(d.y*7.+3.2*n+1.)*(.4+.6*core),(4.+19.*core)*(.62+.75*n)+4.*(n2-.5))*mix(.30,1.,uPow)*rim; v.y-=(1.-uPow)*1.5*(1.-u.y);
        oP=vec4(p,0.); oV=vec4(v,n2); }`, this.uni, { noOut: true });
    this.mStep = mat(two + /* glsl */`uniform sampler2D sP, sV; uniform float dt;
      void main(){ ivec2 q=ivec2(gl_FragCoord.xy); vec4 p=texelFetch(sP,q,0), v=texelFetch(sV,q,0);
        vec3 c=vec3(0.); float k=0.; for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ if(i==0&&j==0) continue; ivec2 t=q+ivec2(i,j); if(t.x<0||t.y<0||t.x>=${SX}||t.y>=${SY}) continue; c+=texelFetch(sV,t,0).xyz; k+=1.; }
        v.xyz=mix(v.xyz,c/k,min(1.,dt*7.)); v.y-=9.81*dt; v.xyz*=1.-dt*.12; p.xyz+=v.xyz*dt; p.x=clamp(p.x,-HW+.3,HW-.3); p.w+=dt; oP=p; oV=v; }`, { sP: { value: null }, sV: { value: null }, dt: { value: 0 } }, { noOut: true });
    this.skin = new THREE.Mesh(g, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, transparent: true, uniforms: this.uni, vertexShader: COMMON + /* glsl */`
      uniform sampler2D uPos; out vec3 vP, vN; out vec2 vT; out float vD, vS; vec3 q(ivec2 i){ return texelFetch(uPos,clamp(i,ivec2(0),ivec2(${SX - 1},${SY - 1})),0).xyz; }
      void main(){ ivec2 i=ivec2(round(uv*vec2(${SX - 1}.,${SY - 1}.))); vec3 p=q(i), a=q(i+ivec2(1,0))-q(i-ivec2(1,0)), b=q(i+ivec2(0,1))-q(i-ivec2(0,1)); vN=normalize(cross(a,b)+1e-6);
        vS=length(cross(a,b))/(4.*SCRW*SCRH/${(SX - 1) * (SY - 1)}.); vP=p; vT=uv; vec4 m=viewMatrix*vec4(p,1.); vD=-m.z; gl_Position=projectionMatrix*m; }`,
      fragmentShader: COMMON + LIGHT + WAVES + SURFACE + /* glsl */`
      in vec3 vP, vN; in vec2 vT; in float vD, vS; uniform float uAge, uPow; layout(location=0) out vec4 o;
      void main(){ // thin places give way first
        vec2 tq=vT*vec2(16.,9.)+.6*vec2(vnoise(vT*20.),vnoise(vT*20.+7.)); // it tears into sheets, sheets into strings
        float r1=1.-abs(2.*fbm(tq)-1.)*1.6, r2=1.-abs(2.*fbm(tq*2.7+4.)-1.)*1.7, n=mix(fbm(tq*.6+2.)*1.2,r1*.62+r2*.48,smoothstep(.1,.5,uAge)), n2=vnoise(vT*vec2(150.,84.)); float t=max(0.,uAge-.10)*mix(.38,.80,uPow)+max(0.,vS-2.)*.03-.10; float hole=n*.86+n2*.14-t; if(hole<0.) discard; hole*=1.6;
        vec2 suv=gl_FragCoord.xy/uRes; if(linZ(texture(uSceneD,suv).x)<vD-.02) discard;
        vec3 N=normalize(vN), V=normalize(uCam-vP); if(dot(N,V)<0.) N=-N; vec3 rp=vec3(texture(uNoise,vT*vec2(3.2,1.8)+uT*.04).yz,0.)*.5; N=normalize(N+rp*.35);
        vec2 uv=vT-N.xy*.05; vec3 pic=texture(uFrame,clamp(uv,.002,.998),-.3).rgb; vec3 soft=textureLod(uTiny,vT,2.).rgb;
        float nv=sat(dot(N,V)); vec3 col=(pic*(.75+.6*nv)+soft*.25)*uGlow; float F=.03+.97*pow(1.-nv,5.); vec3 R=reflect(-V,N);
        col+=(soft*1.8+vec3(.08,.055,.035))*(F*1.6+1.4*pow(sat(dot(R,normalize(vec3(.35,.55,.75)))),40.)+.6*pow(sat(dot(R,normalize(vec3(-.55,.3,.75)))),50.));
        float lip=smoothstep(.11,0.,hole); vec3 white=(soft*1.6+textureLod(uTiny,vec2(.5),6.).rgb*.7)*uGlow+.02; col=mix(col,white,lip*.8);
        col*=sqrt(eyeGain()); float a=smoothstep(0.,.02,hole)*smoothstep(1.25,.75,uAge); vec4 sm=simAt(vP.xz); a*=smoothstep(-.6,.3,vP.y-sm.x); if(a<.08) discard; o=vec4(col,a*sat(mix(.62,.30,smoothstep(.15,.7,uAge))+F*1.4+lip*.7+lum(col)*.35)); }` }));
    // what keeps coming afterwards: the picture pouring down inside the arch
    const fg = new THREE.PlaneGeometry(1, 1, 120, 40);
    this.fall = new THREE.Mesh(fg, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...U, uFlow: { value: 0 } }, vertexShader: COMMON + /* glsl */`out vec3 vP; out vec2 vT; out float vD; void main(){ float d=1.-uv.y; vec3 p=vec3((uv.x-.5)*21.4,mix(15.2,uLevel-.4,d),ZS-.9+1.7*d*d+.25*sin(uv.x*23.+uT*.8)*d+.18*sin(uv.x*51.-uT*1.3)*d); vP=p; vT=uv; vec4 m=viewMatrix*vec4(p,1.); vD=-m.z; gl_Position=projectionMatrix*m; }`,
      fragmentShader: COMMON + /* glsl */`uniform sampler2D uSceneD; uniform float uFlow; in vec3 vP; in vec2 vT; in float vD; layout(location=0) out vec4 o; float linZ(float d){ float n=uNF.x,f=uNF.y; return 2.*n*f/(f+n-(d*2.-1.)*(f-n)); }
      void main(){ float d=linZ(texture(uSceneD,gl_FragCoord.xy/uRes).x); if(uClipY>-99.?vP.y<uClipY:d<vD) discard; float fall=sqrt(max(.02,15.6-vP.y)); // speed grows as it falls: streaks lengthen
        float s=fall*2.2-uT*3.4; vec4 a=texture(uNoise,vec2(vP.x*.09,s*.07)), b=texture(uNoise,vec2(vP.x*.27+.3,s*.13)), c=texture(uNoise,vec2(vP.x*.8,s*.22+.5)); vec2 r=vec2(a.y*.6+b.y*.5,a.z*.4+b.z*.3);
        vec2 uv=vec2(vP.x/20.2+.5,(vP.y-uLevel)/max(3.,14.6-uLevel))+r*vec2(.045,.05); vec3 pic=texture(uFrame,mirror(uv),.4).rgb, soft=textureLod(uTiny,clamp(uv,0.,1.),1.5).rgb;
        float body=.35*a.x+.4*b.x+.35*c.x, holes=smoothstep(.98-uFlow*.95,1.22-uFlow*.95,body+.12), white=smoothstep(.55,.95,b.w*.6+c.w*.5+.25*smoothstep(3.5,0.,vP.y-uLevel));
        float g=eyeGain(); vec3 col=pic*(.75+.6*(b.x-.3))*sqrt(g)*1.05; col=mix(col,soft*g*1.1,white*.55); col+=soft*g*.5*pow(sat(.5+r.x*1.4),6.); float e=smoothstep(0.,.03,vT.x)*smoothstep(1.,.97,vT.x);
        o=vec4(col*uGlow,holes*e*.96*smoothstep(0.,.25,uFlow)); }` })); this.fall.frustumCulled = false; this.fall.visible = false;
    this.skin.frustumCulled = false; this.skin.visible = false;
  }
  hit(p) { const h = this.hits[this.hi = (this.hi + 1) % 6]; h.set(0.16 + 0.68 * Math.random(), 0.2 + 0.5 * Math.random(), p, 0); }
  burst(power) { this.uni.uPow.value = power; pass(this.r, this.mInit, this.P[0]); this.uni.uAge.value = 0; this.skin.visible = true; this.mesh.visible = false; this.uni.uPos.value = this.P[0].textures[0]; }
  reset() { this.skin.visible = false; this.mesh.visible = true; for (const h of this.hits) h.set(0, 0, 0, 9); }
  step(dt) {
    for (const h of this.hits) h.w += dt; this.uni.uDripT.value += dt * (0.5 + U.uSoft.value * 1.3);
    if (this.skin.visible) { this.uni.uAge.value += dt; const m = this.mStep.uniforms; m.sP.value = this.P[0].textures[0]; m.sV.value = this.P[0].textures[1]; m.dt.value = dt; pass(this.r, this.mStep, this.P[1]); this.P.reverse(); this.uni.uPos.value = this.P[0].textures[0]; if (this.uni.uAge.value > 2.6) this.skin.visible = false; }
  }
}

// Spray, spindrift and drops. Ballistic, on the card.
export class Spray {
  constructor(r, bed, W = 512, HH = 256) {
    this.r = r; this.W = W; this.H = HH; const F = { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, count: 2 };
    this.P = [rt(W, HH, F), rt(W, HH, F)];
    this.m = mat('layout(location=0) out vec4 oP; layout(location=1) out vec4 oV;\n' + SHAPE + BREAKER + /* glsl */`
      uniform float uSpeed; uniform sampler2D sP, sV, bed, uSkin, uSkinV; uniform float dt, uSeed, uBlast, uDrip, uAmount;
      void main(){ ivec2 q=ivec2(gl_FragCoord.xy); vec4 p=texelFetch(sP,q,0), v=texelFetch(sV,q,0); vec2 id=gl_FragCoord.xy; float kind=hash1(id*1.37);
        // p.w: life left, v.w: size
        bool mist=kind>.88; float drag=mist?1.5:mix(.9,.10,smoothstep(.01,.09,v.w));
        v.y-=9.81*dt*(mist?.22:1.); v.xyz*=exp(-drag*dt); p.xyz+=v.xyz*dt; p.w-=dt;
        vec4 s=texture(uSim,simUV(p.xz)); float eta=s.x+texture(bed,simUV(p.xz)).x; if((p.y<eta-.08&&v.y<0.)||abs(p.x)>HW||p.z>ZB) p.w=min(p.w,mist?.25:.0);
        if(p.w<=0.){ p=vec4(0.,-50.,0.,0.); v=vec4(0.);
          vec3 r1=hash3(id+uSeed*61.7), r2=hash3(id*1.31+uSeed*37.1+9.), r3=hash3(id*.77+uSeed*17.3+4.);
          if(r3.z<uBlast*(mist?.10:.10)){ vec2 u=vec2(r1.x,r1.y); ivec2 k=ivec2(u*vec2(${SX - 1}.,${SY - 1}.)); vec3 a=texelFetch(uSkin,k,0).xyz, b=texelFetch(uSkinV,k,0).xyz; p=vec4(a,1.2+1.6*r2.x); v=vec4(b*(.75+.6*r2.y)+(r2-.5)*vec3(5.,5.,5.),mist?.2+.8*r3.x*r3.x:.004+.012*r3.x+.11*pow(r3.x,22.)); }
          else if(r3.y<uDrip){ float x=r1.x; vec2 u=vec2(x,0.); float dl=dripLen(x); if(dl>.35+r1.y*1.2){ vec3 a=cloth(u); p=vec4(a+vec3((r2.x-.5)*.12,-.02-r2.z*.2,(r2.y-.5)*.12),2.2); v=vec4((r2.x-.5)*.25,-.4,.1+(r2.y-.5)*.2,.012+.035*r3.x*r3.x); } }
          else if(uWave.w>.3&&r3.y>.52){ float x=(r1.x*2.-1.)*uWave2.y; float ph=wavePhase(x), w; bool foot=r1.y<.7; vec3 c=breaker(x,(foot?.3+r1.z*.8:5.05+(r1.z-.5)*.7)/8.*max(1.3*uWave.y,1.),w);
            if(r3.x<max(.55*uTemper,smoothstep(.5,1.2,ph))*(foot?(mist?.5:.018):(mist?.45:.05))*(1.-.6*smoothstep(2.5,3.,ph))){ p=vec4(x,uWave2.x+c.y+.03,waveFront(x)+c.x,1.+1.3*r2.x); v=foot?vec4((r2.x-.5)*5.,1.5+6.5*r2.y*r2.y,uSpeed*(.6+.7*r2.z),0.):vec4((r2.x-.5)*1.6,.6+2.6*r2.y*r2.y,uSpeed*(.62+.32*r2.z),0.); v.w=mist?.18+.75*r2.z*r2.z:.004+.012*r2.y+.12*pow(r1.z,22.); } }
          else if(uAmount>0.){ // born where the water breaks
            vec2 best=vec2(0.); float bw=0.; vec4 bs=vec4(0.); for(int i=0;i<3;i++){ vec2 u=fract(r1.xy+r2.yz*float(i)*1.7); vec2 xz=u*vec2(NX*DX,NZ*DX)+vec2(-HW,ZST); float t=texture(uFoam,simUV(xz)).w; vec4 c=texture(uSim,simUV(xz)); float w=t*smoothstep(1.5,7.,length(c.yz))*step(.05,c.x); if(w>bw){ bw=w; best=xz; bs=c; } }
            if(r3.x*1.1<bw*uAmount){ float e=bs.x+texture(bed,simUV(best)).x; float sp=length(bs.yz); p=vec4(best.x,e+.05,best.y,.9+1.4*r2.x); v=vec4(bs.y*(.8+.5*r2.y)+(r2.z-.5)*2.4,.6+sp*(.12+.42*r3.z*r3.z)*1.2,bs.z*(.8+.6*r2.y)+(r1.z-.5)*2.,mist?.2+.8*r2.z*r2.z:.004+.012*r1.z+.09*pow(r2.z,20.)); } }
        } oP=p; oV=v; }`, { sP: { value: null }, sV: { value: null }, bed: { value: bed }, dt: { value: 0 }, uSeed: { value: 0 }, uBlast: { value: 0 }, uSpeed: { value: 8 }, uDrip: { value: 0 }, uAmount: { value: 0 }, uSkin: { value: null }, uSkinV: { value: null }, uHit: { value: null }, uDripT: { value: null } }, { noOut: true });
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = W * HH;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, transparent: true, depthWrite: false, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { ...U, sP: { value: null }, sV: { value: null } },
      vertexShader: COMMON + /* glsl */`uniform sampler2D sP, sV; out vec2 vQ; out vec3 vC; out float vZ, vA, vM, vS;
        void main(){ ivec2 q=ivec2(gl_InstanceID%${W},gl_InstanceID/${W}); vec4 p=texelFetch(sP,q,0), v=texelFetch(sV,q,0); float kind=hash1((vec2(q)+.5)*1.37); vM=step(.88,kind); vQ=position.xy; gl_Position=vec4(0.,0.,2.,1.); vA=0.; vC=vec3(0.); vZ=0.;
          if(p.w<=0.) return; vec4 c=viewMatrix*vec4(p.xyz,1.); vZ=-c.z; if(vZ<.6) return; float s=v.w*(vM>.5?1.+1.2*(1.-exp(-(2.4-min(p.w,2.4))*1.2)):1.);
          float px=2.*vZ/(projectionMatrix[1][1]*uRes.y); float a=1.; if(vM<.5){ float m=max(s,px*.75); a=min(1.,s*s/(m*m)*2.); s=min(m,px*5.); }
          vec3 vv=mat3(viewMatrix)*v.xyz; vec2 d=vv.xy; float L=length(d); d=L>.01?d/L:vec2(0.,1.); float st=vM>.5?1.:1.+min(L*.011/max(s,.004),14.); vS=st; float sd=hash1((vec2(q)+.5)*2.71);
          c.xy+=d*position.y*s*st+vec2(d.y,-d.x)*position.x*s; gl_Position=projectionMatrix*c;
          vec2 uv=mirror(picUV(p.xz,p.y)); vC=textureLod(uTiny,uv,1.).rgb*1.35+textureLod(uTiny,vec2(.5),6.).rgb*.45; vC=vC*uGlow*eyeGain()+vec3(.02,.014,.009)*uSconce;
          vA=(vM>.5?.085*mix(.6,1.,uTemper)*(1.-uCalm)*smoothstep(0.,.9,p.w)*smoothstep(3.,14.,vZ):mix(.12,1.,sd*sd)*1.3*a*pow(st,-.62)*smoothstep(0.,.12,p.w)*smoothstep(1.5,6.,vZ)); }`,
      fragmentShader: COMMON + /* glsl */`uniform sampler2D uSceneD; in vec2 vQ; in vec3 vC; in float vZ, vA, vM, vS; layout(location=0) out vec4 o; float linZ(float d){ float n=uNF.x,f=uNF.y; return 2.*n*f/(f+n-(d*2.-1.)*(f-n)); }
        void main(){ float r=dot(vQ,vQ); if(r>1.||vA<=0.) discard; float d=linZ(texture(uSceneD,gl_FragCoord.xy/uRes).x); if(d<vZ) discard; float a=vM>.5?exp(-r*2.2)*(1.-r)*sat((d-vZ)*1.2)*smoothstep(.34,.72,texture(uNoise,vQ*.11+vS*7.+vC.xy*.0+vA*31.).x)*1.6:exp(-vQ.x*vQ.x*2.5)*(1.-vQ.x*vQ.x)*(1.-vQ.y*vQ.y); vec3 c=vC*(vM>.5?.9:.75+.9*pow(sat(1.-length(vQ-vec2(-.25,.35))),3.)); a*=vA; o=vec4(c*a,a*(vM>.5?.9:.35)); }` }));
    this.mesh.frustumCulled = false; this.clear = mat('layout(location=0) out vec4 oP; layout(location=1) out vec4 oV; void main(){ oP=vec4(0.,-50.,0.,0.); oV=vec4(0.); }', {}, { noOut: true }); this.reset();
  }
  reset() { pass(this.r, this.clear, this.P[0]); pass(this.r, this.clear, this.P[1]); }
  step(dt, scr, o) { const m = this.m.uniforms, u = scr.uni; m.sP.value = this.P[0].textures[0]; m.sV.value = this.P[0].textures[1]; m.dt.value = dt; m.uSeed.value = (m.uSeed.value + 0.6180339) % 97; m.uBlast.value = o.blast; m.uSpeed.value = o.speed; m.uDrip.value = o.drip; m.uAmount.value = o.amount; m.uSkin.value = scr.P[0].textures[0]; m.uSkinV.value = scr.P[0].textures[1]; m.uHit.value = u.uHit.value; m.uDripT.value = u.uDripT.value;
    pass(this.r, this.m, this.P[1]); this.P.reverse(); this.mesh.material.uniforms.sP.value = this.P[0].textures[0]; this.mesh.material.uniforms.sV.value = this.P[0].textures[1]; }
}
