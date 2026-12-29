precision highp float;
precision highp int;
uniform sampler2D uMap;
uniform int uCut;
uniform float uYear,uTime;
in vec2 vUV;
out vec4 color;
void main(){
 if(uCut>0&&texture(uMap,vUV).a<.437)discard;
 color=vec4(1.);
}
