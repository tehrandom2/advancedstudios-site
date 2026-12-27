// A breaking wave. A height field cannot overhang, so the front that comes out of the screen (and every later
// surge) is drawn as the cross-section of a real breaker, swept across the room and joined to the flood behind it:
// 0 a steep swell, 1 the lip thrown forward over a hollow, 2 the lip plunging, 3 a pile of white water.
export const BREAKER = /* glsl */`
uniform vec4 uWave;    // z of the front, height, phase 0..3, strength 0..1
uniform vec4 uWave2;   // base level, half width, seed, 0
const vec2 K0[9]=vec2[9](vec2(.25,0.),vec2(.12,.09),vec2(0.,.26),vec2(-.11,.48),vec2(-.24,.69),vec2(-.38,.85),vec2(-.53,.95),vec2(-.76,1.),vec2(-1.3,.82));
const vec2 K1[9]=vec2[9](vec2(.34,0.),vec2(-.10,.05),vec2(-.40,.26),vec2(-.45,.58),vec2(-.12,.86),vec2(.36,.70),vec2(.10,.95),vec2(-.38,1.),vec2(-1.3,.78));
const vec2 K2[9]=vec2[9](vec2(.42,0.),vec2(-.02,.04),vec2(-.34,.20),vec2(-.40,.48),vec2(.04,.70),vec2(.56,.16),vec2(.30,.71),vec2(-.25,.88),vec2(-1.3,.68));
const vec2 K3[9]=vec2[9](vec2(.50,0.),vec2(.46,.13),vec2(.36,.27),vec2(.22,.38),vec2(.05,.45),vec2(-.15,.49),vec2(-.40,.51),vec2(-.75,.50),vec2(-1.3,.46));
vec2 key(int i, float ph){ i=clamp(i,0,8); return ph<1.?mix(K0[i],K1[i],smoothstep(0.,1.,ph)):ph<2.?mix(K1[i],K2[i],ph-1.):mix(K2[i],K3[i],smoothstep(0.,1.,ph-2.)); }
vec2 curve(float q, float ph){ int i=int(floor(q)); float t=q-float(i); vec2 a=key(i-1,ph),b=key(i,ph),c=key(i+1,ph),d=key(i+2,ph); return .5*(2.*b+(c-a)*t+(2.*a-5.*b+4.*c-d)*t*t+(3.*b-a-3.*c+d)*t*t*t); }
float wn(float x, float k){ return vnoise(vec2(x,uWave2.z*7.+k)); }
float wavePhase(float x){ return clamp(uWave.z+.75*(wn(x*.16,1.)-.5)+.25*(wn(x*.5,2.)-.5)-.55*x*x/289.,0.,3.); }
float waveFront(float x){ return uWave.x+2.4*(wn(x*.11,3.)-.5)+.5*(wn(x*.45,4.+uWave.x*.12)-.5)-2.6*x*x/289.; }
float waveHigh(float x){ return uWave.y*(1.-.22*x*x/289.)*(.82+.36*wn(x*.14,5.))*smoothstep(uWave2.y,uWave2.y-2.6,abs(x)); }
// s metres behind the front. Gives forward offset and height over the base; q says where on the section we are.
vec3 breaker(float x, float s, out float w){
  float h=waveHigh(x), L=max(1.3*uWave.y,1.); float q=clamp(s/L,0.,1.)*8.; w=uWave.w*(1.-smoothstep(6.0,8.,q))*step(0.,s); 
  vec2 c=curve(q,wavePhase(x)); float lip=exp(-(q-5.)*(q-5.)*1.1); c+=lip*vec2(.17,-.10)*(wn(x*.8,6.+uWave.x*.3)-.5);
  return vec3(c*h,q); }
`;
