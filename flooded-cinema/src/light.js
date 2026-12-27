// The light in the room: the picture on the screen, the lamps, and, once it is flooded, the water itself.
export const LIGHT = /* glsl */`
float caustic(vec2 p){
  float a=textureLod(uNoise,p*.11+uT*vec2(.011,.017),0.).x, b=textureLod(uNoise,p*.13+.4-uT*vec2(.013,.009),0.).x;
  float c=1.-abs(a-b)*3.4; return pow(sat(c),7.);
}
vec3 picLight(vec3 p, vec3 n){            // the screen as eight coloured windows
  vec3 e=vec3(0.); if(uPic<.001) return e;
  float A=SCRW*SCRH/8.; float open=uCurtain;
  for(int j=0;j<2;j++) for(int i=0;i<4;i++){
    vec2 c=(vec2(i,j)+.5)/vec2(4.,2.); vec3 s=vec3((c.x-.5)*SCRW,SCRY+c.y*SCRH,ZS); vec3 d=s-p; float r2=dot(d,d); d/=sqrt(r2);
    float w=sat(dot(n,d)*.88+.12)*sat(-d.z*-1.*-1.); w=sat(dot(n,d)*.88+.12)*sat(-d.z);
    float vis=smoothstep(abs(c.x-.5)*2.-.2,abs(c.x-.5)*2.+.2,open*1.2);
    e+=textureLod(uTiny,c,3.).rgb*w*A/(PI*r2+A)*vis; }
  return e*uPic*eyeGain();
}
vec3 waterLight(vec3 p, vec3 n){          // the flood shines upward
  if(uFlood<.001) return vec3(0.);
  float up=max(p.y-uLevel,0.); vec2 q=p.xz+n.xz*(1.5+up*.8); q=clamp(q,vec2(-HW+1.,-24.),vec2(HW-1.,ZB-1.));
  float lod=clamp(log2(1.+up*.9)+.6,.6,3.6);
  vec2 uv=clamp(picUV(q,SCRY+SCRH*.5),.02,.98); vec3 c=textureLod(uTiny,uv,lod).rgb;
  c=mix(c,textureLod(uTiny,vec2(.5),6.).rgb,sat(up*.04));
  float wet=smoothstep(.05,.8,texture(uSim,simUV(q)).x);
  float face=.55-.45*n.y; float fall=1./(1.+up*.075+up*up*.0035);
  vec2 cp=abs(n.y)>.6?p.xz:vec2(p.x*abs(n.z)+p.z*abs(n.x),p.y*.55);
  float ca=caustic(cp*(1.2/(1.+up*.05))+vec2(0.,-uT*.05)); float k=mix(.75,1.9,ca*exp(-up*.05));
  return c*face*fall*k*wet*uFlood*1.15*uGlow*eyeGain();
}
vec3 lamps(vec3 p, vec3 n){               // wall lamps every 6.3 m, and the chandelier
  vec3 e=vec3(0.); vec3 q=vec3(abs(p.x),p.y,p.z); vec3 m=vec3(sign(p.x)*n.x,n.y,n.z); if(p.x==0.) m.x=n.x;
  float k=round((p.z-1.5)/6.3); 
  for(int i=-1;i<=1;i++){ float lz=clamp(k+float(i),-2.,3.)*6.3+1.5; if(abs(k+float(i)-.5)>2.6) continue; vec3 d=vec3(HW-.95,8.1,lz)-q; float r2=dot(d,d); d/=sqrt(r2); e+=vec3(1.,.50,.19)*sat(dot(m,d)*.8+.2)/(1.+r2*1.1); }
  e*=uSconce*1.5;
  vec3 d=vec3(0.,17.6,-9.)-p; float r2=dot(d,d); d/=sqrt(r2);
  e+=vec3(1.,.62,.30)*sat(dot(n,d)*.85+.15)*14./(10.+r2)*uHouse*1.1;
  return e;
}
vec3 picGlint(vec3 p, vec3 r, float rough){ // gilding catches the picture itself
  vec3 s=vec3(0.);
  if(uPic>.001&&r.z<-.02){ float t=(ZS-p.z)/r.z; vec3 h=p+r*t; vec2 uv=vec2(h.x/SCRW+.5,(h.y-SCRY)/SCRH);
    float blur=rough*(.4+t*.06); vec2 a=smoothstep(vec2(-blur),vec2(blur),uv)*smoothstep(vec2(-blur),vec2(blur),1.-uv);
    s+=textureLod(uTiny,clamp(uv,0.,1.),clamp(rough*5.,0.,4.)).rgb*a.x*a.y*uPic*smoothstep(0.,.3,uCurtain); }
  if(uFlood>.001&&r.y<-.02&&p.y>uLevel){ float t=(uLevel-p.y)/r.y; vec3 h=p+r*t; 
    vec2 q=clamp(h.xz,vec2(-HW,-26.),vec2(HW,ZB)); s+=textureLod(uTiny,clamp(picUV(q,SCRY+SCRH*.5),0.,1.),clamp(rough*4.,0.,4.)).rgb*uFlood*uGlow*.9*smoothstep(.05,.8,texture(uSim,simUV(q)).x); }
  return s*eyeGain();
}
`;
