import * as THREE from 'three'
// Short-range occlusion field below tyres, soles and chassis. The texel grid is world-locked.
export class Contact{
 constructor(city){
  this.city=city
  this.w=1024;this.density=14
  this.pixels=new Uint8Array(this.w*this.w)
  this.tex=new THREE.DataTexture(this.pixels,this.w,this.w,THREE.RedFormat,THREE.UnsignedByteType)
  this.tex.minFilter=this.tex.magFilter=THREE.LinearFilter
  this.tex.wrapS=this.tex.wrapT=THREE.ClampToEdgeWrapping
  this.tex.generateMipmaps=false
  this.tex.needsUpdate=true
  this.vox=new THREE.Vector3(0,0,this.density/this.w)
  this.vehicles=city.groups.filter(m=>m.vehicle)
 }
 blot(x,y,rx,ry,c,s,amount,box=false){
  const W=this.w,r=this.density
  const u=x*r-this.left-.5,v=y*r-this.bottom-.5
  const A=Math.abs(rx*c)+Math.abs(ry*s),B=Math.abs(rx*s)+Math.abs(ry*c)
  const i0=Math.max(1,Math.floor(u-A*r)),i1=Math.min(W-1,Math.ceil(u+A*r))
  const j0=Math.max(1,Math.floor(v-B*r)),j1=Math.min(W-1,Math.ceil(v+B*r))
  if(i1<i0||j1<j0)return
  const ax=c/(rx*r),ay=s/(rx*r),bx=-s/(ry*r),by=c/(ry*r)
  const P=this.pixels
  for(let j=j0;j<j1;j++){
   let k=j*W+i0,X=(i0-u)*ax+(j-v)*ay,Y=(i0-u)*bx+(j-v)*by
   for(let i=i0;i<i1;i++,k++,X+=ax,Y+=bx){
    let a=X*X,b=Y*Y
    let t=1-(box?a*a+b*b:a+b)
    if(t>0)P[k]+=Math.round((255-P[k])*amount*t*t)
   }
  }
 }
 render(eye,heading,state){
  if(state.t>2.94){if(!this.clear){this.pixels.fill(0);this.tex.needsUpdate=true;this.clear=true}return}
  this.clear=false
  const W=this.w,r=this.density
  const dx=Math.round((eye.x+12.5*heading.x)*r),dy=Math.round((eye.y+12.5*heading.y)*r)
  this.left=dx-W/2;this.bottom=dy-W/2
  this.vox.set(-this.left/W,-this.bottom/W,r/W)
  this.pixels.fill(0)
  for(const m of this.vehicles){
   const bus=m.mode==='bus'||m.mode==='transit'&&m.vehicle!=='uaz_base',long=m.vehicle==='gaz24'
   for(const p of m.instances){
    if(!p.vis)continue
    let {x,y,c,d:s}=p
    if(Math.abs(dx/r-x)>44||Math.abs(dy/r-y)>44)continue
    const L=bus?(m.mode==='transit'?5.957:5.216):long?2.819:2.456,R=bus?1.713:1.128
    this.blot(x,y,L*1.184,R*1.21,c,s,.428,true)
    this.blot(x,y,L*.98,R*.942,c,s,bus?.713:.696,true)
    for(let i=0;i<2;i++){
     let X=m.axles[i],Y=bus?1.032:long?.73:.694
     for(let sign=-1;sign<2;sign+=2){
      const tx=x+c*X-s*sign*Y,ty=y+s*X+c*sign*Y
      this.blot(tx,ty,bus?.827:.633,bus?.547:.41,c,s,.728)
      this.blot(tx,ty,bus?.445:.312,bus?.281:.211,c,s,.951)
     }
    }
   }
  }
  const bones=this.city.peopleTexels
  for(let who of this.city.actors){
   const p=who.pose
   if(!p.vis||who.riding||p.z>.42||Math.abs(dx/r-p.x)>38||Math.abs(dy/r-p.y)>38)continue
   const {x,y,c,d:s}=p
   this.blot(x,y,.752,.842,c,s,.153)
   if(!who.feet)continue
   for(let n=0;n<2;n++){
    const [fx,fy,fz]=who.feet[n]
    const off=180*who.iActor+(n?14:8)*12
    let u=fx*bones[off]+fy*bones[off+1]+fz*bones[off+2]+bones[off+3]
    let v=fx*bones[off+4]+fy*bones[off+5]+fz*bones[off+6]+bones[off+7]
    const z=fx*bones[off+8]+fy*bones[off+9]+fz*bones[off+10]+bones[off+11]+p.z
    let xx=x+p.s*(u*c-v*s),yy=y+p.s*(u*s+v*c)
    let h=Math.max(0,z-.041)
    this.blot(xx,yy,.299,.455,c,s,.414/(1+h*6.7))
    this.blot(xx,yy,.125,.236,c,s,.84/(1+h*23.))
   }
  }
  this.tex.needsUpdate=true
 }
}
