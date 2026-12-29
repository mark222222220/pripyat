uniform mat4 uInverse;
in vec2 vUV;
out vec4 color;
void main(){
 vec4 p=uInverse*vec4(vUV*2.-1.,1.,1.);
 vec3 dir=normalize(p.xyz-uEye*p.w);
 color=vec4(atmosphere(dir),1.);
}
