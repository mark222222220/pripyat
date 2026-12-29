precision highp float;
precision highp int;
uniform vec3 uEye,uSun,uRadiance,uSunGlow,uFog,uAmbient,uGround,uOrigin;
uniform float uSeconds,uTime,uYear,uNight,uDim,uSunset,uBlast,uFire,uSmoke,uCloud;
uniform sampler2D uDay,uGrey;
const float PI=3.14159265359;
const float TAU=6.28318530718;
float sat(float x){return clamp(x,0.,1.);}
vec3 sq(vec3 x){return x*x;}
vec3 linearRGB(vec3 s){return s*s*(.693+.307*s);}
float avg(vec3 c){return dot(c,vec3(.222,.707,.071));}
float hash21(vec2 p){
 vec3 p3=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
 p3+=dot(p3,p3.yzx+33.33);
 return fract((p3.x+p3.y)*p3.z);
}
float noise2(vec2 p){
 vec2 i=floor(p),f=fract(p);
 f=f*f*(3.-2.*f);
 return mix(mix(hash21(i),hash21(i+vec2(1.,0.)),f.x),mix(hash21(i+vec2(0.,1.)),hash21(i+1.),f.x),f.y);
}
vec3 atmosphere(vec3 dir){
 float altitude=sat(dir.z);
 float alignment=max(0.,dot(dir,uSun));
 float horizon=pow(1.-altitude,4.);
 vec2 tc=vec2(.602+atan(dir.x*uSun.y-dir.y*uSun.x,dot(dir.xy,uSun.xy))/TAU,asin(altitude)*.63661977);
 tc.x+=.00042*uSeconds;
 vec3 day=textureLod(uDay,tc,0.).rgb;
 vec3 late=textureLod(uGrey,tc+vec2(-.317+uSeconds*.0007,0.),0.).rgb;
 vec3 blue=linearRGB(day);
 vec3 clear=blue/(max(vec3(.32),vec3(1.12)-blue))*vec3(.633,.863,1.114);
 clear=mix(clear,uFog,horizon*.23);
 vec3 grey=linearRGB(late)*vec3(1.38,1.47,1.52);
 vec3 sky=mix(clear,grey,uCloud);
 float b=pow(alignment,8.);
 vec3 glow=mix(vec3(.963,.27,.082),vec3(.099,.144,.283),smoothstep(-.13,.51,altitude));
 glow+=vec3(.912,.377,.112)*b*1.27;
 glow*=.457+avg(blue)*.76;
 sky=mix(sky,glow,uSunset*.892);
 sky+=uSunGlow*(.093*pow(alignment,28.)+.287*pow(alignment,179.)+.86*pow(alignment,851.)+5.*smoothstep(.99994,.999999,alignment));
 vec3 night=vec3(.0016,.0039,.0117)+horizon*vec3(.0143,.0226,.037)+vec3(.009,.013,.023)*smoothstep(.227,.741,avg(blue));
 night+=vec3(.063,.024,.014)*pow(horizon,4.3)*(.4+.6*noise2(dir.xy*4.15));
 vec2 stars=vec2(atan(dir.x,dir.y)*733.,asin(altitude)*766.);
 night+=vec3(.167,.21,.246)*smoothstep(.9987,1.,hash21(floor(stars)))*(1.-smoothstep(.001,.456,length(fract(stars)-.5)))*smoothstep(.069,.25,altitude);
 sky=mix(sky,night,uNight);
 return mix(sky,uFog,smoothstep(.0,.06,-dir.z));
}
vec3 aerial(vec3 c,vec3 dir,float z,float distanceToEye){
 float optical=distanceToEye*(.000325+uYear*.000665+uNight*.00103+uSunset*.000611);
 optical*=1.-smoothstep(11.,128.,z)*.5;
 float nearSun=pow(max(0.,dot(dir,uSun)),7.);
 vec3 target=uFog+uSunGlow*nearSun*.174;
 if(distanceToEye>239.){
  float ground=1.-smoothstep(13.,64.,z);
  float k=smoothstep(239.,968.,distanceToEye);
  optical+=k*(.343+.32*ground)+3.87*smoothstep(814.,1440.,distanceToEye);
  // No line where the mesh of the terrain yields to the sky.
  if(distanceToEye>618.)target=mix(target,atmosphere(dir),smoothstep(618.,1350.,distanceToEye));
  target+=vec3(.047,.021,.006)*ground*k*uDim*(.48+.52*noise2(dir.xy*14.))*(1.-smoothstep(830.,1385.,distanceToEye));
 }
 return mix(c,target,1.-exp(-optical));
}
