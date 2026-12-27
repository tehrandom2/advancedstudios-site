import * as THREE from '../vendor/three.module.js';
import { H, U, COMMON, mat, pass, rt } from './glsl.js?v=1a114aa';

export function makeNoise(r) {
  const t = rt(512, 512, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 8 });
  pass(r, mat(/* glsl */`
    float g(vec2 i, vec2 f, float P, float s){ i=mod(i,P); float a=6.2831*hash1(i+s*17.); return dot(vec2(cos(a),sin(a)),f); }
    float pn(vec2 p, float P, float s){ vec2 i=floor(p), f=fract(p), u=f*f*f*(f*(f*6.-15.)+10.); return mix(mix(g(i,f,P,s),g(i+vec2(1,0),f-vec2(1,0),P,s),u.x),mix(g(i+vec2(0,1),f-vec2(0,1),P,s),g(i+vec2(1,1),f-1.,P,s),u.x),u.y); }
    float hgt(vec2 u){ float s=0., a=.5, P=6.; for(int k=0;k<5;k++){ s+=a*pn(u*P,P,float(k)); P*=2.; a*=.40; } return s; }
    float cell(vec2 u, float P){ vec2 p=u*P, i=floor(p), f=fract(p); float a=9., b=9.; for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 c=vec2(x,y); vec2 h=hash3(mod(i+c,P)+P).xy; float d=length(c+h-f); if(d<a){ b=a; a=d; } else b=min(b,d); } return b-a; }
    void main(){ float e=1./512.; float h=hgt(vUv); vec2 w=vUv+.03*vec2(hgt(vUv+.3),hgt(vUv+.7)); vec2 d=vec2(hgt(vUv+vec2(e,0.))-hgt(vUv-vec2(e,0.)),hgt(vUv+vec2(0.,e))-hgt(vUv-vec2(0.,e)))/(2.*e)*.15;
      float l=1.-min(1.,cell(w,9.)*1.9), m=1.-min(1.,cell(w+.5,23.)*1.7); o=vec4(.5+h*.9,d,l*l*.62+m*m*.38); }`), t);
  return t;
}

export class Post {
  constructor(r) {
    this.r = r; this.b = []; this.copy = mat('uniform sampler2D s; void main(){ o=vec4(texture(s,vUv).rgb,1.); }', { s: { value: null } });
    this.down = mat(/* glsl */`uniform sampler2D s; uniform vec2 px; uniform float first; void main(){ vec3 c=vec3(0.); float w=0.; for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec3 q=max(vec3(0.),min(texture(s,vUv+vec2(x,y)*px).rgb,vec3(24.))); float k=(x==0?2.:1.)*(y==0?2.:1.); if(first>.5) k/=1.+lum(q)*.6; c+=q*k; w+=k; } o=vec4(c/w,1.); }`, { s: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 } });
    this.up = mat(/* glsl */`uniform sampler2D s; uniform vec2 px; void main(){ vec3 c=texture(s,vUv).rgb*4.; for(int i=0;i<4;i++){ vec2 d=vec2(i<2?1.:-1.,(i&1)==0?1.:-1.); c+=texture(s,vUv+d*px).rgb*2.; c+=texture(s,vUv+(i<2?vec2(d.y,0.):vec2(0.,d.y))*px*1.6).rgb; } o=vec4(c/16.,1.); }`, { s: { value: null }, px: { value: new THREE.Vector2() } }, { p: { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true } });
    // the projector's beam: dust and damp in the air, carrying the picture from the booth to the screen
    this.air = mat(/* glsl */`uniform sampler2D d; uniform mat4 uInv; uniform float uSeed; float linZ(float d){ float n=uNF.x,f=uNF.y; return 2.*n*f/(f+n-(d*2.-1.)*(f-n)); }
      void main(){ float z=linZ(texture(d,vUv).x); vec4 h=uInv*vec4(vUv*2.-1.,1.,1.); vec3 rd=normalize(h.xyz/h.w-uCam); vec4 c=uInv*vec4(0.,0.,1.,1.); float cz=dot(rd,normalize(c.xyz/c.w-uCam)); float T=min(z/cz,60.);
        vec3 booth=vec3(0.,17.5,30.); float j=hash1(gl_FragCoord.xy+uSeed*7.); vec3 s=vec3(0.); const int N=18; float st=T/float(N);
        float eg=eyeGain(); vec3 amb=textureLod(uTiny,vec2(.5),6.).rgb;
        for(int i=0;i<N;i++){ float t=(float(i)+j)*st; vec3 p=uCam+rd*t; if(p.z<ZS+.2) continue;
          float n=.55+.9*texture(uNoise,p.xz*.045+vec2(uT*.006,p.y*.05-uT*.004)).x;
          if(uPic>.001&&uCurtain>.02){ float k=(booth.z-ZS)/max(.5,booth.z-p.z); vec3 q=booth+(p-booth)*k; vec2 uv=vec2(q.x/SCRW+.5,(q.y-SCRY)/SCRH); vec2 e=smoothstep(vec2(-.015),vec2(.02),uv)*smoothstep(vec2(-.015),vec2(.02),1.-uv); 
            float op=smoothstep(abs(uv.x-.5)*2.-.05,abs(uv.x-.5)*2.+.05,uCurtain*1.08); s+=textureLod(uTiny,uv,.4).rgb*e.x*e.y*op*n*(.0040+.010/(1.+.02*k*k*0.+.10*(booth.z-p.z)))*st*uPic*sqrt(eg);
            float g=exp(-abs(p.z-ZS)*.16)*exp(-max(0.,length(vec2(p.x*.75,p.y-7.4))-5.)*.25); s+=amb*g*.0045*n*st*uPic*uCurtain*eg; }
          if(uFlood>.001){ float hgt=p.y-uLevel; if(hgt>-.3){ vec2 uv=clamp(picUV(p.xz,SCRY+SCRH*.5),0.,1.); s+=textureLod(uTiny,uv,2.5).rgb*exp(-max(0.,hgt)*.42)*.0085*(.4+1.2*uRough)*n*st*uFlood*uGlow*sqrt(eg); } }
          s+=vec3(1.,.55,.24)*.0011*(uHouse*1.3+uSconce*.25)*n*st*exp(-pow((p.y-9.)*.14,2.));
        } o=vec4(s,1.); }`, { d: { value: null }, uInv: { value: new THREE.Matrix4() }, uSeed: { value: 0 } });
    this.fin = mat(/* glsl */`uniform sampler2D s, b, a; uniform float uSeed, uFade;
      vec3 aces(vec3 x){ mat3 A=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777), B=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602); x=A*x; x=(x*(x+.0245786)-.000090537)/(x*(.983729*x+.4329510)+.238081); return clamp(B*x,0.,1.); }
      void main(){ vec2 px=1./uRes; vec3 c=texture(s,vUv).rgb;
        // soften stair steps on bright edges
        vec3 n=texture(s,vUv+vec2(0.,px.y)).rgb, S=texture(s,vUv-vec2(0.,px.y)).rgb, e=texture(s,vUv+vec2(px.x,0.)).rgb, w=texture(s,vUv-vec2(px.x,0.)).rgb;
        #define TL(v) (lum(v)/(1.+lum(v)))
        float lc=TL(c),ln=TL(n),ls=TL(S),le=TL(e),lw=TL(w); float mn=min(lc,min(min(ln,ls),min(le,lw))), mx=max(lc,max(max(ln,ls),max(le,lw))); if(mx-mn>max(.02,mx*.14)){ vec2 d=normalize(vec2(-(ln-ls),le-lw)+1e-6);
          c=.4*c+.3*(texture(s,vUv+d*px*.75).rgb+texture(s,vUv-d*px*.75).rgb); }
        c+=texture(b,vUv).rgb*.022; c+=texture(a,vUv).rgb;
        vec2 q=(vUv-.5)*vec2(min(1.2,uRes.x/uRes.y*.62),1.); c*=1.-.55*smoothstep(.28,.95,length(q));
        c=aces(c*1.22); c=pow(c,vec3(1./2.2)); float gr=hash1(gl_FragCoord.xy+uSeed*113.)-.5; c+=gr*.016*(1.-.6*lum(c)); o=vec4(c*uFade,1.); }`, { s: { value: null }, b: { value: null }, a: { value: null }, uSeed: { value: 0 }, uFade: { value: 1 } });
    this.airMix = mat(/* glsl */`uniform sampler2D s; uniform vec2 px; void main(){ vec3 c=vec3(0.); for(int y=0;y<4;y++) for(int x=0;x<4;x++) c+=texture(s,vUv+(vec2(x,y)-1.5)*px).rgb; o=vec4(c/16.,1.); }`, { s: { value: null }, px: { value: new THREE.Vector2() } });
  }
  size(w, h) { this.w = w; this.h = h; for (const t of this.b) t.dispose(); this.b = []; let a = w, b = h; for (let i = 0; i < 6; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); this.b.push(rt(a, b, { type: THREE.HalfFloatType })); }
    this.A?.forEach(t => t.dispose()); this.A = [rt(w >> 2, h >> 2), rt(w >> 2, h >> 2)]; }
  run(color, depth, inv, seed, fade) {
    const r = this.r, D = this.down.uniforms, P = this.up.uniforms; let src = color, w = this.w, h = this.h;
    this.b.forEach((t, i) => { D.s.value = src; D.px.value.set(1 / w, 1 / h); D.first.value = i ? 0 : 1; pass(r, this.down, t); src = t.texture; w = t.width; h = t.height; });
    const was = r.autoClear; r.autoClear = false;
    for (let i = this.b.length - 1; i > 0; i--) { P.s.value = this.b[i].texture; P.px.value.set(1 / this.b[i].width, 1 / this.b[i].height); pass(r, this.up, this.b[i - 1]); }
    r.autoClear = was;
    const a = this.air.uniforms; a.d.value = depth; a.uInv.value.copy(inv); a.uSeed.value = seed; pass(r, this.air, this.A[0]);
    const m = this.airMix.uniforms; m.s.value = this.A[0].texture; m.px.value.set(1 / this.A[0].width, 1 / this.A[0].height); pass(r, this.airMix, this.A[1]);
    const f = this.fin.uniforms; f.s.value = color; f.b.value = this.b[0].texture; f.a.value = this.A[1].texture; f.uSeed.value = seed; f.uFade.value = fade; pass(r, this.fin, null);
  }
}
