
// 1 masonry 2 steel 3 lettering 4 globe 5 window 6 plaza 7 road
// 8 leaves 9 fabric 10 painted car 11 chrome 12 triplex 13 signal
// 14 fracture 15 rubble 16 posters 17 balloons 18 person 19 vehicle
// 20 plates 21 soil 22 bark 23 planks 24 lawn
uniform highp sampler2DShadow uShade,uWide,uMoving;
uniform mat4 uNearMat,uWideMat,uMovingMat;
uniform sampler2D uMap,uNormal,uOld,uOldN,uGreen,uProbe,uProbeNext,uRooms;
uniform sampler2D uContact,uField;
uniform vec3 uContactArea;
uniform vec4 uMaterial,uDetail;
uniform vec3 uLamps[23];
uniform int uKind,uFeatures,uCut,uQuality,uDynamic;
uniform float uShadeStep,uWideStep,uMovingStep;
in vec2 vUV;
in vec3 vPos,vN,vColor,vTint,vAttr;
in float vId;
out vec4 color;
// Reconstruct the receiver plane for every depth tap. This keeps road surfaces and long
// coach bodies free of the shadow-map grid even with a low sun. Smooth weights cross texels.
float shadePCF(highp sampler2DShadow tex,vec3 t,float d,float bias,bool fine,vec3 plane,float ratio){
 vec2 slope=-plane.xy*sign(plane.z)*ratio*ratio/max(.00014,abs(plane.z));
 slope=clamp(slope,vec2(-2.87),vec2(2.87));
 vec2 origin=floor(t.xy/d-(fine?0.:.5))+.5;
 float weighted=0.,total=0.;
 for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){
  if(!fine&&(x<0||y<0))continue;
  vec2 uv=(origin+vec2(float(x),float(y)))*d;
  vec2 delta=uv-t.xy;
  vec2 u=abs(delta)/d;
  vec2 factor=fine?max(vec2(0.),1.-u*u*.433):max(vec2(0.),1.-u);
  float weight=factor.x*factor.y;
  float receiver=t.z-bias+dot(slope,delta);
  weighted+=weight*texture(tex,vec3(uv,receiver));
  total+=weight;
 }
 return weighted/max(.00001,total);
}
float border(vec3 t){return max(max(abs(t.x-.5),abs(t.y-.5)),abs(t.z-.5));}
float shadow(vec3 w,vec3 normal,float nl,float d){
 float slope=1.-abs(nl);
 vec3 p=(uNearMat*vec4(w+normal*(.009+.017*slope),1.)).xyz*.5+.5;
 float m=border(p);
 float sun=1.;
 if(m<.497)sun=shadePCF(uShade,p,uShadeStep,.000040+.000122*slope,uQuality>=1,mat3(uNearMat)*normal,.307738);
 if(m>.46){
  vec3 q=(uWideMat*vec4(w+normal*(.043+.066*slope),1.)).xyz*.5+.5;
  float oc=border(q)<.499?shadePCF(uWide,q,uWideStep,.000254+.000393*slope,uQuality==2,mat3(uWideMat)*normal,.539511):1.;
  sun=mix(sun,oc,smoothstep(.46,.495,m));
 }
 if(uTime<2.94&&sun>0.){
  vec3 q=(uMovingMat*vec4(w+normal*(.01+.018*slope),1.)).xyz*.5+.5;
  float k=border(q);
  if(k<.496)sun*=mix(shadePCF(uMoving,q,uMovingStep,.000055+.000135*slope,uQuality>=1,mat3(uMovingMat)*normal,.334039),1.,smoothstep(.457,.496,k));
 }
 return sun;
}
// Derivative cotangent frame retains the local scale of mirrored UV islands.
vec3 normalAt(vec3 worldN,vec3 q1,vec3 q2,vec2 d1,vec2 d2,vec2 rg,float height){
 vec3 B1=cross(q2,worldN),B2=cross(worldN,q1);
 vec3 T=B1*d1.x+B2*d2.x,B=B1*d1.y+B2*d2.y;
 float r=max(1.e-13,max(dot(T,T),dot(B,B)));
 vec2 c=(rg*2.-1.)*height*(gl_FrontFacing?1.:-1.);
 return normalize(worldN*sqrt(max(.172,1.-dot(c,c)))+(T*c.x+B*c.y)*inversesqrt(r));
}
float D_GGX(float NdH,float a){
 float d=NdH*NdH*(a*a-1.)+1.;
 return a*a/(d*d+.000003);
}
vec3 fresnel(float c,vec3 F0){float t=sat(1.-c);return F0+(1.-F0)*(t*t*t*t*t);}
vec3 env(vec3 refl,float rough){
 // A local correction for the glazing of Energetik, captured with Cycles.
 vec3 p=vPos-vec3(9.,38.21,7.8);
 vec3 dst=normalize(refl+p*(.008+.0045*max(0.,-refl.z)));
 refl=mix(refl,dst,1.-smoothstep(32.,85.,length(p)));
 vec2 tc=vec2(.5+atan(-refl.x,-refl.y)/TAU,.5+asin(clamp(refl.z,-1.,1.))/PI);
 float mip=clamp(rough*7.9,.4,7.8);
 vec3 a=textureLod(uProbe,tc,mip).rgb;
 vec3 b=textureLod(uProbeNext,tc,mip).rgb;
 float f=max(uYear,uNight);
 vec3 rgb=linearRGB(mix(a,b,f));
 return rgb*(1.07+.555*rgb)*(1.-.43*uSunset);
}
vec3 lamps(vec3 w,vec3 N,vec3 V,float rough){
 vec3 c=vec3(0.);
 if(w.z>17.||w.y>57.||w.y< -59.||w.x< -75.||w.x>146.)return c;
 for(int j=0;j<23;j++){
  vec3 L=uLamps[j]-w;
  float r2=dot(L,L);
  if(r2<253.){
   L*=inversesqrt(.001+r2);
   float term=sat(dot(N,L));
   float spec=pow(max(dot(reflect(-L,N),V),0.),mix(113.,8.,rough))*pow(1.-rough,1.4);
   c+=(term+.17+spec*2.4)*vec3(1.,.497,.171)*21.*pow(1.-r2/253.,2.)/(4.4+r2);
  }
 }
 return c;
}
void main(){
 vec3 dFdxPos=dFdx(vPos),dFdyPos=dFdy(vPos);
 vec2 du=dFdx(vUV),dv=dFdy(vUV);
 vec3 diff=uEye-vPos;
 float dist=length(diff);
 vec3 V=diff/dist;
 vec3 norm=length(vN)>.001?normalize(vN):normalize(cross(dFdxPos,dFdyPos));
 vec3 N=gl_FrontFacing?norm:-norm;
 vec3 gn=N;
 float rough=uMaterial.x,metal=uMaterial.y,height=uMaterial.z;
 float history=uMaterial.w*uYear;
 float emit=uDetail.x;
 vec2 uv=vUV;
 vec3 c=vColor;
 float opacity=1.;
 float wet=0.;float pool=0.;
 vec3 site=vec3(0.,.26,.026);
 float mo=1.;
 bool plant=uKind==8,window=uKind==5,triplex=uKind==12;
 bool ground=uKind==6||uKind==7;
 bool human=uKind==18;
 vec4 m=vec4(1.);
 if((uFeatures&1)>0)m=textureGrad(uMap,uv,du,dv);
 if(uCut>0){
  float edge=plant?mix(.423,.173,smoothstep(8.,93.,dist)):.433;
  if(m.a<edge)discard;
 }
 if(uKind==14){
  if(vAttr.x>uYear||uTime<3.)discard;
  c*=.9;
 }
 if(uKind==15&&uTime<3.13)discard;
 if(uKind==9&&uTime>2.19&&vPos.y>30.&&vPos.z>4.){
  if(hash21(floor(vPos.xz*33.1))<smoothstep(2.19,2.656,uTime))discard;
 }
 if(uKind==20)c*=.956;
 c*=m.rgb;
 if(human){
  if(vAttr.x>.19&&vAttr.x<.31){
   vec3 dye=vTint;
   c*=dye;
   if(vId>.5)c=mix(c,vec3(avg(c)),.235);
  }
  if(vAttr.x>.41&&vAttr.x<.58)c*=.877;
  if(vAttr.x>.59&&vAttr.x<.63){c*=.952;rough=.163;}
  if(vAttr.x<.14){
   vec2 grain=uv*1705.;
   float pore=(noise2(grain)-.5)*.042;
   c*=1.+pore;rough=clamp(.533+2.08*pore,.45,.615);
  }
 }
 if(uKind==19){
  if(uDetail.y==1.)c*=vTint;
  else if(uDetail.y>1.5){
   bool red=uDetail.y<2.5;
   float ch=red?c.r:c.b;
   float delta=ch-(red?c.b:c.r);
   c=mix(c,vTint*ch*1.662,smoothstep(.032,.119,delta));
  }
 }
 vec3 fine=vec3(.5,.5,.75);
 if((uFeatures&2)>0)fine=textureGrad(uNormal,uv,du,dv).rgb;
 if((uFeatures&4)>0)fine.b=.75;
 if(ground){
  vec2 alt=vec2(-uv.y,uv.x)*.617+vec2(.252,.123);
  vec3 mid=texture(uMap,alt).rgb;
  float dry=noise2(vPos.xy*.117);
  c=mix(c,mid*vColor,(.156+.236*dry));
  c*=.911+dry*.165;
  vec2 g=(vPos.xy+vec2(96.,108.))/vec2(256.,384.);
  float gate=1.-smoothstep(.48,.498,max(abs(g.x-.5),abs(g.y-.5)));
  site=mix(site,texture(uField,g).rgb,gate);
  float macro=.57*noise2(vPos.xy*.061)+.28*noise2(vPos.xy*.391)+.15*dry;
  float worn=site.g*(.041+.173*uYear);
  c*=.859+macro*.273-worn;
  if(uKind==7){
   float laneY=min(abs(vPos.y+52.78),abs(vPos.y+60.51));
   float rut=1.-smoothstep(.12,.459,abs(laneY-.73));
   c*=vec3(.87,.898,.936)*(.941+rut*.09);
  }
  mo*=1.-site.r*.672;
  float water=site.b+.087*(noise2(vPos.xy*6.4)-.5)+.143*(fine.g-.487);
  float rain=smoothstep(.021,.25,uYear)*(.823+.177*cos(uYear*18.344))+.417*uSunset;
  water-=site.g*.137+site.r*.113;
  pool=smoothstep(.757,.849,water)*rain;
  wet=smoothstep(.34,.873,water)*rain;
 }
 if(history>.001){
  float factor=history;
  vec2 coord=uv;
  if(uKind==16)coord=uv*2.+.06;
  if(uKind==1||ground){
   vec2 w=ground?vPos.xy:vec2(dot(vPos.xy,vec2(.887,.679)),vPos.z);
   float dry=noise2(w*vec2(.52,.183))+.326*noise2(w*vec2(3.69,.456));
   factor=smoothstep(.09,1.18,history*1.33+(dry-.65)*.897);
   if(!ground){
    float streaks=noise2(w*vec2(7.92,.361));
    c*=1.-history*streaks*streaks*.351;
    factor=max(factor,(1.-smoothstep(.02,1.47,vPos.z))*history);
   }
  }
  vec3 damage=texture(uOld,coord).rgb;
  if(uKind==1||ground){
   vec3 oldNormal=texture(uOldN,coord).rgb;
   c=mix(c,damage*vColor,factor);
   fine=mix(fine,oldNormal,factor);
   rough=mix(rough,.847,factor);
  }else{
   if(uKind==2||uKind==3){
    float loss=smoothstep(.1,.995,history+(damage.g-.5)*1.76);
    c=mix(c,damage*vec3(.88,.712,.58),loss);
    metal*=1.-loss*.8;
    rough=mix(rough,.822,loss);
   }else c*=mix(vec3(1.),damage*1.026,factor);
  }
  if(ground){
   float edge=.768*noise2(vPos.xy*.222)+.232*noise2(vPos.xy*1.765);
   float strength=site.g*.613+edge*.437+.293*uYear+.307*(damage.g-.39);
   float moss=smoothstep(.743,.986,strength)*smoothstep(.034,.582,uYear);
   moss*=1.-wet*.856;
   float organic=smoothstep(.323,.981,site.g)*history;
   vec3 mossCol=texture(uGreen,uv*.86).rgb*vec3(1.,.997,.836);
   c=mix(c,c*vec3(.836,.832,.741),organic);
   c=mix(c,mossCol,moss);
   mo*=1.-moss*.159-organic*.28;
  }
 }
 if((uFeatures&2)>0){
  N=normalAt(N,dFdxPos,dFdyPos,du,dv,fine.rg,height);
  rough=clamp(rough*(fine.b/.75),.122,.99);
 }
 if(ground){
  rough=mix(rough,.451,wet);rough=mix(rough,.083,pool);
  N=normalize(mix(N,gn,pool*.963));
  c*=1.-wet*.311-pool*.163;
 }
 if(window){
  float ageFrag=uYear*.988;
  if(ageFrag>vAttr.x&&vAttr.x>.002){
   // Chipped perimeter left in the metal rebates.
   vec2 e=min(vUV,1.-vUV);
   float remains=.003+.043*pow(noise2(uv*23.+vAttr.z*71.3),2.);
   if(min(e.x,e.y)>remains)discard;
   c*=.822;
  }
  N=normalize(N+vec3(.006*(uv.x-.5),0.,.008*(uv.y-.5))*(.73+vAttr.b));
  rough+=uYear*.241;
 }
 if(plant){
  c*=vec3(.975,1.,.955);
  N=normalize(N*.735+vec3(0.,0.,.469));
 }
 float nl=dot(N,uSun),n0=dot(gn,uSun),nv=abs(dot(N,V));
 float sun=shadow(vPos,gn,n0,dist);
 float diffLight=plant?.194+abs(nl)*.62+.123*nl:max(0.,nl);
 if(human&&vAttr.x<.14)diffLight=sat((nl+.192)/1.192);
 vec3 skyFill=mix(uGround,uAmbient,sat(N.z*.56+.51));
 vec3 reflected=mix(uGround,uAmbient,sat(.426+.572*reflect(-V,N).z));
 float bounce=(.582+.418*smoothstep(-.02,1.826,vPos.z));
 bounce=mix(bounce,1.,smoothstep(.427,.957,abs(gn.z)));
 float shade=.814+.186*sun;
 vec3 base=linearRGB(c);
 vec3 amb=skyFill*bounce*mo*shade;
 if(plant)amb*=1.14;
 vec3 bright=uRadiance*diffLight*sun;
 vec3 artificial=vec3(0.);
 if(uDim>.005&&dist<136.)artificial=uDim*lamps(vPos,N,V,rough);
 vec3 F=mix(vec3(.037),base,metal);
 vec3 H=normalize(V+uSun);
 float nh=sat(dot(N,H));
 float hv=sat(dot(H,V));
 float a=max(.036,rough*rough);
 float vis=.5/max(.001,nl*(nv*(1.-a)+a)+nv*(nl*(1.-a)+a));
 vec3 specular=clamp(fresnel(hv,F)*D_GGX(nh,a)*vis*sat(nl),0.,8.);
 if(plant)specular*=.136;
 vec3 light=base*(1.-metal)*(amb+bright+artificial);
 light+=uRadiance*sun*specular;
 vec3 R=reflect(-V,N);
 if(human&&vAttr.x>.59&&vAttr.x<.63){
  float glint=pow(sat(dot(R,normalize(V+vec3(.256,-.145,.523)))),95.);
  light+=uAmbient*(.814*glint+.007+pow(sat(R.z),3.)*.083);
 }
 if(human&&vAttr.x<.14){
  vec3 scatter=vec3(.148,.043,.018)*pow(sat(dot(-uSun,V)),2.)*(1.-nv);
  light+=uRadiance*base*scatter*sun;
 }
 if(window||triplex||uKind==10||uKind==11||(uKind==19&&rough<.69)){
  vec3 reflectedScene=env(R,rough);
  vec3 f=fresnel(nv,F);
  if(window||triplex){
   float angle=pow(1.-nv,3.);
   vec3 glassColor=mix(vec3(.499,.642,.709),vec3(.816,.9,1.),angle);
   float edge=1.-smoothstep(.0,.056,min(min(vUV.x,vUV.y),min(1.-vUV.x,1.-vUV.y)));
   // Rooms are lit together at dusk. Most lights go out as it gets late.
   float stagger=.83-.185*min(1.,abs(uTime-1.)*2.61);
   float lamp=smoothstep(stagger-.032,stagger+.015,vAttr.y)*uDim;
   float dirt=uYear*(.294+.798*edge*noise2(vPos.xz*4.2));
   vec3 glass=(glassColor*reflectedScene*(.448+angle*.613))*(.93-.32*dirt);
   if(window){
    glass+=light*(.247+vAttr.z*.186);
    glass+=vec3(.094,.089,.072)*dirt*(1.-uNight);
    float room=min(15.,floor(16.*vAttr.z));
    vec2 coord=.25*(uv*.914+.043+vec2(mod(room,4.),floor(room*.25)));
    vec3 fabric=linearRGB(textureGrad(uRooms,coord,du*.2285,dv*.2285).rgb);
    vec3 glow=fabric*(.75+.83*fract(.657+vAttr.z*3.216))+.045*vec3(1.,.721,.367);
    // The tall foyer glazing lets through the light of its pendant globes.
    if(vPos.y>42.7&&vPos.y<47.&&vPos.x<37.6&&vPos.x> -19.3){
     float floor1=smoothstep(.02,.86,vPos.z)*(1.-smoothstep(3.21,4.18,vPos.z));
     glow=mix(glow,vec3(.385,.184,.077)*(.831+.269*uv.y),.677);
     lamp*=.489;
     lamp+=uDim*(.176+floor1*.135);
    }
    glass+=lamp*glow*(1.-edge*.462);
    glass+=.044*fabric*(1.-uNight)*(1.-uYear);
    opacity=mix(.695,.959,max(angle,lamp))+.036*dirt;
   }else{
    glass+=vec3(.009,.017,.019)*(1.-uNight);
    opacity=.437+angle*.473;
   }
   light=glass+uRadiance*specular*sun*.71;
  }else{
   bool sedanFinish=uKind==19&&uDetail.y==1.;
   float carReflect=sedanFinish?.843:rough<.41?1.26:.832;
   if(sedanFinish){
    vec3 clearcoat=env(R,max(.461,rough));
    reflectedScene=mix(clearcoat,reflectedScene,.272+.374*pow(1.-nv,3.));
   }
   light+=reflectedScene*max(f,vec3(.091))*(1.-rough*.67)*carReflect;
  }
 }else light+=reflected*fresnel(nv,F)*(.44-.255*rough)*shade;
 if(uKind==4||uKind==3||uKind==13)light+=emit*uDim*(uKind==3?vec3(1.,.111,.027):vec3(1.,.558,.174));
 if(uKind==25)light+=emit*uDim*vec3(1.,.028,.011)*(.33+.67*smoothstep(.31,.46,sin(uSeconds*2.416)));
 if(uKind==17)light+=uRadiance*base*pow(1.-nv,3.)*.426;
 if(ground&&wet>.001){
  vec3 surroundings=env(R,rough)*(.862-.26*uCloud);
  float gloss=.071+.89*pow(1.-sat(nv),4.);
  vec3 shine=surroundings*(.176*wet+gloss*.815*pool);
  light+=shine+vec3(.016,.019,.021)*wet;
  // Alpha is free on opaque surfaces. Reserve a range for the water reflection pass.
  if(pool>.045)opacity=.103+.304*pool;
 }
 if(ground&&uTime<2.94){
  vec2 st=vPos.xy*uContactArea.z+uContactArea.xy;
  float occlusion=textureLod(uContact,clamp(st,0.,1.),0.).r;
  float fade=1.-smoothstep(.446,.498,max(abs(st.x-.5),abs(st.y-.5)));
  light*=1.-occlusion*fade*.922;
 }
 if(uKind==14)light*=.748;
 color=vec4(aerial(light,-V,vPos.z,dist),uDynamic==1&&!triplex?0.:sat(opacity));
}
