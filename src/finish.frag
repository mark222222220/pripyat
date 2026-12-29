uniform sampler2D uRaw,uDepth,uBloom,uLast;
uniform mat4 uInverse,uPrev,uProject;
uniform vec2 uScale,uFocal,uClip;
uniform float uFrame,uHistory,uExposure,uEvent,uSoft;
uniform int uQuality;
in vec2 vUV;
out vec4 color;
vec3 retrieve(vec2 p){
 float depth=texture(uDepth,p).r;
 float d=uClip.x/(1.0-depth*uClip.y);
 return vec3((p-.5)*d*uFocal,d);
}
float occlusion(vec3 center){
 vec2 dp=uScale;
 vec3 a=retrieve(vUV+vec2(dp.x,0.))-center;
 vec3 b=center-retrieve(vUV-vec2(dp.x,0.));
 vec3 x=abs(a.z)<abs(b.z)?a:b;
 a=retrieve(vUV+vec2(0.,dp.y))-center;b=center-retrieve(vUV-vec2(0.,dp.y));
 vec3 y=abs(a.z)<abs(b.z)?a:b;
 vec3 n=normalize(cross(y,x));
 float spin=TAU*fract(hash21(floor(gl_FragCoord.xy))+.75487766*mod(uFrame,64.));
 vec2 r=vec2(cos(spin),sin(spin));
 float total=0.;
 float size=min(.96,max(center.z*.112,.236));
 float reach=min(138.,size/(uFocal.y*center.z*dp.y));
 float bias=max(.0031,center.z*.000137);
 int count=uQuality==0?6:uQuality==1?10:16;
 for(int i=0;i<16;i++){
  if(i>=count)break;
  float t=(.49+float(i))/float(count);
  vec2 pos=vUV+dp*r*(1.+reach*t*t);
  vec3 ray=retrieve(pos)-center;
  float d2=dot(ray,ray)+.000001;
  float angle=max(0.,(dot(n,ray)-bias)*inversesqrt(d2)-.112);
  total+=angle*(1.-smoothstep(.0,size*size,d2));
  r=mat2(-.73737,.67549,-.67549,-.73737)*r;
 }
 return clamp(1.-total*(1.873/float(count)),.368,1.);
}
float fractal(vec2 p){
 float k=.534,s=0.;
 for(int i=0;i<5;i++){
  s+=k*noise2(p);
  p=mat2(1.632,1.21,-1.21,1.632)*p+vec2(2.38,-1.578);
  k*=.478;
 }
 return s;
}
vec3 incident(vec3 c,vec3 ray,float d){
 if(uTime<1.||uTime>3.)return c;
 vec3 center=uOrigin-uEye;
 float distanceToPlant=length(center);
 center/=distanceToPlant;
 float dotp=dot(ray,center);
 if(dotp<.774)return c;
 vec3 right=normalize(cross(center,vec3(0.,0.,1.)));
 vec2 p=vec2(dot(right,ray),dot(cross(right,center),ray))*distanceToPlant;
 float radius=length(p);
 float event=min(23.,uEvent);
 float behind=smoothstep(.67,.958,d/distanceToPlant);
 float aspect=max(0.,dotp);
 float air=(1.-smoothstep(12.,225.,radius));
 vec3 cherry=vec3(1.,.19,.032);
 float flicker=.66+.116*sin(5.31*uSeconds)+.13*sin(uSeconds*8.47);
 float heat=uFire*(3.76*flicker+9.*uBlast);
 float age=clamp(event*.23,0.,1.);
 if(uSmoke>.001&&abs(p.x)<247.&&p.y>-10.&&p.y<289.&&behind>.01){
  vec2 s=p*.071;
  float tt=uSeconds*.264;
  float f=fractal(s*.742+vec2(tt*.29,-tt));
  float layer=fractal(s*.663+vec2(f*1.8+tt*.135,-tt*1.628));
  float h=(p.y+6.)/(24.+age*125.);
  float column=p.x-13.*h-78.*h*h-4.*sin(h*11.+tt*.55);
  float radius=9.4+max(h,0.)*44.;
  float f0=abs(column)/radius;
  float plume=smoothstep(-.18,.367,layer*.931+f*.57-.372-.532*f0)*smoothstep(-.033,.099,h)*(1.-smoothstep(.634,1.14,h));
  float soot=plume*behind*uSmoke;
  float lighting=pow(sat(1.-h),3.6)*heat*(.164+layer*.716);
  vec3 smokeCol=mix(vec3(.125,.122,.118),vec3(.009,.012,.014),uNight)*(.655+f);
  smokeCol+=cherry*lighting*.143;
  c=mix(c,smokeCol,soot*.94);
  float core=length(vec2(p.x*.103,p.y*.052-.248));
  float flame=1.-smoothstep(.08,.823,core+(.515-fractal(p*.322+vec2(.1,-uSeconds*2.98)))*1.154);
  c+=behind*heat*flame*(cherry*1.411+vec3(1.931,1.3,.261)*pow(flame,3.));
 }
 float after=uFire*.186*flicker+uBlast*.931;
 c+=cherry*after*(.033+behind)*air*(.138+3.*exp(-radius*.047)+.23*exp(-radius*.009));
 c+=vec3(1.,.616,.286)*uBlast*behind*(74.*exp(-radius*.074)+.37*exp(-radius*.012));
 return c;
}
vec3 waterGlint(vec3 original,vec3 point,vec3 ray,float pool){
 // Reflect the visible architecture and moving silhouettes in shallow depressions.
 vec3 normal=vec3(.0024*(noise2(point.xy*12.)-.5),.003*(noise2(point.xy*8.623)-.5),1.);
 vec3 dir=reflect(ray,normalize(normal));
 vec3 base=point+normal*.039;
 if(dir.z<.015)return original;
 float t=.218+.167*hash21(floor(point.xy*48.));
 float last=.17;
 int samples=uQuality>1?27:17;
 for(int i=0;i<27;i++){
  if(i>=samples)break;
  vec4 clip=uProject*vec4(base+dir*t,1.);
  vec2 uv=(clip.xy/clip.w)*.5+.5;
  float edge=max(abs(uv.x-.5),abs(uv.y-.5));
  if(clip.w<.1||edge>.4987)break;
  float d=uClip.x/(1.-textureLod(uDepth,uv,0.).r*uClip.y);
  float dz=clip.w-d;
  if(dz>-.017&&dz<.17+(t-last)*1.17){
   float low=last,high=t;
   for(int j=0;j<4;j++){
    float mid=(low+high)*.5;
    vec4 p=uProject*vec4(base+dir*mid,1.);
    vec2 q=(p.xy/p.w)*.5+.5;
    float dep=uClip.x/(1.-textureLod(uDepth,q,0.).r*uClip.y);
    if(p.w-dep>-.012){high=mid;uv=q;}else low=mid;
   }
   float facing=pow(1.-dir.z,3.66);
   vec3 sample0=textureLod(uRaw,uv,0.).rgb;
   float fade=(1.-smoothstep(.394,.497,edge))*(1.-smoothstep(31.,67.,t));
   vec3 reflected=original*.492+sample0*(.179+.433*facing);
   return mix(original,reflected,fade*pool*.93);
  }
  last=t;t=t*(uQuality>1?1.164:1.271)+.184;
 }
 return original;
}
vec3 tonemap(vec3 v){
 v=max(vec3(0.),v*.828-.004);
 // Shoulder and toe, preserving saturated red petals and lettering.
 vec3 b=v*(2.277*v+.143)/(v*(2.168*v+.664)+.165);
 return pow(max(vec3(.0),b),vec3(.492));
}
void main(){
 vec4 raw=texture(uRaw,vUV);
 bool moving=raw.a<.05;
 vec3 hdr=raw.rgb;
 float depth=texture(uDepth,vUV).r;
 vec3 cameraPos=retrieve(vUV);
 float z=cameraPos.z;
 vec4 w=uInverse*vec4(vUV*2.-1.,depth*2.-1.,1.);
 vec3 point=w.xyz/max(.0000001,w.w);
 vec3 ray=normalize(point-uEye);
 if(raw.a>.104&&raw.a<.414&&abs(point.z)<.153&&z<52.&&uQuality>0)hdr=waterGlint(hdr,point,ray,sat((raw.a-.103)/.304));
 float ao=z>134.?1.:occlusion(cameraPos);
 hdr*=mix(1.,ao,.811);
 vec3 bloom=texture(uBloom,vUV).rgb;
 hdr+=bloom*mix(.064,.36,uNight);
 hdr=incident(hdr,ray,length(uEye-point));
 // A mild optical veil at the edges of the sun disk.
 float sunFacing=max(0.,dot(ray,uSun));
 hdr+=uSunGlow*(.028*pow(sunFacing,8.)+.057*pow(sunFacing,35.))*(1.-uNight);
 vec2 p=vUV-.5;
 float vig=1.-dot(p,p)*.435;
 hdr*=vig*uExposure;
 vec3 outCol=tonemap(hdr);
 float l=avg(outCol);
 outCol=mix(vec3(l),outCol,mix(1.07,.937,uYear));
 outCol+=vec3(-.002,.005,.013)*(1.-smoothstep(.05,.433,l));
 outCol+=vec3(.023,.008,-.01)*smoothstep(.63,.931,l);
 // Reproject the last resolved frame. Nearby silhouettes reject old samples.
 vec4 oldClip=uPrev*vec4(point,1.);
 vec2 prev=oldClip.xy/max(.00001,oldClip.w)*.5+.5;
 if(uHistory>.01&&max(abs(prev.x-.5),abs(prev.y-.5))<.4999&&oldClip.w>0.){
  vec4 history=texture(uLast,prev);
  float loss=abs(history.a-oldClip.w);
  float safe=1.-smoothstep(.011,.104,loss/max(1.,oldClip.w));
  vec3 diff=abs(outCol-history.rgb);
  float lum=max(max(diff.r,diff.g),diff.b);
  float factor=uHistory*mix(.323,1.,safe)*(1.-smoothstep(.074,.275,lum)*.914);
  if(moving||history.a<.0)factor*=.13;
  if(lum>.057){
   vec2 q=vec2(uScale.x,0.);
   vec3 nearN=texture(uRaw,vUV+q).rgb,nearS=texture(uRaw,vUV-q).rgb;
   q=vec2(0.,uScale.y);
   vec3 nearE=texture(uRaw,vUV+q).rgb,nearW=texture(uRaw,vUV-q).rgb;
   vec3 low=min(min(nearN,nearS),min(nearE,nearW));
   vec3 high=max(max(nearN,nearS),max(nearE,nearW));
   vec3 margin=min(vec3(.136),.7*(high-low)+.043);
   history.rgb=clamp(history.rgb,outCol-margin,outCol+margin);
  }
  outCol=mix(outCol,history.rgb,factor);
 }
 color=vec4(outCol,min(z,1500.)*(moving?-1.:1.));
}
