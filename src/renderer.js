import * as THREE from 'three'
import {clamp,mix,smooth} from './chronicle.js'
import {Contact} from './contact.js'
import {City} from './city.js'
import vert from './mesh.vert'
import surface from './surface.frag'
import cast from './shadow.frag'
import full from './full.vert'
import atmosphere from './sky.frag'
import shared from './light.glsl'
import final from './finish.frag'
import blur from './bloom.frag'
import lens from './lens.frag'
const kinds={paint:0,wall:1,metal:2,neon:3,lamp:4,glass:5,floor:6,street:7,plant:8,cloth:9,car:10,chrome:11,carwindow:12,headlight:13,seam:14,rubble:15,poster:16,balloon:17,person:18,auto:19,registration:20,dirt:21,bark:22,wood:23,lawn:24,beacon:25}
const uni=value=>({value})
const vec=(...a)=>new THREE.Vector3(...a)
const standard={glslVersion:THREE.GLSL3,toneMapped:false}
const quadGeo=new THREE.BufferGeometry()
quadGeo.setAttribute('position',new THREE.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3))
const screenMaterial=(code,uniforms,sky=false)=>new THREE.RawShaderMaterial({...standard,vertexShader:full,fragmentShader:code,uniforms,depthTest:sky,depthWrite:false})
function hdrBuffer(w,h,depth=false){
 const target=new THREE.WebGLRenderTarget(w,h,{type:THREE.HalfFloatType,depthBuffer:depth,stencilBuffer:false,magFilter:THREE.LinearFilter,minFilter:THREE.LinearFilter})
 if(depth){
  let tex=new THREE.DepthTexture(w,h,THREE.UnsignedIntType)
  tex.format=THREE.DepthFormat
  target.depthTexture=tex
 }
 return target
}
function shadowMap(size){
 const out=new THREE.WebGLRenderTarget(size,size,{depthBuffer:true,generateMipmaps:false})
 let d=new THREE.DepthTexture(size,size,THREE.UnsignedIntType)
 d.format=THREE.DepthFormat;d.compareFunction=THREE.LessEqualCompare
 d.magFilter=d.minFilter=THREE.LinearFilter
 out.depthTexture=d
 return out
}
function footprint(radius,z){
 const cam=new THREE.OrthographicCamera(-radius,radius,radius,-radius,.24,z*2)
 cam.up.set(0,0,1)
 cam.stride=z
 return cam
}
const pv=(cam,out=new THREE.Matrix4())=>out.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse)
const samples=[[.5,.5],[.25,.75],[.75,.25],[.125,.375],[.625,.875],[.375,.125],[.875,.625],[.0625,.9375],[.5625,.0625],[.3125,.4375],[.8125,.8125],[.1875,.1875],[.6875,.5625],[.4375,.9375],[.9375,.3125],[.03125,.6875]]
export class Engine{
 constructor(gl,data){
  this.gl=gl
  this.gl.autoClear=false;this.gl.info.autoReset=false
  this.hdr=!!gl.extensions.get('EXT_color_buffer_float')
  if(!this.hdr)throw new Error('Не поддерживается расширенный цвет WebGL 2.')
  this.canvas=gl.domElement
  this.world=new THREE.Scene()
  this.view=new THREE.PerspectiveCamera(52,1,.074,1610)
  this.view.up.set(0,0,1)
  this.maps=data.images
  this.city=new City(data.meta)
  this.contact=new Contact(this.city)
  this.frame=0
  this.steady=0
  this.staticAt=-128
  this.shadowKey=vec(-2000,-1000,0)
  this.dynamicEye=vec()
  this.previousEye=vec()
  this.heading=vec()
  this.previousHeading=vec()
  this.sun=vec(-.737,-.523,.722).normalize()
  this.globalCamera=footprint(192,356)
  this.detailCamera=footprint(41.2,134)
  this.movingCamera=footprint(34.7,104)
  this.focal=new THREE.Vector2()
  this.pv=new THREE.Matrix4()
  this.inverse=new THREE.Matrix4()
  this.prev=new THREE.Matrix4()
  this.eye=vec()
  this.bright=1
  const im=this.maps
  this.U={
   uEye:uni(this.eye),uSun:uni(this.sun),uRadiance:uni(vec()),uSunGlow:uni(vec()),uFog:uni(vec()),uAmbient:uni(vec()),uGround:uni(vec()),uOrigin:uni(vec(...data.meta.refs.plant)),
   uSeconds:uni(0),uTime:uni(0),uYear:uni(0),uNight:uni(0),uDim:uni(0),uSunset:uni(0),uBlast:uni(0),uFire:uni(0),uSmoke:uni(0),uCloud:uni(0),uDay:uni(im.day),uGrey:uni(im.grey),
   uProbe:uni(im.squareDay),uRooms:uni(im.interiors),uProbeNext:uni(im.squareLate),
   uField:uni(im.field),uProject:uni(this.pv),uContact:uni(this.contact.tex),uContactArea:uni(this.contact.vox),
   uLamps:uni(data.meta.lights.map(p=>vec(...p))),
   uShade:uni(null),uWide:uni(null),uMoving:uni(null),
   uNearMat:uni(new THREE.Matrix4()),uWideMat:uni(new THREE.Matrix4()),uMovingMat:uni(new THREE.Matrix4()),
   uQuality:uni(1),uShadeStep:uni(.001),uWideStep:uni(.002),uMovingStep:uni(.002),
   uGreen:uni(im.moss),uSkeleton:uni(this.city.joints),uInverse:uni(this.inverse),uPrev:uni(this.prev),
   uFocal:uni(this.focal),uFrame:uni(0),uScale:uni(new THREE.Vector2()),uHistory:uni(0),uEvent:uni(0),uExposure:uni(1),
   uClip:uni(new THREE.Vector2(this.view.near,1-this.view.near/this.view.far)),uSharp:uni(.24)
  }
  this.unique=new Map()
  for(let m of this.city.groups){
   m.beauty=m.groups.map(([k])=>this.material(m,k))
   m.shadow=m.groups.map(([k])=>this.material(m,k,true))
   m.mesh.material=m.beauty
   this.world.add(m.mesh)
  }
  this.screen=new THREE.Scene()
  this.plane=new THREE.Mesh(quadGeo,[])
  this.plane.frustumCulled=false
  this.screen.add(this.plane)
  this.skydome=new THREE.Mesh(quadGeo,screenMaterial(shared+atmosphere,this.U,true))
  this.skydome.frustumCulled=false;this.skydome.renderOrder=1891
  this.world.add(this.skydome)
  this.bloomPass=screenMaterial(blur,{uRaw:uni(null),uStride:uni(new THREE.Vector2()),uBright:uni(1)})
  this.finishPass=screenMaterial(shared+final,{...this.U,uRaw:uni(null),uDepth:uni(null),uBloom:uni(null),uLast:uni(null)})
  this.lensPass=screenMaterial(lens,{...this.U,uResolved:uni(null)})
  this.speed=0
 }
 material(m,key,depth=false){
  const id=key+(m.dynamic?'_moving':'')+(m.skinned?'-actor':'')+(m.wave?'-fabric':'')+(m.vehicle?m.vehicle:'')+(m.mode==='grow'||m.mode==='bloom'?'leaf':m.mode==='fall'?'fall':m.mode==='case'?'case':'')+((m.balloon??-1)>=0?'rubber':'')+(depth?'-Z':'')
  if(this.unique.has(id))return this.unique.get(id)
  const im=this.maps,d=this.city.meta.materials[key]
  const old=d.k==='metal'||d.k==='neon'?'rust':d.k==='floor'||d.k==='street'?'worn':'decay'
  let mode=m.mode==='bloom'||m.mode==='grow'&&m.species!=='fallen'?1:m.wave?2:m.balloon!==undefined?3:m.vehicle?4:m.mode==='fall'?5:m.mode==='case'?6:0
  const k=kinds[d.k]||0
  let transparent=k===5||k===12
  const defs={}
  if(m.skinned)defs.HUMAN=1
  const props={...this.U,uMap:uni(im[d.tex]||im.stone),uNormal:uni(im[d.tex+'N']||(d.tex==='birch'?im.barkN:im.stoneN)),
   uOld:uni(im[old]),uOldN:uni(im[old+'N']),uFeatures:uni((d.tex?1:0)|((im[d.tex+'N']||d.tex==='birch')?2:0)|(d.tex==='attire'?4:0)),
   uCut:uni(d.alpha?1:0),uDynamic:uni(m.dynamic?1:0),uKind:uni(k),uMode:uni(mode),uMaterial:uni(new THREE.Vector4(d.r,d.m,d.bump,d.age)),uDetail:uni(new THREE.Vector4(d.emit,d.paint||0,0,0)),
   uAxles:uni(vec(...(m.axles||[0,0,0])))}
  const mat=new THREE.RawShaderMaterial({...standard,vertexShader:vert,fragmentShader:depth?cast:shared+surface,
   defines:defs,uniforms:props,side:THREE.DoubleSide,transparent:!depth&&transparent,
   depthWrite:depth||!transparent,colorWrite:!depth})
  mat.name=id
  mat.forceSinglePass=true
  if(depth&&(transparent||key==='crack'))mat.visible=false
  this.unique.set(id,mat)
  return mat
 }
 quality(q){
  this.q=q;this.U.uQuality.value=q
  for(let t of [this.shade,this.wide,this.moving])if(t)t.dispose()
  const [n,w,v]=[[1536,1280,1024],[2560,2048,1536],[4096,3072,2048]][q]
  this.shade=shadowMap(n);this.wide=shadowMap(w);this.moving=shadowMap(v)
  this.U.uShade.value=this.shade.depthTexture
  this.U.uWide.value=this.wide.depthTexture
  this.U.uMoving.value=this.moving.depthTexture
  // When quality changes after evacuation the moving shadow pass is idle.
  // Initialize the depth comparison texture even in that case.
  const prev=this.gl.getRenderTarget()
  this.gl.setRenderTarget(this.moving)
  this.gl.clear(true,true,false)
  this.gl.setRenderTarget(prev)
  this.U.uShadeStep.value=1/n;this.U.uWideStep.value=1/w;this.U.uMovingStep.value=1/v
  this.staticAt=-1e4
  this.previousT=-5
  this.steady=0
 }
 resize(w,h){
  this.width=w;this.height=h;this.aspect=w/h
  this.gl.setSize(w,h,false)
  for(let t of this.targets||[])t.dispose()
  this.sceneColor=hdrBuffer(w,h,true)
  this.histA=hdrBuffer(w,h);this.histB=hdrBuffer(w,h)
  let x=Math.max(16,Math.round(w/4)),y=Math.max(16,Math.round(h/4))
  this.glowA=hdrBuffer(x,y);this.glowB=hdrBuffer(x,y)
  this.targets=[this.sceneColor,this.glowA,this.glowB,this.histA,this.histB]
  this.U.uScale.value.set(1/w,1/h)
  this.steady=0
 }
 updateSky(s){
  const U=this.U,{t,sol,age,night,twilight,dusk,flash,burn,smoke}=s
  U.uTime.value=t;U.uYear.value=age;U.uSeconds.value=sol;U.uEvent.value=s.events
  U.uNight.value=night;U.uDim.value=dusk;U.uSunset.value=twilight;U.uBlast.value=flash;U.uFire.value=burn;U.uSmoke.value=smoke
  U.uCloud.value=.014+.66*age+.196*smooth(1.21,1.866,t)
  U.uProbeNext.value=night>.01?this.maps.squareNight:this.maps.squareLate
  let afternoon=smooth(0,.612,t)*(1-smooth(1.413,1.748,t))
  let shade=1.-.464*age-.096*smooth(1.17,1.766,t)
  this.sun.set(-.737-afternoon*.291,-.523+afternoon*.449,.722-.543*afternoon+.152*age).normalize()
  let ray=U.uRadiance.value.set(1.766,1.424,1.032).multiplyScalar(shade)
  ray.lerp(vec(1.961,.583,.16),twilight*.932)
  ray.lerp(vec(.024,.046,.099),night)
  let sky=U.uAmbient.value.set(.373,.439,.539).lerp(vec(.314,.387,.449),age*.85)
  let bounce=U.uGround.value.set(.186,.155,.139).lerp(vec(.163,.177,.149),age)
  let fog=U.uFog.value.set(.726,.811,.928).lerp(vec(.598,.697,.731),age)
  let halo=U.uSunGlow.value.set(1.,.879,.613).multiplyScalar(shade)
  sky.lerp(vec(.279,.229,.254),twilight).lerp(vec(.012,.025,.055),night)
  bounce.lerp(vec(.142,.091,.075),twilight).lerp(vec(.007,.009,.014),night)
  fog.lerp(vec(.981,.41,.166),twilight).lerp(vec(.026,.038,.065),night)
  halo.lerp(vec(1.513,.463,.145),twilight).multiplyScalar(1-night)
  sky.addScaledVector(vec(.48,.222,.076),flash+.012*burn)
  bounce.addScaledVector(vec(.16,.06,.029),flash)
  fog.addScaledVector(vec(.69,.219,.071),flash+.015*burn)
  U.uExposure.value=(.962+night*.708+twilight*.052+age*.077)*this.bright
 }
 prepare(cam){
  cam.updateProjectionMatrix()
  cam.updateMatrixWorld(true)
 }
 setCamera(p){
  const cam=this.view
  let yaw=p.yaw,pitch=p.pitch
  this.eye.set(p.x,p.y,p.z)
  this.heading.set(Math.cos(pitch)*Math.sin(yaw),Math.cos(pitch)*Math.cos(yaw),Math.sin(pitch))
  cam.position.copy(this.eye)
  cam.lookAt(vec().copy(this.eye).add(this.heading))
  cam.aspect=this.aspect
  cam.fov=THREE.MathUtils.radToDeg(Math.atan(Math.tan(p.fov*Math.PI/360)/clamp(this.aspect,1.06,2.4))*2)
  this.prepare(cam)
  if(this.q>=1){
   let [jx,jy]=samples[this.frame%16]
   cam.projectionMatrix.elements[8]+=(jx-.5)*1.86/this.width
   cam.projectionMatrix.elements[9]+=(jy-.5)*1.86/this.height
  }
  pv(cam,this.pv)
  this.inverse.copy(this.pv).invert()
  this.focal.set(2/cam.projectionMatrix.elements[0],2/cam.projectionMatrix.elements[5])
 }
 depth(cam,focus,target,mat,pass){
  let gl=this.gl
  cam.position.copy(focus).addScaledVector(this.sun,cam.stride)
  cam.lookAt(focus);this.prepare(cam);pv(cam,mat)
  this.city.visible(mat,this.eye,pass,this.q)
  gl.setRenderTarget(target)
  gl.clear(true,true)
  gl.render(this.world,cam)
 }
 shadowPass(s){
  this.skydome.visible=false
  const {eye,heading}=this
  const focus=vec(eye.x+13.68*heading.x,eye.y+13.68*heading.y,eye.z>12?6.:3.)
  const time=performance.now()
  const delta=Math.abs(s.t-this.previousT),elapsed=time-this.staticAt
  const gap=this.q===2?85:this.q===0?244:148
  const settled=delta>.0002&&(s.t===0||s.t===11||Math.abs(s.t-Math.round(s.t))<.00012)
  const changed=settled||(delta>.002&&elapsed>gap)||delta>.234||this.staticAt<0
  const slide=focus.distanceToSquared(this.shadowKey)>64
  const wideStep=this.q===2?184:this.q===0?635:442
  const wideDelta=Math.abs(s.t-(this.wideT??-42))
  const wide=wideDelta>.49||this.staticAt<0||(wideDelta>.004&&time-(this.wideAt??-5000)>wideStep)||(settled&&wideDelta>.001)
  if(changed||slide){
   this.shadowKey.copy(focus)
   this.depth(this.detailCamera,focus,this.shade,this.U.uNearMat.value,1)
   this.previousT=s.t
   this.staticAt=time
  }
  if(wide){
   this.depth(this.globalCamera,vec(13.,-14.,4.),this.wide,this.U.uWideMat.value,2)
   this.wideT=s.t;this.wideAt=time
  }
  if(s.t<2.94&&(time-(this.lastMotion||-1e4)>(this.q===0?63:30)||slide||changed)){
   this.depth(this.movingCamera,focus,this.moving,this.U.uMovingMat.value,3)
   this.lastMotion=time
  }
  this.skydome.visible=true
 }
 screenPass(material,target){
  this.gl.setRenderTarget(target)
  this.plane.material=material
  this.gl.render(this.screen,this.view)
 }
 render(p,s){
  this.gl.info.reset()
  this.updateSky(s)
  this.setCamera(p)
  this.U.uFrame.value=this.frame
  this.city.update(s)
  this.contact.render(this.eye,this.heading,s)
  this.shadowPass(s)
  this.city.visible(this.pv,this.eye,0,this.q)
  const gl=this.gl
  gl.setRenderTarget(this.sceneColor)
  gl.clear(true,true,false)
  gl.render(this.world,this.view)
  let b=this.bloomPass.uniforms
  b.uRaw.value=this.sceneColor.texture;b.uBright.value=1;b.uStride.value.set(1/this.width,1/this.height)
  this.screenPass(this.bloomPass,this.glowA)
  b.uBright.value=0;b.uRaw.value=this.glowA.texture;b.uStride.value.set(1./this.glowA.width,0)
  this.screenPass(this.bloomPass,this.glowB)
  b.uRaw.value=this.glowB.texture;b.uStride.value.set(0,1./this.glowA.height)
  this.screenPass(this.bloomPass,this.glowA)
  const moved=this.previousEye.distanceTo(this.eye)+this.previousHeading.distanceTo(this.heading)*12.
  const jump=Math.abs(s.t-(this.pastT??0))>.09||moved>2.4||this.steady===0
  this.U.uHistory.value=jump||this.q===0?0:Math.min(.738,.78/(1+2.2*moved),1-1/(1+this.steady))
  this.U.uHistory.value*=1-s.flash
  this.U.uSharp.value=this.q===0?.341:.537
  const post=this.finishPass.uniforms
  post.uRaw.value=this.sceneColor.texture;post.uDepth.value=this.sceneColor.depthTexture;post.uBloom.value=this.glowA.texture;post.uLast.value=this.histB.texture
  this.screenPass(this.finishPass,this.histA)
  this.lensPass.uniforms.uResolved.value=this.histA.texture
  this.screenPass(this.lensPass,null)
  let h=this.histA;this.histA=this.histB;this.histB=h
  this.previousEye.copy(this.eye);this.previousHeading.copy(this.heading)
  this.prev.copy(this.pv)
  this.steady=jump?1:this.steady+1
  this.pastT=s.t;this.frame++
 }
}
