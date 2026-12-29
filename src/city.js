import * as THREE from 'three'
import {smooth,grow,clamp,mix} from './chronicle.js'
const TAU=2*Math.PI
export const mod=(x,y)=>((x%y)+y)%y
const angleTo=(a,b,f)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*f
function matrixTexture(data,width,height){
 const tex=new THREE.DataTexture(data,width,height,THREE.RGBAFormat,THREE.FloatType)
 tex.minFilter=tex.magFilter=THREE.NearestFilter
 tex.needsUpdate=true
 return tex
}
const white=[1,1,1]
export function avoid(p,x,y,w,l,a,r=.25){
 const c=Math.cos(a),s=Math.sin(a),dx=p.x-x,dy=p.y-y
 const u=c*dx+s*dy,v=-s*dx+c*dy
 if(Math.abs(u)>w*.5+r||Math.abs(v)>l*.5+r)return false
 const uu=clamp(u,-w*.5,w*.5),vv=clamp(v,-l*.5,l*.5)
 const du=u-uu,dv=v-vv
 const sep=Math.hypot(du,dv)
 if(sep>=r)return false
 let a0=0,b0=0
 if(sep>.0001){a0=(r-sep)*du/sep;b0=(r-sep)*dv/sep}
 else if(w*.5-Math.abs(u)<l*.5-Math.abs(v))a0=(u>=0?1:-1)*(w*.5+r)-u
 else b0=(v>=0?1:-1)*(l*.5+r)-v
 p.x+=c*a0-s*b0;p.y+=s*a0+c*b0
 return true
}
function along(route,distance){
 for(let j=1;j<route.length;j++){
  const [v,b,c]=route[j]
  if(distance<=v){
   const [u,x,y]=route[j-1],s=Math.max(0,(distance-u)/(v-u))
   return [x+(b-x)*s,y+(c-y)*s]
  }
 }
 return route.at(-1).slice(1)
}
function makeInstance(x,y,z,a,s,extra=0,id=0,tone=white){
 return {x,y,z,c:Math.cos(a),d:Math.sin(a),s,extra,id,tone,vis:true}
}
function setPose(p,x,y,z,a,s,extra=0){
 p.x=x;p.y=y;p.z=z;p.s=s;p.c=Math.cos(a);p.d=Math.sin(a);p.extra=extra;p.vis=s>.0001
}
export class City{
 constructor(meta){
  this.meta=meta
  this.actors=meta.actors.map((a,i)=>({...a,iActor:i,clip:meta.refs.motions[a.i+'_'+a.k],pose:makeInstance(a.x,a.y,a.z,a.a,a.s),hand:[0,0,0]}))
  this.holders=this.actors.filter(a=>a.k==='hold')
  this.peopleTexels=new Float32Array(this.actors.length*15*12)
  this.joints=matrixTexture(this.peopleTexels,45,this.actors.length)
  this.buses=[]
  this.fleet=[]
  this.traffic=[]
  this.obstacles=meta.collision
  this.parked=meta.collision.filter(q=>q[5]==='car')
  this.groups=[]
  this.staticGroups=[]
  this.moving=[]
  this.scales=[]
  for(const m of meta.meshes){
   m.instances=m.loc.map(([x,y,z,a,s],i)=>makeInstance(x,y,z,a,s,0,m.vehicle?31-(['vaz2106','gaz24','vaz2104','laz695'].indexOf(m.vehicle)*8+i):0,m.colors?.[i]))
   if(m.mode==='person'){
    m.instances=m.loc.map(q=>{
     const a=this.actors[q[5]]
     a.pose.tone=a.tint
     return a.pose
    })
   }
   if(m.vehicle)this.fleet.push(m.instances)
   if(m.mode==='bus')this.buses=m.instances
   if(m.mode==='car')this.traffic.push(...m.instances.slice(m.park))
   if(m.mode==='transit'){
    m.instances.forEach((p,i)=>{
     if(m.loc[i][6]!==2){
      p.long=m.vehicle==='ikarus260'?11.2:m.vehicle==='liaz677'?10.58:4.44
      p.wide=p.long>8?2.54:1.964
      this.traffic.push(p)
     }
     p.id=17-['ikarus260','liaz677','uaz_base'].indexOf(m.vehicle)*7-i
    })
   }
   const dyn=['person','air','case','bus','car','rider','transit'].includes(m.mode)
   m.dynamic=dyn
   m.moving=dyn||m.wave
   m.tree=m.species==='tree'
   const stream=m.stream=new THREE.InstancedInterleavedBuffer(new Float32Array(m.instances.length*11),11,1)
   stream.setUsage(THREE.DynamicDrawUsage)
   for(const [k,n,j] of [['iLoc',4,0],['iAux',4,4],['iTint',3,8]])m.geo.setAttribute(k,new THREE.InterleavedBufferAttribute(stream,n,j,false))
   m.geo.instanceCount=0
   for(let i=0;i<m.groups.length;i++){
    const [key,start,count]=m.groups[i]
    m.geo.addGroup(start,count,i)
   }
   m.mesh=new THREE.Mesh(m.geo,[])
   m.mesh.frustumCulled=false
   m.mesh.name=m.name
   this.groups.push(m)
   ;(dyn?this.moving:this.staticGroups).push(m)
   if(m.mode!=='static'&&!dyn)this.scales.push(m)
  }
  this.previous=-1
  this.tempSphere=new THREE.Sphere()
  this.frustum=new THREE.Frustum()
  this.stats={}
 }
 update(state){
  this.state=state
  const {t,age,sol,live,evac,shuttle}=state
  if(this.previous!==t){
   this.previous=t
   for(const m of this.scales){
    for(let i=0;i<m.instances.length;i++){
     const q=m.loc[i],p=m.instances[i]
     let k=1
     switch(m.mode){
      case 'shard':{
       const dt=(age*40-q[5])/q[6],u=clamp(dt)
       k=Number(dt>=0)
       const rot=mix(q[3],q[10],u)
       p.c=Math.cos(rot);p.d=Math.sin(rot)
       p.x=mix(q[0],q[7],u);p.y=mix(q[1],q[8],u);p.z=mix(q[2],q[9],u)+4*u*(1-u)*q[11]
       break
      }
      case 'fall':{
       const dt=(age*40-q[5])/q[6],u=clamp(dt)
       if(m.shatter&&dt>=1)k=0
       const lift=(dt>1&&dt<1.355)?Math.abs(Math.sin((dt-1)*Math.PI/.272))*q[12]*Math.max(0,1-(dt-1)/.356):0
       const rot=mix(q[3],q[10],smooth(.06,1.21,dt))
       p.extra=q[11]*smooth(.05,.971,u)+lift*.463
       p.x=mix(q[0],q[7],u);p.y=mix(q[1],q[8],u);p.z=mix(q[2],q[9],u*u)+lift
       p.c=Math.cos(rot);p.d=Math.sin(rot)
       break
      }
      case 'removed':k=Number(state.yr<m.date);break
      case 'grow':k=grow(age*40,q[5],q[6],q[7]);break
      case 'depart':k=m.loc.length===1&&q[0]===0?Number(t<2.68):1-smooth(2.46,2.72,t);break
      case 'bloom':k=1-smooth(2.795,3.742,t);break
      case 'rubble':k=Number(age*40>m.start);break
      case 'arch':k=Number(state.yr>2014.95);p.z=-32*(1-smooth(2014.95,2016.95,state.yr));break
      case 'shelter':k=Number(t>2.55);p.z=-26*(1-smooth(2.55,2.987,t));break
     }
     p.s=q[4]*k;p.vis=p.s>(m.species==='grass'?.008:.001)
    }
   }
  }
  for(const m of this.moving){
   if(!m.vehicle)continue
   for(let i=0;i<m.loc.length;i++){
    const [x,y,z,ang,size,n]=m.loc[i]
    const p=m.instances[i]
    if(m.mode==='car'){
     if(i<m.park){
      p.vis=t<1.912
      if(t>1.683&&t<1.912)p.vis=i/4>(t-1.683)*4.37
     }else{
      const sign=Math.cos(ang)
      let phase=sign>0?x+sol*n:x-sol*n
      p.x=mod(phase+170,354)-170
      p.vis=t<.729||t>1.457&&t<1.745
      p.extra=mod(sol*n/m.axles[2],TAU)
     }
    }
    if(m.mode==='transit'){
     const route=m.loc[i][6]
     if(route===1){
      const travel=n*shuttle
      p.x=x-travel
      p.extra=mod(travel/m.axles[2],TAU)
      p.vis=t>1.788&&t<2.94&&p.x>-188&&p.x<219
     }else if(route===0){
      const travel=sol*n
      p.x=mod(x+Math.sign(p.c)*travel+170,354)-170
      p.extra=mod(travel/m.axles[2],TAU)
      p.vis=t<.716||t>1.447&&t<1.786
     }else p.vis=t<1.86
    }
    if(m.mode==='bus'){
     const coast=Math.max(0,-shuttle-.18+i*.068),launch=Math.max(0,shuttle-i*.236-9.32)
     const entering=coast<4.5?coast*coast*1.78:(coast-2.25)*16.02
     const leaving=launch<5?launch*launch*1.435:(launch-2.5)*14.35
     const dx=entering-leaving
     const opening=smooth(-.22+i*.071,.493+i*.102,shuttle)*(1-smooth(8.384+i*.173,9.277+i*.173,shuttle))
     p.x=x+dx;p.extra=mod(dx/m.axles[2],TAU)
     p.id=7-i+.5*(1-opening)
     p.vis=t>1.72&&t<2.94&&p.x>-176&&p.x<194
    }
   }
  }
  if(live>0||evac>0||state.after>0||t>2.5&&t<2.94){
   this.people(state)
   this.joints.needsUpdate=true
  }else for(const a of this.actors)a.pose.vis=false
  for(const m of this.moving){
   if(m.mode==='person'||m.vehicle)continue
   for(let i=0;i<m.loc.length;i++){
    const [x,y,z,ang,size,n]=m.loc[i]
    const p=m.instances[i]
    if(m.mode==='rider'){
     const q=this.fleet[n][m.loc[i][6]]
     p.x=q.x+x*q.c-y*q.d;p.y=q.y+x*q.d+y*q.c;p.z=z+q.z
     p.c=q.c*Math.cos(ang)-q.d*Math.sin(ang);p.d=q.d*Math.cos(ang)+q.c*Math.sin(ang)
     p.vis=q.vis
    }
    if(m.mode==='case'){
     const who=this.actors[this.meta.refs.bags[n]]
     const q=who.pose
     p.vis=q.vis&&!who.riding
     if(p.vis){
      const [x1,y1,z1]=who.hand
      const go=smooth(-.16,.249,shuttle-who.bus*.173-.45)
      let swing=(.023+.084*go)*Math.sin((sol/who.period+who.phase)*TAU+.513)
      setPose(p,x1,y1,z1-.261*q.s,Math.atan2(q.d,q.c),q.s,swing)
     }
    }
    if(m.mode==='air'){
     if(m.ball){
      const f=sol*2.216
      setPose(p,-11.52+3.29*Math.sin(f),4.523+.766*Math.cos(f),.166+.463*Math.abs(Math.sin(3*f)),f,size*live)
     }else{
      let h=this.holders[i]
      let [bx,by,bz]=h?h.hand:[-23.989,22.663,1.017]
      setPose(p,bx,by,bz,ang+.19*Math.sin(sol*1.485+i),size*(h?h.pose.vis&&live>0:live>.54))
     }
    }
   }
  }
 }
 people(state){
  const {t,sol,live,shuttle,evac,after}=state
  let list=this.actors,bones=this.peopleTexels
  for(let i=0;i<list.length;i++){
   const a=list[i],bus=a.bus>=0,p=a.pose
   if(bus?evac===0&&t<2:live===0&&(!a.returning||!after)){p.vis=false;continue}
   let {x,y,z,s}=a,rot=a.a
   const tt=sol
   let balance=1,stand=0
   if(bus){
    let time=shuttle-a.bus*.173-.45
    const arrive=.57+a.queue*1.175
    const dx=a.to[0],dy=a.to[1],travel=clamp((time+.352)/(arrive+.352))
    a.riding=false;stand=1-smooth(-.413,-.061,time)
    if(shuttle< -4||t<2&&evac<a.phase*.92||!this.buses[a.bus].vis){p.vis=false;continue}
    if(time>arrive+1.052){
     if(time<arrive+2.2-a.queue*.167){p.vis=false;continue}
     const carrier=this.buses[a.bus]
     x=carrier.x+a.seat[0];y=carrier.y+a.seat[1];z=carrier.z+a.seat[2]
     rot=a.seat[3];s=a.seat[4];a.riding=true
    }else{
     let board=smooth(arrive,arrive+1.107,time)
     x=mix(x,dx,travel);y=mix(y,dy,travel)-board*1.49
     z+=.31*smooth(.01,.2,board)+.27*smooth(.26,.47,board)+.34*smooth(.55,.82,board)
     rot=angleTo(rot,0,travel)+smooth(.83,1.,board)*1.12
    }
   }else{
    if(Math.max(live,after)<.053+.908*a.phase){p.vis=false;continue}
    if(a.to){
     const len=a.route.at(-1)[0],period=len/a.speed,turn=.481
     const elapsed=mod(tt,2*(period+turn)),rev=elapsed>=period+turn
     const f=rev?elapsed-period-turn:elapsed
     let d=Math.min(len,a.speed*f)
     if(rev)d=len-d
     const [x0,y0]=along(a.route,d-.185),[x1,y1]=along(a.route,d+.185)
     rot=Math.atan2(x1-x0,y0-y1)+Math.PI*((rev?1:0)+smooth(period,period+turn,f))
     ;[x,y]=along(a.route,d)
     x+=Math.cos(a.a)*.049*Math.sin(elapsed*2.67+a.phase)
    }
   }
   setPose(p,x,y,z,rot,s*balance,i)
   p.id=bus&&!a.riding?2:a.k==='hold'?3:bus||after>0?1:(a.k==='talk'||a.k==='dance'?-1:0)
   if(a.to&&!bus){
    for(const q of this.parked){
     if(Math.abs(q[0]-x)<4&&Math.abs(q[1]-y)<4)avoid(p,...q.slice(0,5),.41)
    }
    for(const b of this.meta.refs.beds)avoid(p,b[0],b[1],b[2],b[3],0,.214)
    for(let j=0;j<i;j++){
     const b=list[j].pose;if(!b.vis)continue
     const dx=p.x-b.x,dy=p.y-b.y
     const sq=dx*dx+dy*dy
     if(sq<.357604&&sq>.00001){
      const q=(.598/Math.sqrt(sq)-1)
      p.x+=dx*q;p.y+=dy*q
     }
    }
   }
   const clip=a.riding?this.meta.refs.motions[a.i+'_seat']:a.clip
   const frame=mod((tt/(a.riding?4.03:a.period)+a.phase)*clip.length,clip.length)
   const start=Math.floor(frame),k=frame-start,u=clip[start],v=clip[(start+1)%clip.length],head=i*180
   for(let j=0;j<180;j++)bones[head+j]=u[j]+k*(v[j]-u[j])
   if(stand>0){
    const idle=this.meta.refs.motions[a.i+'_wait']
    const f=mod((tt/4.5+a.phase)*idle.length,idle.length),t=Math.floor(f)
    const first=idle[t],second=idle[(t+1)%idle.length]
    for(let j=0;j<180;j++)bones[head+j]=mix(bones[head+j],mix(first[j],second[j],f-t),stand)
   }
   if(bus||a.k==='hold'){
    const [gx,gy,gz]=a.grip
    const grip=offset=>gx*bones[offset]+gy*bones[offset+1]+gz*bones[offset+2]+bones[offset+3]
    const xx=grip(head+60),yy=grip(head+64),zz=grip(head+68)
    a.hand[0]=p.x+p.s*(p.c*xx-p.d*yy)
    a.hand[1]=p.y+p.s*(p.d*xx+p.c*yy)
    a.hand[2]=p.z+p.s*zz
   }
  }
 }
 visible(matrix,eye,pass=0,quality=1){
  const frustum=this.frustum.setFromProjectionMatrix(matrix),sphere=this.tempSphere
  const shadow=pass!==0,dynamic=pass===3
  let count=0,tris=0,actors=0
  for(let m of this.groups){
   const sphere0=m.geo.boundingSphere,c=sphere0.center,R=sphere0.radius
   const ignore=shadow&&(m.dynamic!==dynamic||(pass===2&&(m.species==='sod'||m.species==='grass'||m.species==='fallen'||m.species==='vine'||m.species==='flower'))||m.species==='fallen'||m.mode==='rubble')
   let n=0,ptr=0
   if(!ignore){
    const stream=m.stream.array
    const limit=(shadow?Infinity:(m.distance||Number.MAX_VALUE))*(quality===0?.73:1)
    for(const p of m.instances){
     if(!p.vis)continue
     const co=p.c,si=p.d,sc=p.s
     const cx=p.x+sc*(co*c.x-si*c.y)
     const cy=p.y+sc*(si*c.x+co*c.y)
     const cz=p.z+sc*c.z
     const rad=R*sc+(m.dynamic?.364:m.species?.191:0)
     sphere.center.set(cx,cy,cz);sphere.radius=rad
     if(!frustum.intersectsSphere(sphere))continue
     const distanceSq=sphere.center.distanceToSquared(eye)
     if(shadow&&pass===1&&(m.species==='sod'||m.species==='grass'||m.species==='flower')&&distanceSq>[12*12,19*19,29*29][quality])continue
     if(!shadow&&m.species==='sod'&&distanceSq>[15*15,23*23,36*36][quality])continue
     if(m.tier){
      const limit=(m.species==='flower'?[4.3,9.82,16.3]:[19,33,61])[quality]*clamp(sc,.613,1.428)*(shadow?.672:1.)
      const high=pass!==2&&distanceSq<limit*limit
      if((m.tier===1)!==high)continue
     }
     if(m.distance&&sphere.center.distanceToSquared(eye)>((shadow?m.distance*1.13:limit)+rad)**2)continue
     stream[ptr++]=p.x;stream[ptr++]=p.y;stream[ptr++]=p.z;stream[ptr++]=sc
     stream[ptr++]=co;stream[ptr++]=si;stream[ptr++]=p.extra;stream[ptr++]=p.id
     stream[ptr++]=p.tone[0];stream[ptr++]=p.tone[1];stream[ptr++]=p.tone[2]
     n++
    }
   }
   m.geo.instanceCount=n;m.mesh.visible=n>0
   if(n){
    m.stream.needsUpdate=true
    m.mesh.material=shadow?m.shadow:m.beauty
    count+=n;tris+=n*m.count/3
    if(m.skinned)actors+=n
   }
  }
  if(!shadow)this.stats={count,tris,actors}
 }
}
