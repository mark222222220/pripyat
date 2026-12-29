precision highp float;
in vec3 position;
out vec2 vUV;
void main(){vUV=position.xy*.5+.5;gl_Position=vec4(position.xy,1.,1.);}
