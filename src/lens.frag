precision highp float;
uniform sampler2D uResolved;
uniform vec2 uScale;
uniform float uFrame,uSharp;
in vec2 vUV;
out vec4 color;
float luma(vec3 c){return dot(c,vec3(.25,.62,.13));}
vec3 T(vec2 q){return texture(uResolved,q).rgb;}
void main(){
 vec2 x=vec2(uScale.x,0.),y=vec2(0.,uScale.y);
 vec3 c=T(vUV),l=T(vUV-x),r=T(vUV+x),b=T(vUV-y),t=T(vUV+y);
 float L=luma(l),R=luma(r),B=luma(b),U=luma(t),C=luma(c);
 float low=min(C,min(min(L,R),min(B,U))),high=max(C,max(max(L,R),max(B,U)));
 float edge=high-low;
 vec3 avg=(l+r+b+t)*.25;
 if(edge>max(.047,.174*high)){
  vec2 dir=vec2(B-U,R-L);
  vec2 delta=clamp(dir/max(.042,min(abs(dir.x),abs(dir.y))+.036),-3.,3.)*uScale;
  vec3 narrow=.5*(T(vUV+delta*.205)+T(vUV-delta*.205));
  vec3 wide=narrow*.5+.25*(T(vUV+delta*.51)+T(vUV-delta*.51));
  float m=luma(wide);
  c=mix(c,(m<low||m>high)?narrow:wide,.669);
  c=mix(c,avg,.116);
 }else c+=uSharp*(c-avg);
 float g=fract(52.982*(fract(dot(gl_FragCoord.xy+mod(uFrame,39.),vec2(.06711056,.00583715)))))-.5;
 color=vec4(clamp(c+g*.009,0.,1.),1.);
}
