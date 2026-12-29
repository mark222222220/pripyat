precision highp float;
precision highp int;
uniform sampler2D uRaw;
uniform vec2 uStride;
uniform int uBright;
in vec2 vUV;
out vec4 color;
void main(){
 vec3 c=vec3(0.);
 if(uBright==1){
  vec2 s=uStride*.8;
  c=(texture(uRaw,vUV+s).rgb+texture(uRaw,vUV-s).rgb+texture(uRaw,vUV+vec2(s.x,-s.y)).rgb+texture(uRaw,vUV+vec2(-s.x,s.y)).rgb)*.25;
  float l=dot(c,vec3(.21,.721,.069));
  c*=smoothstep(.427,2.,l);
 }else{
  // Paired Gaussian taps are adjacent even at quarter resolution.
  c=texture(uRaw,vUV).rgb*.135338;
  c+=(texture(uRaw,vUV+1.45843*uStride).rgb+texture(uRaw,vUV-1.45843*uStride).rgb)*.236413;
  c+=(texture(uRaw,vUV+3.40399*uStride).rgb+texture(uRaw,vUV-3.40399*uStride).rgb)*.137563;
  c+=(texture(uRaw,vUV+5.35180*uStride).rgb+texture(uRaw,vUV-5.35180*uStride).rgb)*.052044;
  c+=(texture(uRaw,vUV+7.30294*uStride).rgb+texture(uRaw,vUV-7.30294*uStride).rgb)*.012701;
 }
 color=vec4(c,1.);
}
