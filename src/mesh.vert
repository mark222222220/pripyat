precision highp float;
precision highp int;
uniform mat4 viewMatrix,projectionMatrix;
uniform float uSeconds;
uniform int uMode;
uniform vec3 uAxles;
uniform int uKind;
in vec3 position,normal,tint,param;
in vec2 uv;
in vec4 iLoc,iAux;
in vec3 iTint;
#ifdef HUMAN
uniform highp sampler2D uSkeleton;
in vec4 joint,weights;
in vec3 morph0,morph1,morph2,morph3;
mat3x4 pose(int row,int bone){
 int c=3*bone;
 return mat3x4(texelFetch(uSkeleton,ivec2(c,row),0),texelFetch(uSkeleton,ivec2(c+1,row),0),texelFetch(uSkeleton,ivec2(c+2,row),0));
}
#endif
out vec2 vUV;
out vec3 vPos,vN,vColor,vTint,vAttr;
out float vId;
void main(){
 vec3 p=position,n=normal;
 float t=uSeconds;
 vUV=uv;
 vec2 turn=iAux.xy;
 mat2 rot=mat2(turn.x,turn.y,-turn.y,turn.x);
 #ifdef HUMAN
 int row=int(iAux.z+.25);
 float seed=fract(iAux.z*.61343+.322)*7.315;
 float phase=mod(t+seed*2.26,3.31+.279*seed);
 float blink=smoothstep(0.,.081,phase)*(1.-smoothstep(.116,.223,phase));
 float syllable=(.475+.373*sin(t*19.25+seed)+.181*sin(t*26.54+seed*2.13));
 float talking=smoothstep(-.21,.49,sin(t*2.236+seed))*(iAux.w<-.5?1.:0.);
 p+=.022*(morph0*blink+morph1*max(0.,syllable)*talking+morph2*step(.5,iAux.w)*(1.-step(2.5,iAux.w)));
 p+=.116*morph3*step(1.5,iAux.w);
 mat3x4 deform=weights.x*pose(row,int(joint.x))+weights.y*pose(row,int(joint.y));
 if(weights.z>.0001)deform+=weights.z*pose(row,int(joint.z));
 if(weights.w>.0001)deform+=weights.w*pose(row,int(joint.w));
 p=vec4(p,1.)*deform;
 n=vec4(n,0.)*deform;
 #endif
 if(uMode==1){
  // Breeze is anchored at the foot of each plant.
  float q=p.z*iLoc.w;
  vec2 xy=iLoc.xy+rot*p.xy*iLoc.w;
  float gust=.59*sin(t*1.54+dot(xy,vec2(.391,.222))+.54*q)+.39*sin(t*2.293+.75*xy.x+.792*q);
  float leaf=sin(xy.y*3.14+q*3.34-t*3.713)*.31;
  p.x+=min(15.,p.z)*.0124*gust+min(1.,abs(p.z))*.046*param.x*leaf;
  p.y+=p.z*.004*gust;
 }else if(uMode==2){
  p.y+=param.x*(.13*sin(p.x*4.452-t*3.671)+.054*sin(p.x*7.886-t*6.465+p.z*1.5));
  p.z+=param.x*.082*sin(p.x*5.195-t*4.5+p.z);
 }else if(uMode==3){
  p.xy+=p.z*vec2(.09+.113*sin(t*1.273+iLoc.y),.088*cos(t*1.695+iLoc.x));
 }else if(uMode==4){
  if(param.x>.25){
   float r=iAux.z;mat2 wheel=mat2(cos(r),-sin(r),sin(r),cos(r));
   vec2 center=vec2(param.x>.75?uAxles.y:uAxles.x,uAxles.z);
   p.xz=center+wheel*(p.xz-center);
   n.xz=wheel*n.xz;
  }
  if(param.y>.124){
   // The four original LAZ folding door panels and their glass share their hinges.
   vec4 leaf=param.y<.36?vec4(-3.8957,1.055,1.135,-3.847):
             param.y<.64?vec4(-3.8184,1.0602,-1.308,-3.647):
             param.y<.86?vec4(-3.2256,1.0724,1.31,-3.447):vec4(-3.1661,1.0723,-1.481,-3.247);
   float fold=fract(iAux.w)*2.;
   float angle=leaf.z*fold;
   mat2 hinge=mat2(cos(angle),sin(angle),-sin(angle),cos(angle));
   vec2 pivot=mix(leaf.xy,vec2(leaf.w,1.174),vec2(sin(fold*1.5707963),1.-cos(fold*1.5707963)));
   p.xy=hinge*(p.xy-leaf.xy)+pivot;
   n.xy=hinge*n.xy;
  }
  if(uKind==20&&uv.y<.03125)vUV.y+=floor(iAux.w)/32.;
  }else if(uMode==6){
  float a=iAux.z;
  vec2 anchor=vec2(0.,.261);
  mat2 tilt=mat2(cos(a),sin(a),-sin(a),cos(a));
  p.yz=anchor+tilt*(p.yz-anchor);n.yz=tilt*n.yz;
 }else if(uMode==5){
  float a=iAux.z;
  mat2 tilt=mat2(cos(a),sin(a),-sin(a),cos(a));
  p.yz=tilt*p.yz;n.yz=tilt*n.yz;
 }
 p.xy=rot*p.xy;n.xy=rot*n.xy;
 vPos=iLoc.xyz+p*iLoc.w;
 vN=n;
 vColor=tint;
 vAttr=param;
 vId=iAux.w;
 vTint=iTint;
 gl_Position=projectionMatrix*viewMatrix*vec4(vPos,1.);
}
